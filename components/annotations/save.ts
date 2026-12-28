import { toast } from "sonner";
import type { ActionResult } from "@/lib/annotations/actions";

/** Runs a write and says so if it failed. True if it was saved. */
export async function save(action: Promise<ActionResult>): Promise<boolean> {
  try {
    const result = await action;
    if (result.ok) return true;
    toast.error(result.error);
  } catch {
    // No connection, a session that has ended, or a page from before an update of the app.
    toast.error("Couldn't save. Reload the page and try again.");
  }
  return false;
}
