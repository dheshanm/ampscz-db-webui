"use client";

import { useParams } from "next/navigation";

/** The subject ID from the URL, for skeletons: known before any data is. */
export function SubjectId() {
  return useParams<{ subjectId: string }>().subjectId;
}
