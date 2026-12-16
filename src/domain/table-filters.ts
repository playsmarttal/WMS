export type ActiveColumnFilter = {
  query: string;
  text: string;
  exact?: boolean;
};

/** Substring match. An empty query matches every value. */
export function textIncludes(haystack: string, query: string) {
  const needle = query.trim().toLocaleLowerCase("he");
  if (!needle) return true;
  return haystack.toLocaleLowerCase("he").includes(needle);
}

/** Search and every added column filter must match. */
export function matchesTableFilters(
  searchText: string,
  search: string,
  filters: ActiveColumnFilter[],
) {
  if (!textIncludes(searchText, search)) return false;
  return filters.every((filter) => {
    const query = filter.query.trim();
    if (!query) return true;
    if (filter.exact) return filter.text === query;
    return textIncludes(filter.text, query);
  });
}
