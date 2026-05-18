const STOPWORDS = new Set(
  (
    "a an the and or but if then else of to in on at by for with from as is are was were " +
    "be been being it its this that these those i you he she we they not no do does did " +
    "has have had will would can could should may might into about over under than too"
  ).split(" "),
);

/** Lowercase, split on non-alphanumeric, drop stopwords and very short/long tokens. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && t.length <= 40 && !STOPWORDS.has(t));
}
