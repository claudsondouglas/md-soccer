import { db } from "./db";

export interface ClubYearStats {
  year: number;
  clubId: string;
  matches: number;
  goals: number;
  assists: number;
  minutes: number;
  yellowCards: number;
  redCards: number;
  totalRating: number;
  avgRating: number;
}

export async function getPlayerHistory(
  saveId: string,
  playerId: string,
): Promise<ClubYearStats[]> {
  const player = await db.players.get(playerId);
  if (!player) return [];

  const allTransfers = await db.transfers.where({ saveId }).toArray();
  const transfers = allTransfers
    .filter((t) => t.playerId === playerId)
    .sort((a, b) => a.date - b.date);

  function clubAt(date: number): string {
    let clubId = player!.clubId;
    for (let i = transfers.length - 1; i >= 0; i--) {
      const t = transfers[i];
      if (t.date > date) clubId = t.fromClubId;
    }
    return clubId;
  }

  const allMatches = await db.matches.where({ saveId }).toArray();
  const map = new Map<string, ClubYearStats>();

  for (const m of allMatches) {
    if (!m.played || !m.ratings) continue;
    const rating = m.ratings.find((r) => r.playerId === playerId);
    if (!rating) continue;

    const year = new Date(m.date).getUTCFullYear();
    const clubId = clubAt(m.date);
    const key = `${year}|${clubId}`;

    let s = map.get(key);
    if (!s) {
      s = {
        year,
        clubId,
        matches: 0,
        goals: 0,
        assists: 0,
        minutes: 0,
        yellowCards: 0,
        redCards: 0,
        totalRating: 0,
        avgRating: 0,
      };
      map.set(key, s);
    }

    s.matches += 1;
    s.goals += rating.goals;
    s.assists += rating.assists;
    s.totalRating += rating.rating;

    let enter = 0;
    let exit = 90;
    if (m.events) {
      for (const e of m.events) {
        if (e.type === "substitution") {
          if (e.scorerId === playerId) exit = Math.min(exit, e.minute);
          if (e.assistId === playerId) enter = Math.max(enter, e.minute);
        } else if (e.type === "red_card" && e.scorerId === playerId) {
          exit = Math.min(exit, e.minute);
          s.redCards += 1;
        } else if (e.type === "yellow_card" && e.scorerId === playerId) {
          s.yellowCards += 1;
        }
      }
    }
    s.minutes += Math.max(0, exit - enter);
  }

  for (const s of map.values()) {
    s.avgRating = s.matches > 0 ? s.totalRating / s.matches : 0;
  }

  return [...map.values()].sort(
    (a, b) => a.year - b.year || a.clubId.localeCompare(b.clubId),
  );
}
