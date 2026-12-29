import { addDays, seasonDays, type DailySale, type SeasonId } from "@/domain/forecast";

/**
 * Made-up sales for demonstrating the forecast before real history exists.
 * They are generated in memory and never written to the database.
 */
export const SAMPLE_WEEKS = 104;

const SEASON_LIFT: Record<SeasonId, number> = {
  hanukkah: 1.1,
  purim: 0.6,
  passover: 0.35,
  school: 0.25,
  rosh_hashana: 0.3,
};
/** Sunday to Saturday. */
const WEEKDAY = [1.15, 1, 1, 1.05, 1.3, 1.1, 0.4];

/** Small seeded generator, so the same product always gets the same sales. */
export function random(seed: string) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function poisson(rate: number, next: () => number) {
  const limit = Math.exp(-rate);
  let count = 0;
  let product = next();
  while (product > limit) {
    count += 1;
    product *= next();
  }
  return count;
}

export function sampleSales(products: Array<{ productId: string; sku: string }>, today: string): DailySale[] {
  const days = SAMPLE_WEEKS * 7;
  const start = addDays(today, -days);
  const seasons = seasonDays(start, days);
  const firstWeekday = new Date(`${start}T00:00:00Z`).getUTCDay();
  const sales: DailySale[] = [];

  for (const { productId, sku } of products) {
    const next = random(sku);
    // Many slow products and a few fast ones: about 0.5 to 14 units a week.
    const perWeek = 0.5 + 13.5 * next() ** 2.4;
    const yearlyChange = 0.7 + next() * 0.8;
    const seasonal = 0.4 + next() * 1.2;
    // One in eight products joined the catalogue during the period.
    const launch = next() < 0.125 ? Math.floor(days * (0.3 + next() * 0.45)) : 0;
    const promotion = Math.floor(next() * days);
    for (let day = 0; day < days; day += 1) {
      const season = seasons[day];
      const chance = next();
      if (day < launch) continue;
      const rate =
        (perWeek / 7) *
        yearlyChange ** (day / 365) *
        WEEKDAY[(firstWeekday + day) % 7] *
        (1 + (season ? SEASON_LIFT[season] * seasonal : 0)) *
        (day >= promotion && day < promotion + 7 ? 2.2 : 1) *
        (0.7 + chance * 0.6);
      const quantity = poisson(rate, next);
      if (quantity) sales.push({ productId, day: addDays(start, day), quantity });
    }
  }
  return sales;
}
