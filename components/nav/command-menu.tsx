"use client";

import { ChartColumn, ClipboardList, Search, TextCursorInput, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { eventLabel } from "@/lib/events";
import { pickScope, recordPathMatch, routes, subjectFormPathMatch } from "@/lib/routes";
import { NavProgress } from "./nav-progress";

interface Results {
  subjects: { id: string; site: string; cohort: string | null }[];
  forms: { form: string; nSubjects: number }[];
  fields: { name: string; form: string; type: string; label: string }[];
}

const EMPTY: Results = { subjects: [], forms: [], fields: [] };

export function CommandMenu() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results>(EMPTY);
  const [loading, setLoading] = useState(false);
  /** The record on the page behind the menu, if it is a form page. */
  const [record, setRecord] = useState<{ id: string; event: string } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (query.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        // The session has ended: reloading leads to the sign-in page and back here.
        if (res.status === 401) window.location.reload();
        if (res.ok) {
          setResults(await res.json());
          setRecord(recordPathMatch(window.location.pathname));
        }
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 120);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  // Short queries show nothing (derived, not stored, to avoid setState in an effect).
  const shown = query.trim().length < 2 ? EMPTY : results;

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    startTransition(() => router.push(href));
  };

  /** Jumping to another subject keeps the current event/form if you're on a form page. */
  const subjectHref = (id: string) => {
    const m = subjectFormPathMatch(window.location.pathname);
    return m ? `/subjects/${id}/${m.rest}${window.location.search}` : `/subjects/${id}`;
  };

  return (
    <>
      <NavProgress pending={pending} />
      <Button
        variant="outline"
        size="sm"
        className="w-7 shrink-0 gap-2 overflow-hidden px-0 text-muted-foreground @min-[30rem]/header:w-44 @min-[30rem]/header:justify-start @min-[30rem]/header:px-2.5 @min-[68rem]/header:w-72"
        onClick={() => setOpen(true)}
        aria-label="Jump to subject, form or variable"
      >
        <Search className="size-4" />
        <span className="hidden min-w-0 truncate @min-[30rem]/header:inline">Jump to subject, form, variable…</span>
        <Kbd className="ml-auto hidden @min-[30rem]/header:inline-flex">⌘K</Kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Jump to" description="Search subjects, forms and variables">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Subject ID, form name, variable or label…" value={query} onValueChange={setQuery} />
          <CommandList className="max-h-[60vh]">
            <CommandEmpty>{loading ? "Searching…" : query.length < 2 ? "Type at least 2 characters" : "No matches"}</CommandEmpty>
            {shown.subjects.length > 0 && (
              <CommandGroup heading="Subjects">
                {shown.subjects.map((s) => (
                  <CommandItem key={s.id} value={`subject:${s.id}`} onSelect={() => go(subjectHref(s.id))}>
                    <User />
                    <span className="font-mono">{s.id}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {s.site} · {s.cohort ?? "?"}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {shown.forms.length > 0 && (
              <CommandGroup heading="Forms">
                {shown.forms.map((f) => (
                  <CommandItem key={f.form} value={`form:${f.form}`} onSelect={() => go(`/forms/${f.form}`)}>
                    <ClipboardList />
                    <span className="font-mono text-sm">{f.form}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{f.nSubjects} subjects</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {shown.fields.length > 0 && record && (
              <CommandGroup heading={`Variables → ${record.id}, ${eventLabel(record.event)}`}>
                {shown.fields.map((f) => (
                  <CommandItem
                    key={f.name}
                    value={`record:${f.name}`}
                    onSelect={() => {
                      const scope = pickScope(Object.fromEntries(new URLSearchParams(window.location.search)));
                      go(routes.form(record.id, record.event, f.form, scope, f.name));
                    }}
                  >
                    <TextCursorInput />
                    <VariableHit field={f} />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {shown.fields.length > 0 && (
              <CommandGroup heading="Variables → Explore">
                {shown.fields.map((f) => (
                  <CommandItem
                    key={f.name}
                    value={`field:${f.name}`}
                    onSelect={() => go(`/explore?field=${encodeURIComponent(f.name)}`)}
                  >
                    <ChartColumn />
                    <VariableHit field={f} />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

function VariableHit({ field: f }: { field: Results["fields"][number] }) {
  return (
    <div className="grid min-w-0">
      <span className="font-mono text-sm">{f.name}</span>
      <span className="truncate text-xs text-muted-foreground">
        {f.form} · {f.type} {f.label && `· ${f.label}`}
      </span>
    </div>
  );
}
