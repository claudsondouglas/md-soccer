import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  type Match,
  type MatchEvent,
  type MatchPlayerRating,
  type Player,
} from "~/lib/db";
import { findClub, findClubAnywhere } from "~/lib/leagues";
import { formatKickoff } from "~/lib/format";
import { useGame } from "~/lib/store";
import { PlayerAvatar } from "~/components/player-avatar";
import type { Route } from "./+types/carreira.$saveId.partida.$matchId";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Partida · Soccer" }];
}

const MS_PER_MINUTE = 150;

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default function MatchPage() {
  const { saveId, matchId } = useParams<{
    saveId: string;
    matchId: string;
  }>();

  const match = useLiveQuery(
    async () => (matchId ? (await db.matches.get(matchId)) ?? null : null),
    [matchId],
  );

  const players = useLiveQuery(
    async () => {
      if (!match || !match.ratings || match.ratings.length === 0) return [];
      const ids = match.ratings.map((r) => r.playerId);
      return db.players.where("id").anyOf(ids).toArray();
    },
    [match?.id, match?.ratings?.length ?? 0, match?.played],
    [] as Player[],
  );

  const totalMinutes = 90 + (match?.stoppage ?? 0);
  const events = useMemo(() => match?.events ?? [], [match?.events]);
  const simulateUserMatch = useGame((s) => s.simulateUserMatch);

  const [currentMinute, setCurrentMinute] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [simulating, setSimulating] = useState(false);
  // After simulation completes, what should we do automatically?
  const [pendingAction, setPendingAction] = useState<null | "watch" | "skip">(
    null,
  );
  const ended = currentMinute >= totalMinutes;

  useEffect(() => {
    if (!playing || ended) return;
    const id = window.setTimeout(() => {
      setCurrentMinute((m) => m + 1);
    }, MS_PER_MINUTE);
    return () => window.clearTimeout(id);
  }, [playing, currentMinute, ended]);

  useEffect(() => {
    if (ended) setPlaying(false);
  }, [ended]);

  // Once simulation finishes, the live query refreshes match.played → trigger
  // the deferred action chosen by the user (watch from start, or skip to end).
  useEffect(() => {
    if (!pendingAction || !match?.played) return;
    if (pendingAction === "watch") {
      setCurrentMinute(0);
      setPlaying(true);
    } else if (pendingAction === "skip") {
      setPlaying(false);
      setCurrentMinute(90 + (match.stoppage ?? 0));
    }
    setPendingAction(null);
  }, [pendingAction, match?.played, match?.stoppage]);

  if (!saveId || !matchId) return null;

  if (match === undefined) {
    return (
      <main className="min-h-dvh bg-[#0a1f3a] text-white flex items-center justify-center p-6">
        <p className="text-sm text-white/60">Carregando…</p>
      </main>
    );
  }

  if (match === null) {
    return (
      <main className="min-h-dvh bg-[#0a1f3a] text-white flex items-center justify-center p-6">
        <p className="text-sm text-white/60">Partida não encontrada.</p>
      </main>
    );
  }

  const playerById = new Map(players.map((p) => [p.id, p]));
  const homeClub =
    findClub(match.leagueId, match.homeClubId) ??
    findClubAnywhere(match.homeClubId);
  const awayClub =
    findClub(match.leagueId, match.awayClubId) ??
    findClubAnywhere(match.awayClubId);
  const preGame = !match.played;

  const visibleEvents = events.filter((e) => e.minute <= currentMinute);
  const homeScoreNow = visibleEvents.filter(
    (e) => e.type === "goal" && e.side === "home",
  ).length;
  const awayScoreNow = visibleEvents.filter(
    (e) => e.type === "goal" && e.side === "away",
  ).length;

  const homeRatings = (match.ratings ?? []).filter((r) => {
    const p = playerById.get(r.playerId);
    return p?.clubId === match.homeClubId;
  });
  const awayRatings = (match.ratings ?? []).filter((r) => {
    const p = playerById.get(r.playerId);
    return p?.clubId === match.awayClubId;
  });

  const minuteLabel =
    currentMinute === 0
      ? "0'"
      : currentMinute > 90
        ? `90+${currentMinute - 90}'`
        : `${currentMinute}'`;
  const showRatings = ended;

  const matchForActions = match;
  async function play() {
    if (!matchForActions) return;
    if (preGame) {
      setSimulating(true);
      setPendingAction("watch");
      try {
        await simulateUserMatch(matchForActions.id);
      } finally {
        setSimulating(false);
      }
      return;
    }
    if (ended) setCurrentMinute(0);
    setPlaying(true);
  }
  function pause() {
    setPlaying(false);
  }
  async function skip() {
    if (!matchForActions) return;
    if (preGame) {
      setSimulating(true);
      setPendingAction("skip");
      try {
        await simulateUserMatch(matchForActions.id);
      } finally {
        setSimulating(false);
      }
      return;
    }
    setPlaying(false);
    setCurrentMinute(totalMinutes);
  }

  return (
    <main className="min-h-dvh bg-[#0a1f3a] text-white">
      <div className="mx-auto max-w-4xl p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <Link
            to={`/carreira/${saveId}`}
            className="text-sm text-white/60 hover:text-white transition"
          >
            ← Central
          </Link>
          <div className="text-xs uppercase tracking-wider text-white/60 text-right">
            <div>
              Rodada {match.round} · {dateFmt.format(match.date)}
              {match.kickoffMinutes != null && (
                <> · {formatKickoff(match.kickoffMinutes)}</>
              )}
            </div>
            {match.attendance != null && match.capacity != null && (
              <div className="text-[10px] mt-0.5 text-pink-300/80">
                {formatAttendance(match.attendance)} /{" "}
                {formatAttendance(match.capacity)} ·{" "}
                {Math.round((match.attendance / match.capacity) * 100)}%
              </div>
            )}
          </div>
        </div>

        <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
          <div className="p-6 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <SideHeader
              name={homeClub?.name ?? match.homeClubId}
              primaryColor={homeClub?.primaryColor ?? "#888"}
              secondaryColor={homeClub?.secondaryColor ?? "#444"}
              align="right"
            />
            <div className="text-center">
              {preGame ? (
                <div className="text-4xl font-extrabold leading-none text-white/40">
                  vs
                </div>
              ) : (
                <div className="text-6xl font-extrabold tabular-nums leading-none">
                  {homeScoreNow}
                  <span className="mx-3 text-white/40">×</span>
                  {awayScoreNow}
                </div>
              )}
              <div className="mt-3 inline-block px-3 py-1 rounded-md bg-pink-500/20 text-pink-300 text-xs font-bold uppercase tracking-wider tabular-nums">
                {preGame
                  ? simulating
                    ? "Simulando…"
                    : "Aguardando"
                  : ended
                    ? "Fim de jogo"
                    : minuteLabel}
              </div>
            </div>
            <SideHeader
              name={awayClub?.name ?? match.awayClubId}
              primaryColor={awayClub?.primaryColor ?? "#888"}
              secondaryColor={awayClub?.secondaryColor ?? "#444"}
              align="left"
            />
          </div>

          <div className="px-6 pb-4">
            <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-pink-500 transition-all"
                style={{
                  width: `${Math.min(100, (currentMinute / totalMinutes) * 100)}%`,
                  transitionDuration: `${MS_PER_MINUTE}ms`,
                }}
              />
            </div>
          </div>

          <div className="px-6 pb-5 flex items-center justify-center gap-2">
            {!playing && !ended && (
              <button
                type="button"
                onClick={() => void play()}
                disabled={simulating}
                className="px-4 py-2 rounded-lg bg-pink-500 hover:bg-pink-400 disabled:opacity-50 disabled:cursor-progress transition text-sm font-bold uppercase tracking-wider"
              >
                ▶ Assistir
              </button>
            )}
            {playing && (
              <button
                type="button"
                onClick={pause}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 transition text-sm font-bold uppercase tracking-wider"
              >
                ⏸ Pausar
              </button>
            )}
            {!ended && (
              <button
                type="button"
                onClick={() => void skip()}
                disabled={simulating}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 disabled:cursor-progress transition text-sm font-bold uppercase tracking-wider"
              >
                ⏭ Pular
              </button>
            )}
            {ended && (
              <Link
                to={`/carreira/${saveId}`}
                state={{ autoAdvance: true }}
                className="px-4 py-2 rounded-lg bg-pink-500 hover:bg-pink-400 transition text-sm font-bold uppercase tracking-wider"
              >
                ← Voltar para Central
              </Link>
            )}
          </div>
        </section>

        <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
          <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic">
            Lances
          </h2>
          {visibleEvents.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-white/40">
              Sem gols até agora.
            </p>
          ) : (
            <ul className="px-4 pb-4 flex flex-col divide-y divide-white/5">
              {[...visibleEvents].reverse().map((e, i) => (
                <EventRow
                  key={`${e.minute}-${i}-${e.scorerId}`}
                  event={e}
                  playerById={playerById}
                  myWasHome={e.side === "home"}
                  homeName={homeClub?.name ?? match.homeClubId}
                  awayName={awayClub?.name ?? match.awayClubId}
                />
              ))}
            </ul>
          )}
        </section>

        {showRatings && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <RatingsTable
              title={homeClub?.name ?? match.homeClubId}
              ratings={homeRatings}
              playerById={playerById}
            />
            <RatingsTable
              title={awayClub?.name ?? match.awayClubId}
              ratings={awayRatings}
              playerById={playerById}
            />
          </div>
        )}
      </div>
    </main>
  );
}

function SideHeader({
  name,
  primaryColor,
  secondaryColor,
  align,
}: {
  name: string;
  primaryColor: string;
  secondaryColor: string;
  align: "left" | "right";
}) {
  return (
    <div
      className={`flex items-center gap-3 ${
        align === "right" ? "justify-end" : "justify-start"
      }`}
    >
      {align === "left" && (
        <Badge primaryColor={primaryColor} secondaryColor={secondaryColor} />
      )}
      <div
        className={`text-lg font-bold ${align === "right" ? "text-right" : ""}`}
      >
        {name}
      </div>
      {align === "right" && (
        <Badge primaryColor={primaryColor} secondaryColor={secondaryColor} />
      )}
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
    <div className="w-12 h-12 rounded-full border border-white/20 overflow-hidden flex shrink-0">
      <div className="flex-1" style={{ backgroundColor: primaryColor }} />
      <div className="flex-1" style={{ backgroundColor: secondaryColor }} />
    </div>
  );
}

function EventRow({
  event,
  playerById,
  myWasHome,
  homeName,
  awayName,
}: {
  event: MatchEvent;
  playerById: Map<string, Player>;
  myWasHome: boolean;
  homeName: string;
  awayName: string;
}) {
  const scorer = playerById.get(event.scorerId);
  const assister = event.assistId
    ? playerById.get(event.assistId)
    : undefined;
  const minuteLabel =
    event.minute > 90 ? `90+${event.minute - 90}'` : `${event.minute}'`;
  const meta = EVENT_META[event.type];
  const isGoal = event.type === "goal";
  const isSubstitution = event.type === "substitution";
  return (
    <li
      className={`py-2.5 flex items-center gap-3 ${
        myWasHome ? "" : "flex-row-reverse text-right"
      }`}
    >
      <span className="text-xs tabular-nums text-white/50 w-12 shrink-0">
        {minuteLabel}
      </span>
      <span className={`text-base ${meta.color}`} title={meta.label}>
        {meta.icon}
      </span>
      <div className="flex-1 min-w-0">
        {isSubstitution ? (
          <>
            <div className="text-sm font-medium truncate text-emerald-300">
              ↑ {assister?.name ?? "?"}
            </div>
            <div className="text-xs text-white/50 truncate">
              ↓ {scorer?.name ?? "?"}
            </div>
          </>
        ) : (
          <>
            <div
              className={`text-sm truncate ${isGoal ? "font-semibold" : "font-medium text-white/85"}`}
            >
              {scorer?.name ?? "?"}{" "}
              {!isGoal && (
                <span className="text-[10px] uppercase tracking-wider text-white/50 ml-1">
                  · {meta.label}
                </span>
              )}
            </div>
            {isGoal && assister && (
              <div className="text-xs text-white/50 truncate">
                assist · {assister.name}
              </div>
            )}
          </>
        )}
      </div>
      <span className="text-[10px] uppercase tracking-wider text-white/40">
        {myWasHome ? homeName : awayName}
      </span>
    </li>
  );
}

const EVENT_META: Record<
  MatchEvent["type"],
  { icon: string; label: string; color: string }
> = {
  goal: { icon: "⚽", label: "Gol", color: "text-pink-400" },
  big_chance: {
    icon: "❗",
    label: "Grande chance perdida",
    color: "text-amber-300",
  },
  save: { icon: "🧤", label: "Defesa", color: "text-sky-300" },
  post: { icon: "🚧", label: "Na trave", color: "text-orange-300" },
  offside: { icon: "🚩", label: "Impedimento", color: "text-yellow-300" },
  shot_off: { icon: "🎯", label: "Finalização", color: "text-white/50" },
  yellow_card: {
    icon: "🟨",
    label: "Cartão amarelo",
    color: "text-yellow-300",
  },
  red_card: { icon: "🟥", label: "Expulso", color: "text-rose-400" },
  substitution: {
    icon: "🔄",
    label: "Substituição",
    color: "text-emerald-300",
  },
};

function RatingsTable({
  title,
  ratings,
  playerById,
}: {
  title: string;
  ratings: MatchPlayerRating[];
  playerById: Map<string, Player>;
}) {
  const positionOrder: Record<string, number> = {
    FW: 0,
    MF: 1,
    DF: 2,
    GK: 3,
  };
  const sorted = [...ratings].sort((a, b) => {
    const pa = positionOrder[playerById.get(a.playerId)?.position ?? ""] ?? 99;
    const pb = positionOrder[playerById.get(b.playerId)?.position ?? ""] ?? 99;
    if (pa !== pb) return pa - pb;
    return b.rating - a.rating;
  });
  return (
    <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
      <h2 className="px-4 pt-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/80 italic">
        {title}
      </h2>
      <table className="w-full text-sm">
        <thead className="text-[10px] uppercase tracking-wider text-white/50">
          <tr>
            <th className="text-left px-4 py-2 font-bold">Jogador</th>
            <th className="text-right px-2 py-2 font-bold w-10">OVR</th>
            <th className="text-center px-2 py-2 font-bold w-8">G</th>
            <th className="text-center px-2 py-2 font-bold w-8">A</th>
            <th className="text-right px-4 py-2 font-bold w-12">Nota</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const player = playerById.get(r.playerId);
            return (
              <tr
                key={r.playerId}
                className="border-t border-white/5 hover:bg-white/5 transition"
              >
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    {player && (
                      <PlayerAvatar seed={player.id} size={24} />
                    )}
                    <span className="text-[10px] uppercase tracking-wider text-white/40">
                      {player?.position ?? "?"}
                    </span>
                    <span>{player?.name ?? "?"}</span>
                  </div>
                </td>
                <td className="text-right px-2 py-2 font-bold tabular-nums text-white/80">
                  {player?.overall ?? "—"}
                </td>
                <td className="text-center px-2 py-2 tabular-nums text-white/70">
                  {r.goals || ""}
                </td>
                <td className="text-center px-2 py-2 tabular-nums text-white/70">
                  {r.assists || ""}
                </td>
                <td
                  className={`text-right px-4 py-2 font-bold tabular-nums ${ratingColor(r.rating)}`}
                >
                  {r.rating.toFixed(1)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function formatAttendance(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return `${k.toFixed(k >= 10 ? 0 : 1).replace(".", ",")}k`;
  }
  return n.toString();
}

function ratingColor(rating: number): string {
  if (rating >= 8) return "text-emerald-400";
  if (rating >= 7) return "text-emerald-300";
  if (rating >= 6) return "text-white";
  if (rating >= 5) return "text-amber-300";
  return "text-rose-400";
}
