"use client";

import { type ReactNode, useState } from "react";
import { usePanelRef } from "react-resizable-panels";
import { ResizableHandle, ResizablePanel } from "@/components/ui/resizable";
import { DEFAULT_WIDTH, MIN_WIDTH, savedWidth, saveWidth } from "./notes-width";

/** From this width of the window, there is room for the notes beside the page. Tailwind's `xl`. */
export const BESIDE_PAGE = "(min-width: 80rem)";

export const DOCKED_ID = "docked-notes";

// The library clips and scrolls its panels. Here the document scrolls, and headers stick to the window.
export const UNCLIPPED = { overflow: "visible" };
// It also only allows vertical panning, which would take away zooming with two fingers on every page.
export const TOUCH = "touch-auto!";

/** Beside the page, with an edge to drag. Has to be a direct child of the group. */
export function DockedNotes({ children }: { children: ReactNode }) {
  const panel = usePanelRef();
  // Read once: a new default would set up the panel again after each drag.
  const [width] = useState(savedWidth);
  return (
    <>
      <ResizableHandle
        aria-label="Width of the notes"
        title="Drag to resize, double-click to reset"
        className="z-30 transition-colors after:transition-colors hover:after:bg-ring/50 data-[separator=active]:after:bg-ring"
        // Of the library: goes back to the saved width.
        disableDoubleClick
        onDoubleClick={() => {
          panel.current?.resize(DEFAULT_WIDTH);
          saveWidth(DEFAULT_WIDTH);
        }}
      />
      <ResizablePanel
        id={DOCKED_ID}
        panelRef={panel}
        className={TOUCH}
        style={UNCLIPPED}
        defaultSize={width}
        minSize={MIN_WIDTH}
        maxSize="50%"
        groupResizeBehavior="preserve-pixel-size"
      >
        {children}
      </ResizablePanel>
    </>
  );
}
