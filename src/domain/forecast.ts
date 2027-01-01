/**
 * Stock forecast from past sales. Pure functions, no database.
 *
 * Days are "YYYY-MM-DD" in warehouse time. Weeks are 7-day blocks ending on the
 * day before `today`, so a partial day never looks like a drop in sales.
 */

export const HISTORY_WEEKS = 104;
export const HORIZON_WEEKS = 40;
/** Below this there is too little history to forecast from. */
export const MIN_HISTORY_WEEKS = 8;
export const BACKTEST_WEEKS = 8;
/** Holiday effects are learned only from at least half a year of sales. */
const MIN_SEASON_WEEKS = 26;
/** Orders due within this many days are shown as "soon", with a quantity. */
export const SOON_DAYS = 14;
/** About 90% of weeks fall under the expected demand plus this many deviations. */
const SAFETY_Z = 1.28;
const DAY_MS = 86_400_000;
/** Adding up daily fractions drifts slightly; this keeps whole numbers whole. */
const ROUNDING = 1e-6;

export type SeasonId = "purim" | "passover" | "school" | "rosh_hashana" | "hanukkah";
export type OrderState = "now" | "soon" | "ok" | "no_sales";

export type ForecastProduct = {
  productId: string;
  sku: string;
  description: string;
  /** Free units on the shelf, after reservations and orders waiting for stock. */
  available: number;
  /** Ordered from suppliers and not received yet. */
  incoming: number;
  /** Days from order to delivery for this product. Without it the chosen number applies. */
  leadDays?: number;
};

export type DailySale = { productId: string; day: string; quantity: number };

export type ForecastOptions = { today: string; leadDays: number; coverDays: number };

export type ForecastRow = ForecastProduct & {
  state: OrderState;
  /** Expected units in the next 28 days. */
  next28: number;
  /** First day the shelf stock is used up, or null when beyond the horizon. */
  stockoutDay: string | null;
  /** Last day to order and still have stock on arrival, or null when beyond the horizon. */
  orderByDay: string | null;
  suggestedQty: number;
  /** The parts of the suggested quantity, in units. */
  reason: { demand: number; safety: number; position: number };
  history: number[];
  expected: number[];
  spread: number;
};

export type ForecastResult = {
  today: string;
  /** Start day of each week in `history` and `expected`. */
  historyWeeks: string[];
  forecastWeeks: string[];
  rows: ForecastRow[];
  accuracy: { errorPct: number; averageErrorPct: number; weeks: number } | null;
  seasons: Array<{ id: SeasonId; liftPct: number; startsOn: string }>;
};

export function addDays(day: string, count: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

const hebrewParts = new Intl.DateTimeFormat("en-u-ca-hebrew", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
});

/** Hebrew holidays move each year, so they are read from the calendar, not fixed dates. */
export function holidayOn(day: string): SeasonId | null {
  if (day.endsWith("-09-01")) return "school";
  const parts = hebrewParts.formatToParts(new Date(`${day}T00:00:00Z`));
  const date = Number(parts.find((part) => part.type === "day")?.value);
  const month = parts.find((part) => part.type === "month")?.value;
  if (date === 25 && month === "Kislev") return "hanukkah";
  if (date === 14 && (month === "Adar" || month === "Adar II")) return "purim";
  if (date === 15 && month === "Nisan") return "passover";
  if (date === 1 && month === "Tishri") return "rosh_hashana";
  return null;
}

/** Shopping happens before a holiday: this is how many days before it starts. */
const SEASON_DAYS = 21;

/** The season each day belongs to: the nearest holiday in the next three weeks. */
export function seasonDays(from: string, count: number): Array<SeasonId | null> {
  const holidays = Array.from({ length: count + SEASON_DAYS + 1 }, (_, i) => holidayOn(addDays(from, i)));
  return Array.from({ length: count }, (_, i) => {
    for (let ahead = 0; ahead <= SEASON_DAYS; ahead += 1) {
      const holiday = holidays[i + ahead];
      if (holiday) return holiday;
    }
    return null;
  });
}

export type SeasonShare = Partial<Record<SeasonId, number>>;

function weekShares(from: string, weeks: number): SeasonShare[] {
  const days = seasonDays(from, weeks * 7);
  return Array.from({ length: weeks }, (_, week) => {
    const share: SeasonShare = {};
    for (const season of days.slice(week * 7, week * 7 + 7)) {
      if (season) share[season] = (share[season] ?? 0) + 1 / 7;
    }
    return share;
  });
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const mean = (values: number[]) => (values.length ? sum(values) / values.length : 0);

/** How much each season lifts sales, learned from all products together. */
function learnLifts(totals: number[], shares: SeasonShare[]) {
  // In a short history, ordinary growth looks the same as a holiday rise.
  if (totals.length < MIN_SEASON_WEEKS) return {};
  const ordinary = shares.map((share) => Object.keys(share).length === 0);
  const top = new Map<SeasonId, number>();
  const bottom = new Map<SeasonId, number>();
  shares.forEach((share, week) => {
    const near = totals.filter((_, i) => ordinary[i] && Math.abs(i - week) <= 8);
    const usual = mean(near);
    if (near.length < 3 || usual <= 0) return;
    for (const [id, part] of Object.entries(share) as Array<[SeasonId, number]>) {
      top.set(id, (top.get(id) ?? 0) + part * (totals[week] / usual - 1));
      bottom.set(id, (bottom.get(id) ?? 0) + part * part);
    }
  });
  const lifts: SeasonShare = {};
  for (const [id, weight] of bottom) {
    // Less than about two weeks of evidence is not enough to act on.
    if (weight < 1.5) continue;
    // A quieter run-up says more about the trend than about the holiday.
    lifts[id] = Math.min(3, Math.max(0, (top.get(id) ?? 0) / weight));
  }
  return lifts;
}

function seasonFactor(share: SeasonShare, lifts: SeasonShare) {
  let factor = 1;
  for (const [id, part] of Object.entries(share) as Array<[SeasonId, number]>) {
    factor += part * (lifts[id] ?? 0);
  }
  return factor;
}

type Fit = { level: number; step: number; spread: number };

/** Level (recent weeks count more), a cautious trend, and the usual weekly spread. */
function fitProduct(series: number[]): Fit {
  let weight = 1;
  let weights = 0;
  let level = 0;
  for (let i = series.length - 1; i >= 0; i -= 1) {
    level += series[i] * weight;
    weights += weight;
    weight *= 0.88;
  }
  level = weights ? level / weights : 0;

  let step = 0;
  if (series.length >= 16) {
    const recent = mean(series.slice(-8));
    const before = mean(series.slice(-16, -8));
    const noise = Math.sqrt((recent + before) / 8);
    // Small swings are noise. Only a clear change counts, and only half of it.
    if (Math.abs(recent - before) > 1.5 * noise) step = ((recent - before) / 8) * 0.5;
  }

  const recentWeeks = series.slice(-26);
  const centre = mean(recentWeeks);
  const deviation = Math.sqrt(mean(recentWeeks.map((value) => (value - centre) ** 2)));
  return { level, step, spread: Math.max(deviation, Math.sqrt(Math.max(level, 0))) };
}

function project(fit: Fit, factors: number[]) {
  let damp = 1;
  let drift = 0;
  return factors.map((factor) => {
    damp *= 0.8;
    drift += fit.step * damp;
    return Math.max(0, fit.level + drift) * factor;
  });
}

function weeklySeries(sales: DailySale[], start: string, weeks: number) {
  const series = new Map<string, number[]>();
  const firstWeek = new Map<string, number>();
  for (const sale of sales) {
    const offset = daysBetween(start, sale.day);
    if (offset < 0 || offset >= weeks * 7) continue;
    const week = Math.floor(offset / 7);
    const row = series.get(sale.productId) ?? new Array<number>(weeks).fill(0);
    row[week] += sale.quantity;
    series.set(sale.productId, row);
    firstWeek.set(sale.productId, Math.min(firstWeek.get(sale.productId) ?? weeks, week));
  }
  return { series, firstWeek };
}

type Model = { lifts: SeasonShare; fits: Map<string, Fit> };

function buildModel(
  series: Map<string, number[]>,
  firstWeek: Map<string, number>,
  shares: SeasonShare[],
  weeks: number,
): Model {
  const totals = Array.from({ length: weeks }, (_, week) => sum([...series.values()].map((row) => row[week])));
  const lifts = learnLifts(totals, shares.slice(0, weeks));
  const fits = new Map<string, Fit>();
  for (const [productId, row] of series) {
    const from = firstWeek.get(productId) ?? 0;
    if (from >= weeks) continue;
    // Weeks before a product's first sale are not zero demand; it was not on sale yet.
    const usual = row.slice(from, weeks).map((value, i) => value / seasonFactor(shares[from + i], lifts));
    fits.set(productId, fitProduct(usual));
  }
  return { lifts, fits };
}

/** Forecasts the last weeks from the weeks before them, and compares with what was sold. */
function backtest(
  series: Map<string, number[]>,
  firstWeek: Map<string, number>,
  shares: SeasonShare[],
  weeks: number,
): ForecastResult["accuracy"] {
  const cut = weeks - BACKTEST_WEEKS;
  if (cut < MIN_HISTORY_WEEKS) return null;
  const model = buildModel(series, firstWeek, shares, cut);
  const factors = shares.slice(cut, weeks).map((share) => seasonFactor(share, model.lifts));
  let actualTotal = 0;
  let missed = 0;
  let averageMissed = 0;
  for (const [productId, row] of series) {
    const fit = model.fits.get(productId);
    if (!fit) continue;
    const actual = sum(row.slice(cut, weeks));
    actualTotal += actual;
    missed += Math.abs(actual - sum(project(fit, factors)));
    averageMissed += Math.abs(actual - sum(row.slice(cut - BACKTEST_WEEKS, cut)));
  }
  if (!actualTotal) return null;
  return {
    errorPct: Math.round((missed / actualTotal) * 100),
    averageErrorPct: Math.round((averageMissed / actualTotal) * 100),
    weeks: BACKTEST_WEEKS,
  };
}

/** Season lifts learned from the whole catalogue, for explaining past changes. */
export function learnSeasons(sales: DailySale[], today: string): SeasonShare {
  const firstDay = sales.reduce<string | null>(
    (first, sale) => (first === null || sale.day < first ? sale.day : first),
    null,
  );
  const weeks = weeksOfHistory(firstDay, today);
  if (weeks < MIN_HISTORY_WEEKS) return {};
  const start = addDays(today, -weeks * 7);
  const { series } = weeklySeries(sales, start, weeks);
  const totals = Array.from({ length: weeks }, (_, week) => sum([...series.values()].map((row) => row[week])));
  return learnLifts(totals, weekShares(start, weeks));
}

/** Expected units sold from today until the end of `days`. */
function cumulative(expected: number[]) {
  const totals = [0];
  for (const week of expected) {
    for (let day = 0; day < 7; day += 1) totals.push(totals[totals.length - 1] + week / 7);
  }
  return (days: number) => totals[Math.min(Math.max(days, 0), totals.length - 1)];
}

function planOrder(
  product: ForecastProduct,
  expected: number[],
  spread: number,
  { today, leadDays: usualLead, coverDays }: ForecastOptions,
) {
  const leadDays = product.leadDays ?? usualLead;
  const until = cumulative(expected);
  const lastDay = expected.length * 7 - leadDays - coverDays;
  const position = product.available + product.incoming;
  const safetyFor = (days: number) => SAFETY_Z * spread * Math.sqrt(days / 7);

  let stockout: number | null = null;
  for (let day = 0; day <= expected.length * 7; day += 1) {
    if (until(day) + ROUNDING >= product.available) {
      stockout = day;
      break;
    }
  }
  let orderIn: number | null = null;
  for (let day = 0; day <= lastDay; day += 1) {
    if (position < until(day + leadDays) + safetyFor(leadDays)) {
      orderIn = day;
      break;
    }
  }
  const due = orderIn !== null && orderIn <= SOON_DAYS;
  const demand = due ? Math.ceil(until(orderIn! + leadDays + coverDays) - ROUNDING) : 0;
  const safety = due ? Math.ceil(safetyFor(leadDays + coverDays) - ROUNDING) : 0;
  return {
    state: (orderIn === 0 ? "now" : due ? "soon" : "ok") as OrderState,
    next28: Math.round(until(28)),
    stockoutDay: stockout === null ? null : addDays(today, stockout),
    orderByDay: orderIn === null ? null : addDays(today, orderIn),
    suggestedQty: due ? Math.max(0, demand + safety - position) : 0,
    reason: { demand, safety, position },
  };
}

const STATE_ORDER: Record<OrderState, number> = { now: 0, soon: 1, ok: 2, no_sales: 3 };

/** How many whole weeks of sales there are, up to the limit used by the forecast. */
export function weeksOfHistory(firstDay: string | null, today: string) {
  if (!firstDay) return 0;
  return Math.min(HISTORY_WEEKS, Math.max(0, Math.floor(daysBetween(firstDay, today) / 7)));
}

export function buildForecast(
  products: ForecastProduct[],
  sales: DailySale[],
  options: ForecastOptions,
): ForecastResult {
  const { today } = options;
  const firstDay = sales.reduce<string | null>(
    (first, sale) => (first === null || sale.day < first ? sale.day : first),
    null,
  );
  const weeks = weeksOfHistory(firstDay, today);
  const start = addDays(today, -weeks * 7);
  const shares = weekShares(start, weeks + HORIZON_WEEKS);
  const { series, firstWeek } = weeklySeries(sales, start, weeks);
  const model = buildModel(series, firstWeek, shares, weeks);
  const factors = shares.slice(weeks).map((share) => seasonFactor(share, model.lifts));

  const rows = products.map((product): ForecastRow => {
    const fit = model.fits.get(product.productId);
    const history = series.get(product.productId) ?? new Array<number>(weeks).fill(0);
    if (!fit || fit.level < 0.05) {
      return {
        ...product,
        state: "no_sales",
        next28: 0,
        stockoutDay: null,
        orderByDay: null,
        suggestedQty: 0,
        reason: { demand: 0, safety: 0, position: product.available + product.incoming },
        history: history.slice(-26),
        expected: new Array<number>(12).fill(0),
        spread: 0,
      };
    }
    const expected = project(fit, factors);
    return {
      ...product,
      ...planOrder(product, expected, fit.spread, options),
      history: history.slice(-26),
      expected: expected.slice(0, 12).map((value) => Math.round(value * 10) / 10),
      spread: Math.round(fit.spread * SAFETY_Z * 10) / 10,
    };
  });
  rows.sort(
    (a, b) =>
      STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
      (a.stockoutDay ?? "9999").localeCompare(b.stockoutDay ?? "9999") ||
      a.sku.localeCompare(b.sku),
  );

  const shown = Math.min(26, weeks);
  const upcoming = seasonDays(today, 12 * 7);
  const seasons = (Object.entries(model.lifts) as Array<[SeasonId, number]>)
    .map(([id, lift]) => ({ id, liftPct: Math.round(lift * 100), index: upcoming.indexOf(id) }))
    .filter((season) => season.index >= 0 && Math.abs(season.liftPct) >= 5)
    .sort((a, b) => a.index - b.index)
    .map(({ id, liftPct, index }) => ({ id, liftPct, startsOn: addDays(today, index) }));

  return {
    today,
    historyWeeks: Array.from({ length: shown }, (_, i) => addDays(today, (i - shown) * 7)),
    forecastWeeks: Array.from({ length: 12 }, (_, i) => addDays(today, i * 7)),
    rows,
    accuracy: backtest(series, firstWeek, shares, weeks),
    seasons,
  };
}
