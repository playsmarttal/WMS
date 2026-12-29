export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;

export function parsePageSize(value: string | null | undefined): number {
  const size = Number(value);
  return PAGE_SIZES.some((option) => option === size) ? size : DEFAULT_PAGE_SIZE;
}

/** Keeps the page inside the list, also after the list became shorter. */
export function pageWindow(total: number, page: number, size: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  const wanted = Number.isFinite(page) ? Math.trunc(page) : 1;
  const current = Math.min(Math.max(1, wanted), pages);
  const start = (current - 1) * size;
  return { page: current, pages, start, end: Math.min(start + size, total) };
}

/** Page buttons: the first, the last and those around the current page. null is a gap. */
export function pageNumbers(page: number, pages: number): Array<number | null> {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((item) => item >= 1 && item <= pages)
    .sort((a, b) => a - b);
  return shown.flatMap((item, index) => {
    const step = index > 0 ? item - shown[index - 1] : 1;
    if (step === 1) return [item];
    return step === 2 ? [item - 1, item] : [null, item];
  });
}
