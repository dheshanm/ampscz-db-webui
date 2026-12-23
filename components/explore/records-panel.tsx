"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useExploreParams } from "./use-explore-params";

/** Frame of the records list. Scrolls into view, as the bar that opens it can be far above. */
export function RecordsPanel({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const { bar, group, update } = useExploreParams();
  useEffect(() => {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" });
  }, [bar, group]);
  return (
    <section ref={ref} aria-label="Records" className="relative scroll-my-4 rounded-lg border">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close the list"
        className="absolute top-1.5 right-1.5"
        onClick={() => update({})}
      >
        <X />
      </Button>
      {children}
    </section>
  );
}
