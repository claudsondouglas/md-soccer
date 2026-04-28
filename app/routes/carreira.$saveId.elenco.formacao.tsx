import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  db,
  type Player,
  type PlayerPosition,
  type TeamLineup,
} from "~/lib/db";
import { findClub } from "~/lib/leagues";
import type { Formation } from "~/lib/leagues";
import {
  buildLineup,
  getReserves,
  swapPlayers,
} from "~/lib/lineup";
import { FORMATIONS, getPitchLayout } from "~/lib/pitch-layout";
import { Pitch } from "~/components/pitch";
import { LineupCard } from "~/components/lineup-card";
import { ReserveSlot } from "~/components/reserve-slot";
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
  const club = findClub(team.leagueId, team.clubId);

  const players = useLiveQuery(
    async () =>
      db.players
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .toArray(),
    [saveId, team.clubId],
    [] as Player[],
  );

  const formation: Formation =
    team.formation ?? club?.formation ?? "4-3-3";

  const lineup = useMemo(
    () => buildLineup(players, formation, team.lineup),
    [players, formation, team.lineup],
  );

  const reserves = useMemo(
    () => getReserves(players, lineup),
    [players, lineup],
  );

  const playersById = useMemo(
    () => new Map(players.map((p) => [p.id, p] as const)),
    [players],
  );

  const layout = getPitchLayout(formation);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const draggingPlayer = draggingId ? playersById.get(draggingId) ?? null : null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 6 },
    }),
  );

  // Persist the resolved lineup the first time we render, so simulations honor it.
  useEffect(() => {
    if (!team.lineup && players.length > 0) {
      db.teams.update(team.id, { lineup });
    }
  }, [team.id, team.lineup, players.length, lineup]);

  async function handleDragEnd(event: DragEndEvent) {
    setDraggingId(null);
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const data = over.data.current as
      | { kind: "slot"; position: PlayerPosition; index: number }
      | { kind: "reserve"; playerId: string; position: PlayerPosition }
      | undefined;
    if (!data) return;

    const dragged = playersById.get(activeId);
    if (!dragged) return;

    let next: TeamLineup;
    if (data.kind === "slot") {
      if (dragged.position !== data.position) return;
      const targetId = lineup[data.position][data.index] ?? "";
      if (targetId === activeId) return;

      const cloned: TeamLineup = {
        GK: [...lineup.GK],
        DF: [...lineup.DF],
        MF: [...lineup.MF],
        FW: [...lineup.FW],
      };
      const arr = cloned[data.position];
      const fromIdx = arr.indexOf(activeId);

      if (fromIdx >= 0) {
        arr[fromIdx] = targetId;
        arr[data.index] = activeId;
      } else {
        // dragged came from reserves → bumped starter goes to bench
        arr[data.index] = activeId;
      }
      next = cloned;
    } else {
      // dropped onto a reserve player
      const targetId = data.playerId;
      if (targetId === activeId) return;
      next = swapPlayers(lineup, players, activeId, targetId);
    }

    if (next === lineup) return;
    await db.teams.update(team.id, { lineup: next });
  }

  function handleDragStart(event: DragStartEvent) {
    setDraggingId(String(event.active.id));
  }

  async function handleAutoFill() {
    const fresh = buildLineup(players, formation, undefined);
    await db.teams.update(team.id, { lineup: fresh });
  }

  async function handleFormationChange(next: Formation) {
    if (next === formation) return;
    const reconciled = buildLineup(players, next, lineup);
    await db.teams.update(team.id, {
      formation: next,
      lineup: reconciled,
    });
  }

  const reservesByPos = useMemo(() => {
    const map: Record<PlayerPosition, Player[]> = {
      GK: [],
      DF: [],
      MF: [],
      FW: [],
    };
    for (const p of reserves) map[p.position].push(p);
    for (const pos of ORDER) {
      map[pos].sort((a, b) => b.overall - a.overall);
    }
    return map;
  }, [reserves]);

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
            {team.name} · arraste os jogadores para montar o time
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAutoFill}
            className="rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 px-3 py-2 text-xs font-bold uppercase tracking-wider transition"
          >
            Auto
          </button>
          <div className="flex rounded-lg bg-black/20 border border-white/10 overflow-hidden">
            {FORMATIONS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => handleFormationChange(f)}
                className={`px-3 py-2 text-sm font-extrabold tabular-nums transition ${
                  f === formation
                    ? "bg-pink-500/20 text-pink-200"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggingId(null)}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-4 items-start">
          <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 p-3 sm:p-4">
            <Pitch
              layout={layout}
              lineup={lineup}
              playersById={playersById}
              draggingId={draggingId}
              draggingPosition={draggingPlayer?.position ?? null}
            />
          </section>

          <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
            <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Reservas ({reserves.length})
            </h2>
            <div className="px-4 pb-4 flex flex-col gap-3">
              {ORDER.map((pos) => {
                const list = reservesByPos[pos];
                if (list.length === 0) return null;
                return (
                  <div key={pos}>
                    <div className="text-[10px] uppercase tracking-wider text-white/50 font-bold mb-1.5">
                      {POSITION_LABEL[pos]}
                    </div>
                    <div className="flex flex-col gap-2">
                      {list.map((p) => (
                        <ReserveSlot
                          key={p.id}
                          player={p}
                          draggingId={draggingId}
                          draggingPosition={draggingPlayer?.position ?? null}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <DragOverlay dropAnimation={null}>
          {draggingPlayer ? (
            <LineupCard player={draggingPlayer} variant="starter" />
          ) : null}
        </DragOverlay>
      </DndContext>
    </>
  );
}
