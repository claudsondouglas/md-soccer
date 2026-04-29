import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  db,
  hasTable,
  SEASON_START,
  type ClubFans,
  type ClubFinance,
  type CompetitionEnrollment,
  type FinanceEntry,
  type Match,
  type Player,
  type Save,
  type Team,
} from "./db";
import { buildUserEnrollments } from "./inscriptions";
import {
  COMPETITIONS,
  LIB_PARTICIPATION_PRIZE,
  type ClubPayment,
  type CompetitionContext,
  type CompetitionResult,
  type QueuedNotification,
} from "./competitions";
import { annualRevenue } from "./finance";
import { computeForm } from "./form";
import {
  findClub,
  findClubAnywhere,
  findLeague,
  getCountryPyramid,
  homeLeagueOf,
  LEAGUES,
  LIBERTADORES_LEAGUE_ID,
  LIBERTADORES_SLOTS_BY_COUNTRY,
  libertadoresParticipants,
  stadiumCapacity,
} from "./leagues";
import {
  countPendingActionNotifications,
  pushNotification,
} from "./notifications";
import { generateSquad } from "./players";
import { applyPlayerDevelopment } from "./development";
import {
  ageAndPromoteYouthPlayers,
  developYouthPlayers,
  generateYouthIntake,
} from "./youth";
import {
  applyDailyConditionRecoveryInPlace,
  applyMatchEffectsInPlace,
  decayFatigueLoadInPlace,
  isAvailableForMatch,
  progressInjuriesInPlace,
  resetSeasonInjuryCountersInPlace,
  type QueuedPlayerNotification,
} from "./injuries";
import {
  buildOwnSquadReports,
  generateScoutsForClub,
  progressScoutMissions,
} from "./scouts";
import {
  applyFanDynamics,
  computeAttendance,
  MAX_TICKET_PRICE,
  seedFansForSave,
  ticketPrice,
} from "./fans";
import {
  applyPromotionRelegation,
  getCompositionForLeague,
  seedCompositionsForSave,
} from "./relegation";
import { simulateMatch } from "./simulate";
import {
  expireOldSponsorOffers,
  processSponsorships,
  seedSponsorshipsForSave,
} from "./sponsors";
import { computeStandings } from "./standings";
import {
  AI_TRANSFER_ROUND_INTERVAL_DAYS,
  executeTransfer,
  expireOldTransferOffers,
  findInterestedAiBuyer,
  runAiTransferRound,
} from "./transfers";
import { effectivePrice } from "./values";
import {
  contractEndAt,
  evaluateOffer,
  expectedSalary,
  monthlyWage,
} from "./salary";

const ONE_DAY = 24 * 60 * 60 * 1000;
const STARTING_YEAR = 2026;

async function safeClubFans(
  saveId: string,
  clubId: string,
): Promise<ClubFans | null> {
  if (!hasTable("clubFans")) return null;
  try {
    return (
      (await db.clubFans
        .where("[saveId+clubId]")
        .equals([saveId, clubId])
        .first()) ?? null
    );
  } catch {
    return null;
  }
}

async function loadAllClubFans(saveId: string): Promise<Map<string, ClubFans>> {
  const out = new Map<string, ClubFans>();
  if (!hasTable("clubFans")) return out;
  try {
    const all = await db.clubFans.where({ saveId }).toArray();
    for (const f of all) out.set(f.clubId, f);
  } catch {
    // ignore
  }
  return out;
}

/**
 * Aplica suspensões e a queda de 1 jogo nas suspensões existentes em
 * memória. Retorna ids alterados pra que o caller faça bulkPut único.
 */
function applySuspensionUpdatesInPlace(input: {
  players: Player[];
  redCardPlayerIds: string[];
  participantIds: Set<string>;
}): Set<string> {
  const changed = new Set<string>();
  const redSet = new Set(input.redCardPlayerIds);
  for (const p of input.players) {
    if (!input.participantIds.has(p.id)) continue;
    const cur = p.suspensionGames ?? 0;
    let next = cur;
    if (cur > 0) next = cur - 1;
    if (redSet.has(p.id)) next = 2;
    if (next !== cur) {
      p.suspensionGames = next;
      changed.add(p.id);
    }
  }
  return changed;
}

async function applyCompetitionResult(
  ctx: CompetitionContext,
  result: CompetitionResult,
): Promise<void> {
  if (result.newMatches?.length) {
    await db.matches.bulkAdd(result.newMatches);
  }
  if (result.payments?.length) {
    await db.transaction(
      "rw",
      [db.finance, db.clubFinance],
      async () => {
        for (const p of result.payments as ClubPayment[]) {
          if (p.clubId === ctx.userClubId) {
            await db.finance.add({
              id: crypto.randomUUID(),
              saveId: ctx.saveId,
              year: p.year,
              type: "prize",
              description: p.description,
              amount: p.amount,
              createdAt: Date.now(),
            });
          } else {
            const cf = await db.clubFinance
              .where("[saveId+clubId]")
              .equals([ctx.saveId, p.clubId])
              .first();
            if (cf) {
              await db.clubFinance.update(cf.id, {
                cash: cf.cash + p.amount,
              });
            }
          }
        }
      },
    );
  }
  if (result.notifications?.length) {
    for (const n of result.notifications as QueuedNotification[]) {
      await pushNotification({
        saveId: ctx.saveId,
        date: ctx.currentDate,
        type: n.type,
        title: n.title,
        body: n.body,
      });
    }
  }
}

export interface AdvanceResult {
  kind:
    | "day"
    | "matchDayReached"
    | "matchesPlayed"
    | "seasonEnd"
    | "blocked";
  myMatchId: string | null;
  /** Quando `kind === "blocked"`, número de ações pendentes na caixa. */
  pendingActions?: number;
}

async function persistEnrollments(
  saveId: string,
  year: number,
  enrollments: CompetitionEnrollment[],
): Promise<void> {
  if (!hasTable("enrollments")) return;
  await db.transaction("rw", db.enrollments, async () => {
    await db.enrollments
      .where("[saveId+year]")
      .equals([saveId, year])
      .delete();
    if (enrollments.length > 0) {
      await db.enrollments.bulkAdd(enrollments);
    }
  });
}

async function setLibertadoresComposition(
  saveId: string,
  clubIds: string[],
): Promise<void> {
  if (!hasTable("leagueCompositions")) return;
  const existing = await db.leagueCompositions
    .where("[saveId+leagueId]")
    .equals([saveId, LIBERTADORES_LEAGUE_ID])
    .first();
  if (existing) {
    await db.leagueCompositions.update(existing.id, { clubIds });
  } else {
    await db.leagueCompositions.add({
      id: crypto.randomUUID(),
      saveId,
      leagueId: LIBERTADORES_LEAGUE_ID,
      clubIds,
    });
  }
}

/**
 * Calcula os 18 participantes da próxima edição da Libertadores.
 * Para cada país: usa as posições finais do tier-1 quando há partidas
 * jogadas (caso típico do país do usuário); senão recai para o rating.
 */
async function nextLibertadoresParticipants(
  saveId: string,
): Promise<string[]> {
  const out: string[] = [];
  const playedMatches = await db.matches
    .where({ saveId })
    .filter((m) => m.played && m.competition !== "cup")
    .toArray();
  for (const [country, slots] of Object.entries(LIBERTADORES_SLOTS_BY_COUNTRY)) {
    const tier1 = LEAGUES.find((l) => l.country === country && l.tier === 1);
    if (!tier1) continue;
    const leagueMatches = playedMatches.filter((m) => m.leagueId === tier1.id);
    if (leagueMatches.length > 0) {
      const compIds = await getCompositionForLeague(saveId, tier1.id);
      const clubIds =
        compIds.length > 0 ? compIds : tier1.clubs.map((c) => c.id);
      const standings = computeStandings(leagueMatches, clubIds);
      out.push(...standings.slice(0, slots).map((r) => r.clubId));
    } else {
      const sorted = [...tier1.clubs].sort((a, b) => b.rating - a.rating);
      out.push(...sorted.slice(0, slots).map((c) => c.id));
    }
  }
  return out;
}

/** Number of full month boundaries (1st of any month) crossed in (prev, next]. */
function monthsCrossed(prev: number, next: number): number {
  if (next <= prev) return 0;
  const p = new Date(prev);
  const n = new Date(next);
  const a = p.getUTCFullYear() * 12 + p.getUTCMonth();
  const b = n.getUTCFullYear() * 12 + n.getUTCMonth();
  return Math.max(0, b - a);
}

async function applyAdvanceSideEffects(input: {
  saveId: string;
  prevDate: number;
  newDate: number;
  players: Player[];
  /** ids alterados em memória (acumulador). */
  dirty: Set<string>;
  /** ids deletados em memória (acumulador). */
  deleted: Set<string>;
  notifications: QueuedPlayerNotification[];
}): Promise<void> {
  const months = monthsCrossed(input.prevDate, input.newDate);
  if (months > 0) {
    await chargeWages({
      saveId: input.saveId,
      months,
      newDate: input.newDate,
      players: input.players,
    });
  }
}

function resolveMatchTicketPrice(input: {
  match: Match;
  homeFans: ClubFans | null;
  homeForm: number;
  userClubId: string;
  userTicketPrice?: number;
}): number {
  const isUserHome = input.match.homeClubId === input.userClubId;
  if (isUserHome && input.userTicketPrice != null) {
    return Math.max(
      0,
      Math.min(MAX_TICKET_PRICE, Math.round(input.userTicketPrice)),
    );
  }
  return ticketPrice({ fans: input.homeFans, form: input.homeForm });
}

async function applyMatchGate(input: {
  saveId: string;
  match: Match;
  attendance: number;
  /** Preço já resolvido para esta partida. */
  price: number;
  userClubId: string;
}): Promise<void> {
  const { saveId, match, attendance, price, userClubId } = input;
  if (attendance <= 0) return;
  const isUserHome = match.homeClubId === userClubId;
  const gross = attendance * price;
  if (gross <= 0) return;
  const homeClub = findClubAnywhere(match.homeClubId);
  const awayClub = findClubAnywhere(match.awayClubId);
  const awayRating = Math.max(0, Math.min(1, awayClub?.rating ?? 0.5));
  const travelCost = Math.round(100_000 * awayRating + gross * 0.01 * awayRating);
  const year = new Date(match.date).getUTCFullYear();
  const homeName = homeClub?.name ?? match.homeClubId;
  const awayName = awayClub?.name ?? match.awayClubId;
  const attendanceLabel = formatAttendance(attendance);

  if (isUserHome) {
    await db.finance.add({
      id: crypto.randomUUID(),
      saveId,
      year,
      type: "gate",
      description: `Renda · vs ${awayName} · ${attendanceLabel} · R$ ${price}/ing.`,
      amount: gross,
      createdAt: Date.now(),
    });
  } else {
    const cf = await db.clubFinance
      .where("[saveId+clubId]")
      .equals([saveId, match.homeClubId])
      .first();
    if (cf) {
      await db.clubFinance.update(cf.id, { cash: cf.cash + gross });
    }
  }

  if (match.awayClubId === userClubId) {
    await db.finance.add({
      id: crypto.randomUUID(),
      saveId,
      year,
      type: "travel",
      description: `Custos de viagem · vs ${homeName}`,
      amount: -travelCost,
      createdAt: Date.now(),
    });
  } else {
    const cf = await db.clubFinance
      .where("[saveId+clubId]")
      .equals([saveId, match.awayClubId])
      .first();
    if (cf) {
      await db.clubFinance.update(cf.id, { cash: cf.cash - travelCost });
    }
  }
}

interface BatchedFinanceCtx {
  /** Mutated in place; ids carregados do DB já com cash atualizado. */
  byClubId: Map<string, ClubFinance>;
  /** Lançamentos do clube do usuário (gate + travel) acumulados. */
  userEntries: FinanceEntry[];
}

/**
 * Versão batched do `applyMatchGate`: opera sobre um `BatchedFinanceCtx`
 * em memória. O caller faz um único `bulkPut(clubFinance)` e
 * `bulkAdd(finance)` no final do dia.
 */
function applyMatchGateBatched(input: {
  saveId: string;
  match: Match;
  attendance: number;
  price: number;
  userClubId: string;
  ctx: BatchedFinanceCtx;
}): void {
  const { saveId, match, attendance, price, userClubId, ctx } = input;
  if (attendance <= 0) return;
  const isUserHome = match.homeClubId === userClubId;
  const gross = attendance * price;
  if (gross <= 0) return;
  const homeClub = findClubAnywhere(match.homeClubId);
  const awayClub = findClubAnywhere(match.awayClubId);
  const awayRating = Math.max(0, Math.min(1, awayClub?.rating ?? 0.5));
  const travelCost = Math.round(100_000 * awayRating + gross * 0.01 * awayRating);
  const year = new Date(match.date).getUTCFullYear();
  const homeName = homeClub?.name ?? match.homeClubId;
  const awayName = awayClub?.name ?? match.awayClubId;
  const attendanceLabel = formatAttendance(attendance);

  if (isUserHome) {
    ctx.userEntries.push({
      id: crypto.randomUUID(),
      saveId,
      year,
      type: "gate",
      description: `Renda · vs ${awayName} · ${attendanceLabel} · R$ ${price}/ing.`,
      amount: gross,
      createdAt: Date.now(),
    });
  } else {
    const cf = ctx.byClubId.get(match.homeClubId);
    if (cf) cf.cash += gross;
  }

  if (match.awayClubId === userClubId) {
    ctx.userEntries.push({
      id: crypto.randomUUID(),
      saveId,
      year,
      type: "travel",
      description: `Custos de viagem · vs ${homeName}`,
      amount: -travelCost,
      createdAt: Date.now(),
    });
  } else {
    const cf = ctx.byClubId.get(match.awayClubId);
    if (cf) cf.cash -= travelCost;
  }
}

function formatAttendance(n: number): string {
  if (n >= 1000) {
    return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1).replace(".0", "")}k`;
  }
  return `${n}`;
}

/**
 * Quanto a IA pode operar no vermelho antes de "ser resgatada". Modela
 * sócio-torcedor / aporte do presidente / cota estatutária mínima sem
 * inflar caixa de quem está saudável. Tier mais baixo, menor o piso (clube
 * pequeno tem menos credor disposto a salvar).
 */
function rescueFloorForClub(clubId: string): number {
  const league = homeLeagueOf(clubId);
  const tier = league?.tier ?? 1;
  if (tier === 1) return -10_000_000;
  if (tier === 2) return -3_000_000;
  return -1_000_000;
}

async function chargeWages(input: {
  saveId: string;
  months: number;
  newDate: number;
  players: Player[];
}): Promise<void> {
  const { saveId, months, newDate, players } = input;
  const team = await db.teams.where({ saveId }).first();
  if (!team) return;
  if (players.length === 0) return;

  const wagesByClub = new Map<string, number>();
  for (const p of players) {
    if (p.category && p.category !== "pro") continue;
    wagesByClub.set(
      p.clubId,
      (wagesByClub.get(p.clubId) ?? 0) + monthlyWage(p),
    );
  }

  const userMonthly = wagesByClub.get(team.clubId) ?? 0;
  if (userMonthly > 0) {
    await db.finance.add({
      id: crypto.randomUUID(),
      saveId,
      year: new Date(newDate).getUTCFullYear(),
      type: "wages",
      description:
        months === 1 ? "Salários do mês" : `Salários (${months} meses)`,
      amount: -userMonthly * months,
      createdAt: Date.now(),
    });
  }

  const clubFinances = await db.clubFinance.where({ saveId }).toArray();
  const updates: ClubFinance[] = [];
  for (const cf of clubFinances) {
    if (cf.clubId === team.clubId) continue;
    const monthly = wagesByClub.get(cf.clubId);
    if (!monthly) continue;
    const rawCash = cf.cash - monthly * months;
    const floor = rescueFloorForClub(cf.clubId);
    const next = rawCash < floor ? floor : rawCash;
    if (next !== cf.cash) updates.push({ ...cf, cash: next });
  }
  if (updates.length > 0) {
    await db.clubFinance.bulkPut(updates);
  }
}

function releaseExpiredContractsInPlace(input: {
  players: Player[];
  newDate: number;
  deleted: Set<string>;
  notifications: QueuedPlayerNotification[];
  saveId: string;
  userClubId?: string;
}): void {
  for (const p of input.players) {
    if (p.contractUntil > 0 && p.contractUntil < input.newDate) {
      input.deleted.add(p.id);
      if (input.userClubId && p.clubId === input.userClubId) {
        input.notifications.push({
          saveId: input.saveId,
          date: input.newDate,
          type: "transfer",
          title: `${p.name} virou agente livre`,
          body: "Contrato encerrado · jogador deixou o clube",
        });
      }
    }
  }
}

export interface BuyResult {
  ok: boolean;
  reason?: string;
  price?: number;
  /** Quando true, falha foi do jogador recusando salário/duração. */
  rejectedByPlayer?: boolean;
}

export interface SellResult {
  ok: boolean;
  reason?: string;
  buyerClubId?: string;
  price?: number;
}

export interface ContractOfferInput {
  /** Salário anual em R$. */
  salary: number;
  /** Duração em anos (1–5). */
  years: number;
}

interface GameState {
  activeSaveId: string | null;
  setActiveSave: (id: string | null) => void;
  createSave: (name: string) => Promise<Save>;
  deleteSave: (id: string) => Promise<void>;
  createTeam: (input: { saveId: string; leagueId: string; clubId: string }) => Promise<Team>;
  simulateUserMatch: (matchId: string) => Promise<void>;
  advance: () => Promise<AdvanceResult>;
  buyPlayer: (playerId: string, offer: ContractOfferInput) => Promise<BuyResult>;
  sellPlayer: (playerId: string) => Promise<SellResult>;
  toggleListing: (playerId: string) => Promise<void>;
}

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      activeSaveId: null,
      setActiveSave: (id) => set({ activeSaveId: id }),
      createSave: async (name) => {
        const now = Date.now();
        const save: Save = {
          id: crypto.randomUUID(),
          name: name.trim(),
          currentDate: SEASON_START,
          createdAt: now,
          updatedAt: now,
        };
        await db.saves.add(save);
        set({ activeSaveId: save.id });
        return save;
      },
      deleteSave: async (id) => {
        await db.transaction(
          "rw",
          [
            db.saves,
            db.teams,
            db.matches,
            db.players,
            db.finance,
            db.clubFinance,
            db.transfers,
            db.notifications,
            db.enrollments,
            db.transferOffers,
            db.scouts,
            db.scoutReports,
            db.scoutMissions,
          ],
          async () => {
            if (hasTable("scoutMissions")) {
              await db.scoutMissions.where({ saveId: id }).delete();
            }
            if (hasTable("scoutReports")) {
              await db.scoutReports.where({ saveId: id }).delete();
            }
            if (hasTable("scouts")) {
              await db.scouts.where({ saveId: id }).delete();
            }
            if (hasTable("transferOffers")) {
              await db.transferOffers.where({ saveId: id }).delete();
            }
            if (hasTable("enrollments")) {
              await db.enrollments.where({ saveId: id }).delete();
            }
            await db.notifications.where({ saveId: id }).delete();
            await db.transfers.where({ saveId: id }).delete();
            await db.clubFinance.where({ saveId: id }).delete();
            await db.finance.where({ saveId: id }).delete();
            await db.players.where({ saveId: id }).delete();
            await db.matches.where({ saveId: id }).delete();
            await db.teams.where({ saveId: id }).delete();
            await db.saves.delete(id);
          },
        );
        set((state) =>
          state.activeSaveId === id ? { activeSaveId: null } : state,
        );
      },
      createTeam: async ({ saveId, leagueId, clubId }) => {
        const club = findClub(leagueId, clubId);
        const league = findLeague(leagueId);
        if (!club || !league) throw new Error("Clube não encontrado");
        const team: Team = {
          id: crypto.randomUUID(),
          saveId,
          leagueId,
          clubId,
          name: club.name,
          primaryColor: club.primaryColor,
          secondaryColor: club.secondaryColor,
          createdAt: Date.now(),
        };
        await seedCompositionsForSave(saveId, league.country);
        await seedFansForSave(saveId);
        // Primeiro ano: classificação por rating (não há histórico de jogos).
        const seedLibParticipants = libertadoresParticipants();
        await setLibertadoresComposition(saveId, seedLibParticipants);
        const initClubIds = league.clubs.map((c) => c.id);
        const initCtx: CompetitionContext = {
          saveId,
          league,
          clubIds: initClubIds,
          year: STARTING_YEAR,
          userClubId: clubId,
          currentDate: SEASON_START,
          libertadoresClubIds: seedLibParticipants,
        };
        const userCompetitions = COMPETITIONS.filter((c) => {
          if (c.id === "league") return true;
          if (c.id === "cup") return true;
          if (c.id === "libertadores") return true;
          return false;
        });
        const allCompetitionMatches = userCompetitions.flatMap((c) =>
          c.generateSeason(initCtx),
        );
        const pyramidLeagues = getCountryPyramid(league.country);
        for (const otherLeague of pyramidLeagues) {
          if (otherLeague.id === league.id) continue;
          const otherCtx: CompetitionContext = {
            saveId,
            league: otherLeague,
            clubIds: otherLeague.clubs.map((c) => c.id),
            year: STARTING_YEAR,
            userClubId: clubId,
            currentDate: SEASON_START,
          };
          allCompetitionMatches.push(
            ...COMPETITIONS.filter((c) => c.id === "league").flatMap((c) =>
              c.generateSeason(otherCtx),
            ),
          );
        }
        // Generate squads + finances for ALL clubs across every league/country
        // so the user can scout & buy from any league (e.g. Argentina) even if
        // they aren't simulating that pyramid.
        const allClubs = new Map<
          string,
          { club: (typeof league.clubs)[number]; country: string }
        >();
        for (const l of LEAGUES) {
          for (const c of l.clubs) {
            allClubs.set(c.id, { club: c, country: l.country });
          }
        }
        const players: Player[] = [];
        for (const { club: c, country } of allClubs.values()) {
          players.push(
            ...generateSquad({
              saveId,
              clubId: c.id,
              teamRating: c.rating,
              country,
              currentDate: SEASON_START,
            }),
          );
        }
        const initialRevenue: FinanceEntry = {
          id: crypto.randomUUID(),
          saveId,
          year: STARTING_YEAR,
          type: "annual_revenue",
          description: `Faturamento ${STARTING_YEAR}`,
          amount: annualRevenue(club),
          createdAt: Date.now(),
        };
        const clubFinances: ClubFinance[] = [];
        for (const { club: aiClub } of allClubs.values()) {
          if (aiClub.id === clubId) continue;
          clubFinances.push({
            id: crypto.randomUUID(),
            saveId,
            clubId: aiClub.id,
            cash: Math.round(annualRevenue(aiClub) * 1.5),
          });
        }

        // Premiação de participação na Libertadores (50M para cada inscrito).
        const libParticipants = seedLibParticipants;
        const userInLib = libParticipants.includes(clubId);
        const initialFinanceEntries: FinanceEntry[] = [initialRevenue];
        if (userInLib) {
          initialFinanceEntries.push({
            id: crypto.randomUUID(),
            saveId,
            year: STARTING_YEAR,
            type: "prize",
            description: `Libertadores ${STARTING_YEAR} · Participação`,
            amount: LIB_PARTICIPATION_PRIZE,
            createdAt: Date.now(),
          });
        }
        const cfByClubId = new Map(clubFinances.map((c) => [c.clubId, c]));
        for (const participantId of libParticipants) {
          if (participantId === clubId) continue;
          const cf = cfByClubId.get(participantId);
          if (cf) cf.cash += LIB_PARTICIPATION_PRIZE;
        }
        await db.transaction(
          "rw",
          [
            db.saves,
            db.teams,
            db.matches,
            db.players,
            db.finance,
            db.clubFinance,
            db.transfers,
          ],
          async () => {
            await db.transfers.where({ saveId }).delete();
            await db.clubFinance.where({ saveId }).delete();
            await db.finance.where({ saveId }).delete();
            await db.players.where({ saveId }).delete();
            await db.matches.where({ saveId }).delete();
            await db.teams.where({ saveId }).delete();
            await db.teams.add(team);
            await db.matches.bulkAdd(allCompetitionMatches);
            await db.players.bulkAdd(players);
            await db.finance.bulkAdd(initialFinanceEntries);
            await db.clubFinance.bulkAdd(clubFinances);
            await db.saves.update(saveId, {
              currentDate: SEASON_START,
              updatedAt: Date.now(),
            });
          },
        );
        // Sponsorships need players already in DB so squad averages compute.
        await seedSponsorshipsForSave(
          saveId,
          STARTING_YEAR,
          clubId,
          SEASON_START,
        );
        await persistEnrollments(
          saveId,
          STARTING_YEAR,
          buildUserEnrollments({
            saveId,
            team,
            league,
            year: STARTING_YEAR,
            libertadoresClubIds: seedLibParticipants,
          }),
        );
        // Bootstrap das categorias de base do usuário: 4 sub-15 + 4 sub-17 +
        // 4 sub-20. Clubes AI não recebem seed (vão acumulando via intake
        // anual a partir do primeiro fim de temporada).
        for (let i = 0; i < 4; i++) {
          await generateYouthIntake({
            saveId,
            clubId,
            teamRating: club.rating,
            country: league.country,
            currentDate: SEASON_START,
          });
        }
        // Bootstrap acima gera só sub-15. Promove parte deles pra sub-17/20
        // pra dar profundidade desde o primeiro dia.
        const bootstrapYouths = await db.players
          .where("[saveId+clubId]")
          .equals([saveId, clubId])
          .filter((p) => p.category === "sub15")
          .toArray();
        for (let i = 0; i < bootstrapYouths.length; i++) {
          if (i < 6) {
            await db.players.update(bootstrapYouths[i].id, {
              category: "sub17",
              age: 17,
              overall: Math.min(
                bootstrapYouths[i].potential ?? 60,
                bootstrapYouths[i].overall + 5,
              ),
            });
          } else if (i < 10) {
            await db.players.update(bootstrapYouths[i].id, {
              category: "sub20",
              age: 19,
              overall: Math.min(
                bootstrapYouths[i].potential ?? 60,
                bootstrapYouths[i].overall + 10,
              ),
            });
          }
        }

        // Olheiros iniciais e reports do próprio elenco. Clubes AI também
        // ganham olheiros para que o sistema esteja simétrico, mas hoje
        // ainda não rodam missões automáticas (próximo passo).
        if (hasTable("scouts") && hasTable("scoutReports")) {
          for (const l of LEAGUES) {
            for (const c of l.clubs) {
              const clubScouts = generateScoutsForClub({
                saveId,
                clubId: c.id,
                clubRating: c.rating,
                currentDate: SEASON_START,
              });
              if (clubScouts.length > 0) {
                await db.scouts.bulkAdd(clubScouts);
              }
            }
          }

          // Reports do próprio elenco do usuário (nível 2, com leve ruído).
          const ownPlayers = await db.players
            .where("[saveId+clubId]")
            .equals([saveId, clubId])
            .toArray();
          const ownReports = buildOwnSquadReports({
            saveId,
            clubId,
            players: ownPlayers,
            currentDate: SEASON_START,
          });
          if (ownReports.length > 0) {
            await db.scoutReports.bulkAdd(ownReports);
          }
        }
        return team;
      },
      advance: async (): Promise<AdvanceResult> => {
        const saveId = get().activeSaveId;
        const idle: AdvanceResult = { kind: "day", myMatchId: null };
        if (!saveId) return idle;
        const save = await db.saves.get(saveId);
        if (!save) return idle;
        const team = await db.teams.where({ saveId }).first();
        if (!team) return idle;

        const pendingActions = await countPendingActionNotifications(saveId);
        if (pendingActions > 0) {
          return {
            kind: "blocked",
            myMatchId: null,
            pendingActions,
          };
        }

        await expireOldSponsorOffers({
          saveId,
          currentDate: save.currentDate,
        });
        await expireOldTransferOffers({
          saveId,
          currentDate: save.currentDate,
        });

        // Curto-circuita ao primeiro futuro não jogado em vez de
        // materializar todos os jogos futuros.
        const nextUnplayed = await db.matches
          .where("[saveId+date]")
          .between(
            [saveId, save.currentDate],
            [saveId, Infinity],
            true,
            true,
          )
          .filter((m) => !m.played)
          .first();

        if (!nextUnplayed) {
          const league = findLeague(team.leagueId);
          const club = findClub(team.leagueId, team.clubId);
          if (!league || !club) return idle;

          const seasonYear = new Date(save.currentDate).getUTCFullYear();
          const currentClubIds = await getCompositionForLeague(
            saveId,
            league.id,
          );
          const seasonEndCtx: CompetitionContext = {
            saveId,
            league,
            clubIds: currentClubIds,
            year: seasonYear,
            userClubId: team.clubId,
            currentDate: save.currentDate,
          };
          for (const c of COMPETITIONS) {
            const result = await c.onSeasonEnd(seasonEndCtx);
            await applyCompetitionResult(seasonEndCtx, result);
          }

          await runAiTransferRound({
            saveId,
            date: save.currentDate,
            league,
            clubIds: currentClubIds,
            userClubId: team.clubId,
          });

          const pyramidResult = await applyPromotionRelegation({
            saveId,
            country: league.country,
            year: seasonYear,
            date: save.currentDate,
            userClubId: team.clubId,
          });

          // Limpa contadores de lesão da temporada que terminou — feeds da
          // chance de crônica volta ao zero.
          {
            const all = await db.players.where({ saveId }).toArray();
            const changed = resetSeasonInjuryCountersInPlace(all);
            if (changed.size > 0) {
              await db.players.bulkPut(all.filter((p) => changed.has(p.id)));
            }
          }

          // Categorias de base — fim de temporada: aniversário coletivo,
          // promoção/descarte por idade, intake de novos sub-15, evolução.
          await ageAndPromoteYouthPlayers({
            saveId,
            date: save.currentDate,
            userClubId: team.clubId,
          });
          for (const l of LEAGUES) {
            for (const c of l.clubs) {
              await generateYouthIntake({
                saveId,
                clubId: c.id,
                teamRating: c.rating,
                country: l.country,
                currentDate: save.currentDate,
              });
            }
          }
          await developYouthPlayers({ saveId });

          // End-of-season player development: evolve overall toward potential
          // based on form, age and team rating.
          await applyPlayerDevelopment(saveId);
          // Update fan base of every club based on what they accomplished.
          await applyFanDynamics({ saveId, year: seasonYear });

          // Sponsorships: pay current contracts, expire, generate offers.
          const positions = new Map<
            string,
            { position: number; total: number }
          >();
          const allPlayedMatches = await db.matches
            .where({ saveId })
            .filter((m) => m.competition !== "cup" && m.played)
            .toArray();
          const compositionsAll = await db.leagueCompositions
            .where({ saveId })
            .toArray()
            .catch(() => []);
          for (const comp of compositionsAll) {
            const lm = allPlayedMatches.filter(
              (m) => m.leagueId === comp.leagueId,
            );
            if (lm.length === 0) continue;
            const standings = computeStandings(lm, comp.clubIds);
            standings.forEach((row, i) => {
              positions.set(row.clubId, {
                position: i + 1,
                total: standings.length,
              });
            });
          }
          await processSponsorships({
            saveId,
            year: seasonYear,
            userClubId: team.clubId,
            positions,
            currentDate: save.currentDate,
          });

          let nextLeague = league;
          if (pyramidResult.userMoved) {
            const newLeague = findLeague(pyramidResult.userMoved.toLeagueId);
            if (newLeague) {
              nextLeague = newLeague;
              await db.teams.update(team.id, { leagueId: newLeague.id });
            }
          }

          const nextYear = seasonYear + 1;
          const newDate = Date.UTC(nextYear, 1, 1);
          const nextClubIds = await getCompositionForLeague(
            saveId,
            nextLeague.id,
          );
          // Classificação por posição final do tier-1 de cada país (com
          // fallback para rating quando a liga não foi simulada).
          const nextLibClubIds = await nextLibertadoresParticipants(saveId);
          const nextCtx: CompetitionContext = {
            saveId,
            league: nextLeague,
            clubIds: nextClubIds,
            year: nextYear,
            userClubId: team.clubId,
            currentDate: newDate,
            libertadoresClubIds: nextLibClubIds,
          };
          const userCompetitionsNext = COMPETITIONS.filter((c) => {
            if (c.id === "league") return true;
            if (c.id === "cup") return true;
            if (c.id === "libertadores") return true;
            return false;
          });
          const newMatches = userCompetitionsNext.flatMap((c) =>
            c.generateSeason(nextCtx),
          );
          for (const otherLeague of getCountryPyramid(nextLeague.country)) {
            if (otherLeague.id === nextLeague.id) continue;
            const otherClubIds = await getCompositionForLeague(
              saveId,
              otherLeague.id,
            );
            const otherCtx: CompetitionContext = {
              saveId,
              league: otherLeague,
              clubIds: otherClubIds,
              year: nextYear,
              userClubId: team.clubId,
              currentDate: newDate,
            };
            newMatches.push(
              ...COMPETITIONS.filter((c) => c.id === "league").flatMap(
                (c) => c.generateSeason(otherCtx),
              ),
            );
          }
          const newRevenue: FinanceEntry = {
            id: crypto.randomUUID(),
            saveId,
            year: nextYear,
            type: "annual_revenue",
            description: `Faturamento ${nextYear}`,
            amount: annualRevenue(club),
            createdAt: Date.now(),
          };
          const userPlaysLibNext = nextLibClubIds.includes(team.clubId);
          const aiLibParticipants = nextLibClubIds.filter(
            (id) => id !== team.clubId,
          );
          const aiCashUpdates = getCountryPyramid(league.country)
            .flatMap((l) => l.clubs)
            .filter(
              (c, i, arr) =>
                arr.findIndex((x) => x.id === c.id) === i &&
                c.id !== team.clubId,
            )
            .map((c) => ({
              clubId: c.id,
              add: annualRevenue(c),
            }));
          for (const id of aiLibParticipants) {
            const existing = aiCashUpdates.find((u) => u.clubId === id);
            if (existing) existing.add += LIB_PARTICIPATION_PRIZE;
            else
              aiCashUpdates.push({ clubId: id, add: LIB_PARTICIPATION_PRIZE });
          }
          await db.transaction(
            "rw",
            [
              db.saves,
              db.matches,
              db.finance,
              db.clubFinance,
              db.leagueCompositions,
            ],
            async () => {
              await db.matches.where({ saveId }).delete();
              await db.matches.bulkAdd(newMatches);
              await setLibertadoresComposition(saveId, nextLibClubIds);
              await db.finance.add(newRevenue);
              if (userPlaysLibNext) {
                await db.finance.add({
                  id: crypto.randomUUID(),
                  saveId,
                  year: nextYear,
                  type: "prize",
                  description: `Libertadores ${nextYear} · Participação`,
                  amount: LIB_PARTICIPATION_PRIZE,
                  createdAt: Date.now(),
                });
              }
              for (const u of aiCashUpdates) {
                const cf = await db.clubFinance
                  .where("[saveId+clubId]")
                  .equals([saveId, u.clubId])
                  .first();
                if (cf) {
                  await db.clubFinance.update(cf.id, {
                    cash: cf.cash + u.add,
                  });
                } else {
                  await db.clubFinance.add({
                    id: crypto.randomUUID(),
                    saveId,
                    clubId: u.clubId,
                    cash: u.add,
                  });
                }
              }
              await db.saves.update(saveId, {
                currentDate: newDate,
                updatedAt: Date.now(),
              });
            },
          );
          await persistEnrollments(
            saveId,
            nextYear,
            buildUserEnrollments({
              saveId,
              team,
              league: nextLeague,
              year: nextYear,
              libertadoresClubIds: nextLibClubIds,
            }),
          );
          const seasonEndPlayers = await db.players.where({ saveId }).toArray();
          const seasonEndDirty = new Set<string>();
          const seasonEndDeleted = new Set<string>();
          const seasonEndNotifs: QueuedPlayerNotification[] = [];
          await applyAdvanceSideEffects({
            saveId,
            prevDate: save.currentDate,
            newDate,
            players: seasonEndPlayers,
            dirty: seasonEndDirty,
            deleted: seasonEndDeleted,
            notifications: seasonEndNotifs,
          });
          releaseExpiredContractsInPlace({
            players: seasonEndPlayers,
            newDate,
            deleted: seasonEndDeleted,
            notifications: seasonEndNotifs,
            saveId,
            userClubId: team.clubId,
          });
          if (seasonEndDeleted.size > 0) {
            await db.players.bulkDelete([...seasonEndDeleted]);
          }
          if (seasonEndDirty.size > 0) {
            const toPut = seasonEndPlayers.filter(
              (p) => seasonEndDirty.has(p.id) && !seasonEndDeleted.has(p.id),
            );
            if (toPut.length > 0) await db.players.bulkPut(toPut);
          }
          for (const n of seasonEndNotifs) {
            await pushNotification({
              saveId: n.saveId,
              date: n.date,
              type: n.type,
              title: n.title,
              body: n.body,
            });
          }
          return { kind: "seasonEnd", myMatchId: null };
        }

        const todayUnplayed = await db.matches
          .where("[saveId+date]")
          .equals([saveId, save.currentDate])
          .filter((m) => !m.played)
          .toArray();

        // No matches today — just step 1 day, optionally stop on next match day.
        if (todayUnplayed.length === 0) {
          const target = save.currentDate + ONE_DAY;
          await db.saves.update(saveId, {
            currentDate: target,
            updatedAt: Date.now(),
          });
          // Carrega jogadores UMA vez e aplica todos os ticks diários em
          // memória; persistência única via bulkPut/bulkDelete no fim.
          const players = await db.players.where({ saveId }).toArray();
          const dirty = new Set<string>();
          const deleted = new Set<string>();
          const notifications: QueuedPlayerNotification[] = [];

          await applyAdvanceSideEffects({
            saveId,
            prevDate: save.currentDate,
            newDate: target,
            players,
            dirty,
            deleted,
            notifications,
          });

          const injuryRes = progressInjuriesInPlace({
            players,
            saveId,
            date: target,
            userClubId: team.clubId,
            days: 1,
          });
          for (const id of injuryRes.changed) dirty.add(id);
          notifications.push(...injuryRes.notifications);

          for (const id of applyDailyConditionRecoveryInPlace({
            players,
            playedTodayIds: new Set(),
            days: 1,
          })) {
            dirty.add(id);
          }
          for (const id of decayFatigueLoadInPlace({ players, days: 1 })) {
            dirty.add(id);
          }

          if (deleted.size > 0) {
            await db.players.bulkDelete([...deleted]);
          }
          if (dirty.size > 0) {
            const toPut = players.filter(
              (p) => dirty.has(p.id) && !deleted.has(p.id),
            );
            if (toPut.length > 0) await db.players.bulkPut(toPut);
          }
          for (const n of notifications) {
            await pushNotification({
              saveId: n.saveId,
              date: n.date,
              type: n.type,
              title: n.title,
              body: n.body,
            });
          }

          // Tick diário das missões de scout: completa as que venceram.
          await progressScoutMissions({
            saveId,
            date: target,
            userClubId: team.clubId,
          });
          const newDayMatches = await db.matches
            .where("[saveId+date]")
            .equals([saveId, target])
            .filter((m) => !m.played)
            .toArray();
          const userPlaysToday = newDayMatches.some(
            (m) =>
              m.homeClubId === team.clubId || m.awayClubId === team.clubId,
          );
          if (userPlaysToday) {
            return { kind: "matchDayReached", myMatchId: null };
          }
          return { kind: "day", myMatchId: null };
        }

        // Today has unplayed matches: simulate them in place.
        const target = save.currentDate;
        let myMatchId: string | null = null;

        // Pré-carrega TUDO que será necessário pro dia: jogadores, fans,
        // finanças. Indexa por clubId pra evitar N queries por partida.
        const allPlayers = await db.players.where({ saveId }).toArray();
        const playerIndex = new Map<string, Player>();
        const squadByClub = new Map<string, Player[]>();
        for (const p of allPlayers) {
          playerIndex.set(p.id, p);
          if (p.category && p.category !== "pro") continue;
          const list = squadByClub.get(p.clubId) ?? [];
          list.push(p);
          squadByClub.set(p.clubId, list);
        }
        const fansByClub = await loadAllClubFans(saveId);
        const clubFinances = await db.clubFinance.where({ saveId }).toArray();
        const financeCtx: BatchedFinanceCtx = {
          byClubId: new Map(clubFinances.map((f) => [f.clubId, { ...f }])),
          userEntries: [],
        };
        const initialClubFinanceCash = new Map(
          clubFinances.map((f) => [f.id, f.cash]),
        );
        const playedToday: { ids: string[]; date: number }[] = [];
        const suspensionParticipants = new Set<string>();
        const redCardIds: string[] = [];
        const matchUpdates: Array<{ id: string; patch: Partial<Match> }> = [];

        const dueMatches = await db.matches
          .where("[saveId+date]")
          .equals([saveId, target])
          .toArray();
        const playedSoFar = await db.matches
          .where({ saveId })
          .filter((m) => m.played)
          .toArray();

        for (const m of dueMatches) {
          if (m.played) continue;
          const isUserMatch =
            m.homeClubId === team.clubId || m.awayClubId === team.clubId;
          if (isUserMatch) {
            myMatchId = m.id;
            continue;
          }
          const homeClub =
            findClub(m.leagueId, m.homeClubId) ??
            findClubAnywhere(m.homeClubId);
          const awayClub =
            findClub(m.leagueId, m.awayClubId) ??
            findClubAnywhere(m.awayClubId);
          const homeFull = squadByClub.get(m.homeClubId) ?? [];
          const awayFull = squadByClub.get(m.awayClubId) ?? [];
          const homeAvailable = homeFull.filter(isAvailableForMatch);
          const awayAvailable = awayFull.filter(isAvailableForMatch);
          const homeForm = computeForm(playedSoFar, m.homeClubId, m.date);
          const awayForm = computeForm(playedSoFar, m.awayClubId, m.date);
          const capacity = homeClub ? stadiumCapacity(homeClub) : 20_000;
          const homeFans = fansByClub.get(m.homeClubId) ?? null;
          const awayFans = fansByClub.get(m.awayClubId) ?? null;
          const matchPrice = resolveMatchTicketPrice({
            match: m,
            homeFans,
            homeForm,
            userClubId: team.clubId,
            userTicketPrice: team.ticketPrice,
          });
          const att = computeAttendance({
            homeFans,
            awayFans,
            capacity,
            homeForm,
            ticketPrice: matchPrice,
          });
          const result = simulateMatch({
            homeClubId: m.homeClubId,
            awayClubId: m.awayClubId,
            homeForm,
            awayForm,
            homeRating: homeClub?.rating,
            awayRating: awayClub?.rating,
            homeSquad: homeAvailable,
            awaySquad: awayAvailable,
            homeFormation:
              (m.homeClubId === team.clubId ? team.formation : undefined) ??
              homeClub?.formation ??
              "4-3-3",
            awayFormation:
              (m.awayClubId === team.clubId ? team.formation : undefined) ??
              awayClub?.formation ??
              "4-3-3",
            crowdFactor: att.fillPct,
          });
          matchUpdates.push({
            id: m.id,
            patch: {
              homeScore: result.homeScore,
              awayScore: result.awayScore,
              played: true,
              events: result.events,
              ratings: result.ratings,
              stoppage: result.stoppage,
              attendance: att.attendance,
              capacity: att.capacity,
            },
          });
          applyMatchGateBatched({
            saveId,
            match: m,
            attendance: att.attendance,
            price: matchPrice,
            userClubId: team.clubId,
            ctx: financeCtx,
          });
          for (const p of homeFull) suspensionParticipants.add(p.id);
          for (const p of awayFull) suspensionParticipants.add(p.id);
          for (const id of result.redCardPlayerIds) redCardIds.push(id);
          playedToday.push({
            ids: result.ratings.map((r) => r.playerId),
            date: m.date,
          });
        }

        // Mutações de jogadores em memória (suspensões + efeitos pós-jogo).
        const playerDirty = applySuspensionUpdatesInPlace({
          players: allPlayers,
          redCardPlayerIds: redCardIds,
          participantIds: suspensionParticipants,
        });
        const playerNotifications: QueuedPlayerNotification[] = [];
        for (const entry of playedToday) {
          const eff = applyMatchEffectsInPlace({
            players: allPlayers,
            playerIndex,
            playedIds: entry.ids,
            matchDate: entry.date,
            saveId,
            userClubId: team.clubId,
          });
          for (const id of eff.changed) playerDirty.add(id);
          playerNotifications.push(...eff.notifications);
        }

        await db.transaction(
          "rw",
          [db.saves, db.matches, db.players, db.finance, db.clubFinance],
          async () => {
            for (const u of matchUpdates) {
              await db.matches.update(u.id, u.patch);
            }
            if (playerDirty.size > 0) {
              const toPut = allPlayers.filter((p) => playerDirty.has(p.id));
              if (toPut.length > 0) await db.players.bulkPut(toPut);
            }
            if (financeCtx.userEntries.length > 0) {
              await db.finance.bulkAdd(financeCtx.userEntries);
            }
            const cfChanged: ClubFinance[] = [];
            for (const cf of financeCtx.byClubId.values()) {
              const orig = initialClubFinanceCash.get(cf.id);
              if (orig !== undefined && orig !== cf.cash) cfChanged.push(cf);
            }
            if (cfChanged.length > 0) {
              await db.clubFinance.bulkPut(cfChanged);
            }
            await db.saves.update(saveId, {
              currentDate: target,
              updatedAt: Date.now(),
            });
          },
        );

        for (const n of playerNotifications) {
          await pushNotification({
            saveId: n.saveId,
            date: n.date,
            type: n.type,
            title: n.title,
            body: n.body,
          });
        }

        const currentYear = new Date(target).getUTCFullYear();
        const league = findLeague(team.leagueId);

        if (league) {
          const advanceClubIds = await getCompositionForLeague(
            saveId,
            league.id,
          );
          const advanceCtx: CompetitionContext = {
            saveId,
            league,
            clubIds: advanceClubIds,
            year: currentYear,
            userClubId: team.clubId,
            currentDate: target,
          };
          for (const c of COMPETITIONS) {
            const result = await c.afterAdvance(advanceCtx, target);
            await applyCompetitionResult(advanceCtx, result);
          }
        }

        // Pregão da IA com cadência ~biweekly. Substitui o gate
        // mid-season e roda em todas as datas em que ≥ N dias passaram desde
        // a última rodada. Combina com `urgencyMultiplier`: começa do ano
        // pechinchando, cresce a agressividade conforme dezembro se aproxima.
        const lastRound = save.lastAiTransferDate ?? 0;
        const sinceLast = target - lastRound;
        const intervalMs = AI_TRANSFER_ROUND_INTERVAL_DAYS * ONE_DAY;
        if (league && sinceLast >= intervalMs) {
          const roundClubIds = await getCompositionForLeague(saveId, league.id);
          await runAiTransferRound({
            saveId,
            date: target,
            league,
            clubIds: roundClubIds,
            userClubId: team.clubId,
          });
          await db.saves.update(saveId, { lastAiTransferDate: target });
        }

        return { kind: "matchesPlayed", myMatchId };
      },
      simulateUserMatch: async (matchId) => {
        const m = await db.matches.get(matchId);
        if (!m || m.played) return;
        const team = await db.teams.where({ saveId: m.saveId }).first();
        if (!team) return;

        const playedSoFar = await db.matches
          .where({ saveId: m.saveId })
          .filter((x) => x.played)
          .toArray();
        const allPlayers = await db.players
          .where({ saveId: m.saveId })
          .filter((p) => !p.category || p.category === "pro")
          .toArray();
        const homeSquad = allPlayers.filter((p) => p.clubId === m.homeClubId);
        const awaySquad = allPlayers.filter((p) => p.clubId === m.awayClubId);
        const homeAvailable = homeSquad.filter(isAvailableForMatch);
        const awayAvailable = awaySquad.filter(isAvailableForMatch);
        const homeClub =
          findClub(m.leagueId, m.homeClubId) ??
          findClubAnywhere(m.homeClubId);
        const awayClub =
          findClub(m.leagueId, m.awayClubId) ??
          findClubAnywhere(m.awayClubId);

        const homeForm = computeForm(playedSoFar, m.homeClubId, m.date);
        const awayForm = computeForm(playedSoFar, m.awayClubId, m.date);
        const capacity = homeClub ? stadiumCapacity(homeClub) : 20_000;
        const homeFans = await safeClubFans(m.saveId, m.homeClubId);
        const awayFans = await safeClubFans(m.saveId, m.awayClubId);
        const matchPrice = resolveMatchTicketPrice({
          match: m,
          homeFans: homeFans ?? null,
          homeForm,
          userClubId: team.clubId,
          userTicketPrice: team.ticketPrice,
        });
        const att = computeAttendance({
          homeFans: homeFans ?? null,
          awayFans: awayFans ?? null,
          capacity,
          homeForm,
          ticketPrice: matchPrice,
        });

        const result = simulateMatch({
          homeClubId: m.homeClubId,
          awayClubId: m.awayClubId,
          homeForm,
          awayForm,
          homeRating: homeClub?.rating,
          awayRating: awayClub?.rating,
          homeSquad: homeAvailable,
          awaySquad: awayAvailable,
          homeFormation:
            (m.homeClubId === team.clubId ? team.formation : undefined) ??
            homeClub?.formation ??
            "4-3-3",
          awayFormation:
            (m.awayClubId === team.clubId ? team.formation : undefined) ??
            awayClub?.formation ??
            "4-3-3",
          crowdFactor: att.fillPct,
        });

        await db.matches.update(m.id, {
          homeScore: result.homeScore,
          awayScore: result.awayScore,
          played: true,
          events: result.events,
          ratings: result.ratings,
          stoppage: result.stoppage,
          attendance: att.attendance,
          capacity: att.capacity,
        });
        await applyMatchGate({
          saveId: m.saveId,
          match: m,
          attendance: att.attendance,
          price: matchPrice,
          userClubId: team.clubId,
        });
        // Aplica suspensões + efeitos pós-jogo num único bulkPut.
        const matchPlayers = [...homeSquad, ...awaySquad];
        const matchPlayerIndex = new Map(matchPlayers.map((p) => [p.id, p]));
        const participantIds = new Set(matchPlayers.map((p) => p.id));
        const dirty = applySuspensionUpdatesInPlace({
          players: matchPlayers,
          redCardPlayerIds: result.redCardPlayerIds,
          participantIds,
        });
        const eff = applyMatchEffectsInPlace({
          players: matchPlayers,
          playerIndex: matchPlayerIndex,
          playedIds: result.ratings.map((r) => r.playerId),
          matchDate: m.date,
          saveId: m.saveId,
          userClubId: team.clubId,
        });
        for (const id of eff.changed) dirty.add(id);
        if (dirty.size > 0) {
          await db.players.bulkPut(matchPlayers.filter((p) => dirty.has(p.id)));
        }
        for (const n of eff.notifications) {
          await pushNotification({
            saveId: n.saveId,
            date: n.date,
            type: n.type,
            title: n.title,
            body: n.body,
          });
        }

        // Re-run afterAdvance so the cup bracket / etc. progresses now that
        // the user's match has been played.
        const league = findLeague(team.leagueId);
        if (league) {
          const clubIds = await getCompositionForLeague(m.saveId, league.id);
          const ctx: CompetitionContext = {
            saveId: m.saveId,
            league,
            clubIds,
            year: new Date(m.date).getUTCFullYear(),
            userClubId: team.clubId,
            currentDate: m.date,
          };
          for (const c of COMPETITIONS) {
            const r = await c.afterAdvance(ctx, m.date);
            await applyCompetitionResult(ctx, r);
          }
        }
      },
      buyPlayer: async (playerId, offer) => {
        const saveId = get().activeSaveId;
        if (!saveId) return { ok: false, reason: "Sem save ativo" };
        const save = await db.saves.get(saveId);
        const team = await db.teams.where({ saveId }).first();
        if (!save || !team) return { ok: false, reason: "Save inválido" };
        const player = await db.players.get(playerId);
        if (!player) return { ok: false, reason: "Jogador não encontrado" };
        if (player.clubId === team.clubId)
          return { ok: false, reason: "Jogador já é seu" };

        const buyerClub =
          findClub(team.leagueId, team.clubId) ??
          findClubAnywhere(team.clubId);
        const sellerClub =
          findClub(team.leagueId, player.clubId) ??
          findClubAnywhere(player.clubId);
        if (!buyerClub || !sellerClub)
          return { ok: false, reason: "Clube não encontrado" };

        const price = effectivePrice({
          player,
          sellerRating: sellerClub.rating,
          buyerRating: buyerClub.rating,
        });

        const finance = await db.finance.where({ saveId }).toArray();
        const cash = finance.reduce((s, e) => s + e.amount, 0);
        if (cash < price)
          return { ok: false, reason: "Caixa insuficiente", price };

        const sellerSquad = await db.players
          .where("[saveId+clubId]")
          .equals([saveId, player.clubId])
          .toArray();
        if (sellerSquad.length <= 18)
          return { ok: false, reason: "Vendedor não quer enfraquecer o elenco", price };

        const decision = evaluateOffer(player, {
          salary: offer.salary,
          years: offer.years,
        });
        if (!decision.accepted) {
          return {
            ok: false,
            reason: decision.reason ?? "Jogador recusou a oferta",
            price,
            rejectedByPlayer: true,
          };
        }

        await executeTransfer({
          saveId,
          player,
          fromClubId: player.clubId,
          toClubId: team.clubId,
          amount: price,
          date: save.currentDate,
          userClubId: team.clubId,
          leagueId: team.leagueId,
          salary: offer.salary,
          contractUntil: contractEndAt(save.currentDate, offer.years),
        });

        return { ok: true, price };
      },
      sellPlayer: async (playerId) => {
        const saveId = get().activeSaveId;
        if (!saveId) return { ok: false, reason: "Sem save ativo" };
        const save = await db.saves.get(saveId);
        const team = await db.teams.where({ saveId }).first();
        if (!save || !team) return { ok: false, reason: "Save inválido" };
        const player = await db.players.get(playerId);
        if (!player) return { ok: false, reason: "Jogador não encontrado" };
        if (player.clubId !== team.clubId)
          return { ok: false, reason: "Jogador não é do seu clube" };

        const userSquad = await db.players
          .where("[saveId+clubId]")
          .equals([saveId, team.clubId])
          .toArray();
        if (userSquad.length <= 18)
          return {
            ok: false,
            reason: "Elenco já está no mínimo (18 jogadores)",
          };

        const league = findLeague(team.leagueId);
        if (!league) return { ok: false, reason: "Liga não encontrada" };

        const finances = await db.clubFinance.where({ saveId }).toArray();
        const cashByClub = new Map(finances.map((f) => [f.clubId, f.cash]));

        const allPlayers = await db.players.where({ saveId }).toArray();
        const playersByClub = new Map<string, Player[]>();
        for (const p of allPlayers) {
          const list = playersByClub.get(p.clubId) ?? [];
          list.push(p);
          playersByClub.set(p.clubId, list);
        }

        const sellClubIds = await getCompositionForLeague(saveId, league.id);
        const offer = findInterestedAiBuyer({
          player,
          league,
          clubIds: sellClubIds,
          userClubId: team.clubId,
          cashByClub,
          playersByClub,
        });
        if (!offer)
          return {
            ok: false,
            reason: "Nenhum clube interessado por esse preço",
          };

        const aiYears = 2 + Math.floor(Math.random() * 3);
        await executeTransfer({
          saveId,
          player,
          fromClubId: team.clubId,
          toClubId: offer.clubId,
          amount: offer.price,
          date: save.currentDate,
          userClubId: team.clubId,
          leagueId: team.leagueId,
          salary: expectedSalary(player),
          contractUntil: contractEndAt(save.currentDate, aiYears),
        });

        return { ok: true, buyerClubId: offer.clubId, price: offer.price };
      },
      toggleListing: async (playerId) => {
        const saveId = get().activeSaveId;
        if (!saveId) return;
        const team = await db.teams.where({ saveId }).first();
        if (!team) return;
        const player = await db.players.get(playerId);
        if (!player || player.clubId !== team.clubId) return;
        await db.players.update(playerId, { listed: !player.listed });
      },
    }),
    { name: "soccer-game", partialize: (s) => ({ activeSaveId: s.activeSaveId }) },
  ),
);
