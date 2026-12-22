"use client";

import { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";

/**
 * Thin bar at the top of the window while a navigation is pending. It fades in
 * after a short delay (`.nav-progress` in globals.css), so fast ones don't flash.
 */
export function NavProgress({ pending }: { pending: boolean }) {
  if (!pending) return null;
  // Portaled: a transformed or blurred ancestor would capture `position: fixed`.
  return createPortal(<div role="progressbar" aria-label="Loading page" className="nav-progress" />, document.body);
}

/** NavProgress for the enclosing `<Link>`. */
export function LinkProgress() {
  return <NavProgress pending={useLinkStatus().pending} />;
}
