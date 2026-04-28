import { useDroppable } from "@dnd-kit/core";
import type { Player, PlayerPosition } from "~/lib/db";
import { LineupCard } from "./lineup-card";

interface ReserveSlotProps {
  player: Player;
  draggingId: string | null;
  draggingPosition: PlayerPosition | null;
}

export function ReserveSlot({
  player,
  draggingId,
  draggingPosition,
}: ReserveSlotProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `reserve:${player.id}`,
    data: { kind: "reserve", playerId: player.id, position: player.position },
  });

  const matches = draggingPosition === player.position;
  const highlight = isOver && matches;
  const invalid = isOver && !matches;

  return (
    <div
      ref={setNodeRef}
      className={`rounded-lg transition ${
        highlight
          ? "ring-2 ring-amber-300/80"
          : invalid
            ? "ring-2 ring-red-400/60"
            : ""
      }`}
    >
      <LineupCard
        player={player}
        variant="reserve"
        isDragging={draggingId === player.id}
      />
    </div>
  );
}
