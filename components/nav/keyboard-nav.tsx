"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { NavProgress } from "./nav-progress";

export interface KeyboardNavProps {
  /** key -> href; null entries are ignored. */
  bindings: Record<string, string | null | undefined>;
}

/**
 * Single-key shortcuts for fast record browsing, e.g.
 *   [ / ]  previous / next timepoint
 *   j / k  next / previous subject
 *   g      record status grid,  l  longitudinal view
 * Ignored while typing in inputs or when a modifier key is held.
 */
export function KeyboardNav({ bindings }: KeyboardNavProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.querySelector("[role=dialog]")) return;
      const href = bindings[e.key];
      if (href) {
        e.preventDefault();
        startTransition(() => router.push(href));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bindings, router]);

  // Prefetch targets so the keypress navigation is instant ("full": the default is only the empty shell).
  useEffect(() => {
    for (const href of Object.values(bindings)) if (href) router.prefetch(href, { kind: "full" });
  }, [bindings, router]);

  return <NavProgress pending={pending} />;
}
