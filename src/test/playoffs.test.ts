import { describe, expect, it } from "vitest";
import { divisions, fixtures, playoffPlayers } from "@/config/playoffs";
import { buildBracket, validateWinner, type PlayoffResults } from "@/lib/playoffs";

function report(winner: string) {
  return { winner, reportedAt: "2026-12-10T00:00:00Z" };
}

describe("Autumn playoffs", () => {
  it("preserves the published cutoff and opening draw across three divisions", () => {
    expect(playoffPlayers).toHaveLength(24);
    expect(playoffPlayers[23].handle).toBe("BigRiver");
    expect(playoffPlayers[23].name).toBe("Bret");
    expect(playoffPlayers.some(({ handle }) => handle === "kangsterp")).toBe(false);
    for (const division of divisions) {
      const [quarters] = buildBracket(division, {});
      expect(quarters.map(({ slots }) => slots.map(({ player }) => player!.seed - division.firstSeed + 1)))
        .toEqual([[1, 8], [4, 5], [3, 6], [2, 7]]);
    }
  });

  it("shows each scheduled fixture against the right quarterfinal", () => {
    const matches = new Map(divisions.flatMap((division) => buildBracket(division, {})[0])
      .map((match) => [match.id, match]));
    expect(fixtures.map(({ id }) => matches.get(id)?.slots.map(({ player }) => player?.handle))).toEqual([
      ["Ju샘보", "unclejoejoe"],
      ["MacPro", "BigRiver"],
      ["샤이벨", "JockyWilson"],
      ["drewd", "덴마크바이킹"],
      ["tarmin", "kylo"],
    ]);
    expect(fixtures.find(({ id }) => id === "plate-qf1")?.date).toBe("Sat, Dec 12");
  });

  it("only accepts a participant in a ready match and never replaces a published winner", () => {
    const results = { "cup-qf1": report("trimbo") };
    expect(validateWinner({}, "cup-qf1", "schwinger")).toBe("invalid");
    expect(validateWinner(results, "cup-sf1", "trimbo")).toBe("invalid");
    expect(validateWinner(results, "cup-qf1", "trimbo")).toBe("duplicate");
    expect(validateWinner(results, "cup-qf1", "핀탄")).toBe("conflict");
    expect(validateWinner(results, "cup-qf2", "robertevans")).toBe("ready");
  });

  it("feeds both halves into the championship independently of other divisions", () => {
    const results: PlayoffResults = {
      "cup-qf1": report("핀탄"),
      "cup-qf2": report("robertevans"),
      "cup-qf3": report("thechump"),
      "cup-qf4": report("danmo"),
      "cup-sf1": report("핀탄"),
      "cup-sf2": report("thechump"),
      "cup-f": report("핀탄"),
    };
    const [, semis, [final]] = buildBracket(divisions[0], results);
    expect(semis[0].slots.map(({ player }) => player?.handle)).toEqual(["핀탄", "robertevans"]);
    expect(final.slots.map(({ player }) => player?.handle)).toEqual(["핀탄", "thechump"]);
    expect(final.winner?.handle).toBe("핀탄");
    expect(buildBracket(divisions[1], results)[2][0].winner).toBeUndefined();
  });
});
