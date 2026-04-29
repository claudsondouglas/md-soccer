import { Link } from "react-router";
import { findClubAnywhere } from "~/lib/leagues";
import {
  inscriptionStatusLabel,
  type Inscription,
} from "~/lib/inscriptions";

const STATUS_COLOR: Record<Inscription["status"], string> = {
  active: "text-emerald-300",
  champion: "text-amber-300",
  runner_up: "text-pink-300",
  eliminated: "text-rose-300",
  finished: "text-white/60",
};

interface Props {
  inscription: Inscription;
}

export function InscriptionCard({ inscription: ins }: Props) {
  const opponent = ins.nextOpponentClubId
    ? findClubAnywhere(ins.nextOpponentClubId)
    : null;
  const statusCls = STATUS_COLOR[ins.status];

  return (
    <Link
      to={ins.link}
      className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
    >
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic truncate">
          {ins.name}
        </h2>
        <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
          →
        </span>
      </div>
      <div className="px-4 pb-4">
        <div
          className={`text-[10px] uppercase tracking-wider font-bold ${statusCls}`}
        >
          {inscriptionStatusLabel(ins.status)}
        </div>
        {ins.status === "active" && ins.currentRoundLabel && (
          <>
            <div className="font-semibold text-base mt-0.5">
              {ins.currentRoundLabel}
            </div>
            {opponent ? (
              <div className="flex items-center gap-2 text-xs text-white/70 mt-2">
                <span>vs</span>
                <div className="w-4 h-4 rounded-full border border-white/20 overflow-hidden flex shrink-0">
                  <div
                    className="flex-1"
                    style={{ backgroundColor: opponent.primaryColor }}
                  />
                  <div
                    className="flex-1"
                    style={{ backgroundColor: opponent.secondaryColor }}
                  />
                </div>
                <span className="truncate font-medium">{opponent.name}</span>
              </div>
            ) : null}
          </>
        )}
        {ins.status !== "active" && ins.lastRoundLabel && (
          <div className="font-semibold text-base mt-0.5 text-white/80">
            {ins.lastRoundLabel}
          </div>
        )}
        <div className="text-[11px] text-white/50 mt-2 tabular-nums">
          {ins.played} de {ins.total} jogos
        </div>
      </div>
    </Link>
  );
}
