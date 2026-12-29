import type { ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { Button } from "@/components/ui/button";

/** On a form: leads to the subject's tab that shows its content better. */
export function TabBanner({ href, action, children }: { href: string; action: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
      <p className="min-w-0 flex-1 basis-72 text-muted-foreground">{children}</p>
      <Button variant="outline" size="sm" asChild>
        <Link href={href}>{action}</Link>
      </Button>
    </div>
  );
}
