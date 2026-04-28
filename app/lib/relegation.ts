import { db, hasTable, type Match, type Notification } from "./db";
import {
  findClubAnywhere,
  findLeague,
  getCountryPyramid,
  LEAGUES,
  type League,
} from "./leagues";
import { computeStandings } from "./standings";
import { pushNotification } from "./notifications";

export interface PyramidMovement {
  clubId: string;
  fromLeagueId: string;
  toLeagueId: string;
  direction: "promoted" | "relegated";
  fromPosition: number;
  toLeagueName: string;
  fromLeagueName: string;
}

export interface PyramidApplyInput {
  saveId: string;
  country: string;
  year: number;
  date: number;
  userClubId: string;
}

export interface PyramidApplyResult {
  movements: PyramidMovement[];
  userMoved: PyramidMovement | null;
}

interface SyntheticStanding {
  clubId: string;
  position: number;
}

async function getCompositionClubIds(
  saveId: string,
  leagueId: string,
): Promise<string[]> {
  if (!hasTable("leagueCompositions")) {
    const league = findLeague(leagueId);
    return league?.clubs.map((c) => c.id) ?? [];
  }
  try {
    const comp = await db.leagueCompositions
      .where("[saveId+leagueId]")
      .equals([saveId, leagueId])
      .first();
    if (comp) return comp.clubIds;
  } catch (err) {
    console.warn("getCompositionClubIds failed", err);
  }
  const league = findLeague(leagueId);
  return league?.clubs.map((c) => c.id) ?? [];
}

async function getRealStandings(
  saveId: string,
  leagueId: string,
  clubIds: string[],
): Promise<SyntheticStanding[]> {
  const matches = await db.matches
    .where({ saveId })
    .filter(
      (m) =>
        m.leagueId === leagueId && m.competition !== "cup" && m.played,
    )
    .toArray();
  if (matches.length === 0) return simulateStandings(clubIds);
  const standings = computeStandings(matches, clubIds);
  return standings.map((s, i) => ({ clubId: s.clubId, position: i + 1 }));
}

function simulateStandings(clubIds: string[]): SyntheticStanding[] {
  const scored = clubIds.map((id) => {
    const club = findClubAnywhere(id);
    const base = club?.rating ?? 0.2;
    const noise = (Math.random() - 0.5) * 0.4;
    return { clubId: id, score: base + noise };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s, i) => ({ clubId: s.clubId, position: i + 1 }));
}

async function userPlaysIn(
  saveId: string,
  leagueId: string,
): Promise<boolean> {
  const team = await db.teams.where({ saveId }).first();
  return team?.leagueId === leagueId;
}

async function loadStandings(
  saveId: string,
  leagueId: string,
  clubIds: string[],
): Promise<SyntheticStanding[]> {
  if (await userPlaysIn(saveId, leagueId)) {
    return getRealStandings(saveId, leagueId, clubIds);
  }
  return simulateStandings(clubIds);
}

export async function applyPromotionRelegation(
  input: PyramidApplyInput,
): Promise<PyramidApplyResult> {
  const pyramid = getCountryPyramid(input.country);
  if (pyramid.length < 2) return { movements: [], userMoved: null };

  const compositions = new Map<string, string[]>();
  const standingsByLeague = new Map<string, SyntheticStanding[]>();
  for (const league of pyramid) {
    const clubIds = await getCompositionClubIds(input.saveId, league.id);
    compositions.set(league.id, [...clubIds]);
    standingsByLeague.set(
      league.id,
      await loadStandings(input.saveId, league.id, clubIds),
    );
  }

  const movements: PyramidMovement[] = [];

  for (let i = 0; i < pyramid.length - 1; i++) {
    const upper = pyramid[i];
    const lower = pyramid[i + 1];
    const slots = Math.min(upper.relegationSlots, lower.relegationSlots);
    if (slots <= 0) continue;

    const upperStandings = standingsByLeague.get(upper.id) ?? [];
    const lowerStandings = standingsByLeague.get(lower.id) ?? [];
    const upperClubIds = compositions.get(upper.id) ?? [];
    const lowerClubIds = compositions.get(lower.id) ?? [];

    const relegated = upperStandings.slice(-slots);
    const promoted = lowerStandings.slice(0, slots);

    for (const r of relegated) {
      movements.push({
        clubId: r.clubId,
        fromLeagueId: upper.id,
        toLeagueId: lower.id,
        direction: "relegated",
        fromPosition: r.position,
        fromLeagueName: upper.name,
        toLeagueName: lower.name,
      });
    }
    for (const p of promoted) {
      movements.push({
        clubId: p.clubId,
        fromLeagueId: lower.id,
        toLeagueId: upper.id,
        direction: "promoted",
        fromPosition: p.position,
        fromLeagueName: lower.name,
        toLeagueName: upper.name,
      });
    }

    const relegatedIds = new Set(relegated.map((r) => r.clubId));
    const promotedIds = new Set(promoted.map((p) => p.clubId));

    const newUpper = upperClubIds
      .filter((id) => !relegatedIds.has(id))
      .concat([...promotedIds]);
    const newLower = lowerClubIds
      .filter((id) => !promotedIds.has(id))
      .concat([...relegatedIds]);

    compositions.set(upper.id, newUpper);
    compositions.set(lower.id, newLower);
  }

  await db.transaction("rw", db.leagueCompositions, async () => {
    for (const league of pyramid) {
      const clubIds = compositions.get(league.id) ?? [];
      const existing = await db.leagueCompositions
        .where("[saveId+leagueId]")
        .equals([input.saveId, league.id])
        .first();
      if (existing) {
        await db.leagueCompositions.update(existing.id, { clubIds });
      } else {
        await db.leagueCompositions.add({
          id: crypto.randomUUID(),
          saveId: input.saveId,
          leagueId: league.id,
          clubIds,
        });
      }
    }
  });

  const userMoved =
    movements.find((m) => m.clubId === input.userClubId) ?? null;

  for (const m of movements) {
    if (m.clubId !== input.userClubId) continue;
    const verb = m.direction === "promoted" ? "promovido" : "rebaixado";
    await pushNotification({
      saveId: input.saveId,
      date: input.date,
      type: "system" satisfies Notification["type"],
      title:
        m.direction === "promoted"
          ? `${m.toLeagueName}: Acesso conquistado!`
          : `${m.toLeagueName}: Rebaixamento`,
      body: `Seu clube terminou em ${m.fromPosition}º na ${m.fromLeagueName} e foi ${verb} para a ${m.toLeagueName}.`,
    });
  }

  return { movements, userMoved };
}

/**
 * Seeds compositions for every league across every country, so the player
 * pool is global. The `country` param is kept for compatibility (was the
 * user's country) but no longer scopes the seed.
 */
export async function seedCompositionsForSave(
  saveId: string,
  _country: string,
): Promise<void> {
  if (!hasTable("leagueCompositions")) {
    console.warn(
      "leagueCompositions table not in current Dexie schema — skipping seed. Run window.soccerResetDatabase() and reload to fix.",
    );
    return;
  }
  try {
    await db.transaction("rw", db.leagueCompositions, async () => {
      await db.leagueCompositions.where({ saveId }).delete();
      for (const league of LEAGUES) {
        await db.leagueCompositions.add({
          id: crypto.randomUUID(),
          saveId,
          leagueId: league.id,
          clubIds: league.clubs.map((c) => c.id),
        });
      }
    });
  } catch (err) {
    console.warn("seedCompositionsForSave failed", err);
  }
}

export async function getCompositionForLeague(
  saveId: string,
  leagueId: string,
): Promise<string[]> {
  return getCompositionClubIds(saveId, leagueId);
}

export type { League };

export function isUserLeagueMatch(match: Match, leagueId: string): boolean {
  return match.leagueId === leagueId && match.competition !== "cup";
}
