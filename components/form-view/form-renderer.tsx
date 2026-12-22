"use client";

import { AlertTriangle, ChevronDown, GitBranch, Info } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  checkboxKey,
  choiceLabel,
  extraCheckboxOptions,
  isChecked,
  isChoiceType,
  MISSING_DATA_CODES,
  selectedCodes,
} from "@/lib/choices";
import { type Block, type FieldDef, fieldHasValue, layoutBlocks, unownedKeys } from "@/lib/display";
import type { BranchResult } from "@/lib/branching";
import { formatValue } from "@/lib/format";
import { cn } from "@/lib/utils";

type Data = Record<string, unknown>;

export function FormRenderer({
  form,
  fields,
  data,
  branching = {},
}: {
  form: string;
  fields: FieldDef[];
  data: Data;
  /** Server-evaluated branching logic per field (fields without logic are absent). */
  branching?: Record<string, BranchResult>;
}) {
  const [hideEmpty, setHideEmpty] = useState(false);
  const [showDescriptive, setShowDescriptive] = useState(false);
  const [ignoreBranching, setIgnoreBranching] = useState(false);

  const blocks = useMemo(() => layoutBlocks(fields), [fields]);
  const extraKeys = useMemo(() => unownedKeys(fields, data, form), [fields, data, form]);
  const branchOf = (f: FieldDef): BranchResult | undefined => (ignoreBranching ? undefined : branching[f.name]);

  const visible = (f: FieldDef) => {
    const b = branchOf(f);
    if (f.type === "descriptive") {
      if (b?.show === true) return true; // conditional message, shown like REDCap does
      if (b?.show === false) return false;
      return showDescriptive && !hideEmpty;
    }
    const has = fieldHasValue(f, data);
    if (b?.show === false && !has) return false; // hidden by logic; kept (flagged) if it holds data
    return !hideEmpty || has;
  };

  const summary = useMemo(() => {
    let hidden = 0;
    let hiddenWithData = 0;
    let notEvaluable = 0;
    for (const f of fields) {
      const b = branching[f.name];
      if (!b) continue;
      if (b.show === null) notEvaluable++;
      else if (b.show === false && f.type !== "descriptive") {
        if (fieldHasValue(f, data)) hiddenWithData++;
        else hidden++;
      }
    }
    return { hidden, hiddenWithData, notEvaluable, any: Object.keys(branching).length > 0 };
  }, [fields, branching, data]);

  // Drop section headers whose fields are all hidden.
  const rendered: Block[] = [];
  let pendingSection: Block | null = null;
  for (const b of blocks) {
    if (b.kind === "section") {
      pendingSection = b;
      continue;
    }
    const show = b.kind === "field" ? visible(b.field) : b.fields.some(visible);
    if (!show) continue;
    if (pendingSection) rendered.push(pendingSection);
    pendingSection = null;
    rendered.push(b.kind === "matrix" ? { ...b, fields: b.fields.filter(visible) } : b);
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
        <Toggle label="Hide empty fields" checked={hideEmpty} onChange={setHideEmpty} />
        <Toggle label="Show descriptive text" checked={showDescriptive} onChange={setShowDescriptive} />
        {summary.any && (
          <Toggle label="Ignore branching logic" checked={ignoreBranching} onChange={setIgnoreBranching} />
        )}
        {summary.any && !ignoreBranching && (
          <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <span>{summary.hidden} hidden by branching</span>
            {summary.hiddenWithData > 0 && (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                {summary.hiddenWithData} hidden but has data
              </span>
            )}
            {summary.notEvaluable > 0 && <span>{summary.notEvaluable} logic not evaluable</span>}
          </span>
        )}
      </div>

      <div className="divide-y rounded-lg border">
        {rendered.length === 0 && <p className="p-6 text-sm text-muted-foreground">No fields to show.</p>}
        {rendered.map((b) => {
          if (b.kind === "section")
            return (
              <div key={b.key} className="bg-muted/60 px-4 py-2 text-sm font-semibold whitespace-pre-line">
                {b.text}
              </div>
            );
          if (b.kind === "matrix") return <MatrixBlock key={b.key} block={b} data={data} branchOf={branchOf} />;
          return <FieldRow key={b.key} field={b.field} data={data} branch={branchOf(b.field)} />;
        })}
      </div>

      {extraKeys.length > 0 && (
        <div className="rounded-lg border">
          <div className="border-b bg-muted/60 px-4 py-2 text-sm font-semibold">
            Other variables in this record{" "}
            <span className="font-normal text-muted-foreground">(not in the data dictionary for this form)</span>
          </div>
          <dl className="grid grid-cols-[minmax(0,16rem)_1fr] gap-x-4 gap-y-1 px-4 py-2 font-mono text-xs">
            {extraKeys.map((k) => (
              <div key={k} className="contents">
                <dt className="truncate text-muted-foreground">{k}</dt>
                <dd className="break-all">{formatValue(data[k])}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <Switch checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  );
}

function BranchBadge({ field, branch }: { field: FieldDef; branch?: BranchResult }) {
  const state = branch === undefined ? "" : branch.show === true ? " ✓" : branch.show === false ? " ✗" : " ?";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex cursor-help items-center gap-0.5 text-[10px]",
            branch?.show === true && "text-emerald-700 dark:text-emerald-400",
            branch?.show === false && "text-amber-700 dark:text-amber-400",
            (branch === undefined || branch.show === null) && "text-muted-foreground",
          )}
        >
          <GitBranch className="size-3" /> branching{state}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-md text-xs">
        <div className="min-w-0">
        <div className="font-mono break-all">Show if: {field.branching}</div>
        {branch && branch.show !== true && (
          <div className="mt-1">
            {branch.show === null ? `Could not evaluate: ${branch.error}` : "Evaluates to false (hidden)"}
          </div>
        )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

function FieldMeta({ field, branch }: { field: FieldDef; branch?: BranchResult }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      <code className="text-[11px] text-muted-foreground">{field.name}</code>
      <Badge variant="outline" className="h-4 px-1 text-[10px] font-normal">
        {field.type}
        {field.validation ? `:${field.validation}` : ""}
      </Badge>
      {field.branching && <BranchBadge field={field} branch={branch} />}
      {field.type === "calc" && field.choicesRaw && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex cursor-help items-center gap-0.5 text-[10px] text-muted-foreground">
              <Info className="size-3" /> formula
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-md font-mono text-xs break-all">{field.choicesRaw}</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

function FieldRow({ field, data, branch }: { field: FieldDef; data: Data; branch?: BranchResult }) {
  if (field.type === "descriptive") {
    // Shown because its logic is true: a conditional message (REDCap shows it the same way).
    const conditional = branch?.show === true;
    return (
      <div
        className={cn(
          "px-4 py-2 whitespace-pre-line",
          conditional ? "border-l-4 border-sky-500/70 bg-sky-500/5 text-sm" : "text-xs text-muted-foreground",
        )}
      >
        {field.label}
        {field.branching && <FieldMeta field={field} branch={branch} />}
      </div>
    );
  }
  const has = fieldHasValue(field, data);
  const hiddenWithData = branch?.show === false && has;
  return (
    <div
      className={cn(
        "grid gap-x-6 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]",
        !has && "opacity-60",
        hiddenWithData && "border-l-4 border-amber-500 bg-amber-500/5",
      )}
    >
      <div className="min-w-0">
        {hiddenWithData && (
          <div className="mb-1 inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="size-3" /> Hidden by branching logic, but has data
          </div>
        )}
        {branch?.show === null && (
          <div className="mb-1 inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
            <GitBranch className="size-3" /> Branching logic not evaluable
          </div>
        )}
        <div className="text-sm whitespace-pre-line">{field.label || <span className="italic">(no label)</span>}</div>
        {field.note && <div className="mt-0.5 text-xs text-muted-foreground italic">{field.note}</div>}
        <FieldMeta field={field} branch={branch} />
      </div>
      <div className="min-w-0">
        <FieldValue field={field} data={data} />
      </div>
    </div>
  );
}

function FieldValue({ field, data }: { field: FieldDef; data: Data }) {
  if (field.type === "dropdown") return <DropdownValue field={field} data={data} />;

  if (isChoiceType(field.type)) {
    const selected = new Set(selectedCodes(data, field.name, field.type, field.choices));
    const isCheckbox = field.type === "checkbox";
    const raw = data[field.name];
    const unknownValue = !isCheckbox && raw !== undefined && raw !== null && raw !== "" && !field.choices.some((c) => c.code === String(raw));
    const extras = isCheckbox ? extraCheckboxOptions(data, field.name, field.choices).filter((o) => o.checked) : [];

    return (
      <ul className="flex flex-col gap-1">
        {field.choices.map((c) => (
          <ChoiceItem
            key={c.code}
            code={c.code}
            label={c.label}
            selected={selected.has(c.code)}
            square={isCheckbox}
            title={isCheckbox ? checkboxKey(field.name, c.code) : undefined}
          />
        ))}
        {unknownValue && (
          <ChoiceItem
            code={String(raw)}
            label={MISSING_DATA_CODES.has(String(raw)) ? "missing-data code" : "value not among choices"}
            selected
            square={false}
            warn
          />
        )}
        {extras.map((o) => (
          <ChoiceItem
            key={o.key}
            code={o.code}
            label={o.missingCode ? "missing-data code" : "option not in dictionary"}
            selected
            square
            warn
            title={o.key}
          />
        ))}
      </ul>
    );
  }

  const v = data[field.name];
  if (v === undefined || v === null || v === "") return <span className="text-sm text-muted-foreground">—</span>;
  const text = formatValue(v, field.validation);
  return (
    <div
      className={cn(
        "rounded-md border bg-background px-2.5 py-1.5 text-sm break-words",
        field.type === "notes" && "whitespace-pre-wrap",
        typeof v === "number" && "font-mono tabular-nums",
      )}
    >
      {text}
    </div>
  );
}

/**
 * REDCap dropdown: one select-style box with the chosen option. Many dropdowns
 * have 100–300 options (countries, medications), so the full list is collapsed.
 */
function DropdownValue({ field, data }: { field: FieldDef; data: Data }) {
  const raw = data[field.name];
  const code = selectedCodes(data, field.name, field.type, field.choices)[0];
  const label = code !== undefined ? choiceLabel(field.choices, code) : undefined;
  const unknown = code !== undefined && label === undefined;

  return (
    <div className="space-y-1.5">
      <div
        className={cn(
          "flex min-h-8 items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-sm",
          unknown && "border-amber-500/60 bg-amber-500/10",
        )}
      >
        {code === undefined ? (
          <span className="text-muted-foreground">—</span>
        ) : unknown ? (
          <span className="min-w-0 flex-1">
            <code>{String(raw)}</code>{" "}
            <span className="text-amber-700 dark:text-amber-400">
              {MISSING_DATA_CODES.has(code) ? "missing-data code" : "value not among choices"}
            </span>
          </span>
        ) : (
          <>
            <span className="min-w-0 flex-1 font-medium">{label}</span>
            <code className="shrink-0 text-[11px] text-muted-foreground">{code}</code>
          </>
        )}
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </div>
      {field.choices.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground select-none">
            Show all {field.choices.length} options
          </summary>
          <ul className="mt-1 flex max-h-64 flex-col gap-0.5 overflow-y-auto rounded-md border p-1">
            {field.choices.map((c) => (
              <ChoiceItem key={c.code} code={c.code} label={c.label} selected={c.code === code} square={false} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ChoiceItem({
  code,
  label,
  selected,
  square,
  warn,
  title,
}: {
  code: string;
  label: string;
  selected: boolean;
  square: boolean;
  warn?: boolean;
  title?: string;
}) {
  return (
    <li
      title={title}
      className={cn(
        "flex items-start gap-2 rounded-md px-2 py-1 text-sm",
        selected && !warn && "bg-primary/10 font-medium ring-1 ring-primary/40",
        selected && warn && "bg-amber-500/10 ring-1 ring-amber-500/50",
        !selected && "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center border",
          square ? "rounded-[3px]" : "rounded-full",
          selected ? (warn ? "border-amber-500 bg-amber-500" : "border-primary bg-primary") : "border-muted-foreground/40",
        )}
      >
        {selected && <span className={cn("bg-background", square ? "size-1.5 rounded-[1px]" : "size-1.5 rounded-full")} />}
      </span>
      <span className="min-w-0 flex-1">{label}</span>
      <code className="shrink-0 text-[11px] text-muted-foreground">{code}</code>
    </li>
  );
}

function MatrixBlock({
  block,
  data,
  branchOf,
}: {
  block: Extract<Block, { kind: "matrix" }>;
  data: Data;
  branchOf: (f: FieldDef) => BranchResult | undefined;
}) {
  return (
    <div className="overflow-x-auto px-4 py-3">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="w-1/3 pb-2 text-left font-normal">
              <code className="text-[11px]">matrix: {block.name}</code>
            </th>
            {block.choices.map((c) => (
              <th key={c.code} className="px-1 pb-2 text-center align-bottom font-normal">
                {c.label}
                <div className="font-mono text-[10px]">{c.code}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {block.fields.map((f) => {
            const sel = new Set(selectedCodes(data, f.name, f.type, f.choices));
            const raw = data[f.name];
            const unknown =
              f.type !== "checkbox" && raw !== undefined && raw !== null && raw !== "" && !f.choices.some((c) => c.code === String(raw));
            const extras = f.type === "checkbox" ? extraCheckboxOptions(data, f.name, f.choices).filter((o) => o.checked) : [];
            const branch = branchOf(f);
            const hiddenWithData = branch?.show === false && fieldHasValue(f, data);
            return (
              <tr
                key={f.name}
                className={cn(
                  sel.size === 0 && !unknown && extras.length === 0 && "opacity-60",
                  hiddenWithData && "bg-amber-500/5",
                )}
              >
                <td className="py-1.5 pr-3">
                  {hiddenWithData && (
                    <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      Hidden by branching logic, but has data
                    </div>
                  )}
                  <div>{f.label}</div>
                  <code className="text-[11px] text-muted-foreground">{f.name}</code>
                  {f.branching && (
                    <span className="ml-1.5">
                      <BranchBadge field={f} branch={branch} />
                    </span>
                  )}
                  {(unknown || extras.length > 0) && (
                    <div className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
                      value: {unknown ? String(raw) : extras.map((o) => o.code).join(", ")}
                    </div>
                  )}
                </td>
                {block.choices.map((c) => {
                  const on =
                    f.type === "checkbox" ? isChecked(data[checkboxKey(f.name, c.code)]) : sel.has(c.code);
                  return (
                    <td key={c.code} className="text-center">
                      <span
                        className={cn(
                          "inline-block size-4 border align-middle",
                          f.type === "checkbox" ? "rounded-[3px]" : "rounded-full",
                          on ? "border-primary bg-primary" : "border-muted-foreground/30",
                        )}
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
