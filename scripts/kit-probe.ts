import { Resvg } from "@cf-wasm/resvg/node";
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><g fill="red"><path d="M40 60 L200 60 L200 100Z"/></g></svg>`;
const r = await Resvg.async(svg);
console.log(Object.getOwnPropertyNames(Object.getPrototypeOf(r)));
const b=r.getBBox()!; console.log(b.x,b.y,b.width,b.height, Object.keys(b), r.innerBBox()?.x);
