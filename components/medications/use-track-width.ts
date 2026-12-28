import { type RefCallback, useCallback, useState } from "react";

/** Width of an element in px. null until it is measured, and while it isn't shown. */
export function useElementWidth(): [RefCallback<HTMLDivElement>, number | null] {
  const [width, setWidth] = useState<number | null>(null);
  const ref = useCallback((el: HTMLDivElement) => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width || null));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Width of the track in px, which decides which labels fit. The ref goes on any element that spans the track. */
export function useTrackWidth(): [RefCallback<HTMLDivElement>, number] {
  const [ref, width] = useElementWidth();
  return [ref, width ?? 1000];
}
