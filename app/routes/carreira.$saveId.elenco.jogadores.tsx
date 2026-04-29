import { Link, useNavigate, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Player, type PlayerPosition } from "~/lib/db";
import { findLeague } from "~/lib/leagues";
import { formatCompact } from "~/lib/finance";
import { playerValue } from "~/lib/values";
import { conditionOf, INJURY_LABEL } from "~/lib/injuries";
import { PlayerAvatar } from "~/components/player-avatar";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.elenco.jogadores";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Jogadores · Soccer" }];
}

const POSITION_ORDER: PlayerPosition[] = ["GK", "DF", "MF", "FW"];
const POSITION_LABEL: Record<PlayerPosition, string> = {
  GK: "Goleiros",
  DF: "Defensores",
  MF: "Meio-campistas",
  FW: "Atacantes",
};

export default function SquadPlayersPage() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();
  const navigate = useNavigate();

  const players = useLiveQuery(
    async () =>
      db.players
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .filter((p) => !p.category || p.category === "pro")
        .toArray(),
    [saveId, team.clubId],
    [] as Player[],
  );

  const grouped = groupByPosition(players);
  const sortedPlayers = POSITION_ORDER.flatMap((pos) =>
    [...(grouped.get(pos) ?? [])].sort((a, b) => b.overall - a.overall),
  );
  const league = findLeague(team.leagueId);

  return (
    <>
      <Link
        to={`/carreira/${saveId}/elenco`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Elenco
      </Link>
      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Jogadores
        </h1>
        <p className="text-sm text-white/60 mt-1">
          {players.length} jogadores
          {league && ` · ${league.name}`}
        </p>
      </header>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-white/60">
              <tr>
                <th className="text-left px-3 py-3 font-bold w-12">Pos</th>
                <th className="text-left px-3 py-3 font-bold">Jogador</th>
                <th className="text-right px-2 py-3 font-bold w-10">Idade</th>
                <th className="text-right px-2 py-3 font-bold w-12">OVR</th>
                <th className="text-right px-2 py-3 font-bold w-12">Cond</th>
                <th className="text-right px-3 py-3 font-bold w-28">Salário</th>
                <th className="text-right px-3 py-3 font-bold w-28">Valor</th>
              </tr>
            </thead>
            <tbody>
              {sortedPlayers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-8 text-center text-sm text-white/40"
                  >
                    Sem jogadores cadastrados.
                  </td>
                </tr>
              ) : (
                renderGrouped(sortedPlayers, saveId, navigate)
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function renderGrouped(
  players: Player[],
  saveId: string,
  navigate: ReturnType<typeof useNavigate>,
) {
  const rows: React.ReactNode[] = [];
  let currentPos: PlayerPosition | null = null;
  for (const p of players) {
    if (p.position !== currentPos) {
      currentPos = p.position;
      rows.push(
        <tr key={`group-${p.position}`} className="bg-black/30">
          <td
            colSpan={7}
            className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50"
          >
            {POSITION_LABEL[p.position]}
          </td>
        </tr>,
      );
    }
    rows.push(<PlayerRow key={p.id} player={p} saveId={saveId} navigate={navigate} />);
  }
  return rows;
}

function PlayerRow({
  player,
  saveId,
  navigate,
}: {
  player: Player;
  saveId: string;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const href = `/carreira/${saveId}/jogador/${player.id}`;
  return (
    <tr
      className="border-t border-white/5 hover:bg-white/5 transition cursor-pointer"
      onClick={() => navigate(href)}
    >
      <td className="px-3 py-2.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
          {player.position}
        </span>
      </td>
      <td className="px-3 py-2.5 font-medium truncate">
        <Link
          to={href}
          className="flex items-center gap-2 hover:text-pink-300 transition"
          onClick={(e) => e.stopPropagation()}
        >
          <PlayerAvatar seed={player.id} size={28} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate">{player.name}</span>
              {player.nationality && (
                <span
                  className="text-[9px] uppercase tracking-wider font-bold text-white/60 bg-white/10 border border-white/15 px-1.5 py-0.5 rounded shrink-0"
                  title={player.nationality}
                >
                  {player.nationality}
                </span>
              )}
            </div>
            {player.injury && (
              <div className="text-[10px] text-rose-300 mt-0.5">
                {INJURY_LABEL[player.injury.type]} · {Math.ceil(player.injury.daysRemaining)}d
              </div>
            )}
          </div>
        </Link>
      </td>
      <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
        {player.age}
      </td>
      <td className="text-right px-2 py-2.5">
        <div className="flex items-center justify-end gap-1.5">
          <OverallChip overall={player.overall} />
          {player.potential != null && player.potential > player.overall && (
            <span
              className="text-[9px] uppercase tracking-wider font-bold text-emerald-300 tabular-nums"
              title={`Potencial ${player.potential}`}
            >
              ↑{player.potential}
            </span>
          )}
        </div>
      </td>
      <td className="text-right px-2 py-2.5">
        <ConditionChip player={player} />
      </td>
      <td className="text-right px-3 py-2.5 tabular-nums">
        {player.salary > 0 ? (
          <div>
            <div className="text-rose-300 font-bold">
              {formatCompact(player.salary)}
            </div>
            {player.contractUntil > 0 && (
              <div className="text-[10px] text-white/40">
                até {new Date(player.contractUntil).getUTCFullYear()}
              </div>
            )}
          </div>
        ) : (
          <span className="text-white/30">—</span>
        )}
      </td>
      <td className="text-right px-3 py-2.5 tabular-nums">
        <span className="text-emerald-300 font-bold">
          {formatCompact(playerValue(player))}
        </span>
      </td>
    </tr>
  );
}

function ConditionChip({ player }: { player: Player }) {
  if (player.injury) {
    return (
      <span
        className="inline-block tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded border bg-rose-500/15 text-rose-300 border-rose-500/40"
        title="Lesionado"
      >
        OUT
      </span>
    );
  }
  const cond = conditionOf(player);
  const cls =
    cond >= 85
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
      : cond >= 70
        ? "bg-white/10 text-white/80 border-white/20"
        : cond >= 50
          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
          : "bg-rose-500/15 text-rose-300 border-rose-500/30";
  return (
    <span
      className={`inline-block tabular-nums text-xs font-bold px-2 py-0.5 rounded border ${cls}`}
      title={`Condition ${cond}`}
    >
      {cond}
    </span>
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
      className={`inline-block tabular-nums font-bold text-xs px-2 py-0.5 rounded border ${cls}`}
    >
      {overall}
    </span>
  );
}

function groupByPosition(players: Player[]) {
  const map = new Map<PlayerPosition, Player[]>();
  for (const p of players) {
    const list = map.get(p.position) ?? [];
    list.push(p);
    map.set(p.position, list);
  }
  return map;
}
