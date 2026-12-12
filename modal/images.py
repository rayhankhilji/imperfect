# Imperfect image endpoint on Modal: FLUX text-to-image behind a bearer key.
# Deploy:  modal secret create imperfect-images IMAGE_KEY=<random>   (plus HF_TOKEN=<token> for gated FLUX.2 dev)
#          modal deploy modal/images.py
# Then set the worker secrets MODAL_IMAGE_URL (the printed web URL) and MODAL_IMAGE_KEY (same IMAGE_KEY).
# Spend guards: scales to zero after 2 idle minutes, never more than 1 GPU, 5-minute hard timeout per call.
import io, os
import modal

MODEL = os.environ.get("IMPERFECT_MODEL", "black-forest-labs/FLUX.1-schnell")  # FLUX.2 dev: black-forest-labs/FLUX.2-dev (gated, needs HF_TOKEN)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("torch==2.5.1", "diffusers>=0.36", "transformers", "accelerate", "sentencepiece", "protobuf", "fastapi[standard]", "huggingface_hub[hf_transfer]")
    .env({"HF_HUB_ENABLE_HF_TRANSFER": "1", "IMPERFECT_MODEL": MODEL})
)
app = modal.App("imperfect-images", image=image)
weights = modal.Volume.from_name("imperfect-weights", create_if_missing=True)


@app.cls(gpu="H100", volumes={"/weights": weights}, secrets=[modal.Secret.from_name("imperfect-images")],
         scaledown_window=120, max_containers=1, timeout=300)
class Images:
    @modal.enter()
    def load(self):
        import torch
        from diffusers import DiffusionPipeline
        self.pipe = DiffusionPipeline.from_pretrained(MODEL, torch_dtype=torch.bfloat16, cache_dir="/weights", token=os.environ.get("HF_TOKEN")).to("cuda")
        self.fast = "schnell" in MODEL

    @modal.fastapi_endpoint(method="POST")
    def generate(self, body: dict, authorization: str = ""):
        from fastapi import HTTPException, Request  # noqa
        from fastapi.responses import Response
        if body.get("key") != os.environ["IMAGE_KEY"]:
            raise HTTPException(401, "bad key")
        w = min(1536, int(body.get("width", 1024)) // 16 * 16)
        h = min(1536, int(body.get("height", 1024)) // 16 * 16)
        steps = 4 if self.fast else min(40, int(body.get("steps", 28)))
        kw = {"guidance_scale": 0.0} if self.fast else {"guidance_scale": float(body.get("guidance", 4.0))}
        img = self.pipe(prompt=body["prompt"][:4000], width=w, height=h, num_inference_steps=steps, **kw).images[0]
        buf = io.BytesIO(); img.save(buf, format="PNG")
        return Response(content=buf.getvalue(), media_type="image/png")
