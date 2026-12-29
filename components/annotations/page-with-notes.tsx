"use client";

import { type ReactNode, Suspense, useRef } from "react";
import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { DOCKED_ID, TOUCH, UNCLIPPED } from "./docked-notes";
import { NotesPanel } from "./notes-panel";
import { saveWidth } from "./notes-width";

/**
 * The page, with the notes on its right if they are open. The page is in a panel in any case: it would lose its
 * state if that changed with the notes.
 */
export function PageWithNotes({ children }: { children: ReactNode }) {
  const group = useRef<HTMLDivElement>(null);
  return (
    <ResizablePanelGroup
      className={`min-w-0 flex-1 ${TOUCH}`}
      style={{ ...UNCLIPPED, height: "auto" }}
      elementRef={group}
      onLayoutChanged={(layout, { isUserInteraction }) => {
        // In percent. The panel itself may still have its previous width here.
        const share = layout[DOCKED_ID];
        if (isUserInteraction && share && group.current) saveWidth((share / 100) * group.current.offsetWidth);
      }}
    >
      <ResizablePanel id="page" className={`flex min-w-0 ${TOUCH}`} style={UNCLIPPED}>
        {children}
      </ResizablePanel>
      {/* Reads the URL, which isn't known while the shell is prerendered. */}
      <Suspense fallback={null}>
        <NotesPanel />
      </Suspense>
    </ResizablePanelGroup>
  );
}
