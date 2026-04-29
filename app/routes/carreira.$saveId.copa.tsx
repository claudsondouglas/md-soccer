import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  CUP_ROUNDS,
  CUP_FINAL_ROUND,
  cupNameForCountry,
} from "~/lib/competitions";
import { db, type Match } from "~/lib/db";
import { findClub, findClubAnywhere, findLeague } from "~/lib/leagues";
import { formatKickoff } from "~/lib/format";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.copa";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Copa · Soccer" }];
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});

interface PairLeg {
  leg: number;
  date: number;
  kickoffMinutes?: number;
  homeId: string;
  awayId: string;
  homeScore: number | null;
  awayScore: number | null;
  played: boolean;
}

interface PairView {
  clubA: string;
  clubB: string;
  legs: PairLeg[];
  totalA: number;
  totalB: number;
  allPlayed: boolean;
  winnerId: string | null;
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join("|");
}

function buildPairs(matches: Match[]): PairView[] {
  const groups = new Map<string, Match[]>();
  for (const m of matches) {
    const key = pairKey(m.homeClubId, m.awayClubId);
    const arr = groups.get(key) ?? [];
    arr.push(m);
    groups.set(key, arr);
  }
  const out: PairView[] = [];
  for (const ms of groups.values()) {
    if (ms.length === 0) continue;
    const sorted = [...ms].sort(
      (a, b) => (a.cupLeg ?? 1) - (b.cupLeg ?? 1),
    );
    const first = sorted[0];
    const clubA = first.homeClubId;
    const clubB = first.awayClubId;
    let totalA = 0;
    let totalB = 0;
    let allPlayed = true;
    const legs: PairLeg[] = sorted.map((m) => {
      if (!m.played || m.homeScore == null || m.awayScore == null) {
        allPlayed = false;
        return {
          leg: m.cupLeg ?? 1,
          date: m.date,
          kickoffMinutes: m.kickoffMinutes,
          homeId: m.homeClubId,
          awayId: m.awayClubId,
          homeScore: null,
          awayScore: null,
          played: false,
        };
      }
      if (m.homeClubId === clubA) {
        totalA += m.homeScore;
        totalB += m.awayScore;
      } else {
        totalA += m.awayScore;
        totalB += m.homeScore;
      }
      return {
        leg: m.cupLeg ?? 1,
        date: m.date,
        kickoffMinutes: m.kickoffMinutes,
        homeId: m.homeClubId,
        awayId: m.awayClubId,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        played: true,
      };
    });
    let winnerId: string | null = null;
    if (allPlayed) {
      if (totalA > totalB) winnerId = clubA;
      else if (totalB > totalA) winnerId = clubB;
    }
    out.push({ clubA, clubB, legs, totalA, totalB, allPlayed, winnerId });
  }
  return out;
}

export default function CupPage() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();

  const cupMatches = useLiveQuery(
    async () =>
      db.matches
        .where({ saveId })
        .filter(
          (m) =>
            m.competition === "cup" && m.leagueId === team.leagueId,
        )
        .toArray(),
    [saveId, team.leagueId],
    [] as Match[],
  );

  const userLeague = findLeague(team.leagueId);
  const cupName = userLeague
    ? cupNameForCountry(userLeague.country)
    : "Copa";

  const availableRounds = useMemo(() => {
    const set = new Set<number>();
    for (const m of cupMatches) set.add(m.cupRound ?? m.round);
    return [...set].sort((a, b) => a - b);
  }, [cupMatches]);

  const latestRound = availableRounds[availableRounds.length - 1] ?? 1;
  const [round, setRound] = useState<number | null>(null);
  const currentRound = round ?? latestRound;

  const roundDef = CUP_ROUNDS.find(
    (r: { round: number; label: string }) => r.round === currentRound,
  );
  const matchesInRound = cupMatches.filter(
    (m) => (m.cupRound ?? m.round) === currentRound,
  );
  const pairs = useMemo(() => buildPairs(matchesInRound), [matchesInRound]);

  const idx = availableRounds.indexOf(currentRound);
  const canPrev = idx > 0;
  const canNext = idx >= 0 && idx < availableRounds.length - 1;

  function prev() {
    if (canPrev) setRound(availableRounds[idx - 1]);
  }
  function next() {
    if (canNext) setRound(availableRounds[idx + 1]);
  }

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
          {cupName}
        </h1>
        <p className="text-sm text-white/60 mt-1">
          Mata-mata · {availableRounds.length} de {CUP_ROUNDS.length} rodadas
          sorteadas
        </p>
      </header>

      <div className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <button
            type="button"
            onClick={prev}
            disabled={!canPrev}
            className="w-8 h-8 rounded-md bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition flex items-center justify-center text-sm font-bold"
            aria-label="Rodada anterior"
          >
            ‹
          </button>
          <div className="text-center">
            <div className="text-[10px] uppercase tracking-[0.2em] text-pink-400 font-bold">
              {currentRound === CUP_FINAL_ROUND ? "Decisão" : "Ida & Volta"}
            </div>
            <div className="text-lg font-extrabold italic tracking-tight uppercase">
              {roundDef?.label ?? `Rodada ${currentRound}`}
            </div>
          </div>
          <button
            type="button"
            onClick={next}
            disabled={!canNext}
            className="w-8 h-8 rounded-md bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition flex items-center justify-center text-sm font-bold"
            aria-label="Próxima rodada"
          >
            ›
          </button>
        </div>

        {pairs.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-white/40">
            Nenhum jogo nesta rodada.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {pairs.map((p) => {
              const clubA =
                findClub(team.leagueId, p.clubA) ?? findClubAnywhere(p.clubA);
              const clubB =
                findClub(team.leagueId, p.clubB) ?? findClubAnywhere(p.clubB);
              const involvesMe =
                p.clubA === team.clubId || p.clubB === team.clubId;
              return (
                <li
                  key={`${p.clubA}-${p.clubB}`}
                  className={`px-4 py-3 ${involvesMe ? "bg-pink-500/10" : ""}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 flex items-center gap-2 justify-end min-w-0">
                      <span
                        className={`truncate text-sm ${
                          p.winnerId === p.clubA
                            ? "font-bold text-white"
                            : p.winnerId === p.clubB
                              ? "text-white/40"
                              : ""
                        } ${p.clubA === team.clubId ? "font-bold" : ""}`}
                      >
                        {clubA?.name ?? p.clubA}
                      </span>
                      <Badge
                        primaryColor={clubA?.primaryColor ?? "#888"}
                        secondaryColor={clubA?.secondaryColor ?? "#888"}
                      />
                    </div>
                    <div className="text-base font-extrabold tabular-nums min-w-[3.5rem] text-center">
                      {p.allPlayed ? (
                        <span>
                          {p.totalA}{" "}
                          <span className="text-white/40">×</span>{" "}
                          {p.totalB}
                        </span>
                      ) : (
                        <span className="text-white/40 text-xs font-medium">
                          {dateFmt.format(p.legs[0].date)}
                          {p.legs[0].kickoffMinutes != null && (
                            <span className="block text-[10px] text-pink-300/80">
                              {formatKickoff(p.legs[0].kickoffMinutes)}
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 flex items-center gap-2 min-w-0">
                      <Badge
                        primaryColor={clubB?.primaryColor ?? "#888"}
                        secondaryColor={clubB?.secondaryColor ?? "#888"}
                      />
                      <span
                        className={`truncate text-sm ${
                          p.winnerId === p.clubB
                            ? "font-bold text-white"
                            : p.winnerId === p.clubA
                              ? "text-white/40"
                              : ""
                        } ${p.clubB === team.clubId ? "font-bold" : ""}`}
                      >
                        {clubB?.name ?? p.clubB}
                      </span>
                    </div>
                  </div>
                  {p.legs.length > 1 && (
                    <div className="mt-1.5 flex items-center justify-center gap-3 text-[10px] uppercase tracking-wider text-white/50 tabular-nums">
                      {p.legs.map((leg) => {
                        const aScore =
                          leg.homeId === p.clubA
                            ? leg.homeScore
                            : leg.awayScore;
                        const bScore =
                          leg.homeId === p.clubB
                            ? leg.homeScore
                            : leg.awayScore;
                        return (
                          <span key={leg.leg}>
                            Jogo {leg.leg}:{" "}
                            {leg.played
                              ? `${aScore} × ${bScore}`
                              : `${dateFmt.format(leg.date)}${
                                  leg.kickoffMinutes != null
                                    ? ` ${formatKickoff(leg.kickoffMinutes)}`
                                    : ""
                                }`}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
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
    <div className="w-5 h-5 rounded-full border border-white/20 overflow-hidden flex shrink-0">
      <div className="flex-1" style={{ backgroundColor: primaryColor }} />
      <div className="flex-1" style={{ backgroundColor: secondaryColor }} />
    </div>
  );
}
