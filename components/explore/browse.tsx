"use client";

import { ArrowRight, Search } from "lucide-react";
import { useState } from "react";
import Link from "@/components/nav/app-link";
import { Input } from "@/components/ui/input";
import { EXAMPLES } from "@/lib/explore-examples";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

export interface BrowseForm {
  form: string;
  label: string;
  records: number;
}

export const KINDS = ["Dates", "Choices", "Numbers", "Text and other"] as const;

export interface BrowseVariable {
  name: string;
  label: string;
  kind: (typeof KINDS)[number];
  records: number;
}

const matches = (q: string, ...texts: string[]) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const text = texts.join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
};

/** Start page: pick a form, then one of its variables, or a ready-made question. */
export function Browse({
  forms,
  selected,
  variables,
}: {
  forms: BrowseForm[];
  selected?: string;
  variables: BrowseVariable[];
}) {
  const [q, setQ] = useState("");
  const shown = forms.filter((f) => matches(q, f.form, f.label));
  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <section className="space-y-2">
        <h2 className="text-sm font-medium">Forms</h2>
        <FilterBox value={q} onChange={setQ} placeholder="Filter forms…" />
        <ul className="max-h-[36rem] overflow-y-auto rounded-lg border p-1 text-sm">
          {shown.map((f) => (
            <li key={f.form}>
              <Link
                href={routes.explore({ form: f.form })}
                scroll={false}
                aria-current={f.form === selected || undefined}
                className={cn(
                  "flex items-baseline justify-between gap-3 rounded-md px-2 py-1 hover:bg-muted",
                  f.form === selected && "bg-muted font-medium",
                )}
              >
                <span>{f.label}</span>
                <span className="text-xs font-normal text-muted-foreground tabular-nums">{f.records.toLocaleString()}</span>
              </Link>
            </li>
          ))}
          {shown.length === 0 && <li className="px-2 py-1 text-muted-foreground">No forms match.</li>}
        </ul>
        <p className="text-xs text-muted-foreground">Numbers are records.</p>
      </section>
      {selected ? (
        <Variables key={selected} label={forms.find((f) => f.form === selected)?.label ?? selected} variables={variables} />
      ) : (
        <Examples />
      )}
    </div>
  );
}

function Examples() {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">Start with a question</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {EXAMPLES.map((e) => (
          <Link key={e.href} href={e.href} className="group/example rounded-lg border p-4 hover:bg-muted/50">
            <span className="flex items-center justify-between gap-2 text-sm font-medium">
              {e.title}
              <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover/example:translate-x-0.5" />
            </span>
            <span className="text-sm text-muted-foreground">{e.detail}</span>
          </Link>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Or pick a form to see its variables, or search for one above.</p>
    </section>
  );
}

function Variables({ label, variables }: { label: string; variables: BrowseVariable[] }) {
  const [q, setQ] = useState("");
  const shown = variables.filter((v) => matches(q, v.name, v.label));
  return (
    <section className="min-w-0 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">{label}</h2>
        <Link href={routes.explore({})} scroll={false} className="text-xs text-muted-foreground hover:underline">
          Example questions
        </Link>
      </div>
      <FilterBox value={q} onChange={setQ} placeholder="Filter variables by name or label…" />
      {KINDS.map((kind) => {
        const list = shown.filter((v) => v.kind === kind);
        if (list.length === 0) return null;
        return (
          <div key={kind}>
            <h3 className="mt-3 mb-1 text-xs font-medium text-muted-foreground">
              {kind} ({list.length})
            </h3>
            <ul className="divide-y rounded-lg border">
              {list.map((v) => (
                <li key={v.name}>
                  <Link
                    href={routes.explore({ field: v.name })}
                    prefetch={false}
                    className={cn(
                      "flex items-baseline justify-between gap-3 px-3 py-1.5 text-sm hover:bg-muted/50",
                      v.records === 0 && "opacity-50",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="line-clamp-1">{v.label || v.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">{v.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {v.records ? v.records.toLocaleString() : "no data"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {shown.length === 0 && <p className="text-sm text-muted-foreground">No variables match.</p>}
    </section>
  );
}

function FilterBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative">
      <Search className="absolute top-2 left-2.5 size-4 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="pl-8"
      />
    </div>
  );
}
