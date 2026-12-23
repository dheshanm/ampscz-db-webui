import { type NextRequest, NextResponse } from "next/server";
import { readViewer } from "@/lib/auth";
import { canColorBy, searchFields } from "@/lib/dictionary";
import { getFormsSummary } from "@/lib/queries/forms";
import { listSubjects } from "@/lib/queries/subjects";

/** Cmd+K backend: subjects, forms and variables matching `q`. `for=color` keeps variables that charts can be colored by. */
export async function GET(request: NextRequest) {
  const { signInRequired, user } = await readViewer(request.headers);
  if (signInRequired && !user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json({ subjects: [], forms: [], fields: [] });

  const upper = q.toUpperCase();
  const lower = q.toLowerCase();
  const [subjects, forms, fields] = await Promise.all([
    listSubjects(),
    getFormsSummary(),
    searchFields(q, 12, request.nextUrl.searchParams.get("for") === "color" ? canColorBy : undefined),
  ]);

  return NextResponse.json({
    subjects: subjects
      .filter((s) => s.id.includes(upper))
      .sort((a, b) => Number(!b.id.startsWith(upper)) - Number(!a.id.startsWith(upper)))
      .slice(0, 10)
      .map((s) => ({ id: s.id, site: s.siteId, cohort: s.cohort })),
    forms: forms
      .filter((f) => f.form.includes(lower) && f.form !== "uncategorized")
      .slice(0, 8)
      .map((f) => ({ form: f.form, nSubjects: f.nSubjects })),
    fields,
  });
}
