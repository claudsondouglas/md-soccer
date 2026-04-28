import { useDroppable } from "@dnd-kit/core";
import type { Player, PlayerPosition } from "~/lib/db";
import { LineupCard } from "./lineup-card";

interface PitchSlotProps {
  position: PlayerPosition;
  index: number;
  player: Player | null;
  x: number;
  y: number;
  draggingId: string | null;
  draggingPosition: PlayerPosition | null;
}

export function PitchSlot({
  position,
  index,
  player,
  x,
  y,
  draggingId,
  draggingPosition,
}: PitchSlotProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot:${position}:${index}`,
    data: { kind: "slot", position, index },
  });

  const matches = draggingPosition === position;
  const highlight = isOver && matches;
  const invalid = isOver && !matches;

  return (
    <div
      ref={setNodeRef}
      style={{ left: `${x}%`, top: `${y}%` }}
      className="absolute -translate-x-1/2 -translate-y-1/2"
    >
      {player ? (
        <div
          className={`rounded-full transition ${
            highlight
              ? "ring-4 ring-amber-300/80"
              : invalid
                ? "ring-4 ring-red-400/60"
                : ""
          }`}
        >
          <LineupCard
            player={player}
            variant="starter"
            isDragging={draggingId === player.id}
          />
        </div>
      ) : (
        <div
          className={`flex flex-col items-center justify-center w-14 h-14 rounded-full border-2 border-dashed text-[10px] uppercase tracking-wider font-bold transition ${
            highlight
              ? "border-amber-300 text-amber-200 bg-amber-300/10"
              : invalid
                ? "border-red-400/70 text-red-300 bg-red-400/10"
                : "border-white/30 text-white/40 bg-white/5"
          }`}
        >
          {position}
        </div>
      )}
    </div>
  );
}
