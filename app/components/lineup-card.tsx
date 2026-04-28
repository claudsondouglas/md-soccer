import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import type { Player } from "~/lib/db";
import { PlayerAvatar } from "./player-avatar";

interface LineupCardProps {
  player: Player;
  variant: "starter" | "reserve";
  /** When true, no transform is applied so the original card stays static while DragOverlay handles motion. */
  isDragging?: boolean;
}

export function LineupCard({
  player,
  variant,
  isDragging,
}: LineupCardProps) {
  const { setNodeRef, listeners, attributes, transform } = useDraggable({
    id: player.id,
    data: { playerId: player.id, position: player.position, variant },
  });

  const transformStyle = isDragging
    ? undefined
    : CSS.Translate.toString(transform);

  const ovrColor =
    player.overall >= 85
      ? "text-emerald-300"
      : player.overall >= 75
        ? "text-pink-300"
        : "text-white/80";

  if (variant === "starter") {
    return (
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        style={{
          transform: transformStyle,
          touchAction: "none",
          opacity: isDragging ? 0.3 : 1,
        }}
        className="flex flex-col items-center gap-1 select-none cursor-grab active:cursor-grabbing"
      >
        <div className="relative rounded-full border-2 border-pink-400/80 bg-pink-500/20 p-0.5 shadow-lg shadow-black/40">
          <PlayerAvatar seed={player.id} size={44} />
          <span
            className={`absolute -bottom-1 -right-1 text-[10px] font-extrabold tabular-nums px-1.5 py-0.5 rounded bg-[#3d1d4a] border border-pink-400/60 ${ovrColor}`}
          >
            {player.overall}
          </span>
        </div>
        <div className="text-center max-w-[5.5rem]">
          <div className="text-[9px] font-bold uppercase tracking-wider text-pink-300">
            {player.position}
          </div>
          <div className="text-[11px] font-medium leading-tight truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]">
            {player.name.split(" ").slice(-1)[0]}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={{
        transform: transformStyle,
        touchAction: "none",
        opacity: isDragging ? 0.3 : 1,
      }}
      className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-2.5 py-2 select-none cursor-grab active:cursor-grabbing transition"
    >
      <PlayerAvatar seed={player.id} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/50">
            {player.position}
          </span>
          <span className="text-xs font-medium truncate">{player.name}</span>
        </div>
        <div className="text-[10px] text-white/40 tabular-nums">
          {player.age} anos
        </div>
      </div>
      <span className={`text-sm font-bold tabular-nums ${ovrColor}`}>
        {player.overall}
      </span>
    </div>
  );
}
