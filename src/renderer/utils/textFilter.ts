/** Lower case, accents dropped: `Préprod` is found by `prep`. */
function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Whether `texts` hold every word of `query`, in any order, whatever the case and the accents. */
export function matchesTextFilter(
  texts: ReadonlyArray<string>,
  query: string
): boolean {
  const haystack = folded(texts.join(' '));

  // the empty words around the spaces are found in any text
  return folded(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}
