import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Player, type PlayerCategory } from "~/lib/db";
import {
  CATEGORY_LABEL,
  TALENT_COLOR,
  TALENT_LABEL,
  talentTierFromPotential,
} from "~/lib/youth";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.base";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Categorias de base · Soccer" }];
}

const CATEGORIES: PlayerCategory[] = ["sub15", "sub17", "sub20"];

export default function BasePage() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();
  const [tab, setTab] = useState<PlayerCategory>("sub15");

  const youths = useLiveQuery(
    async () =>
      db.players
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .filter((p) => p.category != null && p.category !== "pro")
        .toArray(),
    [saveId, team.clubId],
    [] as Player[],
  );

  const grouped = new Map<PlayerCategory, Player[]>();
  for (const c of CATEGORIES) grouped.set(c, []);
  for (const p of youths) {
    if (!p.category || p.category === "pro") continue;
    const list = grouped.get(p.category);
    if (list) list.push(p);
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => b.overall - a.overall);
  }

  const current = grouped.get(tab) ?? [];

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
          Categorias de base
        </h1>
        <p className="text-sm text-white/60 mt-1">
          Captação anual no fim de temporada · evolução até o teto de
          potential.
        </p>
      </header>

      <nav className="flex gap-2 border-b border-white/10">
        {CATEGORIES.map((c) => {
          const count = grouped.get(c)?.length ?? 0;
          const active = tab === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setTab(c)}
              className={`pb-3 -mb-px border-b-2 px-2 text-sm font-bold tracking-wider uppercase transition ${
                active
                  ? "border-pink-500 text-white"
                  : "border-transparent text-white/60 hover:text-white"
              }`}
            >
              {CATEGORY_LABEL[c]}{" "}
              <span className="text-[10px] tabular-nums text-white/40">
                ({count})
              </span>
            </button>
          );
        })}
      </nav>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        {current.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-white/40">
            Categoria sem jogadores no momento. Captação chega no fim da
            temporada.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {current.map((p) => (
              <YouthRow key={p.id} player={p} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function YouthRow({ player }: { player: Player }) {
  const tier = talentTierFromPotential(player.potential ?? player.overall);
  const ceiling = player.potential ?? player.overall;
  // Faixa de OVR potencial visível pro usuário — quanto mais novo, mais
  // ampla a estimativa. Vai estreitando conforme o jogador cresce.
  const noise = Math.max(2, 14 - (player.age - 14) * 2);
  const lo = Math.max(player.overall, ceiling - noise);
  const hi = Math.min(99, ceiling + Math.floor(noise / 2));
  return (
    <li className="px-4 py-3 flex items-center gap-3">
      <div className="w-10 text-center">
        <div className="text-2xl font-extrabold tabular-nums leading-none">
          {player.overall}
        </div>
        <div className="text-[9px] uppercase tracking-wider text-white/40 mt-0.5">
          OVR
        </div>
      </div>
      <div className="w-12 text-center">
        <div className="text-xs font-bold uppercase tracking-wider text-pink-300">
          {player.position}
        </div>
        <div className="text-[10px] text-white/50 tabular-nums mt-0.5">
          {player.age} anos
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate">{player.name}</div>
        <div className="flex items-center gap-2 text-[11px] mt-0.5">
          <span className={`uppercase tracking-wider ${TALENT_COLOR[tier]}`}>
            {TALENT_LABEL[tier]}
          </span>
          <span className="text-white/40">·</span>
          <span className="text-white/60 tabular-nums">
            teto estimado {lo}–{hi}
          </span>
        </div>
      </div>
    </li>
  );
}
