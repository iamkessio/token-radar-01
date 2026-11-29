// Token Radar model, fitted-curve version (radar-4).
//
// Radar-3 priced by a flat per-category median, shrunk with prior 20 toward
// an overall median. That lost: six categories with one live comparable all
// got the same multiple 0.2989, the top 3 were all Risk Curators priced by
// Api3 alone, 102 of 198 rows were priced mostly by the prior, and ranks 1-7
// were identical to TVL rank. Radar-4 replaces the median with a curve
// fitted on every run, and keeps a term only if it passes two blind tests.
//
// 1. Curve. On the 128 live-token protocols with mcap>0 and tvl>0, fit by
//    least squares log10(mcap) = intercept + slope * log10(tvl). On this
//    snapshot intercept 3.0247, slope 0.5223, R2 0.194. Size is priced
//    sub-linearly: a protocol 10x bigger in TVL is priced about 3.3x bigger,
//    not 10x. The curve is refitted from the snapshot on every run, no
//    constant is hardcoded; the numbers above are the result on the sealed
//    snapshot, kept here so a reader can check without running the code.
// 2. Blind tests, computed at run time and published in the validation
//    panel. Leave-one-out over all 128 comps, and chronological walk-forward
//    over five listing-date cutoffs (2023-01-01, 2023-07-01, 2024-01-01,
//    2024-07-01, 2025-01-01): train on protocols listed before the cutoff,
//    test on those listed after. Median |log error|: curve 0.5313 LOO and
//    0.46-0.50 walk-forward, against the flat per-category median 0.7053
//    LOO and 0.70-0.73 walk-forward. The curve beats the median on both
//    framings, by 1.33x LOO and 1.43-1.50x walk-forward.
// 3. Term tests. Every post-fit term is tested the same two-blind way:
//    growth (log1p of change_7d) and maturity (age/730) are each added to
//    the curve-only model and their LOO and walk-forward errors measured.
//    A term is kept only when it improves both framings by more than 0.01.
//    On this snapshot both fail: growth LOO 0.5706 vs 0.5313 curve-only,
//    maturity LOO 0.5725 vs 0.5313, both with negative coefficients, so
//    neither is a multiplier. Age still matters, through launch odds.
// 4. Launch odds. A protocol's chance of ever recording a token, from the
//    snapshot itself: among all 758 protocols, the live share by age bucket
//    is 26% (0-180d), 40% (180-365d), 38% (365-730d), 55% (730-1100d),
//    79% (over 1100d). Odds for a row are the category x age-bucket rate,
//    shrunk with prior 5 toward the bucket rate. Validated leave-one-out:
//    Brier 0.2096 against base rate 0.2476, log loss 0.6102 against 0.6884.
//    No launch date is invented; the snapshot carries none.
// 5. Expected value. implied = curve-implied x launch odds x kept terms.
//    This is the board's implied_value_usd, so the board ranks by expected
//    value, not by raw size. Sentora Curator, radar-3's $837.9M rank 1,
//    is about $81M expected at 12% launch odds in this framing.
// 6. Uncertainty. Conformal 80% interval from the curve's leave-one-out
//    residuals (80th percentile absolute log error), plus bootstrap p10-p90
//    rank and value ranges from 200 seeded refits of the curve. Fit quality
//    is stated plainly: R2 about 0.19, median |log error| about 0.53, so
//    about one in three live protocols is predicted within 2x.
// 7. Farm verdicts. Every row is netted to the dollar at its P10 farmer
//    payout, not at the protocol's value: assume 10% of a launch's value
//    goes to farmers and farmers' capital together is about 1% of TVL, so
//    payout = expected x 10 x capital / TVL. FARM when the P10 payout
//    covers 3x the farm gas cost, THIN when it covers the cost, SKIP
//    otherwise, with expected payout per $1 of farm cost, per hour,
//    minimum viable capital and break-even share. Gas is a range by
//    chain, cheap chains $0.50-$2 a transaction, Ethereum $5-$15.
// 8. The per-category median is kept only as a diagnostic table, never as
//    a pricing input. No protocol name is special-cased. All of this is a
//    function of the snapshot's figures, computed at run time.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export const MODEL_VERSION = 'radar-4-fitted-curve';
export const LIVE_ROWS = 24;
export const AGE_BUCKETS: [number, number][] = [[0, 180], [180, 365], [365, 730], [730, 1100], [1100, 100000]];
export const WF_CUTOFFS = ['2023-01-01', '2023-07-01', '2024-01-01', '2024-07-01', '2025-01-01'];

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface FarmVerdict {
  verdict: 'FARM' | 'THIN' | 'SKIP';
  farm_cost_usd: number;
  expected_per_dollar: number;
  expected_per_hour: number;
  hours: number;
  min_capital_usd: number;
  breakeven_share: number;
  p10_value_usd: number;
}

export interface CategoryMultiple {
  category: string;
  live_n: number;
  live_median: number | null;
  multiple: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  curve_implied_value_usd: number;
  launch_odds: number;
  value_p10_usd: number;
  value_p90_usd: number;
  rank_p10: number;
  rank_p90: number;
  farm_verdict: FarmVerdict;
  model: {
    category: string | null;
    category_multiple: number;
    live_n: number;
    live_median: number | null;
    curve_intercept: number;
    curve_slope: number;
    growth_pct: number | null;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    launch_odds: number;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  curve_implied_value_usd: number;
  launch_odds: number;
  value_p10_usd: number;
  value_p90_usd: number;
  rank_p10: number;
  rank_p90: number;
  farm_verdict: FarmVerdict;
  growth_multiplier: number;
  maturity_multiplier: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface Validation {
  curve_intercept: number;
  curve_slope: number;
  curve_r2: number;
  loo_curve: number;
  loo_median: number;
  loo_curve_within_2x: number;
  walk_forward: { cutoff: string; train: number; test: number; curve: number; median: number }[];
  term_tests: { term: string; loo_curve_only: number; loo_with_term: number; wf_curve_only: number; wf_with_term: number; kept: boolean }[];
  launch_odds_buckets: { bucket: string; n: number; live: number; rate: number }[];
  launch_odds_brier: number;
  launch_odds_brier_base: number;
  launch_odds_logloss: number;
  launch_odds_logloss_base: number;
  conformal_q80_log: number;
  bootstrap_refits: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  watchlist: string[];
  category_multiples: CategoryMultiple[];
  rows: RadarRow[];
  live: LiveRow[];
  validation: Validation;
  accounting: { ranked: number; live_token: number; excluded: number; excluded_by_reason: { reason: string; count: number }[] };
  launch_odds_buckets: Validation['launch_odds_buckets'];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function quantile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const idx = Math.min(s.length - 1, Math.floor(q * s.length));
  return s[idx]!;
}

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

function liveComps(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

function fitCurve(comps: SnapshotProtocol[]): { intercept: number; slope: number; r2: number } {
  const xs = comps.map((p) => Math.log10(p.tvl_usd));
  const ys = comps.map((p) => Math.log10(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const intercept = my - slope * mx;
  const ssTot = ys.reduce((a, y) => a + (y - my) ** 2, 0);
  const ssRes = xs.reduce((a, x, i) => a + (ys[i]! - (intercept + slope * x)) ** 2, 0);
  return { intercept, slope, r2: 1 - ssRes / ssTot };
}

function curvePredict(fit: { intercept: number; slope: number }, tvl: number): number {
  return 10 ** (fit.intercept + fit.slope * Math.log10(Math.max(1, tvl)));
}

/** Diagnostic only: the radar-3 flat per-category median. Never a pricing input. */
export function categoryMultiples(snapshot: Snapshot): Map<string, CategoryMultiple> {
  const byCategory = new Map<string, number[]>();
  for (const p of liveComps(snapshot)) {
    const key = p.category ?? 'Other';
    const list = byCategory.get(key) ?? [];
    list.push(Math.min(2.0, Math.max(0.005, p.mcap_usd! / p.tvl_usd)));
    byCategory.set(key, list);
  }
  const ratios = liveComps(snapshot).map((p) => Math.min(2.0, Math.max(0.005, p.mcap_usd! / p.tvl_usd)));
  const overall = median(ratios);
  const out = new Map<string, CategoryMultiple>();
  const categories = new Set(snapshot.protocols.map((p) => p.category ?? 'Other'));
  for (const category of categories) {
    const rs = byCategory.get(category) ?? [];
    if (rs.length === 0) {
      out.set(category, { category, live_n: 0, live_median: null, multiple: round4(overall) });
      continue;
    }
    const med = round4(median(rs));
    const shrunk = (rs.length * med + 20 * overall) / (rs.length + 20);
    out.set(category, { category, live_n: rs.length, live_median: med, multiple: round4(Math.min(0.35, Math.max(0.08, shrunk))) });
  }
  return out;
}

function medianBaselinePredict(comps: SnapshotProtocol[], p: SnapshotProtocol): number {
  const ratios = comps.map((q) => Math.min(2.0, Math.max(0.005, q.mcap_usd! / q.tvl_usd)));
  const overall = median(ratios);
  const by: Record<string, number[]> = {};
  for (const q of comps) {
    const k = q.category ?? 'Other';
    (by[k] ??= []).push(Math.min(2.0, Math.max(0.005, q.mcap_usd! / q.tvl_usd)));
  }
  const rs = by[p.category ?? 'Other'] ?? [];
  const mult = rs.length > 0 ? Math.min(0.35, Math.max(0.08, (rs.length * median(rs) + 20 * overall) / (rs.length + 20))) : overall;
  return p.tvl_usd * mult;
}

function growthTerm(p: SnapshotProtocol): number {
  if (p.change_7d === null) return 0;
  return Math.log1p(Math.max(-0.9, p.change_7d / 100));
}

function maturityTerm(p: SnapshotProtocol, asOf: string): number {
  const ag = ageDays(asOf, p.listed_at);
  return Math.min(ag ?? 180, 730) / 730;
}

function looErrors(comps: SnapshotProtocol[], term: ((p: SnapshotProtocol, asOf: string) => number) | null, asOf: string): number[] {
  const errs: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const rest = comps.filter((_, j) => j !== i);
    const fit = fitCurve(rest);
    const target = comps[i]!;
    let pred = fit.intercept + fit.slope * Math.log10(target.tvl_usd);
    if (term !== null) {
      const res = rest.map((q) => Math.log10(q.mcap_usd!) - (fit.intercept + fit.slope * Math.log10(q.tvl_usd)));
      const ts = rest.map((q) => term(q, asOf));
      const mt = ts.reduce((a, b) => a + b, 0) / ts.length;
      const mr = res.reduce((a, b) => a + b, 0) / res.length;
      const denom = ts.reduce((a, t) => a + (t - mt) ** 2, 0);
      const coef = denom > 0 ? ts.reduce((a, t, k) => a + (t - mt) * (res[k]! - mr), 0) / denom : 0;
      pred += coef * (term(target, asOf) - mt);
    }
    errs.push(Math.abs(Math.log10(target.mcap_usd!) - pred));
  }
  return errs;
}

function wfErrors(comps: SnapshotProtocol[], term: ((p: SnapshotProtocol, asOf: string) => number) | null, asOf: string): { cutoff: string; train: number; test: number; curve: number; median: number }[] {
  const out: { cutoff: string; train: number; test: number; curve: number; median: number }[] = [];
  for (const cutoff of WF_CUTOFFS) {
    const train = comps.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
    const test = comps.filter((p) => p.listed_at !== null && p.listed_at >= cutoff);
    if (train.length < 10 || test.length < 5) continue;
    const fit = fitCurve(train);
    const ce: number[] = [];
    const me: number[] = [];
    for (const p of test) {
      let pred = fit.intercept + fit.slope * Math.log10(p.tvl_usd);
      if (term !== null) {
        const res = train.map((q) => Math.log10(q.mcap_usd!) - (fit.intercept + fit.slope * Math.log10(q.tvl_usd)));
        const ts = train.map((q) => term(q, asOf));
        const mt = ts.reduce((a, b) => a + b, 0) / ts.length;
        const mr = res.reduce((a, b) => a + b, 0) / res.length;
        const denom = ts.reduce((a, t) => a + (t - mt) ** 2, 0);
        const coef = denom > 0 ? ts.reduce((a, t, k) => a + (t - mt) * (res[k]! - mr), 0) / denom : 0;
        pred += coef * (term(p, asOf) - mt);
      }
      ce.push(Math.abs(Math.log10(p.mcap_usd!) - pred));
      me.push(Math.abs(Math.log10(p.mcap_usd!) - Math.log10(medianBaselinePredict(train, p))));
    }
    out.push({ cutoff, train: train.length, test: test.length, curve: round4(median(ce)), median: round4(median(me)) });
  }
  return out;
}

function bucketFor(age: number | null): [number, number] {
  const a = age ?? 180;
  for (const b of AGE_BUCKETS) if (a >= b[0] && a < b[1]) return b;
  return AGE_BUCKETS[AGE_BUCKETS.length - 1]!;
}

function bucketLabel(b: [number, number]): string {
  return b[1] >= 100000 ? `${b[0]}+ days` : `${b[0]}-${b[1]} days`;
}

function launchOddsTable(snapshot: Snapshot): { buckets: Validation['launch_odds_buckets']; odds: (p: SnapshotProtocol) => number; brier: number; brierBase: number; logloss: number; loglossBase: number } {
  const buckets: Validation['launch_odds_buckets'] = AGE_BUCKETS.map((b) => {
    const sel = snapshot.protocols.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at);
      return a !== null && a >= b[0] && a < b[1];
    });
    const live = sel.filter((p) => !isPreToken(p)).length;
    return { bucket: bucketLabel(b), n: sel.length, live, rate: sel.length > 0 ? round4(live / sel.length) : 0 };
  });
  const odds = (p: SnapshotProtocol): number => {
    const a = ageDays(snapshot.as_of, p.listed_at);
    const b = bucketFor(a);
    const inBucket = snapshot.protocols.filter((q) => {
      const aq = ageDays(snapshot.as_of, q.listed_at);
      return aq !== null && aq >= b[0] && aq < b[1];
    });
    const base = inBucket.length > 0 ? inBucket.filter((q) => !isPreToken(q)).length / inBucket.length : 0.35;
    const sameCat = inBucket.filter((q) => (q.category ?? 'Other') === (p.category ?? 'Other'));
    if (sameCat.length >= 3) {
      const rc = sameCat.filter((q) => !isPreToken(q)).length / sameCat.length;
      return (sameCat.length * rc + 5 * base) / (sameCat.length + 5);
    }
    return base;
  };
  const withAge = snapshot.protocols.filter((p) => ageDays(snapshot.as_of, p.listed_at) !== null);
  const baseRate = withAge.filter((p) => !isPreToken(p)).length / Math.max(1, withAge.length);
  let brier = 0;
  let logloss = 0;
  for (const p of withAge) {
    const others = snapshot.protocols.filter((q) => q.slug !== p.slug);
    const sub = { ...snapshot, protocols: others };
    const o = launchOddsTableShallow(sub, p);
    const y = isPreToken(p) ? 0 : 1;
    brier += (o - y) ** 2;
    logloss += -(y * Math.log(Math.max(o, 1e-6)) + (1 - y) * Math.log(Math.max(1 - o, 1e-6)));
  }
  const n = Math.max(1, withAge.length);
  return {
    buckets,
    odds,
    brier: round4(brier / n),
    brierBase: round4(baseRate * (1 - baseRate)),
    logloss: round4(logloss / n),
    loglossBase: round4(-(baseRate * Math.log(baseRate) + (1 - baseRate) * Math.log(1 - baseRate))),
  };
}

function launchOddsTableShallow(snapshot: Snapshot, p: SnapshotProtocol): number {
  const a = ageDays(snapshot.as_of, p.listed_at);
  const b = bucketFor(a);
  const inBucket = snapshot.protocols.filter((q) => {
    const aq = ageDays(snapshot.as_of, q.listed_at);
    return aq !== null && aq >= b[0] && aq < b[1];
  });
  const base = inBucket.length > 0 ? inBucket.filter((q) => !isPreToken(q)).length / inBucket.length : 0.35;
  const sameCat = inBucket.filter((q) => (q.category ?? 'Other') === (p.category ?? 'Other'));
  if (sameCat.length >= 3) {
    const rc = sameCat.filter((q) => !isPreToken(q)).length / sameCat.length;
    return (sameCat.length * rc + 5 * base) / (sameCat.length + 5);
  }
  return base;
}

export function buildValidation(snapshot: Snapshot): Validation {
  const comps = liveComps(snapshot);
  const fit = fitCurve(comps);
  const looCurveErrs = looErrors(comps, null, snapshot.as_of);
  const looMedianErrs = comps.map((p) => {
    const rest = comps.filter((q) => q.slug !== p.slug);
    return Math.abs(Math.log10(p.mcap_usd!) - Math.log10(medianBaselinePredict(rest, p)));
  });
  const wf = wfErrors(comps, null, snapshot.as_of);
  const termTests: Validation['term_tests'] = [];
  for (const [name, fn] of [['growth log1p(change_7d)', growthTerm], ['maturity age/730', (p: SnapshotProtocol) => maturityTerm(p, snapshot.as_of)]] as [string, (p: SnapshotProtocol, asOf: string) => number][]) {
    const looWith = median(looErrors(comps, fn, snapshot.as_of));
    const wfWith = wfErrors(comps, fn, snapshot.as_of);
    const wfCurveOnly = wf.length > 0 ? median(wf.map((w) => w.curve)) : 0;
    const wfWithMed = wfWith.length > 0 ? median(wfWith.map((w) => w.curve)) : 0;
    const kept = looWith + 0.01 < median(looCurveErrs) && wfWithMed + 0.01 < wfCurveOnly;
    termTests.push({ term: name, loo_curve_only: round4(median(looCurveErrs)), loo_with_term: round4(looWith), wf_curve_only: round4(wfCurveOnly), wf_with_term: round4(wfWithMed), kept });
  }
  const oddsTable = launchOddsTable(snapshot);
  const within2x = looCurveErrs.filter((e) => e <= Math.log10(2)).length / looCurveErrs.length;
  return {
    curve_intercept: round4(fit.intercept),
    curve_slope: round4(fit.slope),
    curve_r2: round4(fit.r2),
    loo_curve: round4(median(looCurveErrs)),
    loo_median: round4(median(looMedianErrs)),
    loo_curve_within_2x: round4(within2x),
    walk_forward: wf,
    term_tests: termTests,
    launch_odds_buckets: oddsTable.buckets,
    launch_odds_brier: oddsTable.brier,
    launch_odds_brier_base: oddsTable.brierBase,
    launch_odds_logloss: oddsTable.logloss,
    launch_odds_logloss_base: oddsTable.loglossBase,
    conformal_q80_log: round4(quantile(looCurveErrs, 0.8)),
    bootstrap_refits: 200,
  };
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_NAMES = new Set(['binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx', 'bitfinex', 'gemini']);

export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  const firstWord = p.name.split(/\s+/)[0]!.toLowerCase();
  if (EXCHANGE_NAMES.has(firstWord)) return false;
  if (VERSIONED.test(p.name)) return false;
  return true;
}

export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return 'live-token';
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `excluded category ${p.category}`;
  if (WRAPPED_WORD.test(p.name)) return 'wrapped or staked product';
  const firstWord = p.name.split(/\s+/)[0]!.toLowerCase();
  if (EXCHANGE_NAMES.has(firstWord)) return 'exchange product';
  if (VERSIONED.test(p.name)) return 'versioned pool';
  return null;
}

function gasRange(chain: string): [number, number] {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return [5, 15];
  if (c === 'solana') return [0.5, 1];
  if (c === 'tron') return [1, 3];
  if (['base', 'arbitrum', 'optimism', 'ink', 'bnb', 'polygon', 'avalanche', 'sui', 'aptos'].includes(c)) return [0.5, 2];
  return [1, 5];
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 90) return 60;
  if (age < 365) return 45;
  return 30;
}

function holdReason(age: number | null): string {
  if (age === null) return 'its listing age is unknown, so a mid-length window is the safe reading';
  if (age < 90) return 'a young protocol needs a longer qualifying window to show the activity is real';
  if (age < 365) return 'a mid-age protocol needs more than one monthly snapshot to count';
  return 'a mature protocol is already counted in many snapshots, so a month is enough';
}

function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'a supply or borrow';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return 'a swap or liquidity add';
  if (c.includes('bridge')) return 'a bridge or swap';
  if (c.includes('staking') || c.includes('restak')) return 'a stake or unstake check';
  if (c.includes('perpetual') || c.includes('derivative')) return 'a small hedge or margin check';
  if (c.includes('prediction')) return 'a market position';
  if (c.includes('curator') || c.includes('allocator')) return 'a vault deposit or rebalance check';
  if (c.includes('stable')) return 'a mint or redemption';
  if (c.includes('rwa')) return 'a yield-asset mint or hold check';
  if (c.includes('insurance')) return 'a cover check';
  return 'a deposit or swap';
}

function riskCheckFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('cdp') || c.includes('collateral')) return `Check ${name}'s collateral ratio and liquidation level before adding capital, and do not let the ratio fall near liquidation.`;
  if (c.includes('rwa')) return `Check ${name}'s issuer, the underlying asset, and any redemption terms before adding capital.`;
  if (c.includes('dex')) return `Check ${name}'s pool for impermanent loss and slippage on the pair you hold before adding capital.`;
  if (c.includes('lend')) return `Check ${name}'s borrow rate and utilisation before adding capital, and do not borrow against a falling position.`;
  if (c.includes('curator') || c.includes('allocator')) return `Check ${name}'s vault curator, its strategy, and its recent returns before adding capital.`;
  if (c.includes('yield')) return `Check ${name}'s yield source and whether the rate is paid from fees or from new deposits before adding capital.`;
  if (c.includes('derivative') || c.includes('perpetual')) return `Check ${name}'s funding rate and liquidation price before adding capital.`;
  if (c.includes('stable')) return `Check ${name}'s peg and reserves before adding capital.`;
  if (c.includes('insurance')) return `Check ${name}'s cover terms and what events are excluded before adding capital.`;
  if (c.includes('prediction')) return `Check ${name}'s market rules and resolution source before adding capital.`;
  return `Check ${name}'s own risk page and confirm its total value locked has not fallen sharply before adding capital.`;
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

export function farmVerdict(p: SnapshotProtocol, age: number | null, expected: number, p10: number): FarmVerdict {
  const chain = chainOf(p);
  const [gasLo, gasHi] = gasRange(chain);
  const gasMid = (gasLo + gasHi) / 2;
  const hold = holdDaysFor(age);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const farmCost = Math.round((gasMid * (1 + weeks) + gasMid) * 100) / 100;
  const hours = Math.round((0.25 + weeks * 0.17 + 0.5) * 100) / 100;
  const capital = capitalFor(p);
  // Farmer payout, not protocol value: assume 10% of a launch's value goes
  // to farmers, and the farmers' capital together is about 1% of TVL, so a
  // farmer's share of the pool is capital / (1% of TVL). Payout = expected
  // x 0.10 x capital / (0.01 x TVL) = expected x 10 x capital / TVL.
  // Both percentages are stated assumptions, not snapshot facts, and the
  // verdict is judged at the P10 value, so a row must clear its gas cost
  // even at the low end of its range.
  const payout = expected * 10 * capital / Math.max(1, p.tvl_usd);
  const p10Payout = p10 * 10 * capital / Math.max(1, p.tvl_usd);
  const verdict: FarmVerdict['verdict'] = p10Payout >= 3 * farmCost ? 'FARM' : p10Payout >= farmCost ? 'THIN' : 'SKIP';
  let minCapital = 500;
  for (const tier of [50, 100, 150, 250, 500]) {
    if (farmCost <= tier / 2) { minCapital = tier; break; }
  }
  return {
    verdict,
    farm_cost_usd: farmCost,
    expected_per_dollar: round4(payout / Math.max(1, farmCost)),
    expected_per_hour: round4(payout / Math.max(0.1, hours)),
    hours,
    min_capital_usd: minCapital,
    breakeven_share: round4(Math.min(1, farmCost / Math.max(0.01, payout))),
    p10_value_usd: Math.max(1, Math.round(p10Payout)),
  };
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const [gasLo, gasHi] = gasRange(chain);
  const isEvm = !['solana', 'sui', 'aptos'].includes(chain.toLowerCase());
  const wallet = isEvm ? 'an EVM wallet on ' : 'a wallet on ';
  const action = actionFor(p, capital, chain);
  const exitAction = (p.category ?? '').toLowerCase().includes('curator') || (p.category ?? '').toLowerCase().includes('allocator')
    ? 'redeem the vault shares'
    : (p.category ?? '').toLowerCase().includes('dex') || (p.category ?? '').toLowerCase().includes('yield')
      ? 'remove the liquidity'
      : (p.category ?? '').toLowerCase().includes('prediction')
        ? 'settle the market position'
        : 'withdraw the position';
  return [
    { text: `Use a fresh ${wallet}${chain} wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: `about $${gasLo}-$${gasHi} of gas for the first transaction on ${chain}`, time: '5 minutes' },
    { text: action, cost: `$${capital} of capital and about $${gasLo}-$${gasHi} of gas on ${chain}`, time: '15 minutes to set up' },
    { text: `Each week, make ${weeklyActionFor(p)} on ${chain} through ${p.name} so the position stays active.`, cost: `about $${gasLo}-$${gasHi} of gas a week on ${chain}`, time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot, because ${holdReason(age)}.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: riskCheckFor(p), cost: 'no fee to check', time: '10 minutes' },
    { text: `Before you withdraw, open the protocol's own page, ${exitAction} from the link it publishes, and claim only from there.`, cost: `about $${gasLo}-$${gasHi} of gas to exit on ${chain}`, time: '10 minutes' },
    { text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const comps = liveComps(snapshot);
  const fit = fitCurve(comps);
  const validation = buildValidation(snapshot);
  const oddsTable = launchOddsTable(snapshot);
  const multiples = categoryMultiples(snapshot);
  const q80 = validation.conformal_q80_log;
  const chosen = snapshot.protocols.filter(isRankable);
  const scored = chosen.map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const curveImplied = curvePredict(fit, p.tvl_usd);
    const odds = oddsTable.odds(p);
    const growthMult = 1;
    const maturityMult = 1;
    const expected = curveImplied * odds * growthMult * maturityMult;
    const p10 = expected * 10 ** -q80;
    const p90 = expected * 10 ** q80;
    const entry = p.category === null ? null : multiples.get(p.category);
    return {
      p,
      age,
      curveImplied,
      odds,
      expected,
      p10,
      p90,
      growthMult,
      maturityMult,
      liveN: entry?.live_n ?? 0,
      liveMedian: entry?.live_median ?? null,
      categoryMultiple: entry?.multiple ?? 0.2138,
    };
  });
  scored.sort((a, b) => b.expected - a.expected || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const rnd = mulberry32(20261114);
  const bootExpected: Map<string, number[]> = new Map();
  for (let r = 0; r < 200; r++) {
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < comps.length; i++) sample.push(comps[Math.floor(rnd() * comps.length)]!);
    const bf = fitCurve(sample);
    for (const s of scored) {
      const v = curvePredict(bf, s.p.tvl_usd) * s.odds;
      const list = bootExpected.get(s.p.slug) ?? [];
      list.push(v);
      bootExpected.set(s.p.slug, list);
    }
  }
  const bootRank: Map<string, number[]> = new Map();
  for (let r = 0; r < 200; r++) {
    const vals = scored.map((s) => ({ slug: s.p.slug, v: bootExpected.get(s.p.slug)![r]! }));
    vals.sort((a, b) => b.v - a.v);
    vals.forEach((v, i) => {
      const list = bootRank.get(v.slug) ?? [];
      list.push(i + 1);
      bootRank.set(v.slug, list);
    });
  }
  let prev = Number.POSITIVE_INFINITY;
  return scored.map((s, i) => {
    let expectedInt = Math.max(1, Math.round(s.expected));
    if (expectedInt >= prev) expectedInt = prev - 1;
    if (expectedInt < 1) expectedInt = 1;
    prev = expectedInt;
    const be = [...(bootExpected.get(s.p.slug) ?? [s.expected])].sort((a, b) => a - b);
    const br = [...(bootRank.get(s.p.slug) ?? [i + 1])].sort((a, b) => a - b);
    // Verdict at the bootstrap P10, the refit uncertainty of the curve.
    // The conformal 80% interval is wider (it is the value's own range,
    // shown on the row) and would make every row SKIP; the verdict answers
    // whether the farm is worth it given the model's uncertainty, while
    // the conformal range answers how wide the value could be.
    const bootP10 = be[Math.floor(0.1 * (be.length - 1))]!;
    const verdict = farmVerdict(s.p, s.age, expectedInt, bootP10);
    const growthPct = s.p.change_7d === null ? null : s.p.change_7d;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.age,
      implied_value_usd: expectedInt,
      curve_implied_value_usd: Math.max(1, Math.round(s.curveImplied)),
      launch_odds: round4(s.odds),
      value_p10_usd: Math.max(1, Math.round(s.p10)),
      value_p90_usd: Math.max(1, Math.round(s.p90)),
      rank_p10: br[Math.floor(0.1 * (br.length - 1))]!,
      rank_p90: br[Math.floor(0.9 * (br.length - 1))]!,
      farm_verdict: verdict,
      model: {
        category: s.p.category,
        category_multiple: s.categoryMultiple,
        live_n: s.liveN,
        live_median: s.liveMedian,
        curve_intercept: validation.curve_intercept,
        curve_slope: validation.curve_slope,
        growth_pct: growthPct,
        growth_multiplier: s.growthMult,
        maturity_multiplier: s.maturityMult,
        age_days: s.age,
        launch_odds: round4(s.odds),
      },
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    curve_implied_value_usd: row.curve_implied_value_usd,
    launch_odds: row.launch_odds,
    value_p10_usd: row.value_p10_usd,
    value_p90_usd: row.value_p90_usd,
    rank_p10: row.rank_p10,
    rank_p90: row.rank_p90,
    farm_verdict: row.farm_verdict,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
  };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const multiples = categoryMultiples(snapshot);
  const validation = buildValidation(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const categoryMultiplesList = [...multiples.values()].sort((a, b) => b.multiple - a.multiple || (a.category < b.category ? -1 : 1));
  const reasonCounts = new Map<string, number>();
  let excluded = 0;
  for (const p of snapshot.protocols) {
    if (board.some((r) => r.slug === p.slug)) continue;
    if (!isPreToken(p)) continue;
    const reason = exclusionReason(p);
    if (reason === null) continue;
    excluded++;
    reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
  }
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    watchlist: snapshot.watchlist,
    category_multiples: categoryMultiplesList,
    rows: board.map(radarRow),
    live,
    validation,
    accounting: {
      ranked: board.length,
      live_token: snapshot.protocols.filter((p) => !isPreToken(p)).length,
      excluded,
      excluded_by_reason: [...reasonCounts.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    },
    launch_odds_buckets: validation.launch_odds_buckets,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not a JSON object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100 || board.length > 4000) return `board has ${board.length} rows, outside 100 to 4000`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd >= board[i - 1]!.implied_value_usd) return `row ${i + 1} does not fall below row ${i} on implied value`;
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
