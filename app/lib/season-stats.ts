import type { Match } from "./db";

export interface PlayerSeasonStats {
  playerId: string;
  goals: number;
  assists: number;
  matches: number;
  totalRating: number;
  avgRating: number;
}

export function computeSeasonStats(
  matches: Match[],
): Map<string, PlayerSeasonStats> {
  const stats = new Map<string, PlayerSeasonStats>();
  for (const m of matches) {
    if (!m.played || !m.ratings) continue;
    for (const r of m.ratings) {
      let s = stats.get(r.playerId);
      if (!s) {
        s = {
          playerId: r.playerId,
          goals: 0,
          assists: 0,
          matches: 0,
          totalRating: 0,
          avgRating: 0,
        };
        stats.set(r.playerId, s);
      }
      s.goals += r.goals;
      s.assists += r.assists;
      s.matches += 1;
      s.totalRating += r.rating;
    }
  }
  for (const s of stats.values()) {
    s.avgRating = s.matches > 0 ? s.totalRating / s.matches : 0;
  }
  return stats;
}
