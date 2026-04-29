import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Player } from "~/lib/db";
import { findClub, findLeague } from "~/lib/leagues";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.elenco";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Elenco · Soccer" }];
}

export default function SquadHub() {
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
  const league = findLeague(team.leagueId);
  const proPlayers = players.filter(
    (p) => !p.category || p.category === "pro",
  );
  const youthCount = players.length - proPlayers.length;
  const avgOvr =
    proPlayers.length > 0
      ? proPlayers.reduce((s, p) => s + p.overall, 0) / proPlayers.length
      : 0;

  return (
    <>
      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Elenco
        </h1>
        {league && (
          <p className="text-sm text-white/60 mt-1">
            {team.name} · {league.name}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          to={`/carreira/${saveId}/elenco/formacao`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Formação
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            <div className="text-3xl font-extrabold tabular-nums">
              {team.formation ?? club?.formation ?? "—"}
            </div>
            <div className="text-xs text-white/60 mt-0.5">esquema tático</div>
          </div>
        </Link>

        <Link
          to={`/carreira/${saveId}/elenco/jogadores`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Jogadores
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            <div className="text-3xl font-extrabold tabular-nums">
              {proPlayers.length}
            </div>
            <div className="text-xs text-white/60 mt-0.5">
              profissionais · OVR médio {avgOvr.toFixed(1)}
            </div>
          </div>
        </Link>

        <Link
          to={`/carreira/${saveId}/base`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Categorias de base
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            <div className="text-3xl font-extrabold tabular-nums">
              {youthCount}
            </div>
            <div className="text-xs text-white/60 mt-0.5">
              jovens em formação (sub-15 / 17 / 20)
            </div>
          </div>
        </Link>
      </div>
    </>
  );
}
