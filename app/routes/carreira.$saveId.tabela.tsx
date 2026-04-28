import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, safeReadLeagueComposition, type Match } from "~/lib/db";
import {
  findClubAnywhere,
  findLeague,
  getCountryPyramid,
  type League,
} from "~/lib/leagues";
import { computeStandings } from "~/lib/standings";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.tabela";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Tabela · Soccer" }];
}

export default function StandingsPage() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();

  const myLeague = findLeague(team.leagueId);
  const pyramid: League[] = myLeague ? getCountryPyramid(myLeague.country) : [];

  const [activeLeagueId, setActiveLeagueId] = useState<string>(
    team.leagueId,
  );
  const activeLeague =
    pyramid.find((l) => l.id === activeLeagueId) ?? myLeague ?? null;

  const matches = useLiveQuery(
    async () =>
      activeLeague
        ? db.matches
            .where({ saveId })
            .filter(
              (m) =>
                m.leagueId === activeLeague.id && m.competition !== "cup",
            )
            .toArray()
        : Promise.resolve([]),
    [saveId, activeLeague?.id],
    [] as Match[],
  );
  const composition = useLiveQuery(
    async () =>
      activeLeague
        ? await safeReadLeagueComposition(saveId, activeLeague.id)
        : null,
    [saveId, activeLeague?.id],
    null,
  );
  const clubIds =
    composition?.clubIds ?? activeLeague?.clubs.map((c) => c.id) ?? [];
  const standings = activeLeague ? computeStandings(matches, clubIds) : [];

  return (
    <>
      <Link
        to={`/carreira/${saveId}/temporada`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Temporada
      </Link>
      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Tabela
        </h1>
        {activeLeague && (
          <p className="text-sm text-white/60 mt-1">{activeLeague.name}</p>
        )}
      </header>

      {pyramid.length > 1 && (
        <div className="flex gap-2 -mb-2 flex-wrap">
          {pyramid.map((l) => {
            const active = l.id === activeLeagueId;
            const isMine = l.id === team.leagueId;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => setActiveLeagueId(l.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition border ${
                  active
                    ? "bg-pink-500 border-pink-500 text-white"
                    : "bg-[#3d1d4a]/80 border-white/10 text-white/70 hover:bg-[#4a2658] hover:text-white"
                }`}
              >
                {l.name}
                {isMine && (
                  <span
                    className={`ml-1.5 inline-block w-1.5 h-1.5 rounded-full align-middle ${
                      active ? "bg-white" : "bg-pink-400"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-white/60">
              <tr>
                <th className="text-left px-3 py-3 font-bold w-10">#</th>
                <th className="text-left px-3 py-3 font-bold">Clube</th>
                <th className="text-right px-2 py-3 font-bold">P</th>
                <th className="text-right px-2 py-3 font-bold">J</th>
                <th className="text-right px-2 py-3 font-bold">V</th>
                <th className="text-right px-2 py-3 font-bold">E</th>
                <th className="text-right px-2 py-3 font-bold">D</th>
                <th className="text-right px-2 py-3 font-bold">GP</th>
                <th className="text-right px-2 py-3 font-bold">GC</th>
                <th className="text-right px-3 py-3 font-bold">SG</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((row, i) => {
                const club = findClubAnywhere(row.clubId);
                const mine = team.clubId === row.clubId;
                const position = i + 1;
                const totalClubs = standings.length;
                const slots = activeLeague?.relegationSlots ?? 0;
                const isPromotion =
                  activeLeague &&
                  activeLeague.tier > 1 &&
                  slots > 0 &&
                  position <= slots;
                const isRelegation =
                  slots > 0 && position > totalClubs - slots;
                const zoneClass = mine
                  ? "bg-pink-500/15"
                  : isPromotion
                    ? "bg-emerald-500/10 hover:bg-emerald-500/15"
                    : isRelegation
                      ? "bg-rose-500/10 hover:bg-rose-500/15"
                      : "hover:bg-white/5";
                const indicator = isPromotion
                  ? "border-l-2 border-emerald-400"
                  : isRelegation
                    ? "border-l-2 border-rose-400"
                    : "border-l-2 border-transparent";
                return (
                  <tr
                    key={row.clubId}
                    className={`border-t border-white/5 ${zoneClass} ${indicator} transition`}
                  >
                    <td
                      className={`px-3 py-2.5 tabular-nums ${
                        mine ? "text-white font-bold" : "text-white/50"
                      }`}
                    >
                      {position}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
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
                        <span className={mine ? "font-bold" : ""}>
                          {club?.name ?? row.clubId}
                        </span>
                      </div>
                    </td>
                    <td className="text-right px-2 py-2.5 font-bold tabular-nums">
                      {row.points}
                    </td>
                    <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
                      {row.played}
                    </td>
                    <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
                      {row.wins}
                    </td>
                    <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
                      {row.draws}
                    </td>
                    <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
                      {row.losses}
                    </td>
                    <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
                      {row.goalsFor}
                    </td>
                    <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
                      {row.goalsAgainst}
                    </td>
                    <td
                      className={`text-right px-3 py-2.5 tabular-nums ${
                        row.goalDiff > 0
                          ? "text-emerald-400"
                          : row.goalDiff < 0
                            ? "text-rose-400"
                            : "text-white/70"
                      }`}
                    >
                      {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
