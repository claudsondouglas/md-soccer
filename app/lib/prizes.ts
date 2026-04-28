import type { League } from "./leagues";

export function leaguePrize(league: League, position: number): number {
  if (position < 1) return 0;
  return league.positionPrizes[position - 1] ?? 0;
}
