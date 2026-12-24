import { type EquivalenceSource, getSource } from "@/lib/medication-equivalents";
import { cn } from "@/lib/utils";

const linksOf = (s: EquivalenceSource) => {
  const out: { label: string; href: string }[] = [];
  if (s.doi) out.push({ label: `doi:${s.doi}`, href: `https://doi.org/${s.doi}` });
  if (s.pmid) out.push({ label: `PMID ${s.pmid}`, href: `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/` });
  if (s.url) out.push({ label: new URL(s.url).hostname.replace(/^www\./, ""), href: s.url });
  return out;
};

/**
 * One source, in full: what it says, how it was derived, and what its own authors warn about.
 * The caveat is shown rather than hidden behind a link — for most of these tables it is the thing a
 * reviewer most needs to see, and several of them disclaim the use this project puts them to.
 */
export function Citation({ id, className }: { id: string; className?: string }) {
  const source = getSource(id);
  if (!source) return <span className="text-xs text-destructive">unknown source id: {id}</span>;
  return (
    <div className={cn("space-y-1 text-xs", className)}>
      <p className="text-foreground/90">{source.citation}</p>
      <p className="text-muted-foreground">
        <span className="font-medium text-foreground/70">Method: </span>
        {source.method}
      </p>
      {source.caveat && (
        <p className="text-amber-700 dark:text-amber-400">
          <span className="font-medium">Caveat: </span>
          {source.caveat}
        </p>
      )}
      {linksOf(source).length > 0 && (
        <p className="flex flex-wrap gap-x-3">
          {linksOf(source).map((l) => (
            <a
              key={l.href}
              href={l.href}
              target="_blank"
              rel="noreferrer"
              className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
        </p>
      )}
    </div>
  );
}

/**
 * The short name of a source, for a column header or an inline mention.
 *
 * Spelled out in sources.json rather than derived from the citation: four of these tables draw on
 * different Leucht papers, and an author-and-year rule renders them indistinguishably (and gives
 * the Maudsley Guidelines as "Taylor"). The full citation is the hover title.
 */
export function SourceName({ id }: { id: string }) {
  const source = getSource(id);
  if (!source) return <span className="text-destructive">{id}</span>;
  return <span title={source.citation}>{source.short}</span>;
}
