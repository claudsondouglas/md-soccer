import { useEffect, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
} from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  safeReadLeagueComposition,
  type Match,
  type Notification,
  type Transfer,
} from "~/lib/db";
import { useGame } from "~/lib/store";
import { findClub, findClubAnywhere, findLeague } from "~/lib/leagues";
import { formatCompact } from "~/lib/finance";
import { formatKickoff } from "~/lib/format";
import { computeStandings, type Standing } from "~/lib/standings";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Central · Soccer" }];
}

const ONE_DAY = 24 * 60 * 60 * 1000;
const STRIP_DAYS = 5;

const monthYearFmt = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const fullDateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});
const dayNameFmt = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  timeZone: "UTC",
});
const dayNumFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  timeZone: "UTC",
});

export default function SaveDashboard() {
  const { saveId, save, team } = useOutletContext<CarreiraOutletContext>();
  const navigate = useNavigate();
  const advance = useGame((s) => s.advance);

  const [animating, setAnimating] = useState(false);
  const [blockedActions, setBlockedActions] = useState<number | null>(null);
  const location = useLocation();
  const autoAdvancedKeyRef = useRef<string | null>(null);

  async function handleAdvance() {
    if (animating) return;
    setAnimating(true);
    setBlockedActions(null);
    let matchToOpen: string | null = null;
    for (let i = 0; i < 30; i++) {
      const result = await advance();
      await new Promise<void>((r) => setTimeout(r, 220));
      if (result.kind === "blocked") {
        setBlockedActions(result.pendingActions ?? 1);
        break;
      }
      if (result.kind === "seasonEnd") break;
      if (result.kind === "matchDayReached") break;
      if (result.kind === "matchesPlayed") {
        if (result.myMatchId) {
          matchToOpen = result.myMatchId;
          break;
        }
        // Other-league matchday: keep advancing to reach user's next match.
        continue;
      }
    }
    setAnimating(false);
    if (matchToOpen) {
      navigate(`/carreira/${saveId}/partida/${matchToOpen}`);
    }
  }

  useEffect(() => {
    const state = location.state as { autoAdvance?: boolean } | null;
    if (
      state?.autoAdvance &&
      autoAdvancedKeyRef.current !== location.key
    ) {
      autoAdvancedKeyRef.current = location.key;
      void handleAdvance();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  const stripMatches = useLiveQuery(
    async () => {
      return db.matches
        .where("[saveId+date]")
        .between(
          [saveId, save.currentDate],
          [saveId, save.currentDate + STRIP_DAYS * ONE_DAY],
          true,
          false,
        )
        .toArray();
    },
    [saveId, save.currentDate],
    [] as Match[],
  );

  const nextMyMatch = useLiveQuery(
    async () => {
      const all = await db.matches
        .where("[saveId+date]")
        .between([saveId, save.currentDate], [saveId, Infinity])
        .sortBy("date");
      return (
        all.find(
          (m) => m.homeClubId === team.clubId || m.awayClubId === team.clubId,
        ) ?? null
      );
    },
    [saveId, save.currentDate, team.clubId],
    null as Match | null,
  );

  const allMatches = useLiveQuery(
    async () => db.matches.where({ saveId }).toArray(),
    [saveId],
    [] as Match[],
  );

  const lastMyMatch = useLiveQuery(
    async () => {
      const past = await db.matches
        .where("[saveId+date]")
        .between([saveId, 0], [saveId, save.currentDate], true, true)
        .reverse()
        .sortBy("date");
      return (
        past.find(
          (m) =>
            m.played &&
            (m.homeClubId === team.clubId || m.awayClubId === team.clubId),
        ) ?? null
      );
    },
    [saveId, save.currentDate, team.clubId],
    null as Match | null,
  );

  const upcomingMyMatches = useLiveQuery(
    async () => {
      const all = await db.matches
        .where("[saveId+date]")
        .between([saveId, save.currentDate], [saveId, Infinity])
        .sortBy("date");
      return all
        .filter(
          (m) =>
            !m.played &&
            (m.homeClubId === team.clubId || m.awayClubId === team.clubId),
        )
        .slice(0, 4);
    },
    [saveId, save.currentDate, team.clubId],
    [] as Match[],
  );

  const recentNotifications = useLiveQuery(
    async () =>
      db.notifications.where({ saveId }).reverse().sortBy("date"),
    [saveId],
    [] as Notification[],
  );

  const recentTransfers = useLiveQuery(
    async () => {
      const all = await db.transfers
        .where({ saveId })
        .reverse()
        .sortBy("date");
      return all.slice(0, 4);
    },
    [saveId],
    [] as Transfer[],
  );

  const lastMatchPlayers = useLiveQuery(
    async () => {
      if (!lastMyMatch) return new Map<string, string>();
      const ids = new Set<string>();
      for (const e of lastMyMatch.events ?? []) {
        ids.add(e.scorerId);
        if (e.assistId) ids.add(e.assistId);
      }
      if (ids.size === 0) return new Map<string, string>();
      const players = await db.players
        .where("id")
        .anyOf([...ids])
        .toArray();
      return new Map(players.map((p) => [p.id, p.name]));
    },
    [lastMyMatch?.id],
    new Map<string, string>(),
  );

  const days = Array.from(
    { length: STRIP_DAYS },
    (_, i) => save.currentDate + i * ONE_DAY,
  );
  const stripByDay = new Map<number, Match[]>();
  for (const m of stripMatches) {
    const list = stripByDay.get(m.date) ?? [];
    list.push(m);
    stripByDay.set(m.date, list);
  }
  const league = findLeague(team.leagueId);
  const composition = useLiveQuery(
    async () =>
      league ? await safeReadLeagueComposition(saveId, league.id) : null,
    [saveId, league?.id],
    null,
  );
  const liveClubIds =
    composition?.clubIds ?? league?.clubs.map((c) => c.id) ?? [];
  const seasonEnded =
    allMatches.length > 0 && allMatches.every((m) => m.played);
  const finalStandings: Standing[] =
    seasonEnded && league ? computeStandings(allMatches, liveClubIds) : [];
  const myStanding =
    finalStandings.find((s) => s.clubId === team.clubId) ?? null;
  const myPosition = myStanding ? finalStandings.indexOf(myStanding) + 1 : null;
  const currentYear = new Date(save.currentDate).getUTCFullYear();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {blockedActions != null && (
        <div className="lg:col-span-2 rounded-lg bg-amber-500/15 border border-amber-500/30 px-3 py-2 text-sm text-amber-100 flex items-center justify-between gap-2">
          <span>
            {blockedActions} carta{blockedActions === 1 ? "" : "s"} aguardando
            resposta · o calendário fica travado até você decidir.
          </span>
          <Link
            to={`/carreira/${saveId}/escritorio/notificacoes`}
            className="px-3 py-1 rounded-md bg-amber-400 text-black text-xs font-bold uppercase tracking-wider"
          >
            Abrir caixa
          </Link>
        </div>
      )}
      <div className="flex flex-col gap-4">
        {seasonEnded && myStanding && myPosition && league ? (
          <SeasonRecap
            year={currentYear}
            myStanding={myStanding}
            myPosition={myPosition}
            top3={finalStandings.slice(0, 3)}
            myClubId={team.clubId}
            leagueId={team.leagueId}
            tier={league.tier}
            totalClubs={finalStandings.length}
            relegationSlots={league.relegationSlots}
            onAdvance={() => void handleAdvance()}
          />
        ) : (
          <button
            type="button"
            onClick={() => void handleAdvance()}
            disabled={animating}
            className="text-left rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden hover:bg-[#4a2658] transition group disabled:opacity-90 disabled:cursor-progress"
          >
            <div className="flex items-start justify-between p-4 gap-4">
              <div>
                <div className="text-2xl font-extrabold italic tracking-tight">
                  AVANÇAR{" "}
                  <span className="inline-block transition group-hover:translate-x-1">
                    ↑
                  </span>
                </div>
              </div>
              <div className="text-right text-sm">
                <div className="font-bold uppercase">
                  {monthYearFmt.format(save.currentDate)}
                </div>
                <div className="text-white/60 text-xs mt-0.5">
                  {nextMyMatch
                    ? `Próximo jogo ${fullDateFmt.format(nextMyMatch.date)}${
                        nextMyMatch.kickoffMinutes != null
                          ? ` · ${formatKickoff(nextMyMatch.kickoffMinutes)}`
                          : ""
                      }`
                    : "Sem jogos"}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-5">
              {days.map((d) => {
                const matches = stripByDay.get(d) ?? [];
                const myMatch = matches.find(
                  (m) =>
                    m.homeClubId === team.clubId ||
                    m.awayClubId === team.clubId,
                );
                const hasAnyMatch = matches.length > 0;
                const isCurrent = d === save.currentDate;
                return (
                  <div
                    key={d}
                    className={`p-3 flex flex-col items-center gap-1 border-r border-pink-400/40 last:border-0 ${
                      myMatch
                        ? "bg-pink-500"
                        : isCurrent
                          ? "bg-pink-500/70"
                          : "bg-pink-500/40"
                    }`}
                  >
                    <div className="text-[10px] uppercase font-medium opacity-80">
                      {dayNameFmt.format(d).replace(".", "")}
                    </div>
                    <div className="text-2xl font-bold tabular-nums leading-none">
                      {dayNumFmt.format(d)}
                    </div>
                    <div className="h-6 flex items-center">
                      {myMatch ? (
                        <Badge
                          primaryColor={team.primaryColor}
                          secondaryColor={team.secondaryColor}
                        />
                      ) : hasAnyMatch ? (
                        <div className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
            {nextMyMatch &&
              stripByDay
                .get(nextMyMatch.date)
                ?.some(
                  (m) =>
                    m.homeClubId === team.clubId ||
                    m.awayClubId === team.clubId,
                ) && (
                <div className="px-4 py-2 text-xs uppercase tracking-wider text-white/70 bg-black/20">
                  {league?.name ?? "Liga"}
                </div>
              )}
          </button>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Link
            to={`/carreira/${saveId}/escritorio/notificacoes`}
            className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition overflow-hidden flex flex-col group"
          >
            <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic flex items-center justify-between">
              Notificações
              <span className="text-white/40 group-hover:text-pink-400 group-hover:translate-x-1 transition">
                →
              </span>
            </h2>
            <div className="px-4 pb-4 flex-1">
              <NotificationsList notifications={recentNotifications} />
            </div>
          </Link>
          <Card title="Transferências">
            <TransfersList
              transfers={recentTransfers}
              leagueId={team.leagueId}
            />
          </Card>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <NewsCard
          match={lastMyMatch}
          myClubId={team.clubId}
          playerNames={lastMatchPlayers}
          saveId={saveId}
        />
        <div className="grid grid-cols-2 gap-4">
          <Card title="Agenda">
            <AgendaList
              matches={upcomingMyMatches}
              myClubId={team.clubId}
              leagueId={team.leagueId}
            />
          </Card>
          <Card title="Desenvolvimento">
            <EmptyState label="Em breve" />
          </Card>
        </div>
      </div>
    </div>
  );
}

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden flex flex-col">
      <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic">
        {title}
      </h2>
      <div className="px-4 pb-4 flex-1">{children}</div>
    </section>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="h-24 flex items-center justify-center text-xs text-white/40">
      {label}
    </div>
  );
}

function NotificationsList({
  notifications,
}: {
  notifications: Notification[];
}) {
  const recent = notifications.slice(0, 4);
  if (recent.length === 0) {
    return <EmptyState label="Sem novidades" />;
  }
  return (
    <ul className="flex flex-col gap-2 py-1">
      {recent.map((n) => (
        <li key={n.id} className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider">
            <span className={`w-1.5 h-1.5 rounded-full ${dotColor(n.type)}`} />
            <span className="text-white/50">{labelFor(n.type)}</span>
          </div>
          <div className="text-xs font-semibold leading-tight">{n.title}</div>
          {n.body && (
            <div className="text-[11px] text-white/60 leading-tight line-clamp-2">
              {n.body}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function dotColor(type: Notification["type"]) {
  if (type === "draw") return "bg-amber-400";
  if (type === "transfer") return "bg-emerald-400";
  if (type === "match") return "bg-pink-400";
  return "bg-white/40";
}

function labelFor(type: Notification["type"]) {
  if (type === "draw") return "Sorteio";
  if (type === "transfer") return "Transferência";
  if (type === "match") return "Partida";
  return "Sistema";
}

function TransfersList({
  transfers,
  leagueId,
}: {
  transfers: Transfer[];
  leagueId: string;
}) {
  if (transfers.length === 0) {
    return <EmptyState label="Sem movimentações" />;
  }
  return (
    <ul className="flex flex-col gap-2 py-1">
      {transfers.map((t) => {
        const fromClub = findClub(leagueId, t.fromClubId);
        const toClub = findClub(leagueId, t.toClubId);
        return (
          <li key={t.id} className="flex items-center gap-2 text-xs">
            <Badge
              primaryColor={fromClub?.primaryColor ?? "#888"}
              secondaryColor={fromClub?.secondaryColor ?? "#888"}
            />
            <span className="text-white/40">→</span>
            <Badge
              primaryColor={toClub?.primaryColor ?? "#888"}
              secondaryColor={toClub?.secondaryColor ?? "#888"}
            />
            <div className="flex-1 min-w-0">
              <div className="font-semibold truncate">{t.playerName}</div>
              <div className="text-[10px] text-white/50 truncate">
                {fromClub?.name ?? t.fromClubId} → {toClub?.name ?? t.toClubId}
              </div>
            </div>
            <span className="text-emerald-300 tabular-nums font-bold text-[11px]">
              {formatCompact(t.amount)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function AgendaList({
  matches,
  myClubId,
  leagueId,
}: {
  matches: Match[];
  myClubId: string;
  leagueId: string;
}) {
  if (matches.length === 0) {
    return <EmptyState label="Sem jogos futuros" />;
  }
  return (
    <ul className="flex flex-col gap-2 py-1">
      {matches.map((m) => {
        const myWasHome = m.homeClubId === myClubId;
        const oppId = myWasHome ? m.awayClubId : m.homeClubId;
        const opp = findClub(leagueId, oppId);
        return (
          <li key={m.id} className="flex items-center gap-2 text-xs">
            <div className="w-12 shrink-0">
              <div className="text-[10px] text-white/50 tabular-nums leading-tight">
                {fullDateFmt.format(m.date)}
              </div>
              {m.kickoffMinutes != null && (
                <div className="text-[10px] text-pink-300/80 tabular-nums leading-tight">
                  {formatKickoff(m.kickoffMinutes)}
                </div>
              )}
            </div>
            <Badge
              primaryColor={opp?.primaryColor ?? "#888"}
              secondaryColor={opp?.secondaryColor ?? "#888"}
            />
            <div className="flex-1 min-w-0">
              <div className="font-semibold truncate">
                {opp?.name ?? oppId}
              </div>
              <div className="text-[10px] text-white/50">
                {myWasHome ? "Casa" : "Fora"} · R{m.round}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function NewsCard({
  match,
  myClubId,
  playerNames,
  saveId,
}: {
  match: Match | null;
  myClubId: string;
  playerNames: Map<string, string>;
  saveId: string;
}) {
  if (!match || match.homeScore == null || match.awayScore == null) {
    return (
      <div className="rounded-xl bg-gradient-to-br from-[#3d1d4a]/80 to-[#0a1f3a] border border-white/5 aspect-video flex items-center justify-center">
        <p className="text-sm text-white/40">Aguardando primeiro jogo</p>
      </div>
    );
  }

  const home = findClub(match.leagueId, match.homeClubId);
  const away = findClub(match.leagueId, match.awayClubId);
  const myWasHome = match.homeClubId === myClubId;
  const myScore = myWasHome ? match.homeScore : match.awayScore;
  const oppScore = myWasHome ? match.awayScore : match.homeScore;
  const myName = (myWasHome ? home : away)?.name ?? "";
  const oppName = (myWasHome ? away : home)?.name ?? "";
  const verdict =
    myScore > oppScore
      ? "vence"
      : myScore < oppScore
        ? "perde para"
        : "empata com";
  const headline = `${myName} ${verdict} ${oppName} por ${match.homeScore} × ${match.awayScore}`;

  const events = match.events ?? [];

  return (
    <Link
      to={`/carreira/${saveId}/partida/${match.id}`}
      className="rounded-xl overflow-hidden border border-white/5 relative aspect-video flex items-end group"
    >
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(135deg, ${home?.primaryColor ?? "#000"} 0%, ${away?.primaryColor ?? "#000"} 100%)`,
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
      <div className="absolute top-3 right-3 text-xs text-white/60 group-hover:text-pink-300 group-hover:translate-x-1 transition">
        Ver partida →
      </div>
      <div className="relative p-4 w-full">
        <div className="text-[10px] uppercase tracking-wider text-white/70 mb-1">
          Notícias · {fullDateFmt.format(match.date)}
        </div>
        <p className="text-sm font-semibold leading-tight">{headline}</p>
        {events.filter((e) => e.type === "goal").length > 0 && (
          <p className="text-[11px] text-white/70 mt-1.5 line-clamp-2">
            {events
              .filter((e) => e.type === "goal")
              .map((e) => `${playerNames.get(e.scorerId) ?? "?"} ${e.minute}'`)
              .join(" · ")}
          </p>
        )}
      </div>
    </Link>
  );
}

function SeasonRecap({
  year,
  myStanding,
  myPosition,
  top3,
  myClubId,
  leagueId,
  tier,
  totalClubs,
  relegationSlots,
  onAdvance,
}: {
  year: number;
  myStanding: Standing;
  myPosition: number;
  top3: Standing[];
  myClubId: string;
  leagueId: string;
  tier: number;
  totalClubs: number;
  relegationSlots: number;
  onAdvance: () => void;
}) {
  const positionLabel = `${myPosition}º`;
  const promotionZoneTop = tier > 1 ? relegationSlots : 0;
  const relegationZoneStart =
    relegationSlots > 0 ? totalClubs - relegationSlots + 1 : totalClubs + 1;
  const isChampion = myPosition === 1;
  const isPromoted = tier > 1 && myPosition <= promotionZoneTop;
  const isRelegated = myPosition >= relegationZoneStart && relegationSlots > 0;
  const placement = (() => {
    if (isChampion) return "Campeão";
    if (isPromoted) return "Acesso";
    if (isRelegated) return "Rebaixado";
    if (tier === 1) {
      if (myPosition <= 4) return "Libertadores";
      if (myPosition <= 6) return "Pré-Libertadores";
    }
    return "Meio de tabela";
  })();

  return (
    <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
      <div className="flex items-start justify-between p-4 gap-4 border-b border-white/10">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-white/60">
            Temporada {year} encerrada
          </div>
          <div className="text-2xl font-extrabold italic tracking-tight mt-1">
            {placement.toUpperCase()}
          </div>
        </div>
        <div className="text-right">
          <div className="text-4xl font-extrabold tabular-nums leading-none">
            {positionLabel}
          </div>
          <div className="text-xs text-white/60 mt-1">de {totalClubs}</div>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-px bg-white/5 text-center">
        <Stat label="Pts" value={myStanding.points} highlight />
        <Stat label="V" value={myStanding.wins} />
        <Stat label="E" value={myStanding.draws} />
        <Stat label="D" value={myStanding.losses} />
        <Stat
          label="SG"
          value={
            myStanding.goalDiff > 0
              ? `+${myStanding.goalDiff}`
              : myStanding.goalDiff
          }
        />
      </div>

      <div className="p-4 border-t border-white/10">
        <div className="text-[10px] uppercase tracking-wider text-white/60 mb-2">
          Pódio
        </div>
        <ul className="flex flex-col gap-1.5">
          {top3.map((s, i) => {
            const club =
              findClub(leagueId, s.clubId) ?? findClubAnywhere(s.clubId);
            const mine = s.clubId === myClubId;
            return (
              <li
                key={s.clubId}
                className={`flex items-center gap-2 text-sm ${
                  mine ? "text-white font-semibold" : "text-white/80"
                }`}
              >
                <span className="w-4 text-white/50 tabular-nums">{i + 1}</span>
                <Badge
                  primaryColor={club?.primaryColor ?? "#888"}
                  secondaryColor={club?.secondaryColor ?? "#888"}
                />
                <span className="flex-1 truncate">{club?.name ?? s.clubId}</span>
                <span className="tabular-nums text-white/60">{s.points}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <button
        type="button"
        onClick={onAdvance}
        className="w-full px-4 py-3 bg-pink-500 hover:bg-pink-400 transition font-bold uppercase tracking-wider text-sm flex items-center justify-center gap-2"
      >
        Iniciar Temporada {year + 1} <span>→</span>
      </button>
    </section>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number | string;
  highlight?: boolean;
}) {
  return (
    <div className="bg-[#3d1d4a]/80 py-3">
      <div className="text-[10px] uppercase tracking-wider text-white/50">
        {label}
      </div>
      <div
        className={`text-xl font-bold tabular-nums mt-0.5 ${
          highlight ? "text-pink-400" : "text-white"
        }`}
      >
        {value}
      </div>
    </div>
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
    <div className="w-5 h-5 rounded-full border border-white/20 overflow-hidden flex shrink-0">
      <div className="flex-1" style={{ backgroundColor: primaryColor }} />
      <div className="flex-1" style={{ backgroundColor: secondaryColor }} />
    </div>
  );
}
