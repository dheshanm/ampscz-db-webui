"use client";

import { useSyncExternalStore } from "react";
import { fmtLocalTime } from "@/lib/format";

const never = () => () => {};

/** The day someone wrote something, in the reader's time zone. Empty until the browser, which knows it, has taken over. */
export function LocalDate({ iso }: { iso: string }) {
  const day = useSyncExternalStore(
    never,
    () => fmtLocalTime(iso).slice(0, 10),
    () => "",
  );
  return <time dateTime={iso}>{day}</time>;
}
