import { type NextRequest, NextResponse } from "next/server";
import { medicationSuggestions, type Suggestion, variableLabel } from "@/lib/annotations/refs";
import { readViewer } from "@/lib/auth";
import { getFormFields } from "@/lib/dictionary";
import { getMedicationRows } from "@/lib/queries/comment-refs";
import { getFormRecord } from "@/lib/queries/forms";

/** Labels are only there to find the variable. */
const MAX_LABEL = 120;

/** What a comment on `subject` can mention: its medications and, on a form page, the variables of that form. */
export async function GET(request: NextRequest) {
  const { signInRequired, user } = await readViewer(request.headers);
  if (signInRequired && !user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const [subject, event, form] = ["subject", "event", "form"].map((k) => request.nextUrl.searchParams.get(k) ?? "");
  const [rows, variables] = await Promise.all([getMedicationRows(subject), formVariables(subject, event, form)]);
  return NextResponse.json([...medicationSuggestions(rows), ...variables]);
}

async function formVariables(subject: string, event: string, form: string): Promise<Suggestion[]> {
  if (!event || !form || !(await getFormRecord(subject, event, form))) return [];
  return (await getFormFields(form)).map((f) => {
    const key = { kind: "variable" as const, event, form, field: f.name };
    return { key, label: variableLabel(key), name: f.name, detail: f.label.replace(/\s+/g, " ").slice(0, MAX_LABEL) };
  });
}
