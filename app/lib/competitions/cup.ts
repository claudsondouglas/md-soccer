import { db, type Match } from "../db";
import { formatCompact } from "../finance";
import { findClub, findClubAnywhere, homeLeagueOf } from "../leagues";
import { firstSaturdayOfYear } from "../schedule";
import {
  EMPTY_RESULT,
  type ClubPayment,
  type CompetitionContext,
  type CompetitionResult,
  type CompetitionStrategy,
  type QueuedNotification,
} from "./types";

export function cupNameForCountry(country: string): string {
  switch (country) {
    case "Brasil":
      return "Copa do Brasil";
    case "Argentina":
      return "Copa Argentina";
    case "Chile":
      return "Copa Chile";
    case "Uruguai":
      return "Copa Uruguai";
    default:
      return `Copa ${country}`;
  }
}

const ONE_DAY = 24 * 60 * 60 * 1000;

export interface CupRoundDef {
  round: number;
  label: string;
  legWeeks: number[];
}

export const CUP_ROUNDS: CupRoundDef[] = [
  { round: 1, label: "Primeira fase", legWeeks: [6, 8] },
  { round: 2, label: "Oitavas", legWeeks: [12, 14] },
  { round: 3, label: "Quartas", legWeeks: [19, 21] },
  { round: 4, label: "Semifinais", legWeeks: [27, 29] },
  { round: 5, label: "Final", legWeeks: [36] },
];

export const CUP_FINAL_ROUND = 5;
const SEED_BYES = 12;
const CUP_PRIZE_BY_ELIM_ROUND: Record<number, number> = {
  1: 2_000_000,
  2: 6_000_000,
  3: 12_000_000,
  4: 25_000_000,
  5: 50_000_000,
};
const CUP_CHAMPION_PRIZE = 150_000_000;

/**
 * Mid-week kickoff slots. dayOffset is measured from the round's
 * anchor Saturday: 3=Tue, 4=Wed, 5=Thu of the following football-week.
 */
const CUP_SLOTS = [
  { dayOffset: 3, hour: 21, minute: 30 },
  { dayOffset: 4, hour: 19, minute: 0 },
  { dayOffset: 4, hour: 21, minute: 30 },
  { dayOffset: 5, hour: 21, minute: 30 },
];

function findRoundDef(round: number) {
  return CUP_ROUNDS.find((r) => r.round === round);
}

export function cupRoundLabel(round: number): string {
  return findRoundDef(round)?.label ?? `Rodada ${round}`;
}

function pickCupSlot(matchIndex: number, totalMatches: number) {
  if (CUP_SLOTS.length === 0) {
    return { dayOffset: 4, hour: 21, minute: 30 };
  }
  if (totalMatches >= CUP_SLOTS.length) {
    return CUP_SLOTS[matchIndex % CUP_SLOTS.length];
  }
  const idx = Math.floor((matchIndex * CUP_SLOTS.length) / totalMatches);
  return CUP_SLOTS[Math.min(idx, CUP_SLOTS.length - 1)];
}

function cupKickoff(
  year: number,
  weekOffset: number,
  matchIndex: number,
  totalMatches: number,
): { date: number; kickoffMinutes: number } {
  const anchorSat = firstSaturdayOfYear(year);
  const slot = pickCupSlot(matchIndex, totalMatches);
  const date = anchorSat + (weekOffset * 7 + slot.dayOffset) * ONE_DAY;
  return { date, kickoffMinutes: slot.hour * 60 + slot.minute };
}

function shuffle<T>(arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pairKey(homeId: string, awayId: string): string {
  return [homeId, awayId].sort().join("|");
}

function buildRoundMatches(input: {
  saveId: string;
  leagueId: string;
  year: number;
  round: number;
  pairs: { home: string; away: string }[];
}): Match[] {
  const def = findRoundDef(input.round);
  if (!def) return [];
  const matches: Match[] = [];
  const totalPerLeg = input.pairs.length;
  for (let leg = 1; leg <= def.legWeeks.length; leg++) {
    const weekOffset = def.legWeeks[leg - 1];
    input.pairs.forEach((pair, pairIndex) => {
      const { date, kickoffMinutes } = cupKickoff(
        input.year,
        weekOffset,
        pairIndex,
        totalPerLeg,
      );
      const homeId = leg === 1 ? pair.home : pair.away;
      const awayId = leg === 1 ? pair.away : pair.home;
      matches.push({
        id: crypto.randomUUID(),
        saveId: input.saveId,
        leagueId: input.leagueId,
        round: input.round,
        date,
        kickoffMinutes,
        homeClubId: homeId,
        awayClubId: awayId,
        homeScore: null,
        awayScore: null,
        played: false,
        competition: "cup",
        cupRound: input.round,
        cupRoundLabel: def.label,
        cupLeg: leg,
      });
    });
  }
  return matches;
}

interface ResolvedPair {
  clubA: string;
  clubB: string;
  winnerId: string;
  loserId: string;
  totalA: number;
  totalB: number;
}

function resolvePairs(matches: Match[]): ResolvedPair[] {
  const grouped = new Map<string, Match[]>();
  for (const m of matches) {
    const key = pairKey(m.homeClubId, m.awayClubId);
    const arr = grouped.get(key) ?? [];
    arr.push(m);
    grouped.set(key, arr);
  }

  const resolved: ResolvedPair[] = [];
  for (const ms of grouped.values()) {
    if (ms.length === 0) continue;
    const first = ms[0];
    const clubA = first.homeClubId;
    const clubB = first.awayClubId;
    let totalA = 0;
    let totalB = 0;
    for (const m of ms) {
      if (m.homeScore == null || m.awayScore == null) continue;
      if (m.homeClubId === clubA) {
        totalA += m.homeScore;
        totalB += m.awayScore;
      } else {
        totalA += m.awayScore;
        totalB += m.homeScore;
      }
    }
    let winnerId: string;
    if (totalA > totalB) winnerId = clubA;
    else if (totalB > totalA) winnerId = clubB;
    else winnerId = Math.random() < 0.5 ? clubA : clubB;
    const loserId = winnerId === clubA ? clubB : clubA;
    resolved.push({ clubA, clubB, winnerId, loserId, totalA, totalB });
  }
  return resolved;
}

/**
 * Filtra os clubes do contexto para conter apenas clubes do mesmo país do
 * torneio (defesa contra contaminação cross-country) e ordena por rating.
 */
function eligibleSorted(ctx: CompetitionContext) {
  return ctx.clubIds
    .map((id) => findClubAnywhere(id))
    .filter((c): c is NonNullable<ReturnType<typeof findClubAnywhere>> =>
      Boolean(c),
    )
    .filter((c) => homeLeagueOf(c.id)?.country === ctx.league.country)
    .sort((a, b) => b.rating - a.rating);
}

export class CupCompetition implements CompetitionStrategy {
  id = "cup";
  name = "Copa Nacional";

  generateSeason(ctx: CompetitionContext) {
    const sorted = eligibleSorted(ctx);
    if (sorted.length < 2) return [];

    // Liga de 16 clubes: pula a primeira fase, todos vão direto às oitavas.
    if (sorted.length === 16) {
      const shuffled = shuffle(sorted.map((c) => c.id));
      const pairs: { home: string; away: string }[] = [];
      for (let i = 0; i < shuffled.length; i += 2) {
        const home = shuffled[i];
        const away = shuffled[i + 1];
        if (!home || !away) continue;
        pairs.push({ home, away });
      }
      return buildRoundMatches({
        saveId: ctx.saveId,
        leagueId: ctx.league.id,
        year: ctx.year,
        round: 2,
        pairs,
      });
    }

    // Caso geral: pega top-20 (12 cabeças-de-chave + 8 na primeira fase).
    const top = sorted.slice(0, 20);
    const r1Clubs = shuffle(top.slice(SEED_BYES));
    const pairs: { home: string; away: string }[] = [];
    for (let i = 0; i < r1Clubs.length; i += 2) {
      const home = r1Clubs[i];
      const away = r1Clubs[i + 1];
      if (!home || !away) continue;
      pairs.push({ home: home.id, away: away.id });
    }
    return buildRoundMatches({
      saveId: ctx.saveId,
      leagueId: ctx.league.id,
      year: ctx.year,
      round: 1,
      pairs,
    });
  }

  async afterAdvance(
    ctx: CompetitionContext,
    target: number,
  ): Promise<CompetitionResult> {
    const cupName = cupNameForCountry(ctx.league.country);
    const playedAtTarget = await db.matches
      .where("[saveId+date]")
      .equals([ctx.saveId, target])
      .filter(
        (m) =>
          m.competition === "cup" &&
          m.leagueId === ctx.league.id &&
          m.played,
      )
      .toArray();
    if (playedAtTarget.length === 0) return EMPTY_RESULT;

    const allCup = await db.matches
      .where({ saveId: ctx.saveId })
      .filter(
        (m) => m.competition === "cup" && m.leagueId === ctx.league.id,
      )
      .toArray();
    const byRound = new Map<number, Match[]>();
    for (const m of allCup) {
      const r = m.cupRound ?? m.round;
      const arr = byRound.get(r) ?? [];
      arr.push(m);
      byRound.set(r, arr);
    }

    const justPlayedRounds = new Set<number>(
      playedAtTarget.map((m) => m.cupRound ?? m.round),
    );

    const result: CompetitionResult = {
      newMatches: [],
      payments: [],
      notifications: [],
    };

    for (const round of justPlayedRounds) {
      const roundMatches = byRound.get(round) ?? [];
      if (!roundMatches.every((m) => m.played)) continue;

      const isFinal = round === CUP_FINAL_ROUND;
      const nextDrawn = byRound.has(round + 1);
      if (!isFinal && nextDrawn) continue;

      const pairs = resolvePairs(roundMatches);
      const winners: string[] = [];
      const loserAmount = CUP_PRIZE_BY_ELIM_ROUND[round] ?? 0;

      for (const p of pairs) {
        winners.push(p.winnerId);
        if (loserAmount > 0) {
          result.payments!.push({
            clubId: p.loserId,
            amount: loserAmount,
            description: isFinal
              ? `${cupName} ${ctx.year} · Vice`
              : `${cupName} ${ctx.year} · Eliminado nas ${cupRoundLabel(round)}`,
            year: ctx.year,
          });
        }
        if (isFinal) {
          result.payments!.push({
            clubId: p.winnerId,
            amount: CUP_CHAMPION_PRIZE,
            description: `${cupName} ${ctx.year} · Campeão`,
            year: ctx.year,
          });
        }
        if (p.loserId === ctx.userClubId && loserAmount > 0) {
          result.notifications!.push({
            type: "system",
            title: isFinal
              ? `${cupName}: Vice`
              : `${cupName}: Eliminado nas ${cupRoundLabel(round)}`,
            body: `Premiação ${formatCompact(loserAmount)}`,
          });
        }
        if (isFinal && p.winnerId === ctx.userClubId) {
          result.notifications!.push({
            type: "system",
            title: `${cupName}: Campeão!`,
            body: `Premiação ${formatCompact(CUP_CHAMPION_PRIZE)}`,
          });
        }
      }

      if (!isFinal) {
        const nextRound = round + 1;
        const def = findRoundDef(nextRound);
        if (!def) continue;

        let entrants: string[];
        if (nextRound === 2) {
          const sorted = eligibleSorted(ctx).slice(0, 20);
          const byes = sorted.slice(0, SEED_BYES).map((c) => c.id);
          entrants = [...byes, ...winners];
        } else {
          entrants = winners;
        }
        const shuffled = shuffle(entrants);
        const newPairs: { home: string; away: string }[] = [];
        for (let i = 0; i < shuffled.length; i += 2) {
          const home = shuffled[i];
          const away = shuffled[i + 1];
          if (!home || !away) continue;
          newPairs.push({ home, away });
        }
        const newMatches = buildRoundMatches({
          saveId: ctx.saveId,
          leagueId: ctx.league.id,
          year: ctx.year,
          round: nextRound,
          pairs: newPairs,
        });
        result.newMatches!.push(...newMatches);

        const pairsText = newPairs
          .map((p) => {
            const home = findClub(ctx.league.id, p.home);
            const away = findClub(ctx.league.id, p.away);
            return `${home?.name ?? p.home} × ${away?.name ?? p.away}`;
          })
          .join(" · ");
        result.notifications!.push({
          type: "draw",
          title: `Sorteio ${cupName} — ${def.label}`,
          body: nextRound === CUP_FINAL_ROUND ? `Final: ${pairsText}` : pairsText,
        });
      }
    }

    return result;
  }

  async onSeasonEnd(): Promise<CompetitionResult> {
    return EMPTY_RESULT;
  }
}
