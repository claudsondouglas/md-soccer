import { db, type Player } from "./db";
import { findClubAnywhere } from "./leagues";
import { computeSeasonStats } from "./season-stats";

const STAT_KEYS: (keyof Pick<
  Player,
  "rit" | "fin" | "pas" | "con" | "def" | "fis" | "gl"
>)[] = ["rit", "fin", "pas", "con", "def", "fis", "gl"];

/**
 * Applies end-of-season player development: every player gains overall (and
 * stats) toward their potential, weighted by how well they performed and how
 * good their club is. Older players grow slowly; players already at potential
 * stay put.
 */
export async function applyPlayerDevelopment(saveId: string): Promise<void> {
  const matches = await db.matches.where({ saveId }).toArray();
  const stats = computeSeasonStats(matches);
  const players = await db.players.where({ saveId }).toArray();

  for (const p of players) {
    const ceiling = p.potential ?? Math.min(99, p.overall + 4);
    if (p.overall >= ceiling) continue;

    const s = stats.get(p.id);
    const matchesPlayed = s?.matches ?? 0;
    const avgRating = s && matchesPlayed > 0 ? s.avgRating : 6;

    const club = findClubAnywhere(p.clubId);
    const teamRating = club?.rating ?? 0.4;

    const ageFactor = ageGrowthFactor(p.age);
    const formFactor = formGrowthFactor(avgRating);
    const teamFactor = 0.7 + teamRating * 0.6; // 0.7 worst club → 1.3 best
    const minutesFactor = matchesPlayed === 0 ? 0.4 : 1; // bench warmers grow less

    // Expected growth in overall points per season.
    let growth = ageFactor * formFactor * teamFactor * minutesFactor;
    // Add small randomness so not every player on the same form grows the same.
    growth *= 0.8 + Math.random() * 0.4;

    const intGrowth = Math.max(0, Math.round(growth));
    if (intGrowth === 0) continue;

    const newOverall = Math.min(ceiling, p.overall + intGrowth);
    const realGrowth = newOverall - p.overall;
    if (realGrowth === 0) continue;

    const update: Partial<Player> = { overall: newOverall };
    for (const key of STAT_KEYS) {
      const cur = p[key];
      // Each underlying stat goes up by ~growth, with a tiny per-stat jitter.
      const bump = realGrowth + (Math.random() < 0.5 ? 0 : 1) - (Math.random() < 0.3 ? 1 : 0);
      const next = Math.min(99, Math.max(20, cur + Math.max(0, bump)));
      update[key] = next;
    }
    await db.players.update(p.id, update);
  }
}

function ageGrowthFactor(age: number): number {
  if (age <= 17) return 3.5;
  if (age <= 19) return 3.0;
  if (age <= 21) return 2.4;
  if (age <= 23) return 1.8;
  if (age <= 25) return 1.2;
  if (age <= 27) return 0.8;
  if (age <= 29) return 0.4;
  return 0.1;
}

function formGrowthFactor(avgRating: number): number {
  // 5.5 → 0, 6.5 → 0.6, 7.0 → 1, 8.0 → 1.5
  if (avgRating < 5.5) return 0;
  if (avgRating < 6) return 0.3;
  if (avgRating < 6.5) return 0.6;
  if (avgRating < 7) return 0.9;
  if (avgRating < 7.5) return 1.2;
  if (avgRating < 8) return 1.5;
  return 1.8;
}
