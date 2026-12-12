import { useEffect, useState } from "react";

/** client-side navigation: pushState + a custom event so App re-renders without a page load */
export function navigate(path: string) {
  if (path === location.pathname) return;
  history.pushState({}, "", path);
  window.dispatchEvent(new Event("imperfect:nav"));
}

export function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const f = () => setPath(location.pathname);
    window.addEventListener("popstate", f);
    window.addEventListener("imperfect:nav", f);
    return () => {
      window.removeEventListener("popstate", f);
      window.removeEventListener("imperfect:nav", f);
    };
  }, []);
  return path;
}
