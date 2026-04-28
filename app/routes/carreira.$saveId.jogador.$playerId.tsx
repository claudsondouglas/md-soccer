import { Link, useOutletContext, useParams } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Player, type PlayerPosition } from "~/lib/db";
import { findClubAnywhere } from "~/lib/leagues";
import { NATIONALITY_LABEL, type Nationality } from "~/lib/players";
import { PlayerAvatar } from "~/components/player-avatar";
import { ContractInfo } from "~/components/contract-info";
import {
  getPlayerHistory,
  type ClubYearStats,
} from "~/lib/player-history";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.jogador.$playerId";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Jogador · Soccer" }];
}

const POSITION_LABEL: Record<PlayerPosition, string> = {
  GK: "Goleiro",
  DF: "Defensor",
  MF: "Meio-campista",
  FW: "Atacante",
};

export default function PlayerDetailPage() {
  const { saveId } = useOutletContext<CarreiraOutletContext>();
  const { playerId } = useParams<{ playerId: string }>();

  const player = useLiveQuery(
    async () => (playerId ? (await db.players.get(playerId)) ?? null : null),
    [playerId],
  );

  const history = useLiveQuery(
    async () =>
      playerId ? await getPlayerHistory(saveId, playerId) : ([] as ClubYearStats[]),
    [saveId, playerId],
    [] as ClubYearStats[],
  );

  if (player === undefined) {
    return <p className="text-sm text-white/60">Carregando…</p>;
  }

  if (player === null) {
    return (
      <>
        <Link
          to={`/carreira/${saveId}/elenco/jogadores`}
          className="text-sm text-white/60 hover:text-white transition w-fit"
        >
          ← Jogadores
        </Link>
        <p className="text-sm text-white/60">Jogador não encontrado.</p>
      </>
    );
  }

  const club = findClubAnywhere(player.clubId);
  const nationalityLabel = player.nationality
    ? NATIONALITY_LABEL[player.nationality as Nationality] ?? player.nationality
    : null;

  const totals = history.reduce(
    (acc, h) => {
      acc.matches += h.matches;
      acc.goals += h.goals;
      acc.assists += h.assists;
      acc.minutes += h.minutes;
      acc.yellowCards += h.yellowCards;
      acc.redCards += h.redCards;
      acc.totalRating += h.totalRating;
      return acc;
    },
    {
      matches: 0,
      goals: 0,
      assists: 0,
      minutes: 0,
      yellowCards: 0,
      redCards: 0,
      totalRating: 0,
    },
  );
  const avgRating = totals.matches > 0 ? totals.totalRating / totals.matches : 0;

  return (
    <>
      <Link
        to={`/carreira/${saveId}/elenco/jogadores`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Jogadores
      </Link>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 p-5">
        <div className="flex items-start gap-4">
          <PlayerAvatar seed={player.id} size={88} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-extrabold italic tracking-tight uppercase truncate">
                {player.name}
              </h1>
              {player.nationality && (
                <span
                  className="text-[10px] uppercase tracking-wider font-bold text-white/70 bg-white/10 border border-white/15 px-1.5 py-0.5 rounded"
                  title={nationalityLabel ?? player.nationality}
                >
                  {player.nationality}
                </span>
              )}
            </div>
            <p className="text-sm text-white/60 mt-1">
              {POSITION_LABEL[player.position]} · {player.age} anos
              {club && ` · ${club.name}`}
              {nationalityLabel && ` · ${nationalityLabel}`}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <OverallChip overall={player.overall} />
              {player.potential != null && player.potential > player.overall && (
                <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-300 tabular-nums">
                  Pot. {player.potential}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-4 sm:grid-cols-7 gap-2">
          <StatBox label="RIT" value={player.rit} />
          <StatBox label="FIN" value={player.fin} />
          <StatBox label="PAS" value={player.pas} />
          <StatBox label="CON" value={player.con} />
          <StatBox label="DEF" value={player.def} />
          <StatBox label="FIS" value={player.fis} />
          <StatBox label="GL" value={player.gl} />
        </div>

        <ContractInfo player={player} />
      </section>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        <header className="px-4 py-3 border-b border-white/5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
            Histórico por temporada
          </h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-white/60">
              <tr>
                <th className="text-left px-3 py-3 font-bold w-16">Ano</th>
                <th className="text-left px-3 py-3 font-bold">Clube</th>
                <th className="text-right px-2 py-3 font-bold w-12">Jogos</th>
                <th className="text-right px-2 py-3 font-bold w-14">Min.</th>
                <th className="text-right px-2 py-3 font-bold w-10">G</th>
                <th className="text-right px-2 py-3 font-bold w-10">A</th>
                <th className="text-right px-2 py-3 font-bold w-10">CA</th>
                <th className="text-right px-2 py-3 font-bold w-10">CV</th>
                <th className="text-right px-3 py-3 font-bold w-14">Nota</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-3 py-8 text-center text-sm text-white/40"
                  >
                    Nenhum jogo disputado ainda.
                  </td>
                </tr>
              ) : (
                history.map((h) => <HistoryRow key={`${h.year}|${h.clubId}`} stats={h} />)
              )}
            </tbody>
            {history.length > 0 && (
              <tfoot className="bg-black/30 text-[11px] uppercase tracking-wider text-white/70 font-bold">
                <tr className="border-t border-white/10">
                  <td className="px-3 py-2.5" colSpan={2}>
                    Total
                  </td>
                  <td className="text-right px-2 py-2.5 tabular-nums">
                    {totals.matches}
                  </td>
                  <td className="text-right px-2 py-2.5 tabular-nums">
                    {totals.minutes}
                  </td>
                  <td className="text-right px-2 py-2.5 tabular-nums">
                    {totals.goals}
                  </td>
                  <td className="text-right px-2 py-2.5 tabular-nums">
                    {totals.assists}
                  </td>
                  <td className="text-right px-2 py-2.5 tabular-nums text-yellow-300">
                    {totals.yellowCards}
                  </td>
                  <td className="text-right px-2 py-2.5 tabular-nums text-red-400">
                    {totals.redCards}
                  </td>
                  <td className="text-right px-3 py-2.5 tabular-nums">
                    {avgRating > 0 ? avgRating.toFixed(2) : "—"}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </>
  );
}

function HistoryRow({ stats }: { stats: ClubYearStats }) {
  const club = findClubAnywhere(stats.clubId);
  return (
    <tr className="border-t border-white/5 hover:bg-white/5 transition">
      <td className="px-3 py-2.5 tabular-nums font-bold">{stats.year}</td>
      <td className="px-3 py-2.5 truncate">
        {club ? (
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full border border-white/20 overflow-hidden flex shrink-0">
              <div className="flex-1" style={{ backgroundColor: club.primaryColor }} />
              <div className="flex-1" style={{ backgroundColor: club.secondaryColor }} />
            </div>
            <span className="truncate">{club.name}</span>
          </div>
        ) : (
          <span className="text-white/50">{stats.clubId}</span>
        )}
      </td>
      <td className="text-right px-2 py-2.5 tabular-nums">{stats.matches}</td>
      <td className="text-right px-2 py-2.5 tabular-nums text-white/80">
        {stats.minutes}
      </td>
      <td className="text-right px-2 py-2.5 tabular-nums">{stats.goals}</td>
      <td className="text-right px-2 py-2.5 tabular-nums">{stats.assists}</td>
      <td className="text-right px-2 py-2.5 tabular-nums text-yellow-300">
        {stats.yellowCards}
      </td>
      <td className="text-right px-2 py-2.5 tabular-nums text-red-400">
        {stats.redCards}
      </td>
      <td className="text-right px-3 py-2.5 tabular-nums">
        {stats.avgRating > 0 ? stats.avgRating.toFixed(2) : "—"}
      </td>
    </tr>
  );
}

function StatBox({ label, value }: { label: string; value: number }) {
  const color =
    value >= 85
      ? "text-emerald-400"
      : value >= 70
        ? "text-white"
        : value >= 55
          ? "text-white/70"
          : "text-white/40";
  return (
    <div className="rounded-lg bg-black/20 border border-white/5 px-2 py-2 text-center">
      <div className="text-[9px] font-bold uppercase tracking-wider text-white/50">
        {label}
      </div>
      <div className={`text-lg font-extrabold tabular-nums mt-0.5 ${color}`}>
        {value}
      </div>
    </div>
  );
}

function OverallChip({ overall }: { overall: number }) {
  const cls =
    overall >= 85
      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
      : overall >= 75
        ? "bg-pink-500/20 text-pink-300 border-pink-500/40"
        : overall >= 65
          ? "bg-white/10 text-white border-white/20"
          : "bg-white/5 text-white/60 border-white/10";
  return (
    <span
      className={`inline-block tabular-nums font-extrabold text-base px-3 py-1 rounded border ${cls}`}
    >
      {overall}
    </span>
  );
}
