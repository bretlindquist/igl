import { describe, expect, it } from "vitest";
import { getSeason } from "@/config/data-sources";
import type { EclecticPlayer, OOMPlayer, TQEPlayer } from "@/hooks/use-leaderboard";
import { buildSeasonPerformance } from "@/lib/season-performance";

const season = getSeason("autumn-2026");

function result(
  screenName: string,
  compScore: number,
  finalPoints: number,
  gross = compScore + 10
): TQEPlayer {
  return {
    screenName,
    gross,
    absoluteNet: compScore - 0.5,
    compScore,
    handiBonus: 1,
    finalPoints,
  };
}

describe("season performance", () => {
  it("summarizes real rounds and ignores sheet placeholders", () => {
    const me: OOMPlayer = {
      screenName: "golfer (Golf)",
      rounds: [30, 42, 0, 0, 0, 0, 0],
      grandTotal: 72,
      appr: 36,
      rank: 4,
    };
    const events = [
      [result("leader", 68, 42), result("golfer (Golf)", 72, 30), result("third", 76, 20)],
      [result("golfer (Golf)", 65, 42), result("other", 70, 41)],
      [result("golfer (Golf)", 999, 0, 0), result("other", 999, 0, 0)],
      [], [], [], [],
    ];

    const stats = buildSeasonPerformance(season, me, events);

    expect(stats.roundsPlayed).toBe(2);
    expect(stats.averageGross).toBe(78.5);
    expect(stats.averageComp).toBe(68.5);
    expect(stats.averagePoints).toBe(36);
    expect(stats.topTenFinishes).toBe(2);
    expect(stats.bestRound?.label).toBe("TQE-2");
    expect(stats.consistency).toBe(3.5);
    expect(stats.rounds[2].played).toBe(false);
  });

  it("handles tied finishes and compares form with each field median", () => {
    const me: OOMPlayer = {
      screenName: "me",
      rounds: [40, 40, 0, 0, 0, 0, 0],
      grandTotal: 80,
      appr: 40,
      rank: 1,
    };
    const events = [
      [result("winner", 68, 42), result("me", 70, 40), result("tied", 70, 40), result("last", 78, 10)],
      [result("me", 67, 40), result("winner", 65, 42), result("third", 69, 30)],
      [], [], [], [], [],
    ];

    const stats = buildSeasonPerformance(season, me, events);

    expect(stats.rounds[0].finish).toBe(2);
    expect(stats.rounds[0].fieldMedian).toBe(70);
    expect(stats.rounds[0].vsField).toBe(0);
    expect(stats.rounds[1].vsField).toBe(0);
    expect(stats.fieldBeaten).toBeCloseTo((2 / 3 + 1 / 2) / 2);
    expect(stats.trend).toBe(0);
  });

  it("reports improvement when recent field-relative scores are stronger", () => {
    const me: OOMPlayer = {
      screenName: "me",
      rounds: [20, 25, 30, 35, 0, 0, 0],
      grandTotal: 110,
      appr: 27.5,
      rank: 8,
    };
    const event = (myComp: number, fieldComp: number) => [
      result("me", myComp, 30),
      result("field", fieldComp, 25),
      result("field two", fieldComp, 20),
    ];

    const stats = buildSeasonPerformance(season, me, [
      event(76, 72),
      event(74, 72),
      event(71, 72),
      event(69, 72),
    ]);

    expect(stats.averageVsField).toBe(0.5);
    expect(stats.trend).toBe(5);
  });

  it("attaches the selected player's eclectic progress", () => {
    const me: OOMPlayer = {
      screenName: "golfer (Golf)",
      rounds: Array(7).fill(0),
      grandTotal: 0,
      appr: 0,
      rank: 1,
    };
    const eclectic: EclecticPlayer = {
      screenName: "golfer (Golf)",
      holes: [-1, 0, ...Array(16).fill(null)],
      score: -1,
      handicap: 10,
      total: -11,
      holesLocked: "11.1%",
      rank: 3,
    };

    expect(buildSeasonPerformance(season, me, [], [eclectic]).eclectic).toEqual(eclectic);
  });
});
