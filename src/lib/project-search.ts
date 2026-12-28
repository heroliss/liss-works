/** One normalizer for the archive's free text and technical labels, including IME full-width input. */
export function searchKey(value: string): string {
  return value.normalize('NFKC').toLowerCase().trim();
}

export function searchTerms(query: string): string[] {
  return [...new Set(searchKey(query).split(/[\s,、]+/).filter(Boolean))];
}

export interface SearchItem {
  text: string;
  tags: string[];
  group: string;
  featured: boolean;
}

export function matchesProject(item: SearchItem, terms: string[], group: string, tag: string): boolean {
  if (group !== 'all' && (group === 'featured' ? !item.featured : item.group !== group)) return false;
  if (tag && !item.tags.includes(tag)) return false;
  return terms.every(term => item.text.includes(term));
}

/** Preserve unrelated parameters and section links when a visitor adjusts the filters. */
export function archiveLocation(href: string, group: string, tag: string, query: string): string {
  const url = new URL(href);
  for (const [key, value] of [['group', group === 'all' ? '' : group], ['tag', tag], ['q', query.trim()]]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  return url.pathname + url.search + url.hash;
}
