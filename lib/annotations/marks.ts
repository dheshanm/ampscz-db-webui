/** Open flags, featured subjects and numbers of comments, by subject ID. Times are ISO strings. */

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
  comments: Record<string, number>;
}
