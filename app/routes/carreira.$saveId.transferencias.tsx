import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  type FinanceEntry,
  type Player,
  type Transfer,
} from "~/lib/db";
import { findClub, findClubAnywhere, findLeague } from "~/lib/leagues";
import { formatCompact } from "~/lib/finance";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.transferencias";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Transferências · Soccer" }];
}

export default function TransferHub() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();

  const finance = useLiveQuery(
    async () => db.finance.where({ saveId }).toArray(),
    [saveId],
    [] as FinanceEntry[],
  );
  const players = useLiveQuery(
    async () => db.players.where({ saveId }).toArray(),
    [saveId],
    [] as Player[],
  );
  const transfers = useLiveQuery(
    async () => db.transfers.where({ saveId }).reverse().sortBy("date"),
    [saveId],
    [] as Transfer[],
  );

  const cash = finance.reduce((s, e) => s + e.amount, 0);
  const league = findLeague(team.leagueId);
  const marketCount = players.filter(
    (p) => p.clubId !== team.clubId && p.listed,
  ).length;
  const squad = players.filter((p) => p.clubId === team.clubId);
  const recent = transfers.slice(0, 3);

  return (
    <>
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
            Transferências
          </h1>
          {league && (
            <p className="text-sm text-white/60 mt-1">{league.name}</p>
          )}
        </div>
        <div className="rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
            Caixa
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatCompact(cash)}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          to={`/carreira/${saveId}/transferencias/mercado`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Mercado
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            <div className="text-3xl font-extrabold tabular-nums">
              {marketCount}
            </div>
            <div className="text-xs text-white/60 mt-0.5">
              jogadores à venda
            </div>
          </div>
        </Link>

        <Link
          to={`/carreira/${saveId}/transferencias/vender`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Vender
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            <div className="text-3xl font-extrabold tabular-nums">
              {squad.length}
            </div>
            <div className="text-xs text-white/60 mt-0.5">
              jogadores no elenco · mín. 18
            </div>
          </div>
        </Link>

        <Link
          to={`/carreira/${saveId}/transferencias/historico`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Histórico
            </h2>
            <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            {recent.length === 0 ? (
              <div className="py-3 text-xs text-white/40 text-center">
                Nenhuma transferência ainda.
              </div>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {recent.map((t) => {
                  const fromClub =
                    findClub(team.leagueId, t.fromClubId) ??
                    findClubAnywhere(t.fromClubId);
                  const toClub =
                    findClub(team.leagueId, t.toClubId) ??
                    findClubAnywhere(t.toClubId);
                  return (
                    <li
                      key={t.id}
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <Badge
                        primaryColor={fromClub?.primaryColor ?? "#888"}
                        secondaryColor={fromClub?.secondaryColor ?? "#888"}
                      />
                      <span className="text-white/40">→</span>
                      <Badge
                        primaryColor={toClub?.primaryColor ?? "#888"}
                        secondaryColor={toClub?.secondaryColor ?? "#888"}
                      />
                      <span className="flex-1 truncate font-medium">
                        {t.playerName}
                      </span>
                      <span className="text-emerald-300 tabular-nums text-[11px]">
                        {formatCompact(t.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Link>
      </div>
    </>
  );
}

function Badge({
  primaryColor,
  secondaryColor,
}: {
  primaryColor: string;
  secondaryColor: string;
}) {
  return (
    <div className="w-4 h-4 rounded-full border border-white/20 overflow-hidden flex shrink-0">
      <div className="flex-1" style={{ backgroundColor: primaryColor }} />
      <div className="flex-1" style={{ backgroundColor: secondaryColor }} />
    </div>
  );
}
