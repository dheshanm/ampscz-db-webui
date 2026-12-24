import { type RefCallback, useCallback, useState } from "react";

/** Width of the track in px, which decides which labels fit. The ref goes on any element that spans the track. */
export function useTrackWidth(): [RefCallback<HTMLDivElement>, number] {
  const [width, setWidth] = useState(1000);
  const ref = useCallback((el: HTMLDivElement) => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
