import { describe, expect, it } from "vitest";
import { getPreviousSeason } from "@/config/data-sources";
import { findSamePlayer, formatScreenName, parseName } from "@/lib/names";

describe("season comparison helpers", () => {
  it("displays BigRiver as Bret while keeping the player's handle and suffix", () => {
    expect(formatScreenName("BigRiver (Brett) (R)")).toBe("BigRiver (Bret) (R)");
    expect(parseName("BigRiver (Brett)")).toEqual({ username: "BigRiver", displayName: "Bret" });
    expect(formatScreenName("anotherPlayer (Brett)")).toBe("anotherPlayer (Brett)");
    const corrected = { screenName: "BigRiver (Bret)" };
    expect(findSamePlayer([corrected], "BigRiver (Brett)")).toBe(corrected);
  });

  it("finds the season before, and nothing before the oldest", () => {
    expect(getPreviousSeason("autumn-2026")?.id).toBe("spring-2026");
    expect(getPreviousSeason("spring-2026")?.id).toBe("fall-2025");
    expect(getPreviousSeason("fall-2025")).toBeUndefined();
  });

  it("matches a player across seasons even when their rookie tag is dropped", () => {
    const lastSeason = [
      { screenName: "MacPro (Gareth) (R)" },
      { screenName: "kylo (Kyle)" },
    ];

    expect(findSamePlayer(lastSeason, "kylo (Kyle)")).toBe(lastSeason[1]);
    expect(findSamePlayer(lastSeason, "MacPro (Gareth)")).toBe(lastSeason[0]);
    expect(findSamePlayer(lastSeason, "newcomer (Sam)")).toBeUndefined();
  });
});
