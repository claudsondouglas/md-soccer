import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Match } from "~/lib/db";
import {
  findClubAnywhere,
  findLeague,
  getCountryPyramid,
  type League,
} from "~/lib/leagues";
import { formatKickoff } from "~/lib/format";
import { cupRoundLabel } from "~/lib/competitions";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.calendario";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Calendário · Soccer" }];
}

const ONE_DAY = 24 * 60 * 60 * 1000;

const monthFmt = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayNumFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  timeZone: "UTC",
});
const weekdayFmt = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  timeZone: "UTC",
});

type Filter = "all" | "mine" | "league" | "cup";

interface DayGroup {
  date: number;
  matches: Match[];
}

interface MonthGroup {
  monthKey: number;
  label: string;
  days: DayGroup[];
}

export default function CalendarPage() {
  const { saveId, save, team } = useOutletContext<CarreiraOutletContext>();
  const myLeague = findLeague(team.leagueId);
  const pyramid: League[] = myLeague
    ? getCountryPyramid(myLeague.country)
    : [];

  const [leagueFilter, setLeagueFilter] = useState<string>(team.leagueId);
  const [filter, setFilter] = useState<Filter>("mine");

  const matches = useLiveQuery(
    async () =>
      db.matches
        .where({ saveId })
        .filter(
          (m) =>
            m.leagueId === leagueFilter ||
            (m.competition === "cup" && m.leagueId === team.leagueId),
        )
        .toArray(),
    [saveId, leagueFilter, team.leagueId],
    [] as Match[],
  );

  const filtered = useMemo(() => {
    return matches.filter((m) => {
      if (filter === "mine") {
        return (
          m.homeClubId === team.clubId || m.awayClubId === team.clubId
        );
      }
      if (filter === "league") return m.competition !== "cup";
      if (filter === "cup") return m.competition === "cup";
      return true;
    });
  }, [matches, filter, team.clubId]);

  const months = useMemo<MonthGroup[]>(() => {
    const sorted = [...filtered].sort((a, b) => {
      if (a.date !== b.date) return a.date - b.date;
      return (a.kickoffMinutes ?? 0) - (b.kickoffMinutes ?? 0);
    });
    const byMonth = new Map<number, DayGroup[]>();
    for (const m of sorted) {
      const d = new Date(m.date);
      const monthKey = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
      const days = byMonth.get(monthKey) ?? [];
      const last = days[days.length - 1];
      if (last && last.date === m.date) {
        last.matches.push(m);
      } else {
        days.push({ date: m.date, matches: [m] });
      }
      byMonth.set(monthKey, days);
    }
    return [...byMonth.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([monthKey, days]) => ({
        monthKey,
        label: monthFmt.format(monthKey),
        days,
      }));
  }, [filtered]);

  const today = save.currentDate;

  return (
    <>
      <Link
        to={`/carreira/${saveId}/temporada`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Temporada
      </Link>

      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Calendário
        </h1>
        <p className="text-sm text-white/60 mt-1">
          {filtered.length} jogos · temporada {new Date(today).getUTCFullYear()}
        </p>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {pyramid.length > 1 && (
          <div className="flex gap-2 flex-wrap">
            {pyramid.map((l) => {
              const active = l.id === leagueFilter;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLeagueFilter(l.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition border ${
                    active
                      ? "bg-pink-500 border-pink-500 text-white"
                      : "bg-[#3d1d4a]/80 border-white/10 text-white/70 hover:bg-[#4a2658] hover:text-white"
                  }`}
                >
                  {l.name}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex gap-1 flex-wrap">
          <FilterButton
            label="Meus jogos"
            active={filter === "mine"}
            onClick={() => setFilter("mine")}
          />
          <FilterButton
            label="Liga"
            active={filter === "league"}
            onClick={() => setFilter("league")}
          />
          <FilterButton
            label="Copa"
            active={filter === "cup"}
            onClick={() => setFilter("cup")}
          />
          <FilterButton
            label="Tudo"
            active={filter === "all"}
            onClick={() => setFilter("all")}
          />
        </div>
      </div>

      {months.length === 0 ? (
        <p className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 px-4 py-10 text-center text-sm text-white/40">
          Nenhum jogo encontrado para o filtro atual.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {months.map((month) => (
            <section key={month.monthKey} className="flex flex-col gap-2">
              <h2 className="text-[10px] font-bold uppercase tracking-[0.2em] text-pink-400">
                {month.label}
              </h2>
              <div className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden divide-y divide-white/5">
                {month.days.map((day) => (
                  <DayRow
                    key={day.date}
                    day={day}
                    today={today}
                    myClubId={team.clubId}
                    saveId={saveId}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function FilterButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition ${
        active
          ? "bg-pink-500 text-white"
          : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
      }`}
    >
      {label}
    </button>
  );
}

function DayRow({
  day,
  today,
  myClubId,
  saveId,
}: {
  day: DayGroup;
  today: number;
  myClubId: string;
  saveId: string;
}) {
  const isToday = day.date === today;
  const isPast = day.date < today;
  return (
    <div
      className={`flex gap-4 px-4 py-3 ${
        isToday ? "bg-pink-500/10" : ""
      }`}
    >
      <div className="w-12 shrink-0 text-center">
        <div
          className={`text-[10px] uppercase tracking-wider ${
            isToday ? "text-pink-300" : "text-white/50"
          }`}
        >
          {weekdayFmt.format(day.date).replace(".", "")}
        </div>
        <div
          className={`text-xl font-extrabold tabular-nums leading-none mt-0.5 ${
            isToday
              ? "text-pink-300"
              : isPast
                ? "text-white/50"
                : "text-white"
          }`}
        >
          {dayNumFmt.format(day.date)}
        </div>
      </div>
      <ul className="flex-1 flex flex-col gap-2 min-w-0">
        {day.matches.map((m) => (
          <MatchRow
            key={m.id}
            match={m}
            myClubId={myClubId}
            saveId={saveId}
            isPast={isPast}
          />
        ))}
      </ul>
    </div>
  );
}

function MatchRow({
  match,
  myClubId,
  saveId,
  isPast,
}: {
  match: Match;
  myClubId: string;
  saveId: string;
  isPast: boolean;
}) {
  const home = findClubAnywhere(match.homeClubId);
  const away = findClubAnywhere(match.awayClubId);
  const isMine =
    match.homeClubId === myClubId || match.awayClubId === myClubId;
  const isCup = match.competition === "cup";
  const compLabel = isCup
    ? `${cupRoundLabel(match.cupRound ?? match.round)}${match.cupLeg ? ` · Jogo ${match.cupLeg}` : ""}`
    : `Rodada ${match.round}`;

  const content = (
    <div
      className={`flex items-center gap-2 px-3 py-2 rounded-lg ${
        isMine
          ? "bg-pink-500/15 border border-pink-500/30"
          : "bg-white/5"
      }`}
    >
      <div className="w-12 text-[10px] tabular-nums shrink-0 text-white/60">
        {match.kickoffMinutes != null
          ? formatKickoff(match.kickoffMinutes)
          : "—"}
      </div>
      <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end text-right">
        <span
          className={`text-sm truncate ${
            isMine && match.homeClubId === myClubId ? "font-bold" : ""
          } ${isPast && match.homeScore != null && match.homeScore < (match.awayScore ?? 0) ? "text-white/50" : ""}`}
        >
          {home?.name ?? match.homeClubId}
        </span>
        <Badge
          primaryColor={home?.primaryColor ?? "#888"}
          secondaryColor={home?.secondaryColor ?? "#888"}
        />
      </div>
      <div className="w-16 text-center text-sm font-bold tabular-nums shrink-0">
        {match.played &&
        match.homeScore != null &&
        match.awayScore != null ? (
          <span>
            {match.homeScore} <span className="text-white/40">×</span>{" "}
            {match.awayScore}
          </span>
        ) : (
          <span className="text-white/30">vs</span>
        )}
      </div>
      <div className="flex items-center gap-1.5 flex-1 min-w-0">
        <Badge
          primaryColor={away?.primaryColor ?? "#888"}
          secondaryColor={away?.secondaryColor ?? "#888"}
        />
        <span
          className={`text-sm truncate ${
            isMine && match.awayClubId === myClubId ? "font-bold" : ""
          } ${isPast && match.awayScore != null && match.awayScore < (match.homeScore ?? 0) ? "text-white/50" : ""}`}
        >
          {away?.name ?? match.awayClubId}
        </span>
      </div>
      <div
        className={`text-[10px] uppercase tracking-wider shrink-0 w-24 text-right ${
          isCup ? "text-amber-300/80" : "text-white/40"
        }`}
      >
        {compLabel}
      </div>
    </div>
  );

  if (match.played) {
    return (
      <li>
        <Link
          to={`/carreira/${saveId}/partida/${match.id}`}
          className="block transition hover:opacity-90"
        >
          {content}
        </Link>
      </li>
    );
  }
  return <li>{content}</li>;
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
