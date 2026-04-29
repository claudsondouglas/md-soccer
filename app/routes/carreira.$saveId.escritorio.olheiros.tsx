import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  hasTable,
  type Scout,
  type ScoutMission,
} from "~/lib/db";
import { formatCompact } from "~/lib/finance";
import {
  SCOUT_REGIONS,
  startRegionMission,
  type ScoutRegion,
} from "~/lib/scouts";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.escritorio.olheiros";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Olheiros · Soccer" }];
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});

export default function ScoutsPage() {
  const { saveId, save, team } = useOutletContext<CarreiraOutletContext>();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);

  const scouts = useLiveQuery(
    async () => {
      if (!hasTable("scouts")) return [];
      return db.scouts
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .toArray();
    },
    [saveId, team.clubId],
    [] as Scout[],
  );

  const missions = useLiveQuery(
    async () => {
      if (!hasTable("scoutMissions")) return [];
      return db.scoutMissions
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .toArray();
    },
    [saveId, team.clubId],
    [] as ScoutMission[],
  );

  const activeMissionByScout = new Map<string, ScoutMission>();
  for (const m of missions) {
    if (m.status === "in_progress") activeMissionByScout.set(m.scoutId, m);
  }
  const completedRecent = missions
    .filter((m) => m.status === "completed")
    .sort((a, b) => b.endsAt - a.endsAt)
    .slice(0, 5);

  async function onStartMission(scout: Scout, region: ScoutRegion) {
    setBusyId(scout.id);
    setFeedback(null);
    const result = await startRegionMission({
      saveId,
      scout,
      region,
      currentDate: save.currentDate,
    });
    setBusyId(null);
    setPicking(null);
    if (!result.ok) {
      setFeedback(result.reason);
    } else {
      setFeedback(
        `${scout.name} viajou para ${region}. Volta em ${Math.ceil((result.mission.endsAt - save.currentDate) / (24 * 60 * 60 * 1000))} dias.`,
      );
    }
  }

  return (
    <>
      <Link
        to={`/carreira/${saveId}/escritorio`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Escritório
      </Link>

      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Olheiros
        </h1>
        <p className="text-sm text-white/60 mt-1">
          {scouts.length} no quadro · folha mensal{" "}
          <span className="font-bold">
            {formatCompact(scouts.reduce((s, x) => s + x.salary, 0))}
          </span>
        </p>
      </header>

      {feedback && (
        <div className="rounded-lg bg-pink-500/15 border border-pink-500/30 px-3 py-2 text-sm">
          {feedback}
        </div>
      )}

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        {scouts.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-white/40">
            Nenhum olheiro no quadro.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {scouts.map((s) => {
              const mission = activeMissionByScout.get(s.id);
              const onMission = !!mission;
              const daysLeft = mission
                ? Math.max(
                    0,
                    Math.ceil(
                      (mission.endsAt - save.currentDate) /
                        (24 * 60 * 60 * 1000),
                    ),
                  )
                : 0;
              return (
                <li key={s.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{s.name}</div>
                    <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-white/50 mt-0.5">
                      <span>{s.age} anos</span>
                      <span>·</span>
                      <span>
                        ability{" "}
                        <span className="text-white/80 tabular-nums">
                          {s.ability}
                        </span>
                      </span>
                      <span>·</span>
                      <span>
                        exp{" "}
                        <span className="text-white/80 tabular-nums">
                          {s.experience}
                        </span>
                      </span>
                    </div>
                    <div className="text-[10px] text-white/40 mt-0.5">
                      Salário {formatCompact(s.salary)}/mês
                    </div>
                    {onMission && mission && (
                      <div className="text-[10px] text-amber-300 mt-1">
                        Em missão: {mission.target} ·{" "}
                        {daysLeft === 0 ? "volta hoje" : `${daysLeft}d restantes`}
                      </div>
                    )}
                  </div>

                  {!onMission && picking === s.id && (
                    <div className="flex flex-wrap gap-1 max-w-[260px]">
                      {SCOUT_REGIONS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void onStartMission(s, r)}
                          className="px-2 py-1 rounded-md bg-pink-500 hover:bg-pink-400 disabled:opacity-30 text-[10px] font-bold uppercase tracking-wider transition"
                        >
                          {r}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPicking(null)}
                        className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-[10px] font-bold uppercase tracking-wider transition"
                      >
                        ×
                      </button>
                    </div>
                  )}

                  {!onMission && picking !== s.id && (
                    <button
                      type="button"
                      onClick={() => setPicking(s.id)}
                      className="px-3 py-1 rounded-md bg-white/10 hover:bg-white/15 text-xs font-bold uppercase tracking-wider transition"
                    >
                      Nova missão
                    </button>
                  )}
                  {onMission && (
                    <span className="text-[10px] uppercase tracking-wider text-white/40">
                      Ocupado
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {completedRecent.length > 0 && (
        <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
          <div className="px-4 py-2 border-b border-white/5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Missões recentes
            </h2>
          </div>
          <ul className="divide-y divide-white/5">
            {completedRecent.map((m) => (
              <li
                key={m.id}
                className="px-4 py-2 flex items-center justify-between gap-3 text-sm"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {m.target} · {m.resultPlayerIds?.length ?? 0} jogadores
                  </div>
                  <div className="text-[10px] text-white/50 tabular-nums">
                    Concluída em {dateFmt.format(m.endsAt)} · custo{" "}
                    {formatCompact(m.cost)}
                  </div>
                </div>
                <Link
                  to={`/carreira/${saveId}/transferencias/mercado`}
                  className="text-[10px] uppercase tracking-wider text-pink-300 font-bold"
                >
                  Ver mercado →
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
