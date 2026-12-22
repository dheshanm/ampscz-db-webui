"use client";

import { type ReactNode, Suspense, useLayoutEffect, useRef } from "react";

/** When a skeleton was last taken off the screen. */
let skeletonRemovedAt = -Infinity;

/**
 * `<Suspense>` whose content fades in when it replaces the skeleton. A
 * prefetched page has no skeleton and appears at once.
 *
 * Not React's `<ViewTransition>`: those run one after the other, which kept the
 * skeleton up for another ~300 ms after the data had arrived.
 */
export function Reveal({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <>
          <SkeletonMark />
          {fallback}
        </>
      }
    >
      <FadeIn>{children}</FadeIn>
    </Suspense>
  );
}

function SkeletonMark() {
  useLayoutEffect(
    () => () => {
      skeletonRemovedAt = performance.now();
    },
    [],
  );
  return null;
}

function FadeIn({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // The skeleton is removed in the commit that adds the content, just before this runs.
    if (performance.now() - skeletonRemovedAt > 100) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ref.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
  }, []);
  return <div ref={ref}>{children}</div>;
}
