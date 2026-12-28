/** Open flags and featured subjects, by subject ID. Times are ISO strings. */

export interface FlagMark {
  by: string;
  at: string;
}

export interface FeaturedMark {
  caption: string;
  path: string;
  by: string;
  at: string;
}

export interface Marks {
  flags: Record<string, FlagMark>;
  featured: Record<string, FeaturedMark>;
}
