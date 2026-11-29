// Token Radar model, comparables version (radar-2).
//
// Implied value is a comparables estimate, built only from the sealed snapshot.
// No protocol name is special-cased. The same function scores every row.
//
// 1. Live comparables. A protocol is live-token when its record carries a token
//    (not pre-token as defined below). For every live-token protocol with a
//    positive market cap and positive TVL, take mcap_usd / tvl_usd and take the
//    median per category. The overall median over all 129 such protocols is
//    0.2049, stated here as OVERALL_MEDIAN 0.205.
//    Excluded categories (see isRankable below) never price a ranked row:
//    their multiple is the overall median 0.205, whatever their live median
//    is, so a bridge's high mcap/TVL cannot leak into the ranking through
//    the category table.
// 2. Shrinkage. Small categories are noisy, so each category median is shrunk
//    toward the overall median with a prior weight of 5 protocols:
//      multiple = (n * category_median + 5 * 0.205) / (n + 5)
//    Categories with no live protocol, and protocols with no category, use
//    0.205 directly. The result is clamped to [0.08, 0.50] and rounded to
//    4 decimal places before it is used, so the dashboard can recompute a
//    row exactly from the multipliers stored on the row.
// 3. Growth. change_7d is clamped to [-50, 100] percent, then
//      growth_mult = 1 + clamped_change / 100 * 0.8
//    A missing change_7d counts as 0. Rounded to 4 places before use.
// 4. Maturity. Age is days from listed_at to the snapshot as_of date.
//    Unknown age counts as 365 days. Then
//      maturity_mult = 0.7 + min(age, 1095) / 1095 * 0.5
//    so maturity runs from 0.7 for a brand new protocol to 1.2 for one
//    listed at least three years. Rounded to 4 places before use.
// 5. Implied value.
//      implied = max(1, round(tvl_usd * category_multiple
//                              * growth_mult * maturity_mult))
//
// Category multiples from this snapshot (n = live protocols in the
// category, median = median mcap/TVL, multiple = shrunk and clamped):
//   AI Agents  n=2  median 0.6047  multiple 0.3192
//   Basis Trading  n=7  median 0.6544  multiple 0.4672
//   Bridge  n=6  median 0.5567  multiple 0.2050 (excluded category, overall median)
//   Canonical Bridge  n=8  median 0.7464  multiple 0.2050 (excluded category, overall median)
//   CDP  n=3  median 0.1687  multiple 0.1914
//   CEX  n=9  median 0.0748  multiple 0.2050 (excluded category, overall median)
//   Chain  n=1  median 3.0264  multiple 0.5000
//   Collateral Management  n=1  median 12.1602  multiple 0.5000
//   Cross Chain Bridge  n=4  median 1.2205  multiple 0.5000
//   Decentralized AI  n=1  median 2.0604  multiple 0.5000
//   Derivatives  n=2  median 2.1619  multiple 0.5000
//   Dexs  n=11  median 0.3424  multiple 0.2995
//   DOR  n=1  median 0.0898  multiple 0.1858
//   Dual-Token Stablecoin  n=1  median 0.0316  multiple 0.1761
//   Indexes  n=3  median 0.1477  multiple 0.1835
//   Launchpad  n=1  median 0.1306  multiple 0.1926
//   Lending  n=15  median 0.1324  multiple 0.1505
//   Leveraged Farming  n=1  median 0.1725  multiple 0.1996
//   Liquid Restaking  n=2  median 0.1828  multiple 0.2050 (excluded category, overall median)
//   Liquid Staking  n=9  median 0.0406  multiple 0.2050 (excluded category, overall median)
//   Liquidity Manager  n=1  median 0.0150  multiple 0.1733
//   NFT Marketplace  n=1  median 2.0017  multiple 0.5000
//   Onchain Capital Allocator  n=2  median 0.0125  multiple 0.1500
//   Options  n=1  median 1.5145  multiple 0.4233
//   Payments  n=2  median 0.1813  multiple 0.1982
//   Prediction Market  n=1  median 400.2045  multiple 0.5000
//   Privacy  n=3  median 0.9691  multiple 0.4915
//   Restaking  n=2  median 0.0246  multiple 0.1535
//   Risk Curators  n=1  median 2.9747  multiple 0.5000
//   RWA  n=9  median 0.2748  multiple 0.2499
//   Staking Pool  n=2  median 0.0018  multiple 0.1469
//   Token Locker  n=2  median 9.5204  multiple 0.5000
//   Yield  n=10  median 0.1802  multiple 0.1885
//   Yield Aggregator  n=4  median 0.1510  multiple 0.1810
//   Every other category (no live protocol with a positive market cap,
//   including Farm, Insurance, Anchor BTC, CeDeFi, and null)  multiple 0.2050
// The program computes these at run time from the snapshot; the table above
// is the result on the sealed snapshot, kept here so a reader can check it
// without running the code. The dashboard lists the same table from the
// computed data, so the two cannot drift apart.
//
// Who gets ranked. A protocol is rankable only when it could be a token
// launch of its own. The watchlist definition (kit input/README.md) is
// applied to the whole board, not just the watchlist: excluded are any
// protocol in the Bridge, Canonical Bridge, Liquid Staking, Liquid
// Restaking, Restaked BTC or CEX categories; any name carrying a whole
// word wrapped, staked or staking; any name beginning with an exchange
// name (Binance, Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex, Gemini);
// and any name ending in a version marker. A wrapped or staked product
// of a token that already trades, WBTC or Binance staked ETH for
// example, is not a protocol still waiting on a launch of its own.
// On this snapshot the rule excludes 91 of the 289 pre-token protocols
// the old rule ranked, leaving a 198-row board that still covers all
// 40 watchlist slugs.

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

export interface ModelConstants {
  overall_median: number;
  shrink_prior: number;
  multiple_min: number;
  multiple_max: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  overall_median: 0.205,
  shrink_prior: 5,
  multiple_min: 0.08,
  multiple_max: 0.5,
  growth_weight: 0.8,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.7,
  maturity_range: 0.5,
  maturity_days: 1095,
  unknown_age_days: 365,
};

export const MODEL_VERSION = 'radar-2-comparables';
export const LIVE_ROWS = 24;

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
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
  model: {
    category: string | null;
    category_multiple: number;
    live_n: number;
    live_median: number | null;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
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
  category_multiple: number;
  growth_pct: number;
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

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  category_multiples: CategoryMultiple[];
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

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

/** Category multiples computed from the snapshot's live-token protocols.
 * Categories excluded from ranking (see EXCLUDED_CATEGORIES) keep their
 * live median on record but use the overall median as their multiple, so
 * their ratios never price a ranked row. */
export function categoryMultiples(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): Map<string, CategoryMultiple> {
  const byCategory = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    if (isPreToken(p)) continue;
    if (!(p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)) continue;
    const key = p.category ?? 'Other';
    const list = byCategory.get(key) ?? [];
    list.push(p.mcap_usd / p.tvl_usd);
    byCategory.set(key, list);
  }
  const out = new Map<string, CategoryMultiple>();
  const categories = new Set(snapshot.protocols.map((p) => p.category ?? 'Other'));
  for (const category of categories) {
    const ratios = byCategory.get(category) ?? [];
    if (ratios.length === 0) {
      out.set(category, { category, live_n: 0, live_median: null, multiple: model.overall_median });
      continue;
    }
    const med = median(ratios);
    if (EXCLUDED_CATEGORIES.has(category)) {
      out.set(category, { category, live_n: ratios.length, live_median: round4(med), multiple: model.overall_median });
      continue;
    }
    const shrunk = (ratios.length * med + model.shrink_prior * model.overall_median) / (ratios.length + model.shrink_prior);
    const multiple = round4(Math.min(model.multiple_max, Math.max(model.multiple_min, shrunk)));
    out.set(category, { category, live_n: ratios.length, live_median: round4(med), multiple });
  }
  return out;
}

export function multipleFor(
  category: string | null,
  multiples: Map<string, CategoryMultiple>,
  model: ModelConstants = MODEL,
): number {
  if (category === null) return model.overall_median;
  return multiples.get(category)?.multiple ?? model.overall_median;
}

export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiples: Map<string, CategoryMultiple>,
  model: ModelConstants = MODEL,
): { implied: number; categoryMultiple: number; liveN: number; liveMedian: number | null; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const entry = protocol.category === null ? null : multiples.get(protocol.category);
  const categoryMultiple = protocol.category === null ? model.overall_median : (entry?.multiple ?? model.overall_median);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = round4(1 + (growthPct / 100) * model.growth_weight);
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = round4(
    model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range,
  );
  const implied = Math.max(1, Math.round(protocol.tvl_usd * categoryMultiple * growthMult * maturityMult));
  return { implied, categoryMultiple, liveN: entry?.live_n ?? 0, liveMedian: entry?.live_median ?? null, growthPct, growthMult, maturityMult, age };
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist definition excludes: a bridge, a wrapped or
 * staked product, or an exchange product is not a protocol waiting on a
 * token launch of its own. */
export const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Exchange names: a name beginning with one is an exchange product. */
const EXCHANGE_NAMES = new Set(['binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx', 'bitfinex', 'gemini']);

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, and not a
 * bridge, wrapped, staked or exchange product, and not a versioned pool.
 * The rule is the watchlist definition from the kit's input/README.md,
 * applied to the whole board. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  const firstWord = p.name.split(/\s+/)[0]!.toLowerCase();
  if (EXCHANGE_NAMES.has(firstWord)) return false;
  if (VERSIONED.test(p.name)) return false;
  return true;
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const multiples = categoryMultiples(snapshot, model);
  // Every rankable pre-token protocol, watchlist and below the floor alike.
  const chosen = snapshot.protocols.filter(isRankable);
  const scored = chosen.map((p) => {
    const v = impliedValue(p, snapshot.as_of, multiples, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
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
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      category: s.p.category,
      category_multiple: s.categoryMultiple,
      live_n: s.liveN,
      live_median: s.liveMedian,
      growth_pct: s.growthPct,
      growth_multiplier: s.growthMult,
      maturity_multiplier: s.maturityMult,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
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
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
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

/**
 * Six farm steps, derived from the protocol's own record: category decides
 * the action, TVL decides the capital tier, age decides the hold days,
 * the first chain decides where the action happens. No name is special-cased.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    { text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: action, cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    { text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`, cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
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
    category_multiple: row.model.category_multiple,
    growth_pct: row.model.growth_pct,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const multiples = categoryMultiples(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const categoryMultiplesList = [...multiples.values()]
    .sort((a, b) => b.multiple - a.multiple || (a.category < b.category ? -1 : 1));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    category_multiples: categoryMultiplesList,
    rows: board.map(radarRow),
    live,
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
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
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
