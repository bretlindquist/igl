import { describe, expect, it } from "vitest";
import type { OOMPlayer, TQEPlayer } from "@/hooks/use-leaderboard";
import {
  buildOutlookModel,
  computePlayerOutlook,
  placementForIndex,
  simulatePlacement,
} from "@/lib/playoff-outlook";

/**
 * Nine-player league (so Group A is the top 8). Everyone except "me" has played all seven
 * events, which removes the randomness: only my missing TQE-7 round is in play.
 * Others post comp 80, 81, ... 87 in TQE-7 and earned 5 points there.
 */
function league(myTotal: number, otherTotals: number[]) {
  const names = ["me", ...otherTotals.map((_, i) => `p${i + 1}`)];
  const totals = [myTotal, ...otherTotals];

  const oom: OOMPlayer[] = names
    .map((screenName, i) => {
      const rounds = [totals[i] - (i === 0 ? 0 : 5), 0, 0, 0, 0, 0, i === 0 ? 0 : 5];
      return { screenName, rounds, grandTotal: totals[i], appr: 0, rank: 0 };
    })
    .sort((a, b) => b.grandTotal - a.grandTotal)
    .map((player, index) => ({ ...player, rank: index + 1 }));

  const tqe: TQEPlayer[][] = Array.from({ length: 7 }, (_, event) =>
    names
      .filter((name) => !(name === "me" && event === 6))
      .map((screenName, i) => {
        const comp = event === 6 ? 80 + (i - 1) : 85;
        return { screenName, gross: comp + 5, absoluteNet: comp, compScore: comp, handiBonus: 0, finalPoints: 5 };
      })
  );

  const model = buildOutlookModel(oom, tqe);
  return { model, me: oom.findIndex((player) => player.screenName === "me") };
}

describe("playoff outlook", () => {
  it("maps standings positions to groups of eight", () => {
    expect(placementForIndex(0)).toBe("A");
    expect(placementForIndex(7)).toBe("A");
    expect(placementForIndex(8)).toBe("B");
    expect(placementForIndex(23)).toBe("C");
    expect(placementForIndex(24)).toBe("out");
  });

  it("pushes players a late round beats down a point", () => {
    // Winning TQE-7 late earns 9 (roster size). The 8th-place player sits exactly 9 ahead,
    // so only the one-point bump they take from being beaten lifts me into Group A.
    const { model, me } = league(100, [200, 190, 180, 170, 160, 150, 140, 109]);

    expect(simulatePlacement(model, me, { kind: "finish", place: 1 }, 200).A).toBe(1);
    expect(simulatePlacement(model, me, { kind: "skip" }, 200).A).toBe(0);
  });

  it("reports a finishing-place target when one is needed", () => {
    const { model, me } = league(100, [200, 190, 180, 170, 160, 150, 140, 105]);
    const outlook = computePlayerOutlook(model, me, { iterations: 200, targetIterations: 200 });
    const groupA = outlook.targets.find((target) => target.group === "A");

    // 5th place earns 5 and bumps the 105 player to 104: 105 beats 104. 6th place earns 4,
    // which only ties them: a coin flip isn't reliable enough to count as a target.
    expect(groupA?.status).toBe("target");
    expect(groupA?.place).toBe(5);
    expect(outlook.openEvents.map((event) => event.label)).toEqual(["TQE-7"]);
  });

  it("marks a group safe when skipping still gets there, and out when even a win can't", () => {
    const leader = league(300, [200, 190, 180, 170, 160, 150, 140, 130]);
    const leaderOutlook = computePlayerOutlook(leader.model, leader.me, { iterations: 100, targetIterations: 100 });
    expect(leaderOutlook.targets.find((target) => target.group === "A")?.status).toBe("safe");

    const trailer = league(10, [200, 190, 180, 170, 160, 150, 140, 130]);
    const trailerOutlook = computePlayerOutlook(trailer.model, trailer.me, { iterations: 100, targetIterations: 100 });
    expect(trailerOutlook.targets.find((target) => target.group === "A")?.status).toBe("out");
  });

  it("is deterministic for the same data", () => {
    const { model, me } = league(100, [200, 190, 180, 170, 160, 150, 140, 105]);
    expect(simulatePlacement(model, me, { kind: "natural" }, 300)).toEqual(
      simulatePlacement(model, me, { kind: "natural" }, 300)
    );
  });
});
