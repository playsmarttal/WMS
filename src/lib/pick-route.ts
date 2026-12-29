export type RouteLine = {
  id: string;
  expectedQty: number;
  pickedQty: number;
  status: string;
  location: string;
};

export function isOpenLine(line: RouteLine): boolean {
  return line.status !== "short" && line.pickedQty < line.expectedQty;
}

/**
 * The line to show after a scan: stay on the item until it is finished, then
 * another open item on the same shelf, then the next open item on the route.
 */
export function nextLineAfter<T extends RouteLine>(lines: T[], touchedId?: string | null): T | null {
  const touched = lines.find((line) => line.id === touchedId);
  if (touched && isOpenLine(touched)) return touched;
  const open = lines.filter(isOpenLine);
  return open.find((line) => line.location === touched?.location) ?? open[0] ?? null;
}
