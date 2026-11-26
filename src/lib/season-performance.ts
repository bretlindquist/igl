import type { SeasonConfig } from "@/config/data-sources";
import type { EclecticPlayer, OOMPlayer, TQEPlayer } from "@/hooks/use-leaderboard";
import { findSamePlayer } from "@/lib/names";

export interface RoundPerformance {
  index: number;
  label: string;
  course: string;
  setup?: string;
  deadline?: string;
  played: boolean;
  points: number;
  result?: TQEPlayer;
  finish?: number;
  entrants: number;
  fieldMedian?: number;
  vsField?: number;
  fieldBeaten?: number;
}

export interface SeasonPerformanceSummary {
  rounds: RoundPerformance[];
  roundsPlayed: number;
  averageGross: number | null;
  averageNet: number | null;
  averageComp: number | null;
  averagePoints: number | null;
  averageVsField: number | null;
  fieldBeaten: number | null;
  topTenFinishes: number;
  bestRound: RoundPerformance | null;
  consistency: number | null;
  trend: number | null;
  eclectic?: EclecticPlayer;
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function isPlayedRound(player: TQEPlayer): boolean {
  return player.gross > 0 && player.compScore > 0 && player.compScore < 900;
}

export function buildSeasonPerformance(
  season: SeasonConfig,
  me: OOMPlayer,
  tqeEvents: TQEPlayer[][],
  eclecticPlayers: EclecticPlayer[] = []
): SeasonPerformanceSummary {
  const rounds = Array.from({ length: 7 }, (_, index): RoundPerformance => {
    const event = tqeEvents[index] ?? [];
    const entrants = event.filter(isPlayedRound);
    const result = findSamePlayer(entrants, me.screenName);
    const fieldMedian = median(entrants.map((player) => player.compScore));
    const finish = result
      ? 1 + entrants.filter((player) => player.finalPoints > result.finalPoints).length
      : undefined;
    const schedule = season.schedule[index];
    const points = me.rounds[index] || result?.finalPoints || 0;

    return {
      index,
      label: schedule?.label ?? `TQE-${index + 1}`,
      course: schedule?.course ?? season.courseLegend[index]?.name ?? `Round ${index + 1}`,
      setup: schedule?.setup,
      deadline: schedule?.deadline,
      played: !!result,
      points,
      result,
      finish,
      entrants: entrants.length,
      fieldMedian: fieldMedian ?? undefined,
      vsField: result && fieldMedian !== null ? result.compScore - fieldMedian : undefined,
      fieldBeaten:
        finish !== undefined && entrants.length > 1
          ? (entrants.length - finish) / (entrants.length - 1)
          : undefined,
    };
  });

  const played = rounds.filter((round) => round.played && round.result);
  const comps = played.map((round) => round.result!.compScore);
  const averageComp = average(comps);
  const variance =
    averageComp === null
      ? null
      : average(comps.map((score) => (score - averageComp) ** 2));
  const deltas = played.flatMap((round) => round.vsField === undefined ? [] : [round.vsField]);
  const split = Math.floor(deltas.length / 2);
  const early = split ? average(deltas.slice(0, split)) : null;
  const recent = split ? average(deltas.slice(-split)) : null;

  const rankedRounds = played.filter((round) => round.finish !== undefined);
  const bestRound = rankedRounds.length
    ? [...rankedRounds].sort((a, b) =>
        (a.finish! - b.finish!) || (a.result!.compScore - b.result!.compScore)
      )[0]
    : null;

  return {
    rounds,
    roundsPlayed: played.length,
    averageGross: average(played.map((round) => round.result!.gross)),
    averageNet: average(played.map((round) => round.result!.absoluteNet)),
    averageComp,
    averagePoints: average(played.map((round) => round.points)),
    averageVsField: average(deltas),
    fieldBeaten: average(played.flatMap((round) =>
      round.fieldBeaten === undefined ? [] : [round.fieldBeaten]
    )),
    topTenFinishes: rankedRounds.filter((round) => round.finish! <= 10).length,
    bestRound,
    consistency: variance === null ? null : Math.sqrt(variance),
    trend: early === null || recent === null ? null : early - recent,
    eclectic: findSamePlayer(eclecticPlayers, me.screenName),
  };
}
