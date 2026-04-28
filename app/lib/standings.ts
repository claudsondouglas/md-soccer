import type { Match } from "./db";

export interface Standing {
  clubId: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

function blank(clubId: string): Standing {
  return {
    clubId,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDiff: 0,
    points: 0,
  };
}

export function computeStandings(
  matches: Match[],
  clubIds: string[],
): Standing[] {
  const table = new Map<string, Standing>();
  for (const id of clubIds) table.set(id, blank(id));

  for (const m of matches) {
    if (m.competition === "cup") continue;
    if (!m.played || m.homeScore == null || m.awayScore == null) continue;
    const home = table.get(m.homeClubId);
    const away = table.get(m.awayClubId);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.goalsFor += m.homeScore;
    home.goalsAgainst += m.awayScore;
    away.goalsFor += m.awayScore;
    away.goalsAgainst += m.homeScore;

    if (m.homeScore > m.awayScore) {
      home.wins += 1;
      home.points += 3;
      away.losses += 1;
    } else if (m.homeScore < m.awayScore) {
      away.wins += 1;
      away.points += 3;
      home.losses += 1;
    } else {
      home.draws += 1;
      away.draws += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  for (const s of table.values()) {
    s.goalDiff = s.goalsFor - s.goalsAgainst;
  }

  return [...table.values()].sort((a, b) => b.points - a.points);
}
