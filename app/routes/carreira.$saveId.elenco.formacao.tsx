import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Player, type PlayerPosition } from "~/lib/db";
import { splitSquad } from "~/lib/formations";
import { findClub } from "~/lib/leagues";
import { PlayerAvatar } from "~/components/player-avatar";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.elenco.formacao";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Formação · Soccer" }];
}

const POSITION_LABEL: Record<PlayerPosition, string> = {
  GK: "Goleiro",
  DF: "Defesa",
  MF: "Meio-campo",
  FW: "Ataque",
};
const ORDER: PlayerPosition[] = ["GK", "DF", "MF", "FW"];

export default function FormationPage() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();

  const players = useLiveQuery(
    async () =>
      db.players
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .toArray(),
    [saveId, team.clubId],
    [] as Player[],
  );

  const club = findClub(team.leagueId, team.clubId);
  const formation = club?.formation ?? "4-3-3";
  const split = splitSquad(players, formation);

  return (
    <>
      <Link
        to={`/carreira/${saveId}/elenco`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Elenco
      </Link>
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
            Formação
          </h1>
          <p className="text-sm text-white/60 mt-1">
            {team.name} · 4-4-2, 4-3-3 ou 5-3-2
          </p>
        </div>
        <div className="rounded-lg bg-pink-500/15 border border-pink-500/30 px-4 py-2">
          <div className="text-[10px] uppercase tracking-[0.2em] text-pink-300 font-bold">
            Esquema
          </div>
          <div className="text-2xl font-extrabold tabular-nums">
            {formation}
          </div>
        </div>
      </header>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic">
          Titulares
        </h2>
        <div className="px-4 pb-4 flex flex-col gap-3">
          {ORDER.map((pos) => {
            const list = split.startersByPosition[pos];
            if (list.length === 0) return null;
            return (
              <div key={pos}>
                <div className="text-[10px] uppercase tracking-wider text-white/50 font-bold mb-1.5">
                  {POSITION_LABEL[pos]}
                </div>
                <div className="flex flex-wrap gap-2">
                  {list.map((p) => (
                    <PlayerChip key={p.id} player={p} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic">
          Reservas ({split.reserves.length})
        </h2>
        <div className="px-4 pb-4 flex flex-col gap-3">
          {ORDER.map((pos) => {
            const list = split.reservesByPosition[pos];
            if (list.length === 0) return null;
            return (
              <div key={pos}>
                <div className="text-[10px] uppercase tracking-wider text-white/50 font-bold mb-1.5">
                  {POSITION_LABEL[pos]}
                </div>
                <div className="flex flex-wrap gap-2">
                  {list.map((p) => (
                    <PlayerChip key={p.id} player={p} dimmed />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function PlayerChip({ player, dimmed }: { player: Player; dimmed?: boolean }) {
  const ovrColor =
    player.overall >= 85
      ? "text-emerald-300"
      : player.overall >= 75
        ? "text-pink-300"
        : "text-white/80";
  return (
    <div
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 transition ${
        dimmed
          ? "bg-white/5 border-white/5 text-white/70"
          : "bg-pink-500/10 border-pink-500/30"
      }`}
    >
      <PlayerAvatar seed={player.id} size={28} />
      <span
        className={`text-[10px] font-bold uppercase tracking-wider ${dimmed ? "text-white/40" : "text-pink-300"}`}
      >
        {player.position}
      </span>
      <span className="text-sm font-medium">{player.name}</span>
      <span className="text-[10px] text-white/40 tabular-nums">
        {player.age} anos
      </span>
      <span className={`text-sm font-bold tabular-nums ${ovrColor}`}>
        {player.overall}
      </span>
    </div>
  );
}
