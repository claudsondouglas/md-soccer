import type { Player } from "~/lib/db";
import { formatCompact } from "~/lib/finance";

interface ContractInfoProps {
  player: Player;
}

export function ContractInfo({ player }: ContractInfoProps) {
  const end = player.contractUntil
    ? new Date(player.contractUntil)
    : null;
  const yearsLeft = end
    ? Math.max(0, end.getUTCFullYear() - new Date().getUTCFullYear())
    : 0;

  return (
    <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2">
      <Cell
        label="Salário anual"
        value={player.salary ? formatCompact(player.salary) : "—"}
      />
      <Cell
        label="Salário mensal"
        value={
          player.salary
            ? formatCompact(Math.round(player.salary / 12))
            : "—"
        }
      />
      <Cell
        label="Contrato até"
        value={end ? formatDate(end) : "—"}
        hint={
          yearsLeft > 0
            ? `~${yearsLeft} ${yearsLeft === 1 ? "ano" : "anos"} restantes`
            : null
        }
      />
    </div>
  );
}

function Cell({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string | null;
}) {
  return (
    <div className="rounded-lg bg-black/20 border border-white/5 px-3 py-2">
      <div className="text-[9px] uppercase tracking-wider text-white/50 font-bold">
        {label}
      </div>
      <div className="text-sm font-bold tabular-nums">{value}</div>
      {hint && (
        <div className="text-[10px] text-white/40 mt-0.5">{hint}</div>
      )}
    </div>
  );
}

function formatDate(d: Date): string {
  const day = d.getUTCDate().toString().padStart(2, "0");
  const month = (d.getUTCMonth() + 1).toString().padStart(2, "0");
  return `${day}/${month}/${d.getUTCFullYear()}`;
}
