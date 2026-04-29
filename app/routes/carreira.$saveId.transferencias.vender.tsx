import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  type FinanceEntry,
  type Player,
  type PlayerPosition,
} from "~/lib/db";
import { findClub } from "~/lib/leagues";
import { formatCompact } from "~/lib/finance";
import { useGame } from "~/lib/store";
import { effectivePrice } from "~/lib/values";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.transferencias.vender";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Vender · Soccer" }];
}

const POSITIONS: ("ALL" | PlayerPosition)[] = ["ALL", "GK", "DF", "MF", "FW"];
const POSITION_LABEL: Record<"ALL" | PlayerPosition, string> = {
  ALL: "Todas",
  GK: "GK",
  DF: "DF",
  MF: "MF",
  FW: "FW",
};

export default function SellPage() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();
  const sellPlayer = useGame((s) => s.sellPlayer);
  const toggleListing = useGame((s) => s.toggleListing);
  const [pos, setPos] = useState<"ALL" | PlayerPosition>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const finance = useLiveQuery(
    async () => db.finance.where({ saveId }).toArray(),
    [saveId],
    [] as FinanceEntry[],
  );
  const squad = useLiveQuery(
    async () =>
      db.players
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .filter((p) => !p.category || p.category === "pro")
        .toArray(),
    [saveId, team.clubId],
    [] as Player[],
  );

  const cash = finance.reduce((s, e) => s + e.amount, 0);
  const myClub = findClub(team.leagueId, team.clubId);
  const myRating = myClub?.rating ?? 0.5;

  const visible = (() => {
    let list = squad.slice();
    if (pos !== "ALL") list = list.filter((p) => p.position === pos);
    return list.sort((a, b) => b.overall - a.overall);
  })();

  async function onSell(player: Player) {
    setBusyId(player.id);
    setFeedback(null);
    const result = await sellPlayer(player.id);
    setBusyId(null);
    if (result.ok) {
      const buyerClub = result.buyerClubId
        ? findClub(team.leagueId, result.buyerClubId)
        : null;
      setFeedback(
        `${player.name} vendido para ${buyerClub?.name ?? "—"} por ${formatCompact(result.price ?? 0)}.`,
      );
    } else {
      setFeedback(result.reason ?? "Não foi possível vender.");
    }
  }

  return (
    <>
      <Link
        to={`/carreira/${saveId}/transferencias`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Transferências
      </Link>

      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
            Vender
          </h1>
          <p className="text-sm text-white/60 mt-1">
            {squad.length} jogadores · mín. 18
          </p>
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

      <div className="flex gap-1 rounded-lg bg-[#3d1d4a]/80 border border-white/5 p-1 w-fit">
        {POSITIONS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPos(p)}
            className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition ${
              pos === p
                ? "bg-pink-500 text-white"
                : "text-white/60 hover:text-white"
            }`}
          >
            {POSITION_LABEL[p]}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-lg bg-pink-500/15 border border-pink-500/30 px-3 py-2 text-sm">
          {feedback}
        </div>
      )}

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        {visible.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-white/40">
            Nenhum jogador no elenco.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-white/60">
              <tr>
                <th className="text-left px-3 py-3 font-bold w-12">Pos</th>
                <th className="text-left px-3 py-3 font-bold">Jogador</th>
                <th className="text-right px-2 py-3 font-bold w-10">Idade</th>
                <th className="text-right px-2 py-3 font-bold w-12">OVR</th>
                <th className="text-right px-3 py-3 font-bold w-28">
                  Pedido
                </th>
                <th className="text-right px-3 py-3 font-bold w-24"></th>
                <th className="text-right px-3 py-3 font-bold w-24"></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const price = effectivePrice({
                  player: p,
                  sellerRating: myRating,
                  buyerRating: 0.5,
                });
                const busy = busyId === p.id;
                return (
                  <tr
                    key={p.id}
                    className="border-t border-white/5 hover:bg-white/5 transition"
                  >
                    <td className="px-3 py-2.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                        {p.position}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-medium">
                      {p.name}
                      {p.listed && (
                        <span className="ml-2 inline-block text-[9px] uppercase tracking-wider font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                          À venda
                        </span>
                      )}
                    </td>
                    <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
                      {p.age}
                    </td>
                    <td className="text-right px-2 py-2.5 font-bold tabular-nums">
                      {p.overall}
                    </td>
                    <td className="text-right px-3 py-2.5 tabular-nums text-emerald-300">
                      {formatCompact(price)}
                    </td>
                    <td className="text-right px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => void toggleListing(p.id)}
                        className={`px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider transition ${
                          p.listed
                            ? "bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/30"
                            : "bg-white/5 border border-white/10 text-white/60 hover:text-white hover:bg-white/10"
                        }`}
                      >
                        {p.listed ? "Retirar" : "Listar"}
                      </button>
                    </td>
                    <td className="text-right px-3 py-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSell(p)}
                        className="px-3 py-1 rounded-md bg-white/10 hover:bg-white/15 disabled:opacity-30 text-xs font-bold uppercase tracking-wider transition"
                      >
                        {busy ? "…" : "Vender"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
