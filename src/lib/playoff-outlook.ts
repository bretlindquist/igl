import type { OOMPlayer, TQEPlayer } from "@/hooks/use-leaderboard";

/**
 * Playoff outlook model.
 *
 * League rules as read from the commissioner's sheets:
 * - Each TQE awards points by finishing position on comp score (lower is better):
 *   1st = roster size (41), then one less per place; tied players share the higher value.
 * - A +1 handicap bonus is (usually) awarded for a net under 72.
 * - Event deadlines only close course prizes. A late round still counts for the OOM, and it
 *   ranks into that event, pushing everyone it beats down one point.
 * - The top 24 on the OOM make the playoffs in groups of 8 (A, B, C).
 *
 * Unknowns (playoff tiebreaks, the exact bonus rule) are approximated, so everything here is an
 * estimate. Targets are expressed as finishing positions because those don't depend on how hard
 * a course plays.
 */

export const GROUP_SIZE = 8;
export const GROUPS = ["A", "B", "C"] as const;
export type Group = (typeof GROUPS)[number];
export type Placement = Group | "out";

const BONUS_NET_UNDER = 72;
const ROUND_SD = 5.5; // measured round-to-round spread vs. a player's own average this season
const DNF_COMP = 130; // placeholder rows like 144 are not real rounds
const MIN_RESULTS_FOR_MEDIAN = 8;
const MIN_RESULTS_FOR_NET_HINT = 10;
const SAFE_CHANCE = 0.8;
const TARGET_CHANCE = 0.7;
const LONGSHOT_CHANCE = 0.15;

export function placementForIndex(index: number): Placement {
  const group = Math.floor(index / GROUP_SIZE);
  return group < GROUPS.length ? GROUPS[group] : "out";
}

interface Entry {
  player: number;
  comp: number;
  points: number;
}

interface EventModel {
  index: number;
  label: string;
  entries: Entry[];
  entrants: Set<number>;
  sortedComps: number[];
  median: number;
  hasRealMedian: boolean;
}

interface PlayerModel {
  name: string;
  total: number;
  form: number;
  playRate: number;
  handicap: number | null;
}

export interface OutlookModel {
  players: PlayerModel[];
  events: EventModel[];
  roster: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function lowerBound(sorted: number[], value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

function isRealRound(player: TQEPlayer): boolean {
  return player.gross > 0 && player.compScore > 0;
}

export function buildOutlookModel(oom: OOMPlayer[], tqeEvents: TQEPlayer[][]): OutlookModel {
  const indexByName = new Map(oom.map((player, index) => [player.screenName, index]));
  const roster = oom.length;

  const events: EventModel[] = tqeEvents.map((results, index) => {
    const entries: Entry[] = [];
    for (const result of results) {
      const player = indexByName.get(result.screenName);
      if (player === undefined || !isRealRound(result)) continue;
      entries.push({ player, comp: result.compScore, points: oom[player].rounds[index] ?? result.finalPoints });
    }
    const realComps = entries.map((entry) => entry.comp).filter((comp) => comp < DNF_COMP);
    const hasRealMedian = realComps.length >= MIN_RESULTS_FOR_MEDIAN;
    return {
      index,
      label: `TQE-${index + 1}`,
      entries,
      entrants: new Set(entries.map((entry) => entry.player)),
      sortedComps: entries.map((entry) => entry.comp).sort((a, b) => a - b),
      median: hasRealMedian ? median(realComps) : NaN,
      hasRealMedian,
    };
  });

  // Events without enough results borrow the season's typical median.
  const knownMedians = events.filter((event) => event.hasRealMedian).map((event) => event.median);
  const fallbackMedian = knownMedians.length
    ? knownMedians.reduce((sum, value) => sum + value, 0) / knownMedians.length
    : 80;
  for (const event of events) {
    if (!event.hasRealMedian) event.median = fallbackMedian;
  }
  const completedEvents = Math.max(1, knownMedians.length);

  const players: PlayerModel[] = oom.map((player, index) => {
    const diffs: number[] = [];
    const gaps: number[] = [];
    let played = 0;
    events.forEach((event, eventIndex) => {
      const entry = event.entries.find((candidate) => candidate.player === index);
      if (!entry) return;
      played += 1;
      if (entry.comp < DNF_COMP && event.hasRealMedian) diffs.push(entry.comp - event.median);
      const result = tqeEvents[eventIndex].find((candidate) => candidate.screenName === player.screenName);
      if (result && result.gross < DNF_COMP) gaps.push(result.gross - result.absoluteNet);
    });

    // Shrink toward the field median so one great or awful round doesn't dominate.
    const form = diffs.length ? diffs.reduce((sum, value) => sum + value, 0) / (diffs.length + 1) : 5;
    const playRate = Math.min(0.95, 0.6 + 0.35 * Math.min(1, played / completedEvents));
    const recentGaps = gaps.slice(-3);

    return {
      name: player.screenName,
      total: player.grandTotal,
      form,
      playRate,
      handicap: recentGaps.length ? median(recentGaps) : null,
    };
  });

  return { players, events, roster };
}

export type MeMode = { kind: "natural" } | { kind: "skip" } | { kind: "finish"; place: number };

export type PlacementOdds = Record<Placement, number>;

export function simulatePlacement(
  model: OutlookModel,
  me: number,
  mode: MeMode,
  iterations: number,
  seed = 7
): PlacementOdds {
  const rand = mulberry32(seed);
  const counts: PlacementOdds = { A: 0, B: 0, C: 0, out: 0 };
  const { players, events, roster } = model;
  const totals = new Float64Array(players.length);

  for (let iteration = 0; iteration < iterations; iteration++) {
    for (let p = 0; p < players.length; p++) totals[p] = players[p].total;

    for (const event of events) {
      const latePlayers: number[] = [];
      const lateComps: number[] = [];
      let meIsLate = false;

      for (let p = 0; p < players.length; p++) {
        if (event.entrants.has(p)) continue;
        if (p === me) {
          if (mode.kind === "natural") {
            latePlayers.push(p);
            lateComps.push(event.median + players[p].form + gaussian(rand) * ROUND_SD);
          } else if (mode.kind === "finish") {
            meIsLate = true;
          }
          continue;
        }
        if (rand() < players[p].playRate) {
          latePlayers.push(p);
          lateComps.push(event.median + players[p].form + gaussian(rand) * ROUND_SD);
        }
      }

      if (meIsLate && mode.kind === "finish") {
        const others = [...event.sortedComps, ...lateComps].sort((a, b) => a - b);
        const place = Math.max(1, mode.place);
        const comp =
          place - 1 < others.length
            ? others[place - 1] - 1e-6
            : (others[others.length - 1] ?? event.median) + 1;
        latePlayers.push(me);
        lateComps.push(comp);
      }

      if (!latePlayers.length) continue;

      const lateSorted = [...lateComps].sort((a, b) => a - b);
      for (const entry of event.entries) {
        const beatenBy = lowerBound(lateSorted, entry.comp);
        totals[entry.player] -= Math.min(beatenBy, entry.points);
      }

      const field = [...event.sortedComps, ...lateSorted].sort((a, b) => a - b);
      for (let i = 0; i < latePlayers.length; i++) {
        const comp = lateComps[i];
        const ahead = lowerBound(field, comp);
        totals[latePlayers[i]] += Math.max(0, roster - ahead) + (comp < BONUS_NET_UNDER ? 1 : 0);
      }
    }

    // Playoff tiebreaks aren't known yet, so ties are split at random.
    let ahead = 0;
    const mine = totals[me];
    for (let p = 0; p < players.length; p++) {
      if (p === me) continue;
      if (totals[p] > mine || (totals[p] === mine && rand() < 0.5)) ahead += 1;
    }
    counts[placementForIndex(ahead)] += 1;
  }

  return {
    A: counts.A / iterations,
    B: counts.B / iterations,
    C: counts.C / iterations,
    out: counts.out / iterations,
  };
}

export function chanceOfAtLeast(odds: PlacementOdds, group: Group): number {
  const upTo = GROUPS.indexOf(group);
  return GROUPS.slice(0, upTo + 1).reduce((sum, key) => sum + odds[key], 0);
}

export type TargetStatus = "safe" | "target" | "longshot" | "out";

export interface NetHint {
  label: string;
  net: number;
  gross: number | null;
}

export interface GroupTarget {
  group: Group;
  status: TargetStatus;
  /** Finish this place or better in each open round. */
  place?: number;
  /** Chance at the threshold being described (skip for safe, winning out for longshot). */
  chance: number;
  hints: NetHint[];
}

export interface PlayerOutlook {
  name: string;
  rank: number;
  total: number;
  roster: number;
  openEvents: { label: string; entries: number; minPoints: number }[];
  odds: PlacementOdds;
  targets: GroupTarget[];
}

export function computePlayerOutlook(
  model: OutlookModel,
  me: number,
  options: { iterations?: number; targetIterations?: number } = {}
): PlayerOutlook {
  const iterations = options.iterations ?? 2500;
  const targetIterations = options.targetIterations ?? 1000;
  const player = model.players[me];
  const rank = 1 + model.players.filter((other) => other.total > player.total).length;
  const open = model.events.filter((event) => !event.entrants.has(me));

  const odds = simulatePlacement(model, me, { kind: "natural" }, iterations);

  const openEvents = open.map((event) => ({
    label: event.label,
    entries: event.entries.length,
    minPoints: Math.max(0, model.roster - event.entries.length),
  }));

  if (!open.length) {
    return { name: player.name, rank, total: player.total, roster: model.roster, openEvents, odds, targets: [] };
  }

  const cache = new Map<string, PlacementOdds>();
  const run = (mode: MeMode) => {
    const key = mode.kind === "finish" ? `f${mode.place}` : mode.kind;
    if (!cache.has(key)) cache.set(key, simulatePlacement(model, me, mode, targetIterations, 11));
    return cache.get(key)!;
  };

  const targets: GroupTarget[] = GROUPS.map((group) => {
    const skip = chanceOfAtLeast(run({ kind: "skip" }), group);
    if (skip >= SAFE_CHANCE) return { group, status: "safe", chance: skip, hints: [] };

    const best = chanceOfAtLeast(run({ kind: "finish", place: 1 }), group);
    if (best < LONGSHOT_CHANCE) return { group, status: "out", chance: best, hints: [] };
    if (best < TARGET_CHANCE) return { group, status: "longshot", place: 1, chance: best, hints: [] };

    let lo = 1;
    let hi = model.roster;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (chanceOfAtLeast(run({ kind: "finish", place: mid }), group) >= TARGET_CHANCE) lo = mid;
      else hi = mid - 1;
    }
    const chance = chanceOfAtLeast(run({ kind: "finish", place: lo }), group);
    return { group, status: "target", place: lo, chance, hints: netHints(open, lo, player.handicap) };
  });

  return { name: player.name, rank, total: player.total, roster: model.roster, openEvents, odds, targets };
}

function netHints(open: EventModel[], place: number, handicap: number | null): NetHint[] {
  return open.flatMap((event) => {
    const real = event.sortedComps.filter((comp) => comp < DNF_COMP);
    if (real.length < MIN_RESULTS_FOR_NET_HINT || place > real.length) return [];
    // Matching whoever currently holds that spot ties them, and ties share the higher points.
    const net = real[place - 1];
    return [{ label: event.label, net, gross: handicap === null ? null : Math.round(net + handicap) }];
  });
}
