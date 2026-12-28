"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "__all";

export interface FilterOption {
  value: string;
  label: string;
  /** For sites: the network they belong to. */
  network?: string;
}

/** URL-backed filters: the same `site/network/cohort/mark` params scope prev/next on subject pages. */
export function SubjectFilters({
  networks,
  sites,
}: {
  networks: FilterOption[];
  sites: FilterOption[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(sp.get("q") ?? "");

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "network") next.delete("site");
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  useEffect(() => {
    if ((sp.get("q") ?? "") === q) return;
    const t = setTimeout(() => set("q", q.trim() || null), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const network = sp.get("network") ?? "";
  const visibleSites = network ? sites.filter((s) => s.network === network) : sites;

  return (
    <div className="flex flex-wrap items-center gap-2" data-pending={pending || undefined}>
      <div className="relative">
        <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Subject ID…" className="w-48 pl-8" />
      </div>
      <FilterSelect
        placeholder="All networks"
        value={network}
        options={networks}
        onChange={(v) => set("network", v)}
      />
      <FilterSelect
        placeholder="All sites"
        value={sp.get("site") ?? ""}
        options={visibleSites}
        onChange={(v) => set("site", v)}
      />
      <FilterSelect
        placeholder="All cohorts"
        value={sp.get("cohort") ?? ""}
        options={[
          { value: "CHR", label: "CHR" },
          { value: "HC", label: "HC" },
        ]}
        onChange={(v) => set("cohort", v)}
      />
      <FilterSelect
        placeholder="Marked or not"
        value={sp.get("mark") ?? ""}
        options={[
          { value: "flagged", label: "Flagged for review" },
          { value: "featured", label: "Featured" },
        ]}
        onChange={(v) => set("mark", v)}
      />
      {pending && <span className="text-xs text-muted-foreground">Updating…</span>}
    </div>
  );
}

export function FilterSelect({
  placeholder,
  value,
  options,
  onChange,
  className,
}: {
  placeholder: string;
  value: string;
  options: FilterOption[];
  onChange: (v: string | null) => void;
  className?: string;
}) {
  return (
    <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className={className ?? "w-44"}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
