import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  db,
  hasTable,
  SEASON_START,
  type ClubFans,
  type ClubFinance,
  type FinanceEntry,
  type Player,
  type Save,
  type Team,
} from "./db";
import {
  COMPETITIONS,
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
  LEAGUES,
  stadiumCapacity,
} from "./leagues";
import { pushNotification } from "./notifications";
import { generateSquad } from "./players";
import { applyPlayerDevelopment } from "./development";
import {
  applyFanDynamics,
  computeAttendance,
  seedFansForSave,
} from "./fans";
import {
  applyPromotionRelegation,
  getCompositionForLeague,
  seedCompositionsForSave,
} from "./relegation";
import { simulateMatch } from "./simulate";
import {
  processSponsorships,
  seedSponsorshipsForSave,
} from "./sponsors";
import { computeStandings } from "./standings";
import {
  executeTransfer,
  findInterestedAiBuyer,
  runAiTransferRound,
} from "./transfers";
import { effectivePrice } from "./values";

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

async function applySuspensionUpdates(input: {
  squadHome: Player[];
  squadAway: Player[];
  redCardPlayerIds: string[];
}): Promise<void> {
  const both = [...input.squadHome, ...input.squadAway];
  const redSet = new Set(input.redCardPlayerIds);
  for (const p of both) {
    const cur = p.suspensionGames ?? 0;
    let next = cur;
    if (cur > 0) next = cur - 1; // sat out this match
    if (redSet.has(p.id)) next = 2; // expelled → 2 games suspension
    if (next !== cur) {
      await db.players.update(p.id, { suspensionGames: next });
    }
  }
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
  kind: "day" | "matchDayReached" | "matchesPlayed" | "seasonEnd";
  myMatchId: string | null;
}

export interface BuyResult {
  ok: boolean;
  reason?: string;
  price?: number;
}

export interface SellResult {
  ok: boolean;
  reason?: string;
  buyerClubId?: string;
  price?: number;
}

interface GameState {
  activeSaveId: string | null;
  setActiveSave: (id: string | null) => void;
  createSave: (name: string) => Promise<Save>;
  deleteSave: (id: string) => Promise<void>;
  createTeam: (input: { saveId: string; leagueId: string; clubId: string }) => Promise<Team>;
  simulateUserMatch: (matchId: string) => Promise<void>;
  advance: () => Promise<AdvanceResult>;
  buyPlayer: (playerId: string) => Promise<BuyResult>;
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
          ],
          async () => {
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
        const initClubIds = league.clubs.map((c) => c.id);
        const initCtx: CompetitionContext = {
          saveId,
          league,
          clubIds: initClubIds,
          year: STARTING_YEAR,
          userClubId: clubId,
          currentDate: SEASON_START,
        };
        const userCompetitions =
          league.country === "Brasil"
            ? COMPETITIONS
            : COMPETITIONS.filter((c) => c.id === "league");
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
            await db.finance.add(initialRevenue);
            await db.clubFinance.bulkAdd(clubFinances);
            await db.saves.update(saveId, {
              currentDate: SEASON_START,
              updatedAt: Date.now(),
            });
          },
        );
        // Sponsorships need players already in DB so squad averages compute.
        await seedSponsorshipsForSave(saveId, STARTING_YEAR, clubId);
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

        const futureMatches = await db.matches
          .where("[saveId+date]")
          .between(
            [saveId, save.currentDate],
            [saveId, Infinity],
            true,
            true,
          )
          .sortBy("date");
        const nextUnplayed = futureMatches.find((m) => !m.played);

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
          const nextCtx: CompetitionContext = {
            saveId,
            league: nextLeague,
            clubIds: nextClubIds,
            year: nextYear,
            userClubId: team.clubId,
            currentDate: newDate,
          };
          const userCompetitionsNext =
            nextLeague.country === "Brasil"
              ? COMPETITIONS
              : COMPETITIONS.filter((c) => c.id === "league");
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
          await db.transaction(
            "rw",
            [db.saves, db.matches, db.finance, db.clubFinance],
            async () => {
              await db.matches.where({ saveId }).delete();
              await db.matches.bulkAdd(newMatches);
              await db.finance.add(newRevenue);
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

        await db.transaction(
          "rw",
          db.saves,
          db.matches,
          db.players,
          async () => {
            const dueMatches = await db.matches
              .where("[saveId+date]")
              .equals([saveId, target])
              .toArray();
            if (dueMatches.length > 0) {
              const playedSoFar = await db.matches
                .where({ saveId })
                .filter((m) => m.played)
                .toArray();
              const allPlayers = await db.players
                .where({ saveId })
                .toArray();
              const squadByClub = new Map<string, Player[]>();
              for (const p of allPlayers) {
                const list = squadByClub.get(p.clubId) ?? [];
                list.push(p);
                squadByClub.set(p.clubId, list);
              }

              for (const m of dueMatches) {
                if (m.played) continue;
                const isUserMatch =
                  m.homeClubId === team.clubId ||
                  m.awayClubId === team.clubId;
                if (isUserMatch) {
                  // User matches are simulated only after the user enters the
                  // match page and presses Assistir/Pular.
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
                const homeAvailable = homeFull.filter(
                  (p) => (p.suspensionGames ?? 0) === 0,
                );
                const awayAvailable = awayFull.filter(
                  (p) => (p.suspensionGames ?? 0) === 0,
                );
                const homeForm = computeForm(playedSoFar, m.homeClubId, m.date);
                const awayForm = computeForm(playedSoFar, m.awayClubId, m.date);
                const capacity = homeClub
                  ? stadiumCapacity(homeClub)
                  : 20_000;
                const homeFans = await safeClubFans(saveId, m.homeClubId);
                const awayFans = await safeClubFans(saveId, m.awayClubId);
                const att = computeAttendance({
                  homeFans: homeFans ?? null,
                  awayFans: awayFans ?? null,
                  capacity,
                  homeForm,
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
                  homeFormation: homeClub?.formation ?? "4-3-3",
                  awayFormation: awayClub?.formation ?? "4-3-3",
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
                await applySuspensionUpdates({
                  squadHome: homeFull,
                  squadAway: awayFull,
                  redCardPlayerIds: result.redCardPlayerIds,
                });
              }
            }
            await db.saves.update(saveId, {
              currentDate: target,
              updatedAt: Date.now(),
            });
          },
        );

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

        if (save.midSeasonAiYear !== currentYear) {
          const allMatches = await db.matches.where({ saveId }).toArray();
          const playedCount = allMatches.filter((m) => m.played).length;
          if (allMatches.length > 0 && playedCount >= allMatches.length / 2) {
            if (league) {
              const midClubIds = await getCompositionForLeague(
                saveId,
                league.id,
              );
              await runAiTransferRound({
                saveId,
                date: target,
                league,
                clubIds: midClubIds,
                userClubId: team.clubId,
              });
              await db.saves.update(saveId, {
                midSeasonAiYear: currentYear,
              });
            }
          }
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
          .toArray();
        const homeSquad = allPlayers.filter((p) => p.clubId === m.homeClubId);
        const awaySquad = allPlayers.filter((p) => p.clubId === m.awayClubId);
        const homeAvailable = homeSquad.filter(
          (p) => (p.suspensionGames ?? 0) === 0,
        );
        const awayAvailable = awaySquad.filter(
          (p) => (p.suspensionGames ?? 0) === 0,
        );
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
        const att = computeAttendance({
          homeFans: homeFans ?? null,
          awayFans: awayFans ?? null,
          capacity,
          homeForm,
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
          homeFormation: homeClub?.formation ?? "4-3-3",
          awayFormation: awayClub?.formation ?? "4-3-3",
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
        await applySuspensionUpdates({
          squadHome: homeSquad,
          squadAway: awaySquad,
          redCardPlayerIds: result.redCardPlayerIds,
        });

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
      buyPlayer: async (playerId) => {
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

        await executeTransfer({
          saveId,
          player,
          fromClubId: player.clubId,
          toClubId: team.clubId,
          amount: price,
          date: save.currentDate,
          userClubId: team.clubId,
          leagueId: team.leagueId,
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

        await executeTransfer({
          saveId,
          player,
          fromClubId: team.clubId,
          toClubId: offer.clubId,
          amount: offer.price,
          date: save.currentDate,
          userClubId: team.clubId,
          leagueId: team.leagueId,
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
