// Published A26 draw after the December 10 withdrawal and cutoff tiebreak.
const field = [
  ["trimbo", "Tim", 276, 8.1],
  ["schwinger", "David", 243, 5],
  ["thechump", "Alan", 220, 5.1],
  ["golfzonmo", "Moses", 218, 10.3],
  ["robertevans", "Robert", 216, -2.8],
  ["Golfgod69", "Josh", 206, 23.4],
  ["danmo", "Dan", 201, 5.5],
  ["핀탄", "Fintan", 197, 18],
  ["tarmin", "Martin", 194, 10.1],
  ["Ju샘보", "Juyong", 193, 9.2],
  ["타드", "Todd", 192, -5.2],
  ["샤이벨", "Patrik", 191, 15.1],
  ["JockyWilson", "Jamie", 191, 10.3],
  ["Pilster", "Phil", 184, 17.4],
  ["unclejoejoe", "Joe", 182, 3.6],
  ["kylo", "Kyle", 178, 3],
  ["MacPro", "Gareth", 176, 13.5],
  ["longshanks", "Lewis", 173, 10],
  ["drewd", "Drew", 170, 1.9],
  ["TheArborist", "Greg", 163, 23.9],
  ["erichsa", "Erich", 162, 9.9],
  ["덴마크바이킹", "Brian", 154, 6.1],
  ["flemster", "Sean", 152, 10.1],
  ["BigRiver", "Bret", 142, 19.5],
] as const;

export const playoffPlayers = field.map(([handle, name, points, handicap], index) => ({
  handle, name, points, handicap, seed: index + 1,
}));

export const divisions = [
  { id: "cup", name: "Cup", firstSeed: 1 },
  { id: "shield", name: "Shield", firstSeed: 9 },
  { id: "plate", name: "Plate", firstSeed: 17 },
] as const;

export type Division = (typeof divisions)[number];

export const playoffRounds = [
  { name: "Quarterfinals", course: "Twin Doves Golf Club", korean: "트윈 도브스 골프 클럽", pin: "Right" },
  { name: "Semifinals", course: "Mission Hills · Blackstone", korean: "미션힐스 · 블랙스톤", pin: "Left" },
  { name: "Final", course: "Hong Kong GC · European Tour", korean: "홍콩 GC · 유러피언투어", pin: "Right" },
] as const;

export const fixtures = [
  { id: "shield-qf4", date: "Sat, Dec 12", time: "10:00 AM KST", venue: "HQ" },
  { id: "plate-qf1", date: "Sat, Dec 12", time: "11:00 AM KST", venue: "Pyeongchang-dong Golfzon" },
  { id: "shield-qf2", date: "Sat, Dec 12", time: "Around 3:30 PM KST", venue: "HQ" },
  { id: "plate-qf3", date: "Sat, Dec 12", time: "Time TBD", venue: "HQ" },
  { id: "shield-qf1", date: "Tue, Dec 15", time: "Morning, KST", venue: "HQ" },
] as const;
