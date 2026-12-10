import { divisions, playoffPlayers, type Division } from "@/config/playoffs";

export type PlayoffPlayer = (typeof playoffPlayers)[number];
export type WinnerReport = { winner: string; reportedAt: string };
export type PlayoffResults = Record<string, WinnerReport>;
type Slot = { player?: PlayoffPlayer; source?: string };

export type PlayoffMatch = {
  id: string;
  label: string;
  slots: [Slot, Slot];
  next?: string;
  result?: WinnerReport;
  winner?: PlayoffPlayer;
};

export function buildBracket(division: Division, results: PlayoffResults): PlayoffMatch[][] {
  const make = (key: string, label: string, slots: [Slot, Slot], next?: string): PlayoffMatch => {
    const id = `${division.id}-${key}`;
    const report = results[id];
    const winner = slots.every((slot) => slot.player) && report
      ? slots.find((slot) => slot.player?.handle === report.winner)?.player
      : undefined;
    return { id, label, slots, next, result: winner ? report : undefined, winner };
  };
  const atSeed = (seed: number) => ({ player: playoffPlayers[division.firstSeed + seed - 2] });
  const advances = (match: PlayoffMatch) => ({ player: match.winner, source: match.label });
  const quarters = [[1, 8], [4, 5], [3, 6], [2, 7]].map(([a, b], i) =>
    make(`qf${i + 1}`, `QF ${i + 1}`, [atSeed(a), atSeed(b)], `Semifinal ${i < 2 ? 1 : 2}`)
  );
  const semis = [0, 2].map((i) =>
    make(`sf${i / 2 + 1}`, `SF ${i / 2 + 1}`, [advances(quarters[i]), advances(quarters[i + 1])], "Final")
  );
  return [quarters, semis, [make("f", "Final", [advances(semis[0]), advances(semis[1])])]];
}

export function validateWinner(results: PlayoffResults, matchId: string, winner: string) {
  const division = divisions.find(({ id }) => matchId.startsWith(`${id}-`));
  const match = division && buildBracket(division, results).flat().find(({ id }) => id === matchId);
  if (!match || match.slots.some(({ player }) => !player) || !match.slots.some(({ player }) => player?.handle === winner)) {
    return "invalid";
  }
  if (match.winner) return match.winner.handle === winner ? "duplicate" : "conflict";
  return "ready";
}

export function playingHandicap(player: PlayoffPlayer) {
  return Math.round(player.handicap * 0.9);
}
