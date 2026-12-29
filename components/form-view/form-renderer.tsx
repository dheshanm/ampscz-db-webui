"use client";

import { AlertTriangle, ChartGantt, ChevronDown, GitBranch, Info, Link2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { VariableNotes } from "@/components/annotations/variable-notes";
import Link from "@/components/nav/app-link";
import { Badge } from "@/components/ui/badge";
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
import { type Block, type FieldDef, fieldHasValue, isHeadingText, layoutBlocks, unownedKeys } from "@/lib/display";
import type { BranchResult } from "@/lib/branching";
import { formatValue } from "@/lib/format";
import { pipeText, type ResolvedRefs } from "@/lib/piping";
import { type Scope, scopeQuery } from "@/lib/routes";
import { scrollToId, visitKey } from "@/lib/scroll-to";
import { cn } from "@/lib/utils";
import { BranchBadge, missingCodesRead } from "./branch-badge";
import { FormContext, type FormContextValue, rowId, SCROLL_MARGIN, useFormContext } from "./form-context";
import { FindBar, type Section, Toggle } from "./form-toolbar";
import { PipedText } from "./piped-text";

type Data = Record<string, unknown>;

/** Forms with fewer fields fit on about a screen: nothing to find. */
const FIND_MIN_FIELDS = 12;

/** Not in the parameters: a new object for every render would change the context. */
const NO_LINKS: Record<string, string> = {};

/** Why a row isn't shown. */
type Hidden = "branching" | "text" | "empty";

const HIDDEN_NOTE: Record<Hidden, string> = {
  branching: "Hidden by branching logic; shown because the link points here",
  text: "Form text is switched off; shown because the link points here",
  empty: "Empty fields are hidden; shown because the link points here",
};

export function FormRenderer({
  form,
  event,
  fields,
  data,
  branching = {},
  refs = {},
  linked = null,
  scope = {},
  timeline = NO_LINKS,
}: {
  form: string;
  event: string;
  fields: FieldDef[];
  data: Data;
  /** Server-evaluated branching logic per field (fields without logic are absent). */
  branching?: Record<string, BranchResult>;
  /** Server-resolved values of the variables that labels and logic refer to. */
  refs?: ResolvedRefs;
  /** Variable that the URL points to. Its row is always shown. */
  linked?: string | null;
  scope?: Scope;
  /** Links of the variables that name a medication to its entry on the timeline. */
  timeline?: Record<string, string>;
}) {
  const [hideEmpty, setHideEmpty] = useState(false);
  const [showText, setShowText] = useState(true);
  const [ignoreBranching, setIgnoreBranching] = useState(false);
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query).trim().toLowerCase();

  const pathname = usePathname();
  const context = useMemo<FormContextValue>(
    () => ({ form, event, refs, linked, timeline, linkTo: (field) => `${pathname}${scopeQuery(scope, field)}` }),
    [form, event, refs, linked, timeline, pathname, scope],
  );

  // Once per visit. Next hides a page instead of unmounting it, and shows it
  // again (running this effect) for a new link to it as well as for "back",
  // which should return to where the reader was.
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!linked) return;
    const visit = `${visitKey()} ${linked}`;
    if (scrolledFor.current === visit) return;
    // An earlier search could filter the row out. Clearing it runs this again.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new visit is only known from the browser history
    if (q) setQuery("");
    else if (scrollToId(rowId(linked))) scrolledFor.current = visit;
  }, [linked, q]);

  // The list shrinks to the matches: start at the first one, not wherever the page was scrolled to.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q && list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView({ block: "start" });
  }, [q]);

  const blocks = useMemo(() => layoutBlocks(fields), [fields]);
  const extraKeys = useMemo(() => unownedKeys(fields, data, form), [fields, data, form]);
  /** What the search looks at: the name and the label as shown. */
  const haystack = useMemo(
    () => new Map(fields.map((f) => [f.name, `${f.name}\n${pipeText(f.label, refs)}`.toLowerCase()])),
    [fields, refs],
  );
  const branchOf = (f: FieldDef): BranchResult | undefined => (ignoreBranching ? undefined : branching[f.name]);

  const hiddenBy = (f: FieldDef): Hidden | null => {
    const has = fieldHasValue(f, data);
    // Hidden by logic; kept (flagged) if it holds data.
    if (branchOf(f)?.show === false && !has) return "branching";
    if (f.type === "descriptive") return showText ? null : "text";
    return hideEmpty && !has ? "empty" : null;
  };
  const matches = (f: FieldDef) => haystack.get(f.name)!.includes(q);
  const visible = (f: FieldDef) => (f.name === linked || hiddenBy(f) === null) && (!q || matches(f));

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
  const nText = fields.filter((f) => f.type === "descriptive" && branchOf(f)?.show !== false).length;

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

  const found = q
    ? {
        shown: fields.filter(visible).length,
        total: fields.filter((f) => hiddenBy(f) === null).length,
        hidden: fields.filter((f) => f.name !== linked && hiddenBy(f) === "branching" && matches(f)).length,
      }
    : null;

  return (
    <FormContext value={context}>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
          <Toggle label="Hide empty fields" checked={hideEmpty} onChange={setHideEmpty} />
          {nText > 0 && (
            <Toggle label={`Form text (${nText.toLocaleString("en-US")})`} checked={showText} onChange={setShowText} />
          )}
          {summary.any && <Toggle label="Ignore branching logic" checked={ignoreBranching} onChange={setIgnoreBranching} />}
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

        {fields.length >= FIND_MIN_FIELDS && (
          <FindBar query={query} onQuery={setQuery} matches={found} sections={sectionsOf(rendered, refs)} />
        )}

        <div ref={list} className={cn("divide-y rounded-lg border", SCROLL_MARGIN)}>
          {rendered.length === 0 && (
            <p className="p-6 text-sm text-muted-foreground">{q ? "No matches in this form." : "No fields to show."}</p>
          )}
          {rendered.map((b) => {
            if (b.kind === "section")
              return (
                <div
                  key={b.key}
                  id={b.key}
                  className={cn("bg-muted/60 px-4 py-2 text-sm font-semibold whitespace-pre-line", SCROLL_MARGIN)}
                >
                  <PipedText text={b.text} />
                </div>
              );
            if (b.kind === "matrix")
              return <MatrixBlock key={b.key} block={b} data={data} branchOf={branchOf} hiddenBy={hiddenBy} />;
            const Row = b.field.type === "descriptive" ? TextRow : FieldRow;
            return (
              <Row
                key={b.key}
                field={b.field}
                data={data}
                branch={branchOf(b.field)}
                hidden={hiddenBy(b.field)}
                searching={q !== ""}
              />
            );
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
                  <dt
                    id={rowId(k)}
                    title={k}
                    className={cn(
                      "truncate text-muted-foreground",
                      SCROLL_MARGIN,
                      k === linked && "font-semibold text-foreground",
                    )}
                  >
                    {k}
                  </dt>
                  <dd className="break-all">{formatValue(data[k])}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </FormContext>
  );
}

/** Section headers on the page; in forms without any (medications), the form text that works as a heading. */
function sectionsOf(rendered: Block[], refs: ResolvedRefs): Section[] {
  const headers = rendered.flatMap((b) => (b.kind === "section" ? [{ id: b.key, text: pipeText(b.text, refs) }] : []));
  if (headers.length > 0) return headers;
  const texts = rendered.flatMap((b) =>
    b.kind === "field" && isHeadingText(b.field) ? [{ id: rowId(b.field.name), text: b.field.label }] : [],
  );
  // A stopped medication has the same heading twice in a row.
  return texts.filter((t, i) => t.text !== texts[i - 1]?.text);
}

/** The variable name, as a link to its row, and the notes on it. */
function FieldName({ name }: { name: string }) {
  const { linkTo, event, form } = useFormContext();
  const [copied, setCopied] = useState(false);
  const href = linkTo(name);
  return (
    <span className="group/name inline-flex min-w-0 items-center gap-1">
      <Link
        href={href}
        prefetch={false}
        scroll={false}
        title="Link to this variable"
        className="rounded-sm font-mono text-[11px] break-all text-muted-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        {name}
      </Link>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(new URL(href, window.location.origin).href);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* no clipboard access: the name is still a link */
          }
        }}
        aria-label={`Copy link to ${name}`}
        title="Copy link"
        className={cn(
          "inline-flex items-center gap-0.5 rounded-sm text-[10px] text-muted-foreground outline-none group-hover/name:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
          !copied && "opacity-0",
        )}
      >
        <Link2 className="size-3" />
        {copied && <span role="status">Copied</span>}
      </button>
      <VariableNotes event={event} form={form} field={name} className="ml-1" />
    </span>
  );
}

function FieldMeta({ field, branch, children }: { field: FieldDef; branch?: BranchResult; children?: ReactNode }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      <FieldName name={field.name} />
      <Badge variant="outline" className="h-4 px-1 text-[10px] font-normal">
        {field.type === "descriptive" ? "Form text" : field.type}
        {field.validation ? `:${field.validation}` : ""}
      </Badge>
      {field.branching && <BranchBadge logic={field.branching} branch={branch} />}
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
      {children}
    </div>
  );
}

const LINKED_ROW = "bg-primary/5 ring-2 ring-primary/60 ring-inset";

interface RowProps {
  field: FieldDef;
  data: Data;
  branch?: BranchResult;
  /** Why the row would be hidden, if the URL didn't point to it. */
  hidden: Hidden | null;
  searching: boolean;
}

function HiddenNote({ hidden }: { hidden: Hidden | null }) {
  return hidden && <div className="mb-1 text-[11px] text-muted-foreground italic">{HIDDEN_NOTE[hidden]}</div>;
}

/** Longer texts (up to 7,000 characters) start out folded. */
const LONG_TEXT = 400;

/**
 * REDCap's "descriptive" fields: headings, instructions and hints. All look
 * alike, because nothing in the dictionary tells a warning from a hint.
 */
function TextRow({ field, branch, hidden, searching }: RowProps) {
  const { refs, linked } = useFormContext();
  const [open, setOpen] = useState(false);
  const long = field.label.length > LONG_TEXT || field.label.split("\n").length > 5;
  // A match, or the linked text, could be in the folded part.
  const forced = searching || field.name === linked;
  const missing = branch?.show ? missingCodesRead(branch, refs) : [];
  return (
    <div id={rowId(field.name)} className={cn("group/row px-4 py-2", SCROLL_MARGIN, field.name === linked && LINKED_ROW)}>
      <HiddenNote hidden={hidden} />
      <div
        className={cn(
          "text-sm whitespace-pre-line",
          isHeadingText(field) ? "font-medium" : "text-muted-foreground",
          long && !open && !forced && "line-clamp-4",
        )}
      >
        {field.label ? <PipedText text={field.label} /> : <span className="italic">(no text)</span>}
      </div>
      {long && !forced && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="mt-0.5 rounded-sm text-xs font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {open ? "Show less" : "Show more"}
        </button>
      )}
      <FieldMeta field={field} branch={branch}>
        {missing.length > 0 && (
          <span className="text-[11px] text-muted-foreground">· condition uses a missing-data code ({missing.join(", ")})</span>
        )}
      </FieldMeta>
    </div>
  );
}

function FieldRow({ field, data, branch, hidden }: RowProps) {
  const { linked, timeline } = useFormContext();
  const has = fieldHasValue(field, data);
  const hiddenWithData = branch?.show === false && has;
  return (
    <div
      id={rowId(field.name)}
      className={cn(
        "group/row grid gap-x-6 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]",
        SCROLL_MARGIN,
        !has && field.name !== linked && "opacity-60",
        // Only the left side: `border-amber-500` would also color the line below.
        hiddenWithData && "border-l-4 border-l-amber-500 bg-amber-500/5",
        field.name === linked && LINKED_ROW,
      )}
    >
      <div className="min-w-0">
        <HiddenNote hidden={hidden} />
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
        <div className="text-sm whitespace-pre-line">
          {field.label ? <PipedText text={field.label} /> : <span className="italic">(no label)</span>}
        </div>
        {field.note && <div className="mt-0.5 text-xs text-muted-foreground italic">{field.note}</div>}
        <FieldMeta field={field} branch={branch}>
          {timeline[field.name] && (
            <Link
              href={timeline[field.name]}
              // Up to 25 in a form.
              prefetch={false}
              className="inline-flex items-center gap-1 rounded-sm text-xs font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChartGantt className="size-3.5" aria-hidden /> Show on timeline
            </Link>
          )}
        </FieldMeta>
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
    const unknownValue =
      !isCheckbox && raw !== undefined && raw !== null && raw !== "" && !field.choices.some((c) => c.code === String(raw));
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
          <summary className="cursor-pointer text-muted-foreground select-none">Show all {field.choices.length} options</summary>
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
  hiddenBy,
}: {
  block: Extract<Block, { kind: "matrix" }>;
  data: Data;
  branchOf: (f: FieldDef) => BranchResult | undefined;
  hiddenBy: (f: FieldDef) => Hidden | null;
}) {
  const { linked } = useFormContext();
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
              f.type !== "checkbox" &&
              raw !== undefined &&
              raw !== null &&
              raw !== "" &&
              !f.choices.some((c) => c.code === String(raw));
            const extras = f.type === "checkbox" ? extraCheckboxOptions(data, f.name, f.choices).filter((o) => o.checked) : [];
            const branch = branchOf(f);
            const hiddenWithData = branch?.show === false && fieldHasValue(f, data);
            return (
              <tr
                key={f.name}
                id={rowId(f.name)}
                className={cn(
                  "group/row",
                  SCROLL_MARGIN,
                  sel.size === 0 && !unknown && extras.length === 0 && f.name !== linked && "opacity-60",
                  hiddenWithData && "bg-amber-500/5",
                  f.name === linked && LINKED_ROW,
                )}
              >
                <td className="py-1.5 pr-3">
                  <HiddenNote hidden={hiddenBy(f)} />
                  {hiddenWithData && (
                    <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      Hidden by branching logic, but has data
                    </div>
                  )}
                  <div>
                    <PipedText text={f.label} />
                  </div>
                  <FieldName name={f.name} />
                  {f.branching && (
                    <span className="ml-1.5">
                      <BranchBadge logic={f.branching} branch={branch} />
                    </span>
                  )}
                  {(unknown || extras.length > 0) && (
                    <div className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
                      value: {unknown ? String(raw) : extras.map((o) => o.code).join(", ")}
                    </div>
                  )}
                </td>
                {block.choices.map((c) => {
                  const on = f.type === "checkbox" ? isChecked(data[checkboxKey(f.name, c.code)]) : sel.has(c.code);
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
