import { db, hasTable, type ClubFans, type Match } from "./db";
import {
  findClubAnywhere,
  getCountryPyramid,
  LEAGUES,
  LIBERTADORES_LEAGUE_ID,
  type Club,
  type League,
} from "./leagues";
import { computeStandings } from "./standings";

export interface FanCategoryDelta {
  loyal: number;
  trophy: number;
  bandwagon: number;
}

export type SeasonOutcome =
  | "league_champion"
  | "promoted"
  | "continental"
  | "mid_table"
  | "bad_season"
  | "relegated";

/**
 * Multipliers per category based on the season outcome. Each value is a
 * percentage delta applied to the existing fan count for that category.
 * Positive grows; negative loses.
 */
const OUTCOME_DELTA: Record<SeasonOutcome, FanCategoryDelta> = {
  league_champion: { loyal: 0.015, trophy: 0.08, bandwagon: 0.22 },
  promoted: { loyal: 0.008, trophy: 0.05, bandwagon: 0.32 },
  continental: { loyal: 0.005, trophy: 0.03, bandwagon: 0.06 },
  mid_table: { loyal: 0.0, trophy: -0.01, bandwagon: -0.03 },
  bad_season: { loyal: -0.005, trophy: -0.05, bandwagon: -0.18 },
  relegated: { loyal: -0.012, trophy: -0.10, bandwagon: -0.55 },
};

/** Bonus when winning the cup, applied on top of league outcome. */
const CUP_CHAMPION_DELTA: FanCategoryDelta = {
  loyal: 0.005,
  trophy: 0.05,
  bandwagon: 0.10,
};

/** Bonus for being a cup runner-up. */
const CUP_FINAL_DELTA: FanCategoryDelta = {
  loyal: 0.001,
  trophy: 0.015,
  bandwagon: 0.03,
};

const CONTINENTAL_SLOTS = 4;

export function totalFans(fans: ClubFans): number {
  return Math.round(fans.loyal + fans.trophy + fans.bandwagon);
}

/**
 * Support level [0..1]. Reflects how reliable the support is regardless of
 * form — clubs with mostly loyal fans keep showing up even in bad spells.
 * Form pulls bandwagon and trophy fans up or down.
 */
export function supportLevel(fans: ClubFans, form: number): number {
  const total = totalFans(fans);
  if (total === 0) return 0;
  const f = Math.max(0, Math.min(1, form));
  // Loyal: 0.65 baseline + form perturbation up to 0.95
  // Trophy: 0.20..0.85 by form
  // Bandwagon: 0.05..0.95 by form
  const loyalAttend = fans.loyal * (0.65 + 0.30 * f);
  const trophyAttend = fans.trophy * (0.20 + 0.65 * f);
  const bandwagonAttend = fans.bandwagon * (0.05 + 0.90 * f);
  return Math.min(1, (loyalAttend + trophyAttend + bandwagonAttend) / total);
}

/**
 * Computes attendance for a match. The stadium splits 90% home / 10% away.
 * Home fill ratio combina apoio, forma e preço do ingresso, com um teto duro
 * em ~95% (jogos lotados são exceção, não regra) e ruído por partida.
 */
export function computeAttendance(input: {
  homeFans: ClubFans | null;
  awayFans: ClubFans | null;
  capacity: number;
  homeForm: number;
  /** Preço do ingresso (R$, 0–500). Quando ausente, usa 100. */
  ticketPrice?: number;
}): {
  attendance: number;
  homeFans: number;
  awayFans: number;
  capacity: number;
  fillPct: number;
} {
  const homeAlloc = Math.round(input.capacity * 0.9);
  const awayAlloc = input.capacity - homeAlloc;

  const support = input.homeFans
    ? supportLevel(input.homeFans, input.homeForm)
    : 0;
  const price = input.ticketPrice ?? 100;
  const fill = homeFillRatio({ support, form: input.homeForm, price });
  const variance = 1 + (Math.random() - 0.5) * 0.14; // ±7% ruído por jogo
  const homeIn = Math.max(
    0,
    Math.min(homeAlloc, Math.round(homeAlloc * fill * variance)),
  );

  const awayWilling = input.awayFans
    ? Math.round(
        input.awayFans.loyal * 0.04 +
          input.awayFans.trophy * 0.02 +
          input.awayFans.bandwagon * 0.005,
      )
    : 0;
  const awayIn = Math.min(awayAlloc, awayWilling);

  const attendance = homeIn + awayIn;
  return {
    attendance,
    homeFans: homeIn,
    awayFans: awayIn,
    capacity: input.capacity,
    fillPct: input.capacity > 0 ? attendance / input.capacity : 0,
  };
}

/**
 * Fração [0..0.95] da arquibancada do mandante que efetivamente comparece.
 * - Apoio cobre o piso (clube pequeno tem pouca demanda mesmo de graça).
 * - Forma puxa para cima/baixo.
 * - Preço gera elasticidade: ingresso caro afasta o público modinha primeiro.
 */
function homeFillRatio(input: {
  support: number;
  form: number;
  price: number;
}): number {
  const supportFill = 0.30 + input.support * 0.45; // 0.30 — 0.75
  const formFill = (input.form - 0.5) * 0.18; // ±0.09
  const priceRatio = Math.max(0, Math.min(1, input.price / MAX_TICKET_PRICE));
  const priceFill = 0.08 - priceRatio * 0.55; // +0.08 (grátis) → -0.47 (teto)
  const raw = supportFill + formFill + priceFill;
  if (raw < 0.05) return 0.05;
  if (raw > 0.92) return 0.92;
  return raw;
}

/** Teto máximo (R$) que o usuário pode cobrar por ingresso. */
export const MAX_TICKET_PRICE = 250;

/**
 * Preço médio sugerido do ingresso para a partida (R$, 0–MAX_TICKET_PRICE).
 * Cresce com o tamanho da torcida e a forma recente; piso baixo para clubes
 * pequenos.
 */
export function ticketPrice(input: {
  fans: ClubFans | null;
  form: number;
}): number {
  if (!input.fans) return 25;
  const total = totalFans(input.fans);
  const sizeFactor = Math.min(1, total / 25_000_000);
  const base = 20 + 130 * sizeFactor; // R$ 20 — R$ 150
  const formMult = 0.6 + 0.9 * Math.max(0, Math.min(1, input.form)); // 0.6 — 1.5
  const raw = Math.round(base * formMult);
  return Math.max(0, Math.min(MAX_TICKET_PRICE, raw));
}

function willingHomeAttendance(fans: ClubFans, form: number): number {
  const f = Math.max(0, Math.min(1, form));
  return Math.round(
    fans.loyal * (0.55 + 0.4 * f) +
      fans.trophy * (0.20 + 0.6 * f) +
      fans.bandwagon * (0.05 + 0.85 * f),
  );
}

export async function seedFansForSave(saveId: string): Promise<void> {
  if (!hasTable("clubFans")) {
    console.warn(
      "clubFans table not in current Dexie schema — skipping seed. Run window.soccerResetDatabase() and reload to fix.",
    );
    return;
  }
  try {
    await db.transaction("rw", db.clubFans, async () => {
      await db.clubFans.where({ saveId }).delete();
      for (const league of LEAGUES) {
        for (const club of league.clubs) {
          const fans = initialFans(club);
          await db.clubFans.add({
            id: crypto.randomUUID(),
            saveId,
            clubId: club.id,
            loyal: fans.loyal,
            trophy: fans.trophy,
            bandwagon: fans.bandwagon,
          });
        }
      }
    });
  } catch (err) {
    console.warn("seedFansForSave failed", err);
  }
}

function initialFans(club: Club): {
  loyal: number;
  trophy: number;
  bandwagon: number;
} {
  // Torcida total proporcional ao rating. Curva exponencial leve para que
  // clubes top tenham bem mais que a média. Flamengo (1.0) ≈ 36M, mid (0.5)
  // ≈ 5M, pequeno (0.1) ≈ 200k.
  const rating = Math.max(0, Math.min(1, club.rating));
  const total = Math.max(20_000, Math.round(36_000_000 * Math.pow(rating, 1.7)));

  // Clubes grandes atraem mais "modinha"; pequenos são quase só fiéis.
  const bandwagonShare = 0.05 + rating * 0.18; // 0.05..0.23
  const trophyShare = 0.15 + rating * 0.12; // 0.15..0.27
  const loyalShare = 1 - bandwagonShare - trophyShare;

  return {
    loyal: Math.round(total * loyalShare),
    trophy: Math.round(total * trophyShare),
    bandwagon: Math.round(total * bandwagonShare),
  };
}

interface ApplyFanDynamicsInput {
  saveId: string;
  /** Year of the season that just ended. */
  year: number;
}

/**
 * End-of-season fan dynamics. Reads matches/standings from the DB, infers an
 * outcome per club, and applies category-specific deltas with small noise.
 */
export async function applyFanDynamics(
  input: ApplyFanDynamicsInput,
): Promise<void> {
  if (!hasTable("clubFans") || !hasTable("leagueCompositions")) {
    return;
  }
  const allMatches = await db.matches
    .where({ saveId: input.saveId })
    .toArray();
  const fansList = await db.clubFans.where({ saveId: input.saveId }).toArray();
  const fansByClub = new Map(fansList.map((f) => [f.clubId, f]));
  const compositions = await db.leagueCompositions
    .where({ saveId: input.saveId })
    .toArray();

  // Build outcome map per club from each league's standings.
  const outcomes = new Map<string, SeasonOutcome>();
  for (const comp of compositions) {
    const league = findLeague(comp.leagueId);
    if (!league) continue;
    const leagueMatches = allMatches.filter(
      (m) =>
        m.leagueId === comp.leagueId &&
        m.competition !== "cup" &&
        m.played,
    );
    if (leagueMatches.length === 0) continue;
    const standings = computeStandings(leagueMatches, comp.clubIds);
    standings.forEach((row, i) => {
      const position = i + 1;
      outcomes.set(row.clubId, classifyOutcome(league, position));
    });
  }

  // Cup result: only "Brasil" has the cup right now. Find latest cup champion.
  const cupChampionByCountry = await detectCupChampions(allMatches);

  for (const [clubId, fans] of fansByClub) {
    const club = findClubAnywhere(clubId);
    if (!club) continue;
    const outcome = outcomes.get(clubId) ?? "mid_table";
    const delta = { ...OUTCOME_DELTA[outcome] };

    // Cup bonuses (per home league country).
    const home = LEAGUES.find((l) =>
      l.clubs.some((c) => c.id === clubId),
    );
    const country = home?.country ?? "Brasil";
    const cup = cupChampionByCountry.get(country);
    if (cup?.championClubId === clubId) {
      delta.loyal += CUP_CHAMPION_DELTA.loyal;
      delta.trophy += CUP_CHAMPION_DELTA.trophy;
      delta.bandwagon += CUP_CHAMPION_DELTA.bandwagon;
    } else if (cup?.runnerUpClubId === clubId) {
      delta.loyal += CUP_FINAL_DELTA.loyal;
      delta.trophy += CUP_FINAL_DELTA.trophy;
      delta.bandwagon += CUP_FINAL_DELTA.bandwagon;
    }

    // Per-category random noise so fluctuations feel organic.
    const noise = () => (Math.random() - 0.5) * 0.02;
    const newLoyal = applyDelta(fans.loyal, delta.loyal + noise() * 0.2);
    const newTrophy = applyDelta(fans.trophy, delta.trophy + noise());
    const newBandwagon = applyDelta(fans.bandwagon, delta.bandwagon + noise() * 2);

    await db.clubFans.update(fans.id, {
      loyal: Math.max(1000, newLoyal),
      trophy: Math.max(0, newTrophy),
      bandwagon: Math.max(0, newBandwagon),
    });
  }
}

function classifyOutcome(league: League, position: number): SeasonOutcome {
  const totalSlots = league.clubs.length;
  const relegationStart =
    league.relegationSlots > 0 ? totalSlots - league.relegationSlots + 1 : Infinity;

  if (position === 1) return "league_champion";
  if (league.tier > 1 && position <= league.relegationSlots) return "promoted";
  if (league.tier === 1 && position <= CONTINENTAL_SLOTS) return "continental";
  if (position >= relegationStart) return "relegated";
  if (position > totalSlots * 0.6) return "bad_season";
  return "mid_table";
}

interface CupChampionInfo {
  championClubId: string;
  runnerUpClubId: string;
}

async function detectCupChampions(
  matches: Match[],
): Promise<Map<string, CupChampionInfo>> {
  const out = new Map<string, CupChampionInfo>();
  // Cup matches use the user's leagueId, but we want to attribute by country.
  const cupMatches = matches.filter(
    (m) =>
      m.competition === "cup" &&
      m.leagueId !== LIBERTADORES_LEAGUE_ID &&
      m.played,
  );
  if (cupMatches.length === 0) return out;
  // Final round = max round within cup matches.
  const maxRound = Math.max(
    ...cupMatches.map((m) => m.cupRound ?? m.round),
  );
  const finalMatches = cupMatches.filter(
    (m) => (m.cupRound ?? m.round) === maxRound,
  );
  if (finalMatches.length === 0) return out;
  // Sum legs to determine champion.
  const tally = new Map<string, number>();
  let clubA: string | null = null;
  let clubB: string | null = null;
  for (const m of finalMatches) {
    if (clubA == null) {
      clubA = m.homeClubId;
      clubB = m.awayClubId;
    }
    if (m.homeScore == null || m.awayScore == null) continue;
    const aGoals = m.homeClubId === clubA ? m.homeScore : m.awayScore;
    const bGoals = m.homeClubId === clubB ? m.homeScore : m.awayScore;
    tally.set(clubA, (tally.get(clubA) ?? 0) + aGoals);
    tally.set(clubB!, (tally.get(clubB!) ?? 0) + bGoals);
  }
  if (clubA == null || clubB == null) return out;
  const aGoals = tally.get(clubA) ?? 0;
  const bGoals = tally.get(clubB) ?? 0;
  const champion = aGoals >= bGoals ? clubA : clubB;
  const runnerUp = champion === clubA ? clubB : clubA;
  const home = findClubAnywhere(champion);
  const homeLeague = LEAGUES.find((l) =>
    l.clubs.some((c) => c.id === champion),
  );
  const country = homeLeague?.country ?? "Brasil";
  out.set(country, {
    championClubId: champion,
    runnerUpClubId: runnerUp,
  });
  return out;
}

function applyDelta(value: number, delta: number): number {
  return Math.round(value * (1 + delta));
}

// Local re-export so callers don't need to import findLeague separately.
function findLeague(leagueId: string): League | undefined {
  return LEAGUES.find((l) => l.id === leagueId);
}

export { getCountryPyramid };
