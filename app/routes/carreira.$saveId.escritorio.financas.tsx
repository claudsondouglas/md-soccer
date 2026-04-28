import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type FinanceEntry } from "~/lib/db";
import { findLeague } from "~/lib/leagues";
import {
  annualRevenue,
  formatBRL,
  formatCompact,
  totalCash,
} from "~/lib/finance";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.escritorio.financas";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Finanças · Soccer" }];
}

export default function FinancesPage() {
  const { saveId, save, team, club } =
    useOutletContext<CarreiraOutletContext>();

  const entries = useLiveQuery(
    async () => db.finance.where({ saveId }).reverse().sortBy("createdAt"),
    [saveId],
    [] as FinanceEntry[],
  );

  const league = findLeague(team.leagueId);
  const cash = totalCash(entries);
  const currentYear = new Date(save.currentDate).getUTCFullYear();
  const yearlyRevenue = club ? annualRevenue(club) : 0;
  const currentYearEntries = entries.filter((e) => e.year === currentYear);
  const yearTotal = currentYearEntries.reduce((sum, e) => sum + e.amount, 0);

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
            {team.name} · {league.name}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="md:col-span-2 rounded-xl bg-gradient-to-br from-emerald-600/30 to-[#3d1d4a]/80 border border-emerald-500/20 p-5">
          <div className="text-[10px] uppercase tracking-[0.2em] text-emerald-300 font-bold">
            Caixa
          </div>
          <div className="text-4xl font-extrabold tabular-nums mt-1">
            {formatBRL(cash)}
          </div>
          <div className="text-xs text-white/60 mt-1">
            Acumulado de todas as temporadas
          </div>
        </section>

        <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 p-5">
          <div className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold">
            Faturamento {currentYear}
          </div>
          <div className="text-2xl font-extrabold tabular-nums mt-1">
            {formatCompact(yearTotal || yearlyRevenue)}
          </div>
          <div className="text-xs text-white/60 mt-1">
            Base anual do clube
          </div>
        </section>
      </div>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic">
          Extrato
        </h2>
        {entries.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-white/40">Sem movimentações.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-[10px] uppercase tracking-wider text-white/50">
              <tr>
                <th className="text-left px-4 py-2 font-bold w-20">Ano</th>
                <th className="text-left px-4 py-2 font-bold">Descrição</th>
                <th className="text-right px-4 py-2 font-bold">Valor</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr
                  key={e.id}
                  className="border-t border-white/5 hover:bg-white/5 transition"
                >
                  <td className="px-4 py-2.5 tabular-nums text-white/70">
                    {e.year}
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
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
