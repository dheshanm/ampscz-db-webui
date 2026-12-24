"use client";

import { ListTree, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { scrollToId } from "@/lib/scroll-to";

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <Switch checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  );
}

export interface Section {
  /** Element to scroll to. */
  id: string;
  text: string;
}

/** Find and jump, for long forms (up to 2,700 fields). Stays in view below the app header. */
export function FindBar({
  query,
  onQuery,
  matches,
  sections,
}: {
  query: string;
  onQuery: (q: string) => void;
  /** Null without a query. */
  matches: { shown: number; total: number; hidden: number } | null;
  sections: Section[];
}) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="sticky top-12 z-10 -my-1 flex items-center gap-2 bg-background py-2">
      <div className="relative min-w-0 flex-1 sm:max-w-80">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={input}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            onQuery("");
            e.currentTarget.blur();
          }}
          placeholder="Find in this form ( / )"
          aria-label="Find a variable or label in this form"
          className="h-8 w-full rounded-md border bg-background px-8 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              onQuery("");
              input.current?.focus();
            }}
            aria-label="Clear"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {sections.length > 1 && <SectionMenu sections={sections} />}
      <span role="status" className="text-xs text-muted-foreground max-sm:sr-only">
        {matches && (
          <>
            {matches.shown} of {matches.total}
            {matches.hidden > 0 && ` · ${matches.hidden} more hidden by branching`}
          </>
        )}
      </span>
    </div>
  );
}

function SectionMenu({ sections }: { sections: Section[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8">
          <ListTree /> <span className="max-sm:sr-only">Jump to section</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(28rem,calc(100vw-1rem))] p-0" align="start">
        <Command>
          <CommandInput placeholder="Section…" />
          <CommandList>
            <CommandEmpty>No sections</CommandEmpty>
            <CommandGroup>
              {sections.map((s) => (
                <CommandItem
                  key={s.id}
                  // Headings repeat, and the value must be unique.
                  value={`${s.text} ${s.id}`}
                  onSelect={() => {
                    setOpen(false);
                    scrollToId(s.id);
                  }}
                >
                  <span className="line-clamp-2">{s.text}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
