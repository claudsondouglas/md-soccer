import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  hasTable,
  type CompetitionEnrollment,
  type Match,
  type Player,
} from "~/lib/db";
import { safeReadLeagueComposition } from "~/lib/db";
import { findClub, findClubAnywhere, findLeague } from "~/lib/leagues";
import { computeStandings } from "~/lib/standings";
import { computeSeasonStats } from "~/lib/season-stats";
import {
  computeInscriptions,
  deriveEnrollmentsFromMatches,
} from "~/lib/inscriptions";
import { InscriptionCard } from "~/components/inscription-card";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.temporada";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Temporada · Soccer" }];
}

export default function SeasonHub() {
  const { saveId, save, team } = useOutletContext<CarreiraOutletContext>();

  const matches = useLiveQuery(
    async () => db.matches.where({ saveId }).toArray(),
    [saveId],
    [] as Match[],
  );
  const players = useLiveQuery(
    async () => db.players.where({ saveId }).toArray(),
    [saveId],
    [] as Player[],
  );

  const league = findLeague(team.leagueId);
  const composition = useLiveQuery(
    async () =>
      league ? await safeReadLeagueComposition(saveId, league.id) : null,
    [saveId, league?.id],
    null,
  );
  const clubIds =
    composition?.clubIds ?? league?.clubs.map((c) => c.id) ?? [];
  const leagueMatches = matches.filter((m) => m.competition !== "cup");
  const standings = league ? computeStandings(leagueMatches, clubIds) : [];
  const top3 = standings.slice(0, 3);
  const relegationSlots = league?.relegationSlots ?? 0;
  const relegationZone =
    relegationSlots > 0 ? standings.slice(-relegationSlots) : [];
  const relegationStartPosition = standings.length - relegationSlots + 1;

  const currentYear = new Date(save.currentDate).getUTCFullYear();
  const enrollments = useLiveQuery(
    async () => {
      if (!hasTable("enrollments")) return [] as CompetitionEnrollment[];
      return db.enrollments
        .where("[saveId+year]")
        .equals([saveId, currentYear])
        .toArray();
    },
    [saveId, currentYear],
    [] as CompetitionEnrollment[],
  );

  const effectiveEnrollments =
    enrollments.length > 0 || !league
      ? enrollments
      : deriveEnrollmentsFromMatches({
          saveId,
          team,
          league,
          year: currentYear,
          matches,
        });

  const inscriptions = computeInscriptions({
    matches,
    team,
    saveId,
    enrollments: effectiveEnrollments,
  });
  const knockoutInscriptions = inscriptions.filter((i) => i.id !== "league");

  const stats = computeSeasonStats(matches);
  const playerById = new Map(players.map((p) => [p.id, p]));
  const topScorer = [...stats.values()]
    .filter((s) => s.goals > 0)
    .sort((a, b) => b.goals - a.goals)[0];
  const topScorerPlayer = topScorer ? playerById.get(topScorer.playerId) : null;
  const topScorerClub = topScorerPlayer
    ? (findClub(team.leagueId, topScorerPlayer.clubId) ??
      findClubAnywhere(topScorerPlayer.clubId))
    : null;

  const playedCount = matches.filter((m) => m.played).length;
  const totalCount = matches.length;

  return (
    <>
      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Temporada {currentYear}
        </h1>
        {league && (
          <p className="text-sm text-white/60 mt-1">
            {league.name} · {playedCount} de {totalCount} jogos disputados
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to={`/carreira/${saveId}/tabela`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Tabela
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4 flex flex-col gap-3">
            {top3.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/40">
                Sem jogos disputados.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {top3.map((s, i) => {
                  const club = findClubAnywhere(s.clubId);
                  const mine = team.clubId === s.clubId;
                  return (
                    <li
                      key={s.clubId}
                      className={`flex items-center gap-2 text-sm ${
                        mine ? "text-white font-semibold" : "text-white/85"
                      }`}
                    >
                      <span className="w-4 text-white/50 tabular-nums">
                        {i + 1}
                      </span>
                      <div className="w-5 h-5 rounded-full border border-white/20 overflow-hidden flex shrink-0">
                        <div
                          className="flex-1"
                          style={{
                            backgroundColor: club?.primaryColor ?? "#888",
                          }}
                        />
                        <div
                          className="flex-1"
                          style={{
                            backgroundColor: club?.secondaryColor ?? "#888",
                          }}
                        />
                      </div>
                      <span className="flex-1 truncate">
                        {club?.name ?? s.clubId}
                      </span>
                      <span className="tabular-nums text-white/60 text-xs">
                        {s.points} pts
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {relegationZone.length > 0 && top3.length > 0 && (
              <div className="border-t border-white/10 pt-3 mt-1">
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  <span className="text-[10px] uppercase tracking-wider text-rose-300/90 font-bold">
                    Zona de rebaixamento
                  </span>
                </div>
                <ul className="flex flex-col gap-2">
                  {relegationZone.map((s, idx) => {
                    const club = findClubAnywhere(s.clubId);
                    const mine = team.clubId === s.clubId;
                    const position = relegationStartPosition + idx;
                    return (
                      <li
                        key={s.clubId}
                        className={`flex items-center gap-2 text-sm ${
                          mine
                            ? "text-white font-semibold"
                            : "text-white/85"
                        }`}
                      >
                        <span className="w-4 text-rose-400/80 tabular-nums">
                          {position}
                        </span>
                        <div className="w-5 h-5 rounded-full border border-white/20 overflow-hidden flex shrink-0">
                          <div
                            className="flex-1"
                            style={{
                              backgroundColor:
                                club?.primaryColor ?? "#888",
                            }}
                          />
                          <div
                            className="flex-1"
                            style={{
                              backgroundColor:
                                club?.secondaryColor ?? "#888",
                            }}
                          />
                        </div>
                        <span className="flex-1 truncate">
                          {club?.name ?? s.clubId}
                        </span>
                        <span className="tabular-nums text-white/60 text-xs">
                          {s.points} pts
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </Link>

        <Link
          to={`/carreira/${saveId}/status`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Status
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            {topScorer && topScorerPlayer ? (
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center text-xl font-extrabold tabular-nums shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${topScorerClub?.primaryColor ?? "#888"} 0%, ${topScorerClub?.secondaryColor ?? "#444"} 100%)`,
                  }}
                >
                  {topScorer.goals}
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-white/50">
                    Artilheiro
                  </div>
                  <div className="font-semibold truncate">
                    {topScorerPlayer.name}
                  </div>
                  <div className="text-xs text-white/60 truncate">
                    {topScorerClub?.name ?? topScorerPlayer.clubId} ·{" "}
                    {topScorer.assists} assists
                  </div>
                </div>
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-white/40">
                Sem gols ainda.
              </p>
            )}
          </div>
        </Link>

        <Link
          to={`/carreira/${saveId}/calendario`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Calendário
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            <div className="text-[10px] uppercase tracking-wider text-white/50">
              Temporada
            </div>
            <div className="font-semibold text-base">
              {totalCount} jogos no ano
            </div>
            <div className="text-xs text-white/60 mt-2">
              {totalCount - playedCount} jogos restantes
            </div>
          </div>
        </Link>

        {knockoutInscriptions.map((ins) => (
          <InscriptionCard key={ins.id} inscription={ins} />
        ))}
      </div>

      {knockoutInscriptions.length === 0 && (
        <p className="text-xs text-white/50">
          Nenhum mata-mata em disputa nesta temporada.
        </p>
      )}
    </>
  );
}
