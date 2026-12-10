export function formatScreenName(screenName: string): string {
  return screenName.replace(/^(BigRiver \()Brett(\))/i, "$1Bret$2");
}

export function parseName(screenName: string): { username: string; displayName: string } {
  screenName = formatScreenName(screenName);
  const firstParenIndex = screenName.indexOf(" (");
  if (firstParenIndex !== -1) {
    const username = screenName.slice(0, firstParenIndex).trim();
    const groups = [...screenName.matchAll(/\(([^)]+)\)/g)].map((match) => match[1].trim());

    if (username && groups.length > 0) {
      const [primaryName, ...suffixes] = groups;
      return {
        username,
        displayName: [primaryName, ...suffixes.map((suffix) => `(${suffix})`)].join(" "),
      };
    }
  }

  return { username: screenName, displayName: screenName };
}

/**
 * Find a player in another season's standings. Display suffixes change between seasons
 * (rookies drop their "(R)" tag), so fall back to matching the username alone.
 */
export function findSamePlayer<T extends { screenName: string }>(players: T[], screenName: string): T | undefined {
  const exact = players.find((player) => player.screenName === screenName);
  if (exact) return exact;
  const username = parseName(screenName).username.toLowerCase();
  return players.find((player) => parseName(player.screenName).username.toLowerCase() === username);
}
