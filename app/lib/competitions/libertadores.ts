import { db, safeReadLeagueComposition, type Match } from "../db";
import { formatCompact } from "../finance";
import {
  findClub,
  findClubAnywhere,
  LIBERTADORES_LEAGUE_ID,
  libertadoresParticipants,
} from "../leagues";
import { firstSaturdayOfYear } from "../schedule";
import {
  EMPTY_RESULT,
  type ClubPayment,
  type CompetitionContext,
  type CompetitionResult,
  type CompetitionStrategy,
  type QueuedNotification,
} from "./types";

const ONE_DAY = 24 * 60 * 60 * 1000;

interface LibRoundDef {
  round: number;
  label: string;
  /**
   * Semanas de cada perna do confronto. Rodadas eliminatórias têm dois
   * jogos (ida e volta); a final tem apenas um.
   */
  legWeeks: number[];
}

const LIB_ROUNDS: LibRoundDef[] = [
  { round: 1, label: "Pré-eliminatória", legWeeks: [3, 5] },
  { round: 2, label: "Oitavas", legWeeks: [9, 11] },
  { round: 3, label: "Quartas", legWeeks: [16, 18] },
  { round: 4, label: "Semifinais", legWeeks: [24, 26] },
  { round: 5, label: "Final", legWeeks: [32] },
];

const LIB_FINAL_ROUND = 5;

/** Ofertas e premiações da Libertadores. */
export const LIB_PARTICIPATION_PRIZE = 50_000_000;
export const LIB_RUNNER_UP_PRIZE = 100_000_000;
export const LIB_CHAMPION_PRIZE = 400_000_000;

const LIB_SLOTS = [
  { dayOffset: 3, hour: 21, minute: 30 },
  { dayOffset: 4, hour: 19, minute: 0 },
  { dayOffset: 4, hour: 21, minute: 30 },
  { dayOffset: 5, hour: 21, minute: 30 },
];

function findRoundDef(round: number): LibRoundDef | undefined {
  return LIB_ROUNDS.find((r) => r.round === round);
}

export function libertadoresRoundLabel(round: number): string {
  return findRoundDef(round)?.label ?? `Rodada ${round}`;
}

function pickSlot(matchIndex: number, totalMatches: number) {
  if (LIB_SLOTS.length === 0) {
    return { dayOffset: 4, hour: 21, minute: 30 };
  }
  if (totalMatches >= LIB_SLOTS.length) {
    return LIB_SLOTS[matchIndex % LIB_SLOTS.length];
  }
  const idx = Math.floor((matchIndex * LIB_SLOTS.length) / totalMatches);
  return LIB_SLOTS[Math.min(idx, LIB_SLOTS.length - 1)];
}

function libKickoff(
  year: number,
  weekOffset: number,
  matchIndex: number,
  totalMatches: number,
): { date: number; kickoffMinutes: number } {
  const anchorSat = firstSaturdayOfYear(year);
  const slot = pickSlot(matchIndex, totalMatches);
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

function buildRoundMatches(input: {
  saveId: string;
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
    input.pairs.forEach((pair, idx) => {
      const { date, kickoffMinutes } = libKickoff(
        input.year,
        weekOffset,
        idx,
        totalPerLeg,
      );
      // Inverte o mando na volta para garantir ida-e-volta.
      const homeId = leg === 1 ? pair.home : pair.away;
      const awayId = leg === 1 ? pair.away : pair.home;
      matches.push({
        id: crypto.randomUUID(),
        saveId: input.saveId,
        leagueId: LIBERTADORES_LEAGUE_ID,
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

function pairKey(homeId: string, awayId: string): string {
  return [homeId, awayId].sort().join("|");
}

interface ResolvedPair {
  clubA: string;
  clubB: string;
  winnerId: string;
  loserId: string;
}

function resolvePairs(roundMatches: Match[]): ResolvedPair[] {
  const grouped = new Map<string, Match[]>();
  for (const m of roundMatches) {
    const key = pairKey(m.homeClubId, m.awayClubId);
    const arr = grouped.get(key) ?? [];
    arr.push(m);
    grouped.set(key, arr);
  }
  const out: ResolvedPair[] = [];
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
    out.push({ clubA, clubB, winnerId, loserId });
  }
  return out;
}

/**
 * Bracket inicial: 18 participantes ordenados por rating.
 * - Os 4 piores entram na pré-eliminatória (2 jogos → 2 avançam).
 * - Os outros 14 vão diretos para as oitavas (16 = 14 + 2 vencedores).
 * Retorna (preliminMatches, byes).
 */
function seedBracket(participantIds: string[]): {
  prelimPairs: { home: string; away: string }[];
  byes: string[];
} {
  const ranked = [...participantIds]
    .map((id) => ({ id, rating: findClubAnywhere(id)?.rating ?? 0.3 }))
    .sort((a, b) => b.rating - a.rating);
  const byes = ranked.slice(0, 14).map((c) => c.id);
  const prelim = ranked.slice(14).map((c) => c.id);
  const shuffled = shuffle(prelim);
  const prelimPairs: { home: string; away: string }[] = [];
  for (let i = 0; i < shuffled.length; i += 2) {
    const home = shuffled[i];
    const away = shuffled[i + 1];
    if (!home || !away) continue;
    prelimPairs.push({ home, away });
  }
  return { prelimPairs, byes };
}

export class LibertadoresCompetition implements CompetitionStrategy {
  id = "libertadores";
  name = "Libertadores";

  generateSeason(ctx: CompetitionContext): Match[] {
    const participants =
      ctx.libertadoresClubIds && ctx.libertadoresClubIds.length === 18
        ? ctx.libertadoresClubIds
        : libertadoresParticipants();
    if (participants.length < 4) return [];
    const { prelimPairs } = seedBracket(participants);
    return buildRoundMatches({
      saveId: ctx.saveId,
      year: ctx.year,
      round: 1,
      pairs: prelimPairs,
    });
  }

  /**
   * Lista de pagamentos de participação (50M para cada um dos 18 inscritos).
   * Chamado pelo seed em store.ts; não emitido por afterAdvance.
   */
  participationPayments(year: number): ClubPayment[] {
    return libertadoresParticipants().map((clubId) => ({
      clubId,
      amount: LIB_PARTICIPATION_PRIZE,
      description: `Libertadores ${year} · Participação`,
      year,
    }));
  }

  async afterAdvance(
    ctx: CompetitionContext,
    target: number,
  ): Promise<CompetitionResult> {
    const playedAtTarget = await db.matches
      .where("[saveId+date]")
      .equals([ctx.saveId, target])
      .filter(
        (m) =>
          m.competition === "cup" &&
          m.leagueId === LIBERTADORES_LEAGUE_ID &&
          m.played,
      )
      .toArray();
    if (playedAtTarget.length === 0) return EMPTY_RESULT;

    const allLib = await db.matches
      .where({ saveId: ctx.saveId })
      .filter((m) => m.leagueId === LIBERTADORES_LEAGUE_ID)
      .toArray();
    const byRound = new Map<number, Match[]>();
    for (const m of allLib) {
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

      const isFinal = round === LIB_FINAL_ROUND;
      const nextDrawn = byRound.has(round + 1);
      if (!isFinal && nextDrawn) continue;

      const ties = resolvePairs(roundMatches);
      const winners: string[] = [];

      for (const t of ties) {
        winners.push(t.winnerId);
        if (isFinal) {
          result.payments!.push({
            clubId: t.loserId,
            amount: LIB_RUNNER_UP_PRIZE,
            description: `Libertadores ${ctx.year} · Vice`,
            year: ctx.year,
          });
          result.payments!.push({
            clubId: t.winnerId,
            amount: LIB_CHAMPION_PRIZE,
            description: `Libertadores ${ctx.year} · Campeão`,
            year: ctx.year,
          });
          if (t.winnerId === ctx.userClubId) {
            result.notifications!.push({
              type: "system",
              title: "Libertadores: Campeão!",
              body: `Premiação ${formatCompact(LIB_CHAMPION_PRIZE)}`,
            });
          } else if (t.loserId === ctx.userClubId) {
            result.notifications!.push({
              type: "system",
              title: "Libertadores: Vice",
              body: `Premiação ${formatCompact(LIB_RUNNER_UP_PRIZE)}`,
            });
          }
        }
      }

      if (!isFinal) {
        const def = findRoundDef(round + 1);
        if (!def) continue;

        let entrants: string[];
        if (round === 1) {
          // Oitavas: 14 byes + 2 vencedores da pré.
          const comp = await safeReadLeagueComposition(
            ctx.saveId,
            LIBERTADORES_LEAGUE_ID,
          );
          const participants =
            comp && comp.clubIds.length === 18
              ? comp.clubIds
              : libertadoresParticipants();
          const { byes } = seedBracket(participants);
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
          year: ctx.year,
          round: round + 1,
          pairs: newPairs,
        });
        result.newMatches!.push(...newMatches);

        const pairsText = newPairs
          .map((p) => {
            const home = findClubAnywhere(p.home);
            const away = findClubAnywhere(p.away);
            return `${home?.name ?? p.home} × ${away?.name ?? p.away}`;
          })
          .join(" · ");
        const note: QueuedNotification = {
          type: "draw",
          title: `Sorteio Libertadores — ${def.label}`,
          body:
            round + 1 === LIB_FINAL_ROUND
              ? `Final: ${pairsText}`
              : pairsText,
        };
        result.notifications!.push(note);
      }
    }

    return result;
  }

  async onSeasonEnd(): Promise<CompetitionResult> {
    return EMPTY_RESULT;
  }
}

// re-export for store usage in seed
export { findClub };
