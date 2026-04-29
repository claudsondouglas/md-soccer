import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  hasTable,
  type ClubFans,
  type FinanceEntry,
  type Notification,
  type NotificationType,
} from "~/lib/db";
import { findClubAnywhere, findLeague, stadiumCapacity } from "~/lib/leagues";
import { formatCompact, totalCash } from "~/lib/finance";
import { supportLevel, totalFans } from "~/lib/fans";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.escritorio";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Escritório · Soccer" }];
}

export default function OfficeHub() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();

  const entries = useLiveQuery(
    async () => db.finance.where({ saveId }).toArray(),
    [saveId],
    [] as FinanceEntry[],
  );
  const notifications = useLiveQuery(
    async () => db.notifications.where({ saveId }).reverse().sortBy("date"),
    [saveId],
    [] as Notification[],
  );
  const fans = useLiveQuery(
    async () => {
      if (!hasTable("clubFans")) return null;
      try {
        return (
          (await db.clubFans
            .where("[saveId+clubId]")
            .equals([saveId, team.clubId])
            .first()) ?? null
        );
      } catch {
        return null;
      }
    },
    [saveId, team.clubId],
    null as ClubFans | null,
  );

  const cash = totalCash(entries);
  const league = findLeague(team.leagueId);
  const recent = notifications.slice(0, 3);
  const unread = notifications.filter((n) => !n.read).length;
  const pendingActions = notifications.filter(
    (n) => n.requiresAction && !n.actionResolved,
  ).length;

  return (
    <>
      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Escritório
        </h1>
        {league && (
          <p className="text-sm text-white/60 mt-1">
            {team.name} · {league.name}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to={`/carreira/${saveId}/escritorio/financas`}
          className="rounded-xl bg-gradient-to-br from-emerald-600/30 to-[#3d1d4a]/80 border border-emerald-500/20 hover:from-emerald-600/40 transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-300 italic">
              Finanças
            </h2>
            <span className="text-emerald-300/40 group-hover:text-emerald-200 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            <div className="text-3xl font-extrabold tabular-nums">
              {formatCompact(cash)}
            </div>
            <div className="text-xs text-white/60 mt-0.5">caixa atual</div>
          </div>
        </Link>

        <Link
          to={`/carreira/${saveId}/escritorio/notificacoes`}
          className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Notificações
            </h2>
            <div className="flex items-center gap-2">
              {pendingActions > 0 && (
                <span className="text-[10px] font-bold tabular-nums bg-amber-400 text-black px-1.5 py-0.5 rounded">
                  {pendingActions} ação
                </span>
              )}
              {unread > 0 && (
                <span className="text-[10px] font-bold tabular-nums bg-pink-500 text-white px-1.5 py-0.5 rounded">
                  {unread}
                </span>
              )}
              <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
                →
              </span>
            </div>
          </div>
          <div className="px-4 pb-4">
            {recent.length === 0 ? (
              <div className="py-3 text-xs text-white/40 text-center">
                Sem novidades.
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {recent.map((n) => (
                  <li key={n.id} className="flex items-start gap-2 text-xs">
                    <span
                      className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${dotColor(n.type)}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">{n.title}</div>
                      {n.body && (
                        <div className="text-[10px] text-white/50 truncate">
                          {n.body}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Link>

        <Link
          to={`/carreira/${saveId}/escritorio/patrocinios`}
          className="rounded-xl bg-gradient-to-br from-amber-500/15 to-[#3d1d4a]/80 border border-amber-500/20 hover:from-amber-500/25 transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300 italic">
              Patrocínios
            </h2>
            <span className="text-amber-300/40 group-hover:text-amber-200 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <div className="px-4 pb-4">
            <SponsorshipsSummary saveId={saveId} clubId={team.clubId} />
          </div>
        </Link>

        <div className="rounded-xl bg-gradient-to-br from-pink-500/20 to-[#3d1d4a]/80 border border-pink-500/20 overflow-hidden">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-pink-300 italic">
              Torcida
            </h2>
          </div>
          {fans ? (
            <FansCardBody
              fans={fans}
              clubId={team.clubId}
            />
          ) : (
            <div className="px-4 pb-4 py-6 text-xs text-white/40 text-center">
              Sem dados de torcida.
            </div>
          )}
        </div>

        <Link
          to={`/carreira/${saveId}/escritorio/olheiros`}
          className="rounded-xl bg-gradient-to-br from-violet-500/15 to-[#3d1d4a]/80 border border-violet-500/20 hover:from-violet-500/25 transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-violet-300 italic">
              Olheiros
            </h2>
            <span className="text-violet-300/40 group-hover:text-violet-200 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <ScoutsSummary saveId={saveId} clubId={team.clubId} />
        </Link>

        <Link
          to={`/carreira/${saveId}/escritorio/estadio`}
          className="rounded-xl bg-gradient-to-br from-cyan-500/15 to-[#3d1d4a]/80 border border-cyan-500/20 hover:from-cyan-500/25 transition overflow-hidden group"
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-300 italic">
              Estádio
            </h2>
            <span className="text-cyan-300/40 group-hover:text-cyan-200 group-hover:translate-x-1 transition">
              →
            </span>
          </div>
          <StadiumSummary
            clubId={team.clubId}
            ticketPrice={team.ticketPrice}
          />
        </Link>
      </div>
    </>
  );
}

function StadiumSummary({
  clubId,
  ticketPrice,
}: {
  clubId: string;
  ticketPrice?: number;
}) {
  const club = findClubAnywhere(clubId);
  const capacity = club ? stadiumCapacity(club) : 20_000;
  return (
    <div className="px-4 pb-4">
      <div className="text-3xl font-extrabold tabular-nums">
        {formatFanCount(capacity)}
      </div>
      <div className="text-xs text-white/60 mt-0.5">capacidade</div>
      <div className="text-xs text-white/70 mt-2">
        Ingresso:{" "}
        <span className="font-bold tabular-nums">
          {ticketPrice != null ? `R$ ${ticketPrice}` : "automático"}
        </span>
      </div>
    </div>
  );
}

function SponsorshipsSummary({
  saveId,
  clubId,
}: {
  saveId: string;
  clubId: string;
}) {
  const sponsorships = useLiveQuery(
    async () => {
      if (!hasTable("sponsorships")) return [];
      try {
        return await db.sponsorships
          .where("[saveId+clubId]")
          .equals([saveId, clubId])
          .toArray();
      } catch {
        return [];
      }
    },
    [saveId, clubId],
    [],
  );
  const offers = useLiveQuery(
    async () => {
      if (!hasTable("sponsorOffers")) return 0;
      try {
        return await db.sponsorOffers
          .where("[saveId+clubId]")
          .equals([saveId, clubId])
          .count();
      } catch {
        return 0;
      }
    },
    [saveId, clubId],
    0,
  );
  const totalIncome = sponsorships.reduce(
    (sum, c) => sum + c.annualValue,
    0,
  );
  return (
    <>
      <div className="text-3xl font-extrabold tabular-nums">
        {formatCompact(totalIncome)}
      </div>
      <div className="text-xs text-white/60 mt-0.5">por temporada</div>
      <div className="text-xs text-white/70 mt-2">
        {sponsorships.length} contrato{sponsorships.length === 1 ? "" : "s"}{" "}
        ativo
        {sponsorships.length === 1 ? "" : "s"}
        {offers > 0 && (
          <span className="ml-2 inline-block text-[10px] uppercase tracking-wider font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 rounded">
            {offers} oferta{offers === 1 ? "" : "s"}
          </span>
        )}
      </div>
    </>
  );
}

function FansCardBody({
  fans,
  clubId,
}: {
  fans: ClubFans;
  clubId: string;
}) {
  const club = findClubAnywhere(clubId);
  const capacity = club ? stadiumCapacity(club) : 20_000;
  // Approximate the "support level" using a neutral form (0.5) for display.
  const support = supportLevel(fans, 0.5);
  const supportPct = Math.round(support * 100);
  const supportLabel =
    supportPct >= 75
      ? "Apoio total"
      : supportPct >= 55
        ? "Apoio firme"
        : supportPct >= 35
          ? "Apoio dividido"
          : "Apoio em queda";

  return (
    <div className="px-4 pb-4">
      <div className="text-3xl font-extrabold tabular-nums">
        {formatFanCount(totalFans(fans))}
      </div>
      <div className="text-xs text-white/60 mt-0.5">adeptos</div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-md bg-black/20 px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-white/50">
            Estádio
          </div>
          <div className="font-bold tabular-nums">
            {formatFanCount(capacity)}
          </div>
        </div>
        <div className="rounded-md bg-black/20 px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-white/50">
            Apoio
          </div>
          <div className="font-bold tabular-nums">{supportPct}%</div>
          <div className="text-[9px] text-pink-300/80">{supportLabel}</div>
        </div>
      </div>
      <FanBreakdown fans={fans} />
    </div>
  );
}

function FanBreakdown({ fans }: { fans: ClubFans }) {
  const total = totalFans(fans);
  const segments: { key: string; label: string; value: number; color: string }[] = [
    {
      key: "loyal",
      label: "Fiéis",
      value: fans.loyal,
      color: "bg-pink-500",
    },
    {
      key: "trophy",
      label: "Títulos",
      value: fans.trophy,
      color: "bg-amber-400",
    },
    {
      key: "bandwagon",
      label: "Modinha",
      value: fans.bandwagon,
      color: "bg-sky-400",
    },
  ];
  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex h-1.5 rounded-full overflow-hidden bg-white/10">
        {segments.map((s) => (
          <div
            key={s.key}
            className={s.color}
            style={{
              width: `${total > 0 ? (s.value / total) * 100 : 0}%`,
            }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1">
        {segments.map((s) => {
          const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
          return (
            <li
              key={s.key}
              className="flex items-center gap-2 text-[11px]"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${s.color}`} />
              <span className="text-white/70 flex-1">{s.label}</span>
              <span className="text-white/50 tabular-nums">{pct}%</span>
              <span className="font-bold tabular-nums w-14 text-right">
                {formatFanCount(s.value)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function formatFanCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return n.toString();
}

function ScoutsSummary({
  saveId,
  clubId,
}: {
  saveId: string;
  clubId: string;
}) {
  const scouts = useLiveQuery(
    async () => {
      if (!hasTable("scouts")) return [];
      try {
        return await db.scouts
          .where("[saveId+clubId]")
          .equals([saveId, clubId])
          .toArray();
      } catch {
        return [];
      }
    },
    [saveId, clubId],
    [],
  );
  const onMission = scouts.filter((s) => s.status === "on_mission").length;
  const totalSalary = scouts.reduce((s, x) => s + x.salary, 0);
  return (
    <div className="px-4 pb-4">
      <div className="text-3xl font-extrabold tabular-nums">
        {scouts.length}
      </div>
      <div className="text-xs text-white/60 mt-0.5">
        olheiros · {formatCompact(totalSalary)}/mês
      </div>
      {onMission > 0 && (
        <div className="text-[10px] text-amber-300 mt-2 uppercase tracking-wider">
          {onMission} em missão
        </div>
      )}
    </div>
  );
}

function dotColor(type: NotificationType) {
  if (type === "draw") return "bg-amber-400";
  if (type === "transfer") return "bg-emerald-400";
  if (type === "match") return "bg-pink-400";
  if (type === "sponsor_offer") return "bg-sky-400";
  return "bg-white/40";
}
