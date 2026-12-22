"use client";

import { ChevronsUpDown } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { type FilterOption, FilterSelect } from "@/components/subject/subject-filters";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

interface FieldHit {
  name: string;
  form: string;
  type: string;
  label: string;
}

/** All Explore state lives in the URL, so every chart is linkable. Filters sit in one row above the chart. */
export function ExploreControls({
  events,
  networks,
  sites,
  supportsTrajectory,
}: {
  events: FilterOption[];
  networks: FilterOption[];
  sites: FilterOption[];
  supportsTrajectory: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();
  const mode = sp.get("mode") === "trajectory" ? "trajectory" : "distribution";

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  const network = sp.get("network") ?? "";
  return (
    <div className="flex flex-wrap items-center gap-2" data-pending={pending || undefined}>
      <FieldPicker value={sp.get("field") ?? ""} onChange={(f) => update({ field: f, event: null })} />
      {sp.get("field") && (
        <>
          <ToggleGroup
            type="single"
            variant="outline"
            value={mode}
            onValueChange={(v) => v && update({ mode: v === "distribution" ? null : v })}
          >
            <ToggleGroupItem value="distribution">Distribution</ToggleGroupItem>
            <ToggleGroupItem value="trajectory" disabled={!supportsTrajectory}>
              Trajectory
            </ToggleGroupItem>
          </ToggleGroup>
          {mode === "distribution" && (
            <FilterSelect
              placeholder="All timepoints"
              value={sp.get("event") ?? ""}
              options={events}
              onChange={(v) => update({ event: v })}
              className="w-48"
            />
          )}
          <FilterSelect
            placeholder="All cohorts"
            value={sp.get("cohort") ?? ""}
            options={[
              { value: "CHR", label: "CHR" },
              { value: "HC", label: "HC" },
            ]}
            onChange={(v) => update({ cohort: v })}
            className="w-32"
          />
          <FilterSelect
            placeholder="All networks"
            value={network}
            options={networks}
            onChange={(v) => update({ network: v, site: null })}
            className="w-36"
          />
          <FilterSelect
            placeholder="All sites"
            value={sp.get("site") ?? ""}
            options={network ? sites.filter((s) => s.network === network) : sites}
            onChange={(v) => update({ site: v })}
            className="w-40"
          />
          {mode === "distribution" ? (
            <FilterSelect
              placeholder="No split"
              value={sp.get("split") ?? ""}
              options={[
                { value: "cohort", label: "Split by cohort" },
                { value: "network", label: "Split by network" },
                { value: "site", label: "Split by site" },
                { value: "event", label: "Split by timepoint" },
              ]}
              onChange={(v) => update({ split: v })}
              className="w-44"
            />
          ) : (
            <FilterSelect
              placeholder="One median"
              value={sp.get("byCohort") ? "1" : ""}
              options={[{ value: "1", label: "Median per cohort" }]}
              onChange={(v) => update({ byCohort: v })}
              className="w-44"
            />
          )}
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Switch
              checked={sp.get("sentinels") === "keep"}
              onCheckedChange={(v) => update({ sentinels: v ? "keep" : null })}
            />
            Include sentinel codes
          </label>
        </>
      )}
      {pending && <span className="text-xs text-muted-foreground">Loading…</span>}
    </div>
  );
}

function FieldPicker({ value, onChange }: { value: string; onChange: (field: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<FieldHit[]>([]);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (res.ok) setHits((await res.json()).fields);
      } catch {
        /* aborted */
      }
    }, 120);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const shown = q.trim().length < 2 ? [] : hits;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-72 justify-between font-mono text-sm">
          <span className="truncate">{value || "Choose a variable…"}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[28rem] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Variable name or label…" value={q} onValueChange={setQ} />
          <CommandList>
            <CommandEmpty>{q.length < 2 ? "Type at least 2 characters" : "No variables"}</CommandEmpty>
            {shown.length > 0 && (
              <CommandGroup>
                {shown.map((f) => (
                  <CommandItem
                    key={f.name}
                    value={f.name}
                    onSelect={() => {
                      setOpen(false);
                      onChange(f.name);
                    }}
                  >
                    <div className="grid min-w-0">
                      <span className="font-mono text-sm">{f.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {f.form} · {f.type} {f.label && `· ${f.label}`}
                      </span>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
