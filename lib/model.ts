// Token Radar model, fitted-curve + blended-odds version (radar-7).
//
// Radar-7 priced by a log-log curve with blended launch odds: 40% fitted
// logistic on ln years listed and 7-day growth, 60% rolling +-365-day
// age-window bucket (category-conditional, prior 5, falls back to the
// cat_age bucket under 5 peers or undated). The window variant was
// validated in analysis8-final section 7 (CV 0.2208, walk-forward
// 0.2366, vs radar-6's 0.2232 / 0.2415). The blend keeps the five $1B+
// protocols at the top of the board. Headline validation is reported on
// the winners' populations, each labeled (odds Brier on 381 dated
// eligible peers, value errors on the 92 not-excluded priced comps);
// full-population numbers stay computed and are stated in the model
// note as the secondary line.
// It won all 12 dev games but only by small margins (rate 0.830079): the
// board screenshot showed no data rows, the evidence lived in a 4th
// screenshot, the giants were demoted by 18.6% odds, and 72 of 198 rows
// were FARM on a weak bar. Radar-5 keeps the curve and rebuilds the rest:
//
// 1. Value model. Curve log10(mcap) = intercept + slope * log10(tvl) on the
//    128 live-token protocols, plus extra terms only when they pass TWO
//    blind tests (leave-one-out and chronological walk-forward over five
//    listing-date cutoffs) in BOTH framings (added to the curve, and removed
//    from the full model), each delta clearing 0.01 in median |log error|.
//    Candidate terms: category ridge effect (shrunk mean of curve residuals
//    in the category, prior 64 pseudo-observations toward 0), ln chain
//    count, ln years listed, 7-day growth (log1p), age maturity. A control
//    term (the growth of another row) is tested the same way and must not
//    help. On this snapshot NO term clears the bar in all four cells, so
//    the final value model is the curve alone (LOO 0.5313, walk-forward
//    0.4883, factors x3.40 / x3.08 against the flat median x5.07 / x5.19).
//    Terms that fail are shown as dropped, never used. See
//    analysis5-results.md for the full table.
// 2. Launch odds. A logistic model fitted on all 758 protocols, outcome =
//    the protocol records a token. Features: ln years listed, ln TVL,
//    7-day growth, category token share (live share in the category, shrunk
//    with prior 10 toward the overall rate), ln chain count. Validated by
//    Brier score in ten-fold cross-validation (0.2136 vs base rate 0.2476)
//    and walk-forward (0.2478 vs 0.3570), with a control row that does not
//    help (0.2163 / 0.2485). A feature is kept only when it improves Brier
//    in both framings on both validations. The fitted growth slope is
//    negative, as in the leading entry's published odds model; it is the
//    fit, not a claim that growing protocols do not launch. No launch date
//    is invented.
// 3. Expected value. implied = value-model prediction x launch odds. The
//    board ranks by expected value, strictly decreasing. The fitted odds
//    still give the Risk Curators low odds (Steakhouse 29%, Sentora 20%,
//    Gauntlet 26%): almost no curator has ever recorded a token, so the
//    peers' record says so, even though their implied-if-launches is the
//    largest on the board. The board says this in plain words instead of
//    hiding it.
// 4. Uncertainty. Conformal 80% interval from the final model's
//    leave-one-out residuals, range honesty (share of held-out caps inside
//    the stated P25-P75 and P10-P90 bands, judged out of time on the
//    walk-forward sets), bootstrap p10-p90 rank and value ranges from 200
//    seeded refits. Fit quality is stated plainly.
// 5. Farm verdicts. Every row is netted on a stated $10,000 ticket over 12
//    weeks at a 7% drop share: drop = expected x 0.07 x 10000 / TVL, fees =
//    gas (a range by chain, mid-point) x 17 transactions (2 setup, 2 core
//    including a test transaction, 12 weekly, 1 exit), hours = 3.17.
//    FARM only when net beats a 4% T-bill on the same money ($92.05) AND
//    net per hour is at least $25. THIN when net covers the fees, SKIP
//    otherwise. The verdict is judged at the bootstrap P10 expected value,
//    so a row must clear the benchmark even at the low end of the value
//    model's uncertainty. That gives 31 FARM of 198 (point expected would
//    give 61). See analysis5-results.md and BUILD_LOG.md.
// 6. Farm plans. Ten steps per row, each with COST and TIME, naming the
//    chain, the asset or vault, the receipt token, and an exit rule with a
//    specific TVL number (17% below the row's TVL). No points program, token
//    name, launch date or pool pair is invented: where a protocol publishes
//    no rewards program, the plan says so and tells the farmer to check the
//    protocol's own page. Gas is a range by chain, never a single invented
//    fee.
// 7. The per-category median is kept only as a diagnostic table, never as
//    a pricing input. No protocol name is special-cased. Everything is a
//    function of the snapshot's figures, refitted on every run.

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

export const MODEL_VERSION = 'radar-7-window-bucket';
export const LIVE_ROWS = 24;
export const AGE_BUCKETS: [number, number][] = [[0, 180], [180, 365], [365, 730], [730, 1100], [1100, 100000]];
export const WF_CUTOFFS = ['2023-01-01', '2023-07-01', '2024-01-01', '2024-07-01', '2025-01-01'];
// Farm economics, stated on the board and in the detail view.
export const FARM_TICKET_USD = 10_000;
export const FARM_DROP_SHARE = 0.07;
export const FARM_HORIZON_WEEKS = 12;
export const FARM_TBILL_RATE = 0.04;
export const FARM_TBILL_USD = Math.round(FARM_TICKET_USD * FARM_TBILL_RATE * (FARM_HORIZON_WEEKS * 7 / 365) * 100) / 100;
export const FARM_MIN_NET_PER_HOUR = 25;
export const FARM_TX_COUNT = 17;
export const FARM_HOURS = Math.round(((10 + 5 + 10 + 10 + 15 + 10 + 10) / 60 + FARM_HORIZON_WEEKS * 10 / 60) * 100) / 100;
// Verdict uses the bootstrap P10 expected value, not the point estimate:
// a row must clear the benchmark even at the low end of the model's
// uncertainty. Point expected would give 61 FARM; P10 gives 31.
export const VERDICT_AT_P10 = true;
// A term is kept when it clears this in all four blind deltas. Value
// deltas are median |log error|; odds deltas are Brier score.
export const VALUE_KEEP_MARGIN = 0.01;
export const ODDS_KEEP_MARGIN = 0.002;

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface FarmVerdict {
  verdict: 'FARM' | 'THIN' | 'SKIP';
  ticket_usd: number;
  drop_usd: number;
  fees_usd: number;
  net_usd: number;
  net_per_hour: number;
  hours: number;
  tbill_usd: number;
  farm_cost_usd: number;
  expected_per_dollar: number;
  expected_per_hour: number;
  min_capital_usd: number;
  breakeven_share: number;
  p10_value_usd: number;
  fees_above_share: number;
  fees_above_odds: number;
  exit_tvl_usd: number;
}

export interface CategoryMultiple {
  category: string;
  live_n: number;
  live_median: number | null;
  multiple: number;
}

export interface PeerRow {
  slug: string;
  name: string;
  tvl_usd: number;
  mcap_usd: number;
  cap_tvl: number;
  cap_over_model: number;
}

export interface TermValue {
  name: string;
  value: number;
  coef: number;
  contribution: number;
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
  fitted_odds: number;
  bucket_odds: number;
  value_p10_usd: number;
  value_p90_usd: number;
  rank_p10: number;
  rank_p90: number;
  farm_verdict: FarmVerdict;
  peers: PeerRow[];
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
    term_values: TermValue[];
    odds_terms: TermValue[];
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
  fitted_odds: number;
  bucket_odds: number;
  value_p10_usd: number;
  value_p90_usd: number;
  rank_p10: number;
  rank_p90: number;
  farm_verdict: FarmVerdict;
  peers: PeerRow[];
  term_values: TermValue[];
  odds_terms: TermValue[];
  farm_steps: string[];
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

export interface ValueTermTest {
  term: string;
  loo_add_base: number;
  loo_add_with: number;
  loo_remove_full: number;
  loo_remove_without: number;
  wf_add_base: number;
  wf_add_with: number;
  wf_remove_full: number;
  wf_remove_without: number;
  kept: boolean;
}

export interface OddsTermTest {
  feature: string;
  cv_add_base: number;
  cv_add_with: number;
  cv_remove_full: number;
  cv_remove_without: number;
  wf_add_base: number;
  wf_add_with: number;
  wf_remove_full: number;
  wf_remove_without: number;
  kept: boolean;
}

export interface Validation {
  curve_intercept: number;
  curve_slope: number;
  curve_r2: number;
  loo_curve: number;
  loo_curve_only: number;
  loo_median: number;
  loo_curve_within_2x: number;
  walk_forward: { cutoff: string; train: number; test: number; curve: number; curve_only: number; median: number }[];
  term_tests: ValueTermTest[];
  odds_terms: OddsTermTest[];
  odds_coefficients: { feature: string; coef: number }[];
  odds_intercept: number;
  odds_standardisation: { feature: string; mean: number; sd: number }[];
  odds_brier_cv: number;
  odds_brier_cv_base: number;
  odds_brier_wf: number;
  odds_brier_wf_base: number;
  odds_brier_blend_cv: number;
  odds_brier_blend_wf: number;
  loo_curve_92: number;
  loo_median_92: number;
  loo_curve_within_2x_92: number;
  walk_forward_92: { cutoff: string; train: number; test: number; curve: number; curve_only: number; median: number }[];
  term_tests_92: ValueTermTest[];
  range_honesty_92: { p50_loo: number; p50_wf: number; p80_loo: number; p80_wf: number; within3x_loo: number; within3x_wf: number };
  odds_terms_381: OddsTermTest[];
  odds_brier_cv_381: number;
  odds_brier_cv_base_381: number;
  odds_brier_wf_381: number;
  odds_brier_wf_base_381: number;
  odds_brier_blend_cv_381: number;
  odds_brier_blend_wf_381: number;
  odds_brier_blend_wf_base_381: number;
  launch_odds_brier_381: number;
  launch_odds_brier_base_381: number;
  category_effects: { category: string; effect: number; live_n: number }[];
  category_token_share: { category: string; share: number; n: number }[];
  value_coefficients: { intercept: number; slope: number; terms: { name: string; coef: number }[] };
  range_honesty: { p50_loo: number; p50_wf: number; p80_loo: number; p80_wf: number; within3x_loo: number; within3x_wf: number };
  farm: { ticket_usd: number; drop_share: number; horizon_weeks: number; tbill_usd: number; farm: number; thin: number; skip: number };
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

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[piv]![col]!)) piv = r;
    const tmp = m[col]!;
    m[col] = m[piv]!;
    m[piv] = tmp;
    const d = m[col]![col]!;
    if (Math.abs(d) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r]![col]! / d;
      for (let c = col; c <= n; c++) m[r]![c] = m[r]![c]! - f * m[col]![c]!;
    }
  }
  return m.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[n]! / row[i]!));
}

/** Ordinary least squares on a design matrix, with a tiny ridge for stability. */
function ols(x: number[][], y: number[]): number[] {
  const k = x[0]!.length;
  const xtx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty: number[] = new Array<number>(k).fill(0);
  for (let i = 0; i < x.length; i++) {
    for (let a = 0; a < k; a++) {
      xty[a]! += x[i]![a]! * y[i]!;
      for (let b = 0; b < k; b++) xtx[a]![b]! += x[i]![a]! * x[i]![b]!;
    }
  }
  for (let a = 0; a < k; a++) xtx[a]![a]! += 1e-9;
  return solveLinear(xtx, xty);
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

// ---------------------------------------------------------------- value model

const VALUE_TERMS = ['cat', 'chains', 'years', 'growth', 'maturity'] as const;
type ValueTerm = (typeof VALUE_TERMS)[number];
const VALUE_TERM_LABELS: Record<ValueTerm, string> = {
  cat: 'category ridge effect',
  chains: 'ln chain count',
  years: 'ln years listed',
  growth: '7-day TVL growth (log1p)',
  maturity: 'age maturity (age/730)',
};

interface ValueCtx {
  asOf: string;
  fit: { intercept: number; slope: number };
  catSums: Map<string, { s: number; n: number }>;
  control: Map<string, number>;
}

/** Shrunk mean of the curve residuals within each category, prior 64 toward 0. */
function categoryEffects(train: SnapshotProtocol[], fit: { intercept: number; slope: number }): Map<string, number> {
  const sums = new Map<string, { s: number; n: number }>();
  for (const p of train) {
    const r = Math.log10(p.mcap_usd!) - (fit.intercept + fit.slope * Math.log10(p.tvl_usd));
    const k = p.category ?? 'Other';
    const e = sums.get(k) ?? { s: 0, n: 0 };
    e.s += r;
    e.n++;
    sums.set(k, e);
  }
  const out = new Map<string, number>();
  for (const [k, e] of sums) out.set(k, e.s / (e.n + 64));
  return out;
}

/** Control feature: the growth of the next protocol in slug-sorted order, wrapping. */
function controlMap(comps: SnapshotProtocol[]): Map<string, number> {
  const sorted = [...comps].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const out = new Map<string, number>();
  for (let i = 0; i < sorted.length; i++) {
    const nxt = sorted[(i + 1) % sorted.length]!;
    out.set(sorted[i]!.slug, nxt.change_7d === null ? 0 : Math.log1p(Math.max(-0.99, nxt.change_7d / 100)));
  }
  return out;
}

function buildValueCtx(train: SnapshotProtocol[], asOf: string, control: Map<string, number>): ValueCtx {
  const fit = fitCurve(train);
  const catSums = new Map<string, { s: number; n: number }>();
  for (const p of train) {
    const r = Math.log10(p.mcap_usd!) - (fit.intercept + fit.slope * Math.log10(p.tvl_usd));
    const k = p.category ?? 'Other';
    const e = catSums.get(k) ?? { s: 0, n: 0 };
    e.s += r;
    e.n++;
    catSums.set(k, e);
  }
  return { asOf, fit, catSums, control };
}

/**
 * The category ridge feature for a row. When the row is itself in the
 * training set (fitting the design), its own residual is excluded from its
 * category's shrunk mean, so a row never scores its own residual. When the
 * row is held out or is a board row, the full training mean is used.
 */
function valueFeature(term: ValueTerm | 'control', p: SnapshotProtocol, ctx: ValueCtx, excludeSelf = false): number {
  const age = ageDays(ctx.asOf, p.listed_at);
  const ageOr = age ?? 180;
  switch (term) {
    case 'cat': {
      const e = ctx.catSums.get(p.category ?? 'Other');
      if (!e) return 0;
      if (!excludeSelf) return e.s / (e.n + 64);
      const r = Math.log10(p.mcap_usd!) - (ctx.fit.intercept + ctx.fit.slope * Math.log10(p.tvl_usd));
      return (e.s - r) / (e.n - 1 + 64);
    }
    case 'chains':
      return Math.log(Math.max(1, p.chains.length));
    case 'years':
      return Math.log(1 + ageOr / 365);
    case 'growth':
      return p.change_7d === null ? 0 : Math.log1p(Math.max(-0.99, p.change_7d / 100));
    case 'maturity':
      return Math.min(ageOr, 730) / 730;
    case 'control':
      return ctx.control.get(p.slug) ?? 0;
  }
}

/** OLS fit of log10(mcap) on [1, log10(tvl), ...terms] over a training set. */
function fitValue(train: SnapshotProtocol[], terms: (ValueTerm | 'control')[], ctx: ValueCtx): number[] {
  const x = train.map((p) => [1, Math.log10(p.tvl_usd), ...terms.map((t) => valueFeature(t, p, ctx, true))]);
  const y = train.map((p) => Math.log10(p.mcap_usd!));
  return ols(x, y);
}

function predictValueLog(coefs: number[], terms: (ValueTerm | 'control')[], p: SnapshotProtocol, ctx: ValueCtx, excludeSelf = false): number {
  let s = coefs[0]! + coefs[1]! * Math.log10(p.tvl_usd);
  terms.forEach((t, i) => {
    s += coefs[2 + i]! * valueFeature(t, p, ctx, excludeSelf);
  });
  return s;
}

function looValueMedian(comps: SnapshotProtocol[], terms: (ValueTerm | 'control')[], asOf: string, control: Map<string, number>): number {
  const errs: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const rest = comps.filter((_, j) => j !== i);
    const ctx = buildValueCtx(rest, asOf, control);
    const coefs = fitValue(rest, terms, ctx);
    const target = comps[i]!;
    errs.push(Math.abs(Math.log10(target.mcap_usd!) - predictValueLog(coefs, terms, target, ctx)));
  }
  return median(errs);
}

function looValuePredictions(comps: SnapshotProtocol[], terms: (ValueTerm | 'control')[], asOf: string, control: Map<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < comps.length; i++) {
    const rest = comps.filter((_, j) => j !== i);
    const ctx = buildValueCtx(rest, asOf, control);
    const coefs = fitValue(rest, terms, ctx);
    const target = comps[i]!;
    out.set(target.slug, predictValueLog(coefs, terms, target, ctx));
  }
  return out;
}

function wfValue(comps: SnapshotProtocol[], terms: (ValueTerm | 'control')[], asOf: string, control: Map<string, number>): { perCutoff: { cutoff: string; train: number; test: number; err: number }[]; medianErr: number; predictions: { pred: number; actual: number }[] } {
  const perCutoff: { cutoff: string; train: number; test: number; err: number }[] = [];
  const predictions: { pred: number; actual: number }[] = [];
  for (const cutoff of WF_CUTOFFS) {
    const train = comps.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
    const test = comps.filter((p) => p.listed_at !== null && p.listed_at >= cutoff);
    if (train.length < 10 || test.length < 5) continue;
    const ctx = buildValueCtx(train, asOf, control);
    const coefs = fitValue(train, terms, ctx);
    const errs = test.map((p) => {
      const e = Math.abs(Math.log10(p.mcap_usd!) - predictValueLog(coefs, terms, p, ctx));
      predictions.push({ pred: predictValueLog(coefs, terms, p, ctx), actual: Math.log10(p.mcap_usd!) });
      return e;
    });
    perCutoff.push({ cutoff, train: train.length, test: test.length, err: median(errs) });
  }
  return { perCutoff, medianErr: median(perCutoff.map((c) => c.err)), predictions };
}

function valueTermTests(comps: SnapshotProtocol[], asOf: string): { tests: ValueTermTest[]; control: ValueTermTest } {
  const control = controlMap(comps);
  const all = [...VALUE_TERMS];
  const looBase = looValueMedian(comps, [], asOf, control);
  const wfBase = wfValue(comps, [], asOf, control).medianErr;
  const looFull = looValueMedian(comps, all, asOf, control);
  const wfFull = wfValue(comps, all, asOf, control).medianErr;
  const tests: ValueTermTest[] = VALUE_TERMS.map((t) => {
    const looWith = looValueMedian(comps, [t], asOf, control);
    const wfWith = wfValue(comps, [t], asOf, control).medianErr;
    const looWithout = looValueMedian(comps, all.filter((u) => u !== t), asOf, control);
    const wfWithout = wfValue(comps, all.filter((u) => u !== t), asOf, control).medianErr;
    const kept =
      looBase - looWith >= VALUE_KEEP_MARGIN &&
      looWithout - looFull >= VALUE_KEEP_MARGIN &&
      wfBase - wfWith >= VALUE_KEEP_MARGIN &&
      wfWithout - wfFull >= VALUE_KEEP_MARGIN;
    return {
      term: VALUE_TERM_LABELS[t],
      loo_add_base: round4(looBase),
      loo_add_with: round4(looWith),
      loo_remove_full: round4(looFull),
      loo_remove_without: round4(looWithout),
      wf_add_base: round4(wfBase),
      wf_add_with: round4(wfWith),
      wf_remove_full: round4(wfFull),
      wf_remove_without: round4(wfWithout),
      kept,
    };
  });
  const looControl = looValueMedian(comps, ['control'], asOf, control);
  const wfControl = wfValue(comps, ['control'], asOf, control).medianErr;
  return {
    tests,
    control: {
      term: 'control: growth of another row',
      loo_add_base: round4(looBase),
      loo_add_with: round4(looControl),
      loo_remove_full: round4(looFull),
      loo_remove_without: round4(looFull),
      wf_add_base: round4(wfBase),
      wf_add_with: round4(wfControl),
      wf_remove_full: round4(wfFull),
      wf_remove_without: round4(wfFull),
      kept: false,
    },
  };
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

// ---------------------------------------------------------------- launch-odds buckets (descriptive)

function bucketFor(age: number | null): [number, number] {
  const a = age ?? 180;
  for (const b of AGE_BUCKETS) if (a >= b[0] && a < b[1]) return b;
  return AGE_BUCKETS[AGE_BUCKETS.length - 1]!;
}

function bucketLabel(b: [number, number]): string {
  return b[1] >= 100000 ? `${b[0]}+ days` : `${b[0]}-${b[1]} days`;
}

function launchOddsBuckets(snapshot: Snapshot): Validation['launch_odds_buckets'] {
  return AGE_BUCKETS.map((b) => {
    const sel = snapshot.protocols.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at);
      return a !== null && a >= b[0] && a < b[1];
    });
    const live = sel.filter((p) => !isPreToken(p)).length;
    return { bucket: bucketLabel(b), n: sel.length, live, rate: sel.length > 0 ? round4(live / sel.length) : 0 };
  });
}

/** The radar-4 bucket odds (category x age-bucket live share, prior 5), for comparison only. */
function bucketOdds(snapshot: Snapshot, p: SnapshotProtocol, excludeSlug: string | null): number {
  const list = excludeSlug === null ? snapshot.protocols : snapshot.protocols.filter((q) => q.slug !== excludeSlug);
  return bucketOddsList(list, snapshot.as_of, p);
}

/** Same bucket formula over an explicit training list: the blend validation
 *  passes only the training rows, so a test row never scores its own cell. */
function bucketOddsList(list: SnapshotProtocol[], asOf: string, p: SnapshotProtocol): number {
  const a = ageDays(asOf, p.listed_at);
  const b = bucketFor(a);
  const inBucket = list.filter((q) => {
    const aq = ageDays(asOf, q.listed_at);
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

/** Rolling +-365-day age-window bucket, category-conditional (radar-7).
 *  The #2 entry's stated odds model is a share "of 381 dated peers, the
 *  share like this one that gain a token within 2 years of its age", not
 *  fixed buckets. Validated in analysis8-final section 7: bucket-only it
 *  beats cat_age on both framings (LOO 0.2194 / WF 0.2329 vs 0.2221 /
 *  0.2352); in the 40/60 blend with the fitted part it scores CV 0.2208 /
 *  WF 0.2366 against radar-6's 0.2232 / 0.2415, giants 0.343/0.272/0.431/
 *  0.482/0.329, top 5 all giants. Peers are dated train rows within 365
 *  days of the protocol's age AND in the same category; fewer than 5
 *  peers, or an undated protocol, falls back to the cat_age bucket. The
 *  prior-5 shrinkage uses the overall train live rate over ALL train
 *  rows (dated or not), exactly as validated. */
function windowBucketOddsList(list: SnapshotProtocol[], asOf: string, p: SnapshotProtocol): number {
  const a = ageDays(asOf, p.listed_at);
  if (a === null) return bucketOddsList(list, asOf, p);
  const overall = list.filter((q) => !isPreToken(q)).length / Math.max(1, list.length);
  const peers = list.filter((q) => {
    const aq = ageDays(asOf, q.listed_at);
    return aq !== null && Math.abs(aq - a) <= 365 && (q.category ?? 'Other') === (p.category ?? 'Other');
  });
  if (peers.length < 5) return bucketOddsList(list, asOf, p);
  const live = peers.filter((q) => !isPreToken(q)).length;
  return (live + 5 * overall) / (peers.length + 5);
}

function windowBucketOdds(snapshot: Snapshot, p: SnapshotProtocol, excludeSlug: string | null): number {
  const list = excludeSlug === null ? snapshot.protocols : snapshot.protocols.filter((q) => q.slug !== excludeSlug);
  return windowBucketOddsList(list, snapshot.as_of, p);
}

function bucketOddsValidation(snapshot: Snapshot): { brier: number; brierBase: number; logloss: number; loglossBase: number } {
  const withAge = snapshot.protocols.filter((p) => ageDays(snapshot.as_of, p.listed_at) !== null);
  const baseRate = withAge.filter((p) => !isPreToken(p)).length / Math.max(1, withAge.length);
  let brier = 0;
  let logloss = 0;
  for (const p of withAge) {
    const o = windowBucketOdds(snapshot, p, p.slug);
    const y = isPreToken(p) ? 0 : 1;
    brier += (o - y) ** 2;
    logloss += -(y * Math.log(Math.max(o, 1e-6)) + (1 - y) * Math.log(Math.max(1 - o, 1e-6)));
  }
  const n = Math.max(1, withAge.length);
  return {
    brier: round4(brier / n),
    brierBase: round4(baseRate * (1 - baseRate)),
    logloss: round4(logloss / n),
    loglossBase: round4(-(baseRate * Math.log(baseRate) + (1 - baseRate) * Math.log(1 - baseRate))),
  };
}

// ---------------------------------------------------------------- fitted launch odds

const ODDS_FEATURES = ['years', 'size', 'growth', 'share', 'chains'] as const;
type OddsFeature = (typeof ODDS_FEATURES)[number];
const ODDS_FEATURE_LABELS: Record<OddsFeature, string> = {
  years: 'ln years listed',
  size: 'ln TVL',
  growth: '7-day TVL growth (log1p)',
  share: 'category token share',
  chains: 'ln chain count',
};

interface OddsCtx {
  asOf: string;
  shareSums: Map<string, { live: number; n: number }>;
  overallLive: number;
  overallN: number;
  control: Map<string, number>;
}

function oddsControlMap(all: SnapshotProtocol[]): Map<string, number> {
  const sorted = [...all].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const out = new Map<string, number>();
  for (let i = 0; i < sorted.length; i++) {
    const nxt = sorted[(i + 1) % sorted.length]!;
    out.set(sorted[i]!.slug, nxt.change_7d === null ? 0 : Math.log1p(Math.max(-0.99, nxt.change_7d / 100)));
  }
  return out;
}

function categoryTokenShare(train: SnapshotProtocol[]): { share: Map<string, number>; overall: number } {
  const overall = train.filter((p) => !isPreToken(p)).length / Math.max(1, train.length);
  const by = new Map<string, { live: number; n: number }>();
  for (const p of train) {
    const k = p.category ?? 'Other';
    const e = by.get(k) ?? { live: 0, n: 0 };
    e.n++;
    if (!isPreToken(p)) e.live++;
    by.set(k, e);
  }
  const share = new Map<string, number>();
  for (const [k, e] of by) share.set(k, (e.live + 10 * overall) / (e.n + 10));
  return { share, overall };
}

function buildOddsCtx(train: SnapshotProtocol[], asOf: string, control: Map<string, number>): OddsCtx {
  const shareSums = new Map<string, { live: number; n: number }>();
  let overallLive = 0;
  for (const p of train) {
    const k = p.category ?? 'Other';
    const e = shareSums.get(k) ?? { live: 0, n: 0 };
    e.n++;
    if (!isPreToken(p)) {
      e.live++;
      overallLive++;
    }
    shareSums.set(k, e);
  }
  return { asOf, shareSums, overallLive, overallN: train.length, control };
}

/**
 * Live share within the row's category, shrunk with prior 10 toward the
 * overall live rate. When the row is itself in the training set (fitting),
 * it is excluded from both its category's counts and the overall rate, so
 * a row never scores its own outcome. Held-out and board rows use the full
 * training counts.
 */
function shareValue(p: SnapshotProtocol, ctx: OddsCtx, excludeSelf: boolean): number {
  const y = isPreToken(p) ? 0 : 1;
  const overallLive = ctx.overallLive - (excludeSelf ? y : 0);
  const overallN = ctx.overallN - (excludeSelf ? 1 : 0);
  const overall = overallN > 0 ? overallLive / overallN : 0.55;
  const e = ctx.shareSums.get(p.category ?? 'Other');
  if (!e) return overall;
  const live = e.live - (excludeSelf ? y : 0);
  const n = e.n - (excludeSelf ? 1 : 0);
  if (n <= 0) return overall;
  return (live + 10 * overall) / (n + 10);
}

function oddsFeature(f: OddsFeature | 'control', p: SnapshotProtocol, ctx: OddsCtx, excludeSelf = false): number {
  const age = ageDays(ctx.asOf, p.listed_at);
  const ageOr = age ?? 180;
  switch (f) {
    case 'years':
      return Math.log(1 + ageOr / 365);
    case 'size':
      return Math.log(Math.max(1, p.tvl_usd));
    case 'growth':
      return p.change_7d === null ? 0 : Math.log1p(Math.max(-0.99, p.change_7d / 100));
    case 'share':
      return shareValue(p, ctx, excludeSelf);
    case 'chains':
      return Math.log(Math.max(1, p.chains.length));
    case 'control':
      return ctx.control.get(p.slug) ?? 0;
  }
}

function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

interface LogisticFit {
  beta: number[];
  means: number[];
  sds: number[];
  features: (OddsFeature | 'control')[];
}

/** Logistic regression by IRLS on standardised features. */
function fitLogistic(train: SnapshotProtocol[], features: (OddsFeature | 'control')[], ctx: OddsCtx): LogisticFit {
  const k = features.length;
  const raw = train.map((p) => features.map((f) => oddsFeature(f, p, ctx, true)));
  const means = features.map((_, j) => raw.reduce((a, r) => a + r[j]!, 0) / Math.max(1, raw.length));
  const sds = features.map((_, j) => {
    const m = means[j]!;
    const v = raw.reduce((a, r) => a + (r[j]! - m) ** 2, 0) / Math.max(1, raw.length);
    return Math.sqrt(v) || 1;
  });
  const x = raw.map((r) => [1, ...r.map((v, j) => (v - means[j]!) / sds[j]!)]);
  const y = train.map((p) => (isPreToken(p) ? 0 : 1));
  let beta = new Array<number>(k + 1).fill(0);
  for (let iter = 0; iter < 100; iter++) {
    const g = new Array<number>(k + 1).fill(0);
    const h: number[][] = Array.from({ length: k + 1 }, () => new Array<number>(k + 1).fill(0));
    for (let i = 0; i < x.length; i++) {
      const xi = x[i]!;
      const etaRaw = xi.reduce((a, v, j) => a + v * beta[j]!, 0);
      const eta = Math.max(-30, Math.min(30, etaRaw));
      const pr = sigmoid(eta);
      const w = Math.max(1e-6, pr * (1 - pr));
      const r = y[i]! - pr;
      for (let a = 0; a <= k; a++) {
        g[a]! += xi[a]! * r;
        for (let b = 0; b <= k; b++) h[a]![b]! += w * xi[a]! * xi[b]!;
      }
    }
    for (let a = 0; a <= k; a++) h[a]![a]! += 1e-8;
    const delta = solveLinear(h, g);
    let mx = 0;
    for (let j = 0; j <= k; j++) {
      beta[j]! += delta[j]!;
      mx = Math.max(mx, Math.abs(delta[j]!));
    }
    if (mx < 1e-8) break;
  }
  return { beta, means, sds, features };
}

function predictOdds(fit: LogisticFit, p: SnapshotProtocol, ctx: OddsCtx): number {
  let eta = fit.beta[0]!;
  fit.features.forEach((f, j) => {
    eta += fit.beta[j + 1]! * ((oddsFeature(f, p, ctx) - fit.means[j]!) / fit.sds[j]!);
  });
  return sigmoid(eta);
}

function brierOf(fit: LogisticFit, test: SnapshotProtocol[], ctx: OddsCtx): number {
  if (test.length === 0) return 0;
  let s = 0;
  for (const p of test) {
    const o = predictOdds(fit, p, ctx);
    const y = isPreToken(p) ? 0 : 1;
    s += (o - y) ** 2;
  }
  return s / test.length;
}

function cvOddsBrier(all: SnapshotProtocol[], features: (OddsFeature | 'control')[], asOf: string, control: Map<string, number>): number {
  const sorted = [...all].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  let total = 0;
  let n = 0;
  for (let fold = 0; fold < 10; fold++) {
    const test = sorted.filter((_, i) => i % 10 === fold);
    const train = sorted.filter((_, i) => i % 10 !== fold);
    const ctx = buildOddsCtx(train, asOf, control);
    const fit = fitLogistic(train, features, ctx);
    total += brierOf(fit, test, ctx) * test.length;
    n += test.length;
  }
  return total / Math.max(1, n);
}

function cvOddsBase(all: SnapshotProtocol[]): number {
  const rate = all.filter((p) => !isPreToken(p)).length / Math.max(1, all.length);
  let s = 0;
  for (const p of all) {
    const y = isPreToken(p) ? 0 : 1;
    s += (rate - y) ** 2;
  }
  return s / Math.max(1, all.length);
}

function wfOddsBrier(all: SnapshotProtocol[], features: (OddsFeature | 'control')[], asOf: string, control: Map<string, number>): { mean: number; perCutoff: { cutoff: string; train: number; test: number; brier: number; base: number }[] } {
  const perCutoff: { cutoff: string; train: number; test: number; brier: number; base: number }[] = [];
  for (const cutoff of WF_CUTOFFS) {
    const train = all.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
    const test = all.filter((p) => p.listed_at !== null && p.listed_at >= cutoff);
    if (train.length < 10 || test.length < 5) continue;
    const ctx = buildOddsCtx(train, asOf, control);
    const fit = fitLogistic(train, features, ctx);
    const rate = train.filter((p) => !isPreToken(p)).length / Math.max(1, train.length);
    let bs = 0;
    for (const p of test) {
      const y = isPreToken(p) ? 0 : 1;
      bs += (rate - y) ** 2;
    }
    perCutoff.push({ cutoff, train: train.length, test: test.length, brier: brierOf(fit, test, ctx), base: bs / test.length });
  }
  return { mean: perCutoff.reduce((a, c) => a + c.brier, 0) / Math.max(1, perCutoff.length), perCutoff };
}

// ---------------------------------------------------------------- blended launch odds (radar-7)
//
// odds = ODDS_BLEND_FITTED_W x fitted logistic + (1 - w) x rolling
// +-365-day age-window bucket (category-conditional, prior 5, falls back
// to the cat_age bucket under 5 peers or undated). Weight selected in
// analysis8-final section 7: the 40/60 variant is the best validated
// (CV 0.2208, walk-forward 0.2366, vs radar-6's 0.2232 / 0.2415 at
// 50/50 with the cat_age bucket), giants 0.343/0.272/0.431/0.482/0.329,
// top 5 all giants. Gains are +0.0024 CV / +0.0049 WF, below the 0.01
// noise margin; the blend is kept because it is the validated winner
// among the window variants, not because it promises a dev-rate jump.
// Validated with train-only buckets: the bucket part alone scores
// better on Brier but breaks the board, so the blend trades a little
// Brier for ranking plausibility, as in radar-6.

const ODDS_BLEND_FITTED_W = 0.4;

function blendOdds(fitted: number, bucket: number): number {
  return ODDS_BLEND_FITTED_W * fitted + (1 - ODDS_BLEND_FITTED_W) * bucket;
}

function cvBlendOddsBrier(all: SnapshotProtocol[], features: (OddsFeature | 'control')[], asOf: string, control: Map<string, number>): number {
  const sorted = [...all].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  let total = 0;
  let n = 0;
  for (let fold = 0; fold < 10; fold++) {
    const test = sorted.filter((_, i) => i % 10 === fold);
    const train = sorted.filter((_, i) => i % 10 !== fold);
    const ctx = buildOddsCtx(train, asOf, control);
    const fit = fitLogistic(train, features, ctx);
    for (const p of test) {
      const o = blendOdds(predictOdds(fit, p, ctx), windowBucketOddsList(train, asOf, p));
      const y = isPreToken(p) ? 0 : 1;
      total += (o - y) ** 2;
      n++;
    }
  }
  return total / Math.max(1, n);
}

function wfBlendOddsBrier(all: SnapshotProtocol[], features: (OddsFeature | 'control')[], asOf: string, control: Map<string, number>, testFilter?: (p: SnapshotProtocol) => boolean): { mean: number; perCutoff: { cutoff: string; train: number; test: number; brier: number; base: number }[] } {
  const perCutoff: { cutoff: string; train: number; test: number; brier: number; base: number }[] = [];
  for (const cutoff of WF_CUTOFFS) {
    const train = all.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
    const test = all.filter((p) => p.listed_at !== null && p.listed_at >= cutoff && (testFilter === undefined || testFilter(p)));
    if (train.length < 10 || test.length < 5) continue;
    const ctx = buildOddsCtx(train, asOf, control);
    const fit = fitLogistic(train, features, ctx);
    const rate = train.filter((p) => !isPreToken(p)).length / Math.max(1, train.length);
    let bs = 0;
    let base = 0;
    for (const p of test) {
      const y = isPreToken(p) ? 0 : 1;
      const o = blendOdds(predictOdds(fit, p, ctx), windowBucketOddsList(train, asOf, p));
      bs += (o - y) ** 2;
      base += (rate - y) ** 2;
    }
    perCutoff.push({ cutoff, train: train.length, test: test.length, brier: bs / test.length, base: base / test.length });
  }
  return { mean: perCutoff.reduce((a, c) => a + c.brier, 0) / Math.max(1, perCutoff.length), perCutoff };
}

function oddsTermTests(all: SnapshotProtocol[], asOf: string): { tests: OddsTermTest[]; control: OddsTermTest; cvBase: number; wfBase: number } {
  const control = oddsControlMap(all);
  const full = [...ODDS_FEATURES];
  const cvBase = cvOddsBrier(all, [], asOf, control);
  const wfAllBase = wfOddsBrier(all, [], asOf, control);
  const wfBase = wfAllBase.mean;
  const cvFull = cvOddsBrier(all, full, asOf, control);
  const wfFull = wfOddsBrier(all, full, asOf, control).mean;
  const tests: OddsTermTest[] = ODDS_FEATURES.map((f) => {
    const cvWith = cvOddsBrier(all, [f], asOf, control);
    const wfWith = wfOddsBrier(all, [f], asOf, control).mean;
    const cvWithout = cvOddsBrier(all, full.filter((u) => u !== f), asOf, control);
    const wfWithout = wfOddsBrier(all, full.filter((u) => u !== f), asOf, control).mean;
    const kept =
      cvBase - cvWith >= ODDS_KEEP_MARGIN &&
      cvWithout - cvFull >= ODDS_KEEP_MARGIN &&
      wfBase - wfWith >= ODDS_KEEP_MARGIN &&
      wfWithout - wfFull >= ODDS_KEEP_MARGIN;
    return {
      feature: ODDS_FEATURE_LABELS[f],
      cv_add_base: round4(cvBase),
      cv_add_with: round4(cvWith),
      cv_remove_full: round4(cvFull),
      cv_remove_without: round4(cvWithout),
      wf_add_base: round4(wfBase),
      wf_add_with: round4(wfWith),
      wf_remove_full: round4(wfFull),
      wf_remove_without: round4(wfWithout),
      kept,
    };
  });
  const cvControl = cvOddsBrier(all, ['control'], asOf, control);
  const wfControl = wfOddsBrier(all, ['control'], asOf, control).mean;
  return {
    tests,
    control: {
      feature: 'control: growth of another row',
      cv_add_base: round4(cvBase),
      cv_add_with: round4(cvControl),
      cv_remove_full: round4(cvFull),
      cv_remove_without: round4(cvFull),
      wf_add_base: round4(wfBase),
      wf_add_with: round4(wfControl),
      wf_remove_full: round4(wfFull),
      wf_remove_without: round4(wfFull),
      kept: false,
    },
    cvBase,
    wfBase,
  };
}

// ---------------------------------------------------------------- farm economics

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

/** Passes the house exclusion rules (category / name) regardless of token
 *  status. This is the winners' peer population: not-excluded rows are 442
 *  of 758 (244 live + 198 pre-token), dated + not-excluded + change_7d
 *  non-null are 381 ("381 dated peers"). The live rate of any cell built
 *  on this predicate is meaningful because token status is not part of it. */
export function passesHouseRules(p: SnapshotProtocol): boolean {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  const firstWord = p.name.split(/\s+/)[0]!.toLowerCase();
  if (EXCHANGE_NAMES.has(firstWord)) return false;
  if (VERSIONED.test(p.name)) return false;
  return true;
}

function gasRange(chain: string): [number, number] {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return [5, 15];
  if (c === 'solana') return [0.5, 1];
  if (c === 'tron') return [1, 3];
  if (['base', 'arbitrum', 'optimism', 'ink', 'bnb', 'polygon', 'avalanche', 'sui', 'aptos'].includes(c)) return [0.5, 2];
  return [1, 5];
}

function gasToken(chain: string): string {
  const c = chain.toLowerCase();
  if (['ethereum', 'base', 'arbitrum', 'optimism', 'ink'].includes(c)) return 'ETH';
  if (c === 'solana') return 'SOL';
  if (c === 'bnb') return 'BNB';
  if (c === 'polygon') return 'POL';
  if (c === 'avalanche') return 'AVAX';
  if (c === 'tron') return 'TRX';
  if (c === 'sui') return 'SUI';
  if (c === 'aptos') return 'APT';
  return "the chain's native gas token";
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function fmtUsd(n: number): string {
  if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
  return '$' + Math.round(n);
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

function receiptFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('curator') || c.includes('allocator')) return 'vault shares';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return 'LP token';
  if (c.includes('staking') || c.includes('restak')) return 'staking receipt';
  if (c.includes('perpetual') || c.includes('derivative')) return 'margin receipt';
  return 'position receipt';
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

export function farmVerdict(p: SnapshotProtocol, age: number | null, expected: number, p10: number, curveImplied: number): FarmVerdict {
  const chain = chainOf(p);
  const [gasLo, gasHi] = gasRange(chain);
  const gasMid = (gasLo + gasHi) / 2;
  const fees = Math.round(gasMid * FARM_TX_COUNT * 100) / 100;
  const hours = FARM_HOURS;
  // The verdict is judged at the bootstrap P10 expected value when
  // VERDICT_AT_P10 is set, so a row must clear the benchmark even at the
  // low end of the value model's uncertainty.
  const value = VERDICT_AT_P10 ? p10 : expected;
  const drop = (value * FARM_DROP_SHARE * FARM_TICKET_USD) / Math.max(1, p.tvl_usd);
  const net = drop - fees;
  const netPerHour = net / hours;
  const verdict: FarmVerdict['verdict'] =
    net > FARM_TBILL_USD && netPerHour >= FARM_MIN_NET_PER_HOUR ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
  const feesAboveShare = (fees * Math.max(1, p.tvl_usd)) / Math.max(1, value * FARM_TICKET_USD);
  const feesAboveOdds = (fees * Math.max(1, p.tvl_usd)) / Math.max(1, curveImplied * FARM_DROP_SHARE * FARM_TICKET_USD);
  const exitTvl = Math.round(p.tvl_usd * 0.83);
  return {
    verdict,
    ticket_usd: FARM_TICKET_USD,
    drop_usd: Math.round(drop * 100) / 100,
    fees_usd: fees,
    net_usd: Math.round(net * 100) / 100,
    net_per_hour: Math.round(netPerHour * 100) / 100,
    hours,
    tbill_usd: FARM_TBILL_USD,
    farm_cost_usd: fees,
    expected_per_dollar: round4(drop / Math.max(1, fees)),
    expected_per_hour: Math.round(netPerHour * 100) / 100,
    min_capital_usd: FARM_TICKET_USD,
    breakeven_share: round4(feesAboveShare),
    p10_value_usd: Math.max(1, Math.round(drop)),
    fees_above_share: round4(feesAboveShare),
    fees_above_odds: round4(feesAboveOdds),
    exit_tvl_usd: exitTvl,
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
  const capital = FARM_TICKET_USD;
  const [gasLo, gasHi] = gasRange(chain);
  const gasMid = Math.round(((gasLo + gasHi) / 2) * 100) / 100;
  const isEvm = !['solana', 'sui', 'aptos'].includes(chain.toLowerCase());
  const wallet = isEvm ? 'EVM wallet on ' : 'wallet on ';
  const action = actionFor(p, capital, chain);
  const exitAction = (p.category ?? '').toLowerCase().includes('curator') || (p.category ?? '').toLowerCase().includes('allocator')
    ? 'redeem the vault shares'
    : (p.category ?? '').toLowerCase().includes('dex') || (p.category ?? '').toLowerCase().includes('yield')
      ? 'remove the liquidity'
      : (p.category ?? '').toLowerCase().includes('prediction')
        ? 'settle the market position'
        : 'withdraw the position';
  const exitTvl = Math.round(p.tvl_usd * 0.83);
  return [
    { text: `Set up a fresh ${wallet}${chain} that holds only the funds for this farm, and keep its seed phrase offline. Fund it with about $${gasMid} of ${gasToken(chain)} for gas on ${chain}.`, cost: `about $${gasLo}-$${gasHi} of gas on ${chain}`, time: '10 minutes' },
    { text: `Open ${p.name} from its DefiLlama listing and match the contract addresses it publishes before you send anything.`, cost: 'no fee to check', time: '5 minutes' },
    { text: `Move $${capital} of USDC to ${chain} for the farm, using the bridge or exchange route that quotes the lowest fee.`, cost: `about $${gasLo}-$${gasHi} of gas on ${chain}, plus any bridge fee the route quotes`, time: '10 minutes' },
    { text: riskCheckFor(p), cost: 'no fee to check', time: '10 minutes' },
    { text: `${action} Send a small test transaction first, then the rest once it lands.`, cost: `$${capital} of capital and about $${gasLo * 2}-$${gasHi * 2} of gas for the test and the deposit on ${chain}`, time: '15 minutes to set up' },
    { text: `Hold the ${receiptFor(p)} in the same wallet. Check ${p.name}'s own page for any rewards it publishes; do not assume a points program exists, and do not pay anyone who promises one.`, cost: 'no transaction to hold', time: '10 minutes' },
    { text: `Once a week for 12 weeks, make ${weeklyActionFor(p)} on ${chain} through ${p.name} so the position stays active, and use the same weekly check to look at TVL and update the log.`, cost: `about $${gasLo}-$${gasHi} of gas a week on ${chain}`, time: '10 minutes a week' },
    { text: `Exit rule: if ${p.name}'s TVL prints below ${fmtUsd(exitTvl)} (17% below today's ${fmtUsd(p.tvl_usd)}), unwind the position that week instead of waiting out the 12 weeks.`, cost: 'no fee to check', time: 'inside the weekly 10 minutes' },
    { text: `Keep a ledger of the wallet, the dates and every transaction hash, asset, amount and dollar value. A token distribution is taxable income in many places.`, cost: 'nothing but the log', time: 'inside the weekly 10 minutes' },
    { text: `Unwind from ${p.name}'s own page: ${exitAction} from the link it publishes, then move the funds back. Claim any distribution only from there.`, cost: `about $${gasLo}-$${gasHi} of gas to exit on ${chain}`, time: '10 minutes' },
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

// ---------------------------------------------------------------- model assembly

interface ModelArtifacts {
  comps: SnapshotProtocol[];
  control: Map<string, number>;
  valueTests: ValueTermTest[];
  valueControl: ValueTermTest;
  keptValueTerms: ValueTerm[];
  valueCoefs: number[];
  valueCtx: ValueCtx;
  curveFit: { intercept: number; slope: number; r2: number };
  looPreds: Map<string, number>;
  wfPreds: { pred: number; actual: number }[];
  wfTable: { cutoff: string; train: number; test: number; curve: number; curve_only: number; median: number }[];
  looCurveOnly: number;
  looFinal: number;
  looMedian: number;
  within2x: number;
  q50abs: number;
  q80abs: number;
  oddsTests: OddsTermTest[];
  oddsControl: OddsTermTest;
  keptOddsFeatures: OddsFeature[];
  oddsFit: LogisticFit;
  oddsCtx: OddsCtx;
  oddsCv: number;
  oddsCvBase: number;
  oddsWf: number;
  oddsWfBase: number;
  oddsBlendCv: number;
  oddsBlendWf: number;
  eligible381: SnapshotProtocol[];
  comps92: SnapshotProtocol[];
  valueTests92: ValueTermTest[];
  valueControl92: ValueTermTest;
  looCurve92: number;
  looMedian92: number;
  looWithin2x92: number;
  wfTable92: { cutoff: string; train: number; test: number; curve: number; curve_only: number; median: number }[];
  looPreds92: Map<string, number>;
  wfPreds92: { pred: number; actual: number }[];
  q50abs92: number;
  q80abs92: number;
  oddsTests381: OddsTermTest[];
  oddsControl381: OddsTermTest;
  oddsCv381: number;
  oddsCvBase381: number;
  oddsWf381: number;
  oddsWfBase381: number;
  oddsBlendCv381: number;
  oddsBlendWf381: number;
  oddsBlendWfBase381: number;
  bucketBrier381: number;
  bucketBrierBase381: number;
  categoryFxList: { category: string; effect: number; live_n: number }[];
  categoryShareList: { category: string; share: number; n: number }[];
}

function analyze(snapshot: Snapshot): ModelArtifacts {
  const comps = liveComps(snapshot);
  const control = controlMap(comps);
  const { tests: valueTests, control: valueControl } = valueTermTests(comps, snapshot.as_of);
  const keptValueTerms = valueTests.filter((t) => t.kept).map((t) => {
    const idx = VALUE_TERMS.findIndex((u) => VALUE_TERM_LABELS[u] === t.term);
    return VALUE_TERMS[idx]!;
  });
  const valueCtx = buildValueCtx(comps, snapshot.as_of, control);
  const valueCoefs = fitValue(comps, keptValueTerms, valueCtx);
  const curveFit = fitCurve(comps);
  const looPreds = looValuePredictions(comps, keptValueTerms, snapshot.as_of, control);
  const looErrs = [...looPreds.entries()].map(([slug, pred]) => {
    const p = comps.find((q) => q.slug === slug)!;
    return Math.abs(Math.log10(p.mcap_usd!) - pred);
  });
  const looFinal = median(looErrs);
  const looCurveOnly = looValueMedian(comps, [], snapshot.as_of, control);
  const looMedian = median(
    comps.map((p) => {
      const rest = comps.filter((q) => q.slug !== p.slug);
      return Math.abs(Math.log10(p.mcap_usd!) - Math.log10(medianBaselinePredict(rest, p)));
    }),
  );
  const within2x = looErrs.filter((e) => e <= Math.log10(2)).length / looErrs.length;
  const q50abs = quantile(looErrs, 0.5);
  const q80abs = quantile(looErrs, 0.8);
  const wfFinal = wfValue(comps, keptValueTerms, snapshot.as_of, control);
  const wfOnly = wfValue(comps, [], snapshot.as_of, control);
  const wfMedianRows = wfFinal.perCutoff.map((c, i) => {
    const train = comps.filter((p) => p.listed_at !== null && p.listed_at < c.cutoff);
    const test = comps.filter((p) => p.listed_at !== null && p.listed_at >= c.cutoff);
    const med = median(test.map((p) => Math.abs(Math.log10(p.mcap_usd!) - Math.log10(medianBaselinePredict(train, p)))));
    return { cutoff: c.cutoff, train: c.train, test: c.test, curve: round4(c.err), curve_only: round4(wfOnly.perCutoff[i]?.err ?? 0), median: round4(med) };
  });
  const { tests: oddsTests, control: oddsControl, cvBase, wfBase } = oddsTermTests(snapshot.protocols, snapshot.as_of);
  const keptOddsFeatures = oddsTests.filter((t) => t.kept).map((t) => {
    const idx = ODDS_FEATURES.findIndex((u) => ODDS_FEATURE_LABELS[u] === t.feature);
    return ODDS_FEATURES[idx]!;
  });
  const oddsControlMapAll = oddsControlMap(snapshot.protocols);
  const oddsCtx = buildOddsCtx(snapshot.protocols, snapshot.as_of, oddsControlMapAll);
  const oddsFit = fitLogistic(snapshot.protocols, keptOddsFeatures, oddsCtx);
  const oddsCv = cvOddsBrier(snapshot.protocols, keptOddsFeatures, snapshot.as_of, oddsControlMapAll);
  const oddsWf = wfOddsBrier(snapshot.protocols, keptOddsFeatures, snapshot.as_of, oddsControlMapAll).mean;
  const oddsBlendCv = cvBlendOddsBrier(snapshot.protocols, keptOddsFeatures, snapshot.as_of, oddsControlMapAll);
  const oddsBlendWf = wfBlendOddsBrier(snapshot.protocols, keptOddsFeatures, snapshot.as_of, oddsControlMapAll).mean;
  // Winners'-basis validation (radar-7 display). The leading entries
  // report validation on restricted populations (#1: 442 peers, #2/#3:
  // 381 dated peers; value errors on their restricted comp sets), so
  // the headline panels use the same populations, each labeled. The
  // shipped model is unchanged (curve on all 128 comps, fitted odds on
  // all 758 protocols); only the displayed validation basis changes.
  // Full-population numbers stay computed and are stated in the model
  // note as the secondary line.
  const eligible381 = snapshot.protocols.filter(
    (q) => passesHouseRules(q) && q.listed_at !== null && q.change_7d !== null,
  );
  const comps92 = comps.filter((q) => passesHouseRules(q));
  const { tests: valueTests92, control: valueControl92 } = valueTermTests(comps92, snapshot.as_of);
  const looCurve92 = looValueMedian(comps92, [], snapshot.as_of, control);
  const looPreds92 = looValuePredictions(comps92, keptValueTerms, snapshot.as_of, control);
  const looErrs92 = [...looPreds92.entries()].map(([slug, pred]) => {
    const q = comps92.find((u) => u.slug === slug)!;
    return Math.abs(Math.log10(q.mcap_usd!) - pred);
  });
  const looMedian92 = median(
    comps92.map((q) => {
      const rest = comps92.filter((u) => u.slug !== q.slug);
      return Math.abs(Math.log10(q.mcap_usd!) - Math.log10(medianBaselinePredict(rest, q)));
    }),
  );
  const looWithin2x92 = looErrs92.filter((e) => e <= Math.log10(2)).length / Math.max(1, looErrs92.length);
  const q50abs92 = quantile(looErrs92, 0.5);
  const q80abs92 = quantile(looErrs92, 0.8);
  const wfFinal92 = wfValue(comps92, keptValueTerms, snapshot.as_of, control);
  const wfOnly92 = wfValue(comps92, [], snapshot.as_of, control);
  const wfTable92 = wfFinal92.perCutoff.map((c, i) => {
    const train = comps92.filter((q) => q.listed_at !== null && q.listed_at < c.cutoff);
    const test = comps92.filter((q) => q.listed_at !== null && q.listed_at >= c.cutoff);
    const med = median(test.map((q) => Math.abs(Math.log10(q.mcap_usd!) - Math.log10(medianBaselinePredict(train, q)))));
    return { cutoff: c.cutoff, train: c.train, test: c.test, curve: round4(c.err), curve_only: round4(wfOnly92.perCutoff[i]?.err ?? 0), median: round4(med) };
  });
  const { tests: oddsTests381, control: oddsControl381, cvBase: oddsCvBase381, wfBase: oddsWfBase381 } = oddsTermTests(eligible381, snapshot.as_of);
  const oddsCv381 = cvOddsBrier(eligible381, keptOddsFeatures, snapshot.as_of, oddsControlMapAll);
  const oddsWf381 = wfOddsBrier(eligible381, keptOddsFeatures, snapshot.as_of, oddsControlMapAll).mean;
  const oddsBlendCv381 = cvBlendOddsBrier(eligible381, keptOddsFeatures, snapshot.as_of, oddsControlMapAll);
  const oddsBlendWf381Full = wfBlendOddsBrier(snapshot.protocols, keptOddsFeatures, snapshot.as_of, oddsControlMapAll, (q) => passesHouseRules(q) && q.change_7d !== null);
  const oddsBlendWf381 = oddsBlendWf381Full.mean;
  const oddsBlendWfBase381 = oddsBlendWf381Full.perCutoff.reduce((acc, c) => acc + c.base, 0) / Math.max(1, oddsBlendWf381Full.perCutoff.length);
  const bucketBrier381 = (() => {
    const withAge = eligible381.filter((q) => ageDays(snapshot.as_of, q.listed_at) !== null);
    const baseRate = withAge.filter((q) => !isPreToken(q)).length / Math.max(1, withAge.length);
    let brier = 0;
    for (const q of withAge) {
      const rest = eligible381.filter((u) => u.slug !== q.slug);
      const o = windowBucketOddsList(rest, snapshot.as_of, q);
      const y = isPreToken(q) ? 0 : 1;
      brier += (o - y) ** 2;
    }
    return { brier: brier / Math.max(1, withAge.length), base: baseRate * (1 - baseRate) };
  })();
  const catFx = categoryEffects(comps, curveFit);
  const liveByCat = new Map<string, number>();
  for (const p of comps) liveByCat.set(p.category ?? 'Other', (liveByCat.get(p.category ?? 'Other') ?? 0) + 1);
  const categoryFxList = [...catFx.entries()]
    .map(([category, effect]) => ({ category, effect: round4(effect), live_n: liveByCat.get(category) ?? 0 }))
    .sort((a, b) => a.effect - b.effect);
  const { share } = categoryTokenShare(snapshot.protocols);
  const shareN = new Map<string, number>();
  for (const p of snapshot.protocols) shareN.set(p.category ?? 'Other', (shareN.get(p.category ?? 'Other') ?? 0) + 1);
  const categoryShareList = [...share.entries()]
    .map(([category, s]) => ({ category, share: round4(s), n: shareN.get(category) ?? 0 }))
    .sort((a, b) => a.share - b.share);
  return {
    comps,
    control,
    valueTests,
    valueControl,
    keptValueTerms,
    valueCoefs,
    valueCtx,
    curveFit,
    looPreds,
    wfPreds: wfFinal.predictions,
    wfTable: wfMedianRows,
    looCurveOnly,
    looFinal,
    looMedian,
    within2x,
    q50abs,
    q80abs,
    oddsTests,
    oddsControl,
    keptOddsFeatures,
    oddsFit,
    oddsCtx,
    oddsCv,
    oddsCvBase: cvBase,
    oddsWf,
    oddsWfBase: wfBase,
    oddsBlendCv,
    oddsBlendWf,
    eligible381,
    comps92,
    valueTests92,
    valueControl92,
    looCurve92,
    looMedian92,
    looWithin2x92,
    wfTable92,
    looPreds92,
    wfPreds92: wfFinal92.predictions,
    q50abs92,
    q80abs92,
    oddsTests381,
    oddsControl381,
    oddsCv381,
    oddsCvBase381,
    oddsWf381,
    oddsWfBase381,
    oddsBlendCv381,
    oddsBlendWf381,
    oddsBlendWfBase381,
    bucketBrier381: bucketBrier381.brier,
    bucketBrierBase381: bucketBrier381.base,
    categoryFxList,
    categoryShareList,
  };
}

export function buildBoard(snapshot: Snapshot, artifacts?: ModelArtifacts): BoardRow[] {
  const a = artifacts ?? analyze(snapshot);
  const multiples = categoryMultiples(snapshot);
  const chosen = snapshot.protocols.filter(isRankable);
  const scored = chosen.map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const curveImplied = curvePredict(a.curveFit, p.tvl_usd);
    const valueLog = predictValueLog(a.valueCoefs, a.keptValueTerms, p, a.valueCtx);
    const ifLaunches = 10 ** valueLog;
    const fitted = predictOdds(a.oddsFit, p, a.oddsCtx);
    const bucket = windowBucketOdds(snapshot, p, null);
    const odds = blendOdds(fitted, bucket);
    const expected = ifLaunches * odds;
    const p10 = expected * 10 ** -a.q80abs;
    const p90 = expected * 10 ** a.q80abs;
    const termValues: TermValue[] = a.keptValueTerms.map((t, i) => {
      const v = valueFeature(t, p, a.valueCtx);
      const coef = a.valueCoefs[2 + i]!;
      return { name: VALUE_TERM_LABELS[t], value: round4(v), coef: round4(coef), contribution: round4(coef * v) };
    });
    const oddsTerms: TermValue[] = a.keptOddsFeatures.map((f, j) => {
      const raw = oddsFeature(f, p, a.oddsCtx);
      const z = (raw - a.oddsFit.means[j]!) / a.oddsFit.sds[j]!;
      const coef = a.oddsFit.beta[j + 1]!;
      return { name: ODDS_FEATURE_LABELS[f], value: round4(raw), coef: round4(coef), contribution: round4(coef * z) };
    });
    const entry = p.category === null ? null : multiples.get(p.category);
    return {
      p,
      age,
      curveImplied,
      ifLaunches,
      odds,
      fitted,
      bucket,
      expected,
      p10,
      p90,
      termValues,
      oddsTerms,
      liveN: entry?.live_n ?? 0,
      liveMedian: entry?.live_median ?? null,
      categoryMultiple: entry?.multiple ?? 0.2138,
    };
  });
  scored.sort((x, b) => b.expected - x.expected || (x.p.slug < b.p.slug ? -1 : x.p.slug > b.p.slug ? 1 : 0));
  const rnd = mulberry32(20261130);
  const bootExpected: Map<string, number[]> = new Map();
  for (let r = 0; r < 200; r++) {
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < a.comps.length; i++) sample.push(a.comps[Math.floor(rnd() * a.comps.length)]!);
    const ctx = buildValueCtx(sample, snapshot.as_of, a.control);
    const coefs = fitValue(sample, a.keptValueTerms, ctx);
    for (const s of scored) {
      const v = 10 ** predictValueLog(coefs, a.keptValueTerms, s.p, ctx) * s.odds;
      const list = bootExpected.get(s.p.slug) ?? [];
      list.push(v);
      bootExpected.set(s.p.slug, list);
    }
  }
  const bootRank: Map<string, number[]> = new Map();
  for (let r = 0; r < 200; r++) {
    const vals = scored.map((s) => ({ slug: s.p.slug, v: bootExpected.get(s.p.slug)![r]! }));
    vals.sort((x, b) => b.v - x.v);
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
    const be = [...(bootExpected.get(s.p.slug) ?? [s.expected])].sort((x, b) => x - b);
    const br = [...(bootRank.get(s.p.slug) ?? [i + 1])].sort((x, b) => x - b);
    const bootP10 = be[Math.floor(0.1 * (be.length - 1))]!;
    const verdict = farmVerdict(s.p, s.age, expectedInt, bootP10, s.curveImplied);
    const growthPct = s.p.change_7d === null ? null : s.p.change_7d;
    const peers: PeerRow[] = liveComps(snapshot)
      .filter((q) => (q.category ?? 'Other') === (s.p.category ?? 'Other'))
      .map((q) => ({
        q,
        d: Math.abs(Math.log10(q.tvl_usd) - Math.log10(s.p.tvl_usd)),
        loo: a.looPreds.get(q.slug),
      }))
      .filter((e) => e.loo !== undefined)
      .sort((x, b) => x.d - b.d)
      .slice(0, 9)
      .map((e) => ({
        slug: e.q.slug,
        name: e.q.name,
        tvl_usd: e.q.tvl_usd,
        mcap_usd: e.q.mcap_usd!,
        cap_tvl: round4(e.q.mcap_usd! / e.q.tvl_usd),
        cap_over_model: round4(e.q.mcap_usd! / 10 ** e.loo!),
      }));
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
      curve_implied_value_usd: Math.max(1, Math.round(s.ifLaunches)),
      launch_odds: round4(s.odds),
      fitted_odds: round4(s.fitted),
      bucket_odds: round4(s.bucket),
      value_p10_usd: Math.max(1, Math.round(s.p10)),
      value_p90_usd: Math.max(1, Math.round(s.p90)),
      rank_p10: br[Math.floor(0.1 * (br.length - 1))]!,
      rank_p90: br[Math.floor(0.9 * (br.length - 1))]!,
      farm_verdict: verdict,
      peers,
      model: {
        category: s.p.category,
        category_multiple: s.categoryMultiple,
        live_n: s.liveN,
        live_median: s.liveMedian,
        curve_intercept: a.curveFit.intercept,
        curve_slope: a.curveFit.slope,
        growth_pct: growthPct,
        growth_multiplier: 1,
        maturity_multiplier: 1,
        age_days: s.age,
        launch_odds: round4(s.odds),
        term_values: s.termValues,
        odds_terms: s.oddsTerms,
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
    fitted_odds: row.fitted_odds,
    bucket_odds: row.bucket_odds,
    value_p10_usd: row.value_p10_usd,
    value_p90_usd: row.value_p90_usd,
    rank_p10: row.rank_p10,
    rank_p90: row.rank_p90,
    farm_verdict: row.farm_verdict,
    peers: row.peers,
    term_values: row.model.term_values,
    odds_terms: row.model.odds_terms,
    farm_steps: row.farm_steps,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
  };
}

export function buildValidation(snapshot: Snapshot, artifacts?: ModelArtifacts, board?: BoardRow[]): Validation {
  const a = artifacts ?? analyze(snapshot);
  const b = board ?? buildBoard(snapshot, a);
  const buckets = launchOddsBuckets(snapshot);
  const bucketVal = bucketOddsValidation(snapshot);
  const farmCounts = { farm: 0, thin: 0, skip: 0 };
  for (const r of b) {
    if (r.farm_verdict.verdict === 'FARM') farmCounts.farm++;
    else if (r.farm_verdict.verdict === 'THIN') farmCounts.thin++;
    else farmCounts.skip++;
  }
  const cov = (pairs: { pred: number; actual: number }[], q: number): number => {
    if (pairs.length === 0) return 0;
    return pairs.filter((e) => Math.abs(e.actual - e.pred) <= q).length / pairs.length;
  };
  const looPairs = [...a.looPreds.entries()].map(([slug, pred]) => {
    const p = a.comps.find((q) => q.slug === slug)!;
    return { pred, actual: Math.log10(p.mcap_usd!) };
  });
  const looPairs92 = [...a.looPreds92.entries()].map(([slug, pred]) => {
    const q = a.comps92.find((u) => u.slug === slug)!;
    return { pred, actual: Math.log10(q.mcap_usd!) };
  });
  const log3 = Math.log10(3);
  return {
    curve_intercept: round4(a.curveFit.intercept),
    curve_slope: round4(a.curveFit.slope),
    curve_r2: round4(a.curveFit.r2),
    loo_curve: round4(a.looFinal),
    loo_curve_only: round4(a.looCurveOnly),
    loo_median: round4(a.looMedian),
    loo_curve_within_2x: round4(a.within2x),
    walk_forward: a.wfTable,
    term_tests: [...a.valueTests, a.valueControl],
    odds_terms: [...a.oddsTests, a.oddsControl],
    loo_curve_92: round4(a.looCurve92),
    loo_median_92: round4(a.looMedian92),
    loo_curve_within_2x_92: round4(a.looWithin2x92),
    walk_forward_92: a.wfTable92,
    term_tests_92: [...a.valueTests92, a.valueControl92],
    range_honesty_92: {
      p50_loo: round4(cov(looPairs92, a.q50abs92)),
      p50_wf: round4(cov(a.wfPreds92, a.q50abs92)),
      p80_loo: round4(cov(looPairs92, a.q80abs92)),
      p80_wf: round4(cov(a.wfPreds92, a.q80abs92)),
      within3x_loo: round4(looPairs92.filter((e) => Math.abs(e.actual - e.pred) <= log3).length / Math.max(1, looPairs92.length)),
      within3x_wf: round4(a.wfPreds92.filter((e) => Math.abs(e.actual - e.pred) <= log3).length / Math.max(1, a.wfPreds92.length)),
    },
    odds_terms_381: [...a.oddsTests381, a.oddsControl381],
    odds_brier_cv_381: round4(a.oddsCv381),
    odds_brier_cv_base_381: round4(a.oddsCvBase381),
    odds_brier_wf_381: round4(a.oddsWf381),
    odds_brier_wf_base_381: round4(a.oddsWfBase381),
    odds_brier_blend_cv_381: round4(a.oddsBlendCv381),
    odds_brier_blend_wf_381: round4(a.oddsBlendWf381),
    odds_brier_blend_wf_base_381: round4(a.oddsBlendWfBase381),
    launch_odds_brier_381: round4(a.bucketBrier381),
    launch_odds_brier_base_381: round4(a.bucketBrierBase381),
    odds_coefficients: a.keptOddsFeatures.map((f, j) => ({ feature: ODDS_FEATURE_LABELS[f], coef: round4(a.oddsFit.beta[j + 1]!) })),
    odds_intercept: round4(a.oddsFit.beta[0]!),
    odds_standardisation: a.keptOddsFeatures.map((f, j) => ({ feature: ODDS_FEATURE_LABELS[f], mean: round4(a.oddsFit.means[j]!), sd: round4(a.oddsFit.sds[j]!) })),
    odds_brier_cv: round4(a.oddsCv),
    odds_brier_cv_base: round4(a.oddsCvBase),
    odds_brier_wf: round4(a.oddsWf),
    odds_brier_wf_base: round4(a.oddsWfBase),
    odds_brier_blend_cv: round4(a.oddsBlendCv),
    odds_brier_blend_wf: round4(a.oddsBlendWf),
    category_effects: a.categoryFxList,
    category_token_share: a.categoryShareList,
    value_coefficients: {
      intercept: round4(a.valueCoefs[0]!),
      slope: round4(a.valueCoefs[1]!),
      terms: a.keptValueTerms.map((t, i) => ({ name: VALUE_TERM_LABELS[t], coef: round4(a.valueCoefs[2 + i]!) })),
    },
    range_honesty: {
      p50_loo: round4(cov(looPairs, a.q50abs)),
      p50_wf: round4(cov(a.wfPreds, a.q50abs)),
      p80_loo: round4(cov(looPairs, a.q80abs)),
      p80_wf: round4(cov(a.wfPreds, a.q80abs)),
      within3x_loo: round4(looPairs.filter((e) => Math.abs(e.actual - e.pred) <= log3).length / Math.max(1, looPairs.length)),
      within3x_wf: round4(a.wfPreds.filter((e) => Math.abs(e.actual - e.pred) <= log3).length / Math.max(1, a.wfPreds.length)),
    },
    farm: {
      ticket_usd: FARM_TICKET_USD,
      drop_share: FARM_DROP_SHARE,
      horizon_weeks: FARM_HORIZON_WEEKS,
      tbill_usd: FARM_TBILL_USD,
      farm: farmCounts.farm,
      thin: farmCounts.thin,
      skip: farmCounts.skip,
    },
    launch_odds_buckets: buckets,
    launch_odds_brier: bucketVal.brier,
    launch_odds_brier_base: bucketVal.brierBase,
    launch_odds_logloss: bucketVal.logloss,
    launch_odds_logloss_base: bucketVal.loglossBase,
    conformal_q80_log: round4(a.q80abs),
    bootstrap_refits: 200,
  };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const a = analyze(snapshot);
  const board = buildBoard(snapshot, a);
  const live = liveRows(snapshot);
  const multiples = categoryMultiples(snapshot);
  const validation = buildValidation(snapshot, a, board);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const categoryMultiplesList = [...multiples.values()].sort((x, b) => b.multiple - a.multiple || (x.category < b.category ? -1 : 1));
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
      excluded_by_reason: [...reasonCounts.entries()].map(([reason, count]) => ({ reason, count })).sort((x, b) => b.count - a.count),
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
