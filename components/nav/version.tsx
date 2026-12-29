import { connection } from "next/server";
import { Suspense } from "react";
import { appVersion } from "@/lib/version";

/** For the interface. Selectable, to look it up or pass it on. */
export function Version() {
  return (
    <span className="truncate text-xs text-muted-foreground tabular-nums select-text">
      Version{" "}
      <Suspense>
        <CurrentVersion />
      </Suspense>
    </span>
  );
}

async function CurrentVersion() {
  // The shell is made during the build, which has no version.
  await connection();
  return appVersion();
}
