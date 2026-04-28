import type { Player, PlayerPosition, TeamLineup } from "~/lib/db";
import type { SlotCoord } from "~/lib/pitch-layout";
import { PitchSlot } from "./pitch-slot";
import { PitchMarkings } from "./pitch-markings";

interface PitchProps {
  layout: SlotCoord[];
  lineup: TeamLineup;
  playersById: Map<string, Player>;
  draggingId: string | null;
  draggingPosition: PlayerPosition | null;
}

export function Pitch({
  layout,
  lineup,
  playersById,
  draggingId,
  draggingPosition,
}: PitchProps) {
  return (
    <div className="relative w-full aspect-[3/4] rounded-2xl overflow-hidden bg-gradient-to-b from-emerald-700 to-emerald-800 shadow-inner shadow-black/40 border border-emerald-900/40">
      <PitchMarkings />
      {layout.map((slot) => {
        const id = lineup[slot.pos][slot.index];
        const player = id ? playersById.get(id) ?? null : null;
        return (
          <PitchSlot
            key={`${slot.pos}-${slot.index}`}
            position={slot.pos}
            index={slot.index}
            player={player}
            x={slot.x}
            y={slot.y}
            draggingId={draggingId}
            draggingPosition={draggingPosition}
          />
        );
      })}
    </div>
  );
}

