import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Match, type Player } from "~/lib/db";
import { findClubAnywhere, findLeague } from "~/lib/leagues";
import {
  computeSeasonStats,
  type PlayerSeasonStats,
} from "~/lib/season-stats";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.status";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Status · Soccer" }];
}

const TOP_N = 10;

interface Row {
  stats: PlayerSeasonStats;
  player: Player;
}

export default function StatusPage() {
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

  const stats = computeSeasonStats(matches);
  const playerById = new Map(players.map((p) => [p.id, p]));

  const rows: Row[] = [];
  for (const s of stats.values()) {
    const player = playerById.get(s.playerId);
    if (player) rows.push({ stats: s, player });
  }

  const topScorers = [...rows]
    .filter((r) => r.stats.goals > 0)
    .sort(
      (a, b) =>
        b.stats.goals - a.stats.goals ||
        b.stats.assists - a.stats.assists ||
        b.stats.avgRating - a.stats.avgRating,
    )
    .slice(0, TOP_N);

  const topAssists = [...rows]
    .filter((r) => r.stats.assists > 0)
    .sort(
      (a, b) =>
        b.stats.assists - a.stats.assists ||
        b.stats.goals - a.stats.goals ||
        b.stats.avgRating - a.stats.avgRating,
    )
    .slice(0, TOP_N);

  const topRated = [...rows]
    .filter((r) => r.stats.matches >= 3)
    .sort((a, b) => b.stats.avgRating - a.stats.avgRating)
    .slice(0, TOP_N);

  const league = findLeague(team.leagueId);
  const currentYear = new Date(save.currentDate).getUTCFullYear();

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
          Status da temporada
        </h1>
        {league && (
          <p className="text-sm text-white/60 mt-1">
            {league.name} · {currentYear}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <StatBoard
          title="Artilheiros"
          metric="G"
          valueOf={(r) => r.stats.goals}
          rows={topScorers}
          highlightClubId={team.clubId}
        />
        <StatBoard
          title="Assistências"
          metric="A"
          valueOf={(r) => r.stats.assists}
          rows={topAssists}
          highlightClubId={team.clubId}
        />
      </div>

      <StatBoard
        title="Melhores notas"
        metric="Nota"
        valueOf={(r) => r.stats.avgRating.toFixed(1)}
        rows={topRated}
        highlightClubId={team.clubId}
        extraColumn={{
          label: "J",
          value: (r) => r.stats.matches,
        }}
      />
    </>
  );
}

function StatBoard({
  title,
  metric,
  valueOf,
  rows,
  highlightClubId,
  extraColumn,
}: {
  title: string;
  metric: string;
  valueOf: (row: Row) => number | string;
  rows: Row[];
  highlightClubId?: string;
  extraColumn?: { label: string; value: (row: Row) => number | string };
}) {
  return (
    <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
      <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic">
        {title}
      </h2>
      {rows.length === 0 ? (
        <div className="p-6 text-center text-sm text-white/40">
          Sem dados ainda.
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-[10px] uppercase tracking-wider text-white/50">
            <tr>
              <th className="text-left px-4 py-2 font-bold w-8">#</th>
              <th className="text-left px-2 py-2 font-bold">Jogador</th>
              <th className="text-left px-2 py-2 font-bold">Clube</th>
              {extraColumn && (
                <th className="text-right px-2 py-2 font-bold w-10">
                  {extraColumn.label}
                </th>
              )}
              <th className="text-right px-4 py-2 font-bold w-12">{metric}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const club = findClubAnywhere(row.player.clubId);
              const mine = highlightClubId === row.player.clubId;
              return (
                <tr
                  key={row.player.id}
                  className={`border-t border-white/5 ${
                    mine ? "bg-pink-500/15" : "hover:bg-white/5"
                  } transition`}
                >
                  <td
                    className={`px-4 py-2 tabular-nums ${
                      mine ? "text-white font-bold" : "text-white/50"
                    }`}
                  >
                    {i + 1}
                  </td>
                  <td className="px-2 py-2">
                    <span className={mine ? "font-bold" : ""}>
                      {row.player.name}
                    </span>
                    <span className="text-[10px] text-white/40 ml-1.5 uppercase tracking-wider">
                      {row.player.position}
                    </span>
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full border border-white/20 overflow-hidden flex shrink-0">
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
                      <span className="text-xs text-white/70 truncate">
                        {club?.name ?? row.player.clubId}
                      </span>
                    </div>
                  </td>
                  {extraColumn && (
                    <td className="text-right px-2 py-2 tabular-nums text-white/70">
                      {extraColumn.value(row)}
                    </td>
                  )}
                  <td className="text-right px-4 py-2 font-bold tabular-nums">
                    {valueOf(row)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
