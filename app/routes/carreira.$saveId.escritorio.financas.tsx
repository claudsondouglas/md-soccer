import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type FinanceEntry, type Player } from "~/lib/db";
import { findLeague } from "~/lib/leagues";
import {
  annualRevenue,
  formatBRL,
  formatCompact,
  totalCash,
} from "~/lib/finance";
import { monthlyWage } from "~/lib/salary";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.escritorio.financas";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Finanças · Soccer" }];
}

const TYPE_META: Record<
  FinanceEntry["type"],
  { label: string; tone: "in" | "out"; chip: string }
> = {
  annual_revenue: {
    label: "Faturamento",
    tone: "in",
    chip: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  prize: {
    label: "Premiação",
    tone: "in",
    chip: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  gate: {
    label: "Bilheteria",
    tone: "in",
    chip: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  },
  transfer_in: {
    label: "Venda",
    tone: "in",
    chip: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  transfer_out: {
    label: "Compra",
    tone: "out",
    chip: "bg-pink-500/15 text-pink-300 border-pink-500/30",
  },
  wages: {
    label: "Salários",
    tone: "out",
    chip: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
  travel: {
    label: "Viagem",
    tone: "out",
    chip: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  },
  expense: {
    label: "Despesa",
    tone: "out",
    chip: "bg-white/10 text-white/70 border-white/20",
  },
};

const FILTERS: { id: "all" | "in" | "out"; label: string }[] = [
  { id: "all", label: "Tudo" },
  { id: "in", label: "Entradas" },
  { id: "out", label: "Saídas" },
];

export default function FinancesPage() {
  const { saveId, save, team, club } =
    useOutletContext<CarreiraOutletContext>();

  const entries = useLiveQuery(
    async () => db.finance.where({ saveId }).reverse().sortBy("createdAt"),
    [saveId],
    [] as FinanceEntry[],
  );

  const squad = useLiveQuery(
    async () =>
      db.players
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .toArray(),
    [saveId, team.clubId],
    [] as Player[],
  );

  const [filter, setFilter] = useState<"all" | "in" | "out">("all");

  const league = findLeague(team.leagueId);
  const cash = totalCash(entries);
  const currentYear = new Date(save.currentDate).getUTCFullYear();
  const yearlyBase = club ? annualRevenue(club) : 0;

  const monthlyPayroll = useMemo(
    () => squad.reduce((sum, p) => sum + monthlyWage(p), 0),
    [squad],
  );
  const annualPayroll = monthlyPayroll * 12;

  const yearStats = useMemo(() => {
    const inflows = { revenue: 0, prize: 0, gate: 0, transfer: 0 };
    const outflows = { wages: 0, transfer: 0, travel: 0, expense: 0 };
    for (const e of entries) {
      if (e.year !== currentYear) continue;
      switch (e.type) {
        case "annual_revenue":
          inflows.revenue += e.amount;
          break;
        case "prize":
          inflows.prize += e.amount;
          break;
        case "gate":
          inflows.gate += e.amount;
          break;
        case "transfer_in":
          inflows.transfer += e.amount;
          break;
        case "wages":
          outflows.wages += e.amount;
          break;
        case "transfer_out":
          outflows.transfer += e.amount;
          break;
        case "travel":
          outflows.travel += e.amount;
          break;
        case "expense":
          outflows.expense += e.amount;
          break;
      }
    }
    const totalIn =
      inflows.revenue + inflows.prize + inflows.gate + inflows.transfer;
    const totalOut =
      outflows.wages +
      outflows.transfer +
      outflows.travel +
      outflows.expense;
    return { inflows, outflows, totalIn, totalOut, net: totalIn + totalOut };
  }, [entries, currentYear]);

  const filteredEntries = useMemo(() => {
    if (filter === "all") return entries;
    return entries.filter((e) => TYPE_META[e.type].tone === filter);
  }, [entries, filter]);

  const monthsOfRunway = monthlyPayroll > 0
    ? Math.floor(Math.max(0, cash) / monthlyPayroll)
    : null;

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
          Finanças
        </h1>
        {league && (
          <p className="text-sm text-white/60 mt-1">
            {team.name} · {league.name} · {squad.length} jogadores
          </p>
        )}
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Caixa"
          value={formatBRL(cash)}
          tone={cash >= 0 ? "good" : "bad"}
          hint={
            monthsOfRunway != null
              ? `${monthsOfRunway} ${monthsOfRunway === 1 ? "mês" : "meses"} de folha`
              : undefined
          }
          big
        />
        <KpiCard
          label="Faturamento base"
          value={formatCompact(yearlyBase)}
          hint={`Anual · ${currentYear}`}
        />
        <KpiCard
          label="Folha mensal"
          value={formatCompact(monthlyPayroll)}
          hint="Soma dos salários"
          tone="bad"
        />
        <KpiCard
          label="Folha anual"
          value={formatCompact(annualPayroll)}
          hint="Estimativa 12 meses"
          tone="bad"
        />
      </div>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 p-5 flex flex-col gap-4">
        <header className="flex items-baseline justify-between flex-wrap gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
            Resultado {currentYear}
          </h2>
          <span
            className={`text-2xl font-extrabold tabular-nums ${
              yearStats.net >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {yearStats.net >= 0 ? "+" : ""}
            {formatCompact(yearStats.net)}
          </span>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <BreakdownCard
            title={`Entradas · ${formatCompact(yearStats.totalIn)}`}
            tone="in"
            items={[
              { label: "Faturamento", amount: yearStats.inflows.revenue },
              { label: "Bilheteria", amount: yearStats.inflows.gate },
              { label: "Premiações / patrocínios", amount: yearStats.inflows.prize },
              { label: "Vendas", amount: yearStats.inflows.transfer },
            ]}
          />
          <BreakdownCard
            title={`Saídas · ${formatCompact(yearStats.totalOut)}`}
            tone="out"
            items={[
              { label: "Salários", amount: yearStats.outflows.wages },
              { label: "Viagens", amount: yearStats.outflows.travel },
              { label: "Compras", amount: yearStats.outflows.transfer },
              { label: "Outras despesas", amount: yearStats.outflows.expense },
            ]}
          />
        </div>
      </section>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        <header className="px-4 pt-3 pb-2 flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
            Extrato
          </h2>
          <div className="flex items-center gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition ${
                  filter === f.id
                    ? "bg-pink-500 text-white"
                    : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </header>
        {filteredEntries.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-white/40">
            {entries.length === 0
              ? "Sem movimentações."
              : "Nada para esse filtro."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[10px] uppercase tracking-wider text-white/50">
                <tr>
                  <th className="text-left px-4 py-2 font-bold w-16">Ano</th>
                  <th className="text-left px-4 py-2 font-bold w-28">Tipo</th>
                  <th className="text-left px-4 py-2 font-bold">Descrição</th>
                  <th className="text-right px-4 py-2 font-bold">Valor</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((e) => {
                  const meta = TYPE_META[e.type];
                  return (
                    <tr
                      key={e.id}
                      className="border-t border-white/5 hover:bg-white/5 transition"
                    >
                      <td className="px-4 py-2.5 tabular-nums text-white/70">
                        {e.year}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-block text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${meta.chip}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">{e.description}</td>
                      <td
                        className={`text-right px-4 py-2.5 font-bold tabular-nums ${
                          e.amount >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {e.amount >= 0 ? "+" : ""}
                        {formatBRL(e.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function KpiCard({
  label,
  value,
  hint,
  tone,
  big,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "good" | "bad";
  big?: boolean;
}) {
  const accent =
    tone === "good"
      ? "from-emerald-600/30 to-[#3d1d4a]/80 border-emerald-500/20"
      : tone === "bad"
        ? "from-rose-600/20 to-[#3d1d4a]/80 border-rose-500/15"
        : "from-[#3d1d4a]/80 to-[#3d1d4a]/80 border-white/5";
  const labelColor =
    tone === "good"
      ? "text-emerald-300"
      : tone === "bad"
        ? "text-rose-300"
        : "text-white/50";
  return (
    <section
      className={`rounded-xl bg-gradient-to-br ${accent} border p-4 ${big ? "col-span-2 lg:col-span-1" : ""}`}
    >
      <div
        className={`text-[10px] uppercase tracking-[0.2em] font-bold ${labelColor}`}
      >
        {label}
      </div>
      <div
        className={`${big ? "text-3xl" : "text-xl"} font-extrabold tabular-nums mt-1`}
      >
        {value}
      </div>
      {hint && <div className="text-[10px] text-white/50 mt-1">{hint}</div>}
    </section>
  );
}

function BreakdownCard({
  title,
  items,
  tone,
}: {
  title: string;
  items: { label: string; amount: number }[];
  tone: "in" | "out";
}) {
  const toneClass =
    tone === "in"
      ? "border-emerald-500/20 bg-emerald-500/5"
      : "border-rose-500/15 bg-rose-500/5";
  const valueClass = tone === "in" ? "text-emerald-300" : "text-rose-300";
  return (
    <div className={`rounded-lg border ${toneClass} p-3`}>
      <div className="text-[10px] uppercase tracking-wider text-white/60 font-bold mb-2">
        {title}
      </div>
      <div className="flex flex-col gap-1">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex items-baseline justify-between text-sm"
          >
            <span className="text-white/70">{item.label}</span>
            <span className={`font-bold tabular-nums ${valueClass}`}>
              {item.amount === 0 ? "—" : formatCompact(Math.abs(item.amount))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
