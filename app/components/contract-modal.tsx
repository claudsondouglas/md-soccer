import { useEffect, useMemo, useState } from "react";
import type { Player } from "~/lib/db";
import { formatCompact } from "~/lib/finance";
import {
  expectedSalary,
  NEGOTIATION_RANGE,
  type ContractOffer,
} from "~/lib/salary";

interface ContractModalProps {
  player: Player;
  /** Preço do passe (R$) — exibido para contexto. */
  transferPrice: number;
  /** Caixa atual do clube comprador, pra calcular se cabe no orçamento. */
  cash: number;
  /** Saída por confirmação — recebe a oferta. */
  onConfirm: (offer: ContractOffer) => void;
  onCancel: () => void;
  busy?: boolean;
  /** Se a oferta anterior foi recusada, exibe a mensagem. */
  rejectionReason?: string | null;
}

const STEPS = 30;

export function ContractModal({
  player,
  transferPrice,
  cash,
  onConfirm,
  onCancel,
  busy,
  rejectionReason,
}: ContractModalProps) {
  const expected = useMemo(() => expectedSalary(player), [player]);
  const minSalary = Math.round(expected * (1 - NEGOTIATION_RANGE));
  const maxSalary = Math.round(expected * (1 + NEGOTIATION_RANGE));
  const stepSize = Math.max(1, Math.round((maxSalary - minSalary) / STEPS));

  const [salary, setSalary] = useState<number>(expected);
  const [years, setYears] = useState<number>(3);

  useEffect(() => {
    setSalary(expected);
  }, [expected, player.id]);

  const ratio = salary / expected;
  const monthly = Math.round(salary / 12);
  const totalCost = transferPrice + salary * years;
  const cantAffordPass = cash < transferPrice;
  const cantAffordTotal = cash < transferPrice + monthly; // exigir caixa pro 1º mês

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#3d1d4a] border border-white/10 shadow-2xl p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div className="text-[10px] uppercase tracking-[0.2em] text-pink-300 font-bold">
            Negociar contrato
          </div>
          <h2 className="text-xl font-extrabold italic tracking-tight">
            {player.name}
          </h2>
          <p className="text-xs text-white/60 mt-1">
            {player.position} · {player.age} anos · OVR {player.overall}
          </p>
        </header>

        <div className="grid grid-cols-2 gap-2">
          <Stat label="Passe" value={formatCompact(transferPrice)} />
          <Stat
            label="Salário esperado"
            value={`${formatCompact(expected)}/ano`}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-white/60 font-bold">
            <span>Salário oferecido</span>
            <span
              className={
                ratio < 1 - NEGOTIATION_RANGE
                  ? "text-rose-400"
                  : ratio < 0.95
                    ? "text-amber-300"
                    : "text-emerald-300"
              }
            >
              {Math.round((ratio - 1) * 100) >= 0 ? "+" : ""}
              {Math.round((ratio - 1) * 100)}% do esperado
            </span>
          </div>
          <input
            type="range"
            min={minSalary}
            max={maxSalary}
            step={stepSize}
            value={salary}
            onChange={(e) => setSalary(Number(e.target.value))}
            className="w-full accent-pink-500"
          />
          <div className="flex items-center justify-between text-xs text-white/70 tabular-nums">
            <span>{formatCompact(minSalary)}</span>
            <span className="font-bold text-base text-white">
              {formatCompact(salary)}/ano
            </span>
            <span>{formatCompact(maxSalary)}</span>
          </div>
          <div className="text-[10px] text-white/50 text-right">
            Mensal: {formatCompact(monthly)}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] uppercase tracking-wider text-white/60 font-bold">
            Duração
          </span>
          <div className="grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setYears(y)}
                className={`px-2 py-2 rounded-md text-xs font-bold transition tabular-nums ${
                  years === y
                    ? "bg-pink-500 text-white"
                    : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
                }`}
              >
                {y} {y === 1 ? "ano" : "anos"}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg bg-black/20 border border-white/5 px-3 py-2 text-xs space-y-0.5">
          <div className="flex justify-between text-white/70">
            <span>Passe</span>
            <span className="tabular-nums">{formatCompact(transferPrice)}</span>
          </div>
          <div className="flex justify-between text-white/70">
            <span>
              Salário ({years} {years === 1 ? "ano" : "anos"})
            </span>
            <span className="tabular-nums">
              {formatCompact(salary * years)}
            </span>
          </div>
          <div className="flex justify-between font-bold border-t border-white/10 pt-1 mt-1">
            <span>Custo total</span>
            <span className="tabular-nums">{formatCompact(totalCost)}</span>
          </div>
        </div>

        {rejectionReason && (
          <div className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-sm text-rose-200">
            {rejectionReason}
          </div>
        )}
        {cantAffordPass && (
          <div className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
            Caixa insuficiente para pagar o passe.
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="flex-1 px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 transition font-bold uppercase tracking-wider text-sm disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm({ salary, years })}
            disabled={busy || cantAffordPass || cantAffordTotal}
            className="flex-1 px-4 py-2.5 rounded-lg bg-pink-500 hover:bg-pink-400 disabled:opacity-30 disabled:cursor-not-allowed transition font-bold uppercase tracking-wider text-sm"
          >
            {busy ? "Enviando…" : "Enviar oferta"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-black/20 border border-white/5 px-3 py-2">
      <div className="text-[9px] uppercase tracking-wider text-white/50 font-bold">
        {label}
      </div>
      <div className="text-sm font-bold tabular-nums">{value}</div>
    </div>
  );
}
