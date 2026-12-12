import { Landing, Mark } from "./Landing";
import { RunPage } from "./Run";

export function App() {
  const path = location.pathname;
  const m = path.match(/^\/r\/([\w-]+)/);
  if (m) return <RunPage runId={m[1]} />;
  if (path.startsWith("/demo")) return <RunPage demo />;
  return <Landing />;
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Mark />
      <span className="font-display text-[18px] font-medium tracking-[-0.02em]">imperfect</span>
    </span>
  );
}
