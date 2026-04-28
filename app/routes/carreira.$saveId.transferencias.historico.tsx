import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Transfer } from "~/lib/db";
import { findClubAnywhere } from "~/lib/leagues";
import { formatCompact } from "~/lib/finance";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.transferencias.historico";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Histórico · Soccer" }];
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export default function HistoryPage() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();

  const transfers = useLiveQuery(
    async () => db.transfers.where({ saveId }).reverse().sortBy("date"),
    [saveId],
    [] as Transfer[],
  );

  return (
    <>
      <Link
        to={`/carreira/${saveId}/transferencias`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Transferências
      </Link>

      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Histórico
        </h1>
        <p className="text-sm text-white/60 mt-1">
          {transfers.length} transferências
        </p>
      </header>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        {transfers.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-white/40">
            Nenhuma transferência ainda.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-white/60">
              <tr>
                <th className="text-left px-4 py-3 font-bold w-24">Data</th>
                <th className="text-left px-3 py-3 font-bold">Jogador</th>
                <th className="text-left px-3 py-3 font-bold">De</th>
                <th className="text-left px-3 py-3 font-bold">Para</th>
                <th className="text-right px-4 py-3 font-bold w-28">Valor</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((t) => {
                const fromClub = findClubAnywhere(t.fromClubId);
                const toClub = findClubAnywhere(t.toClubId);
                const involvesMe =
                  t.fromClubId === team.clubId || t.toClubId === team.clubId;
                return (
                  <tr
                    key={t.id}
                    className={`border-t border-white/5 ${
                      involvesMe ? "bg-pink-500/15" : "hover:bg-white/5"
                    } transition`}
                  >
                    <td className="px-4 py-2.5 tabular-nums text-white/60 text-xs">
                      {dateFmt.format(t.date)}
                    </td>
                    <td className="px-3 py-2.5 font-medium">{t.playerName}</td>
                    <td className="px-3 py-2.5">
                      <ClubCell
                        name={fromClub?.name ?? t.fromClubId}
                        primaryColor={fromClub?.primaryColor ?? "#888"}
                        secondaryColor={fromClub?.secondaryColor ?? "#888"}
                        bold={t.fromClubId === team.clubId}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <ClubCell
                        name={toClub?.name ?? t.toClubId}
                        primaryColor={toClub?.primaryColor ?? "#888"}
                        secondaryColor={toClub?.secondaryColor ?? "#888"}
                        bold={t.toClubId === team.clubId}
                      />
                    </td>
                    <td className="text-right px-4 py-2.5 tabular-nums font-bold text-emerald-300">
                      {formatCompact(t.amount)}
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

function ClubCell({
  name,
  primaryColor,
  secondaryColor,
  bold,
}: {
  name: string;
  primaryColor: string;
  secondaryColor: string;
  bold?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-4 h-4 rounded-full border border-white/20 overflow-hidden flex shrink-0">
        <div className="flex-1" style={{ backgroundColor: primaryColor }} />
        <div className="flex-1" style={{ backgroundColor: secondaryColor }} />
      </div>
      <span
        className={`text-xs truncate ${bold ? "text-white font-bold" : "text-white/70"}`}
      >
        {name}
      </span>
    </div>
  );
}
