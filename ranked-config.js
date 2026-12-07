export const RANKED_MIN_ELO = 200;
export const RANKED_MAX_ELO = 2500;
export const RANKED_CLASSES = [
  { id: 1, name: "First User", min: 200, max: 500 },
  { id: 2, name: "Class 2", min: 501, max: 800 },
  { id: 3, name: "Class 3", min: 801, max: 1000 },
  { id: 4, name: "Class 4", min: 1001, max: 1500 },
  { id: 5, name: "Class 5", min: 1501, max: 2000 },
  { id: 6, name: "Class 6", min: 2001, max: 2250 },
  { id: 7, name: "Class 7", min: 2251, max: 2500 }
];
export function clampElo(value) {
  return Math.max(RANKED_MIN_ELO, Math.min(RANKED_MAX_ELO, Math.round(Number(value) || RANKED_MIN_ELO)));
}
export function getRankedClass(value) {
  const elo = clampElo(value);
  return RANKED_CLASSES.find(item => elo >= item.min && elo <= item.max) || RANKED_CLASSES[0];
}
export function getTitle(value) {
  const elo = clampElo(value);
  if (elo >= 2500) return "GM";
  if (elo >= 2400) return "IM";
  if (elo >= 2300) return "FM";
  if (elo >= 2200) return "CM";
  return getRankedClass(elo).name;
}
export function getRankLabel(value) {
  const elo = clampElo(value);
  return `${getTitle(elo)} · ${elo} Elo`;
}
