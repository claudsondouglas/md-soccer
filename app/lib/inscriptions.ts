import {
  CUP_FINAL_ROUND,
  cupNameForCountry,
  cupRoundLabel,
} from "./competitions";
import type { CompetitionEnrollment, Match, Team } from "./db";
import { LIBERTADORES_LEAGUE_ID, type League } from "./leagues";

export type InscriptionId = "league" | "cup" | "libertadores";

export type InscriptionStatus =
  | "active"
  | "champion"
  | "runner_up"
  | "eliminated"
  | "finished";

export interface Inscription {
  id: InscriptionId;
  name: string;
  status: InscriptionStatus;
  played: number;
  total: number;
  link: string;
  /** Próxima fase do mata-mata, se ainda houver. */
  currentRoundLabel?: string;
  /** Adversário do próximo confronto. */
  nextOpponentClubId?: string;
  /** Última fase em que o usuário esteve. */
  lastRoundLabel?: string;
}

const LIBERTADORES_FINAL_ROUND = 5;

/**
 * Fallback para saves antigos: deriva as inscrições do usuário a partir
 * dos matches já persistidos quando não há linhas em `enrollments` para o
 * ano corrente. Resultado é volátil — não é gravado no banco.
 */
export function deriveEnrollmentsFromMatches(input: {
  saveId: string;
  team: Team;
  league: League;
  year: number;
  matches: Match[];
}): CompetitionEnrollment[] {
  const out: CompetitionEnrollment[] = [];
  const myMatches = input.matches.filter(
    (m) =>
      m.homeClubId === input.team.clubId ||
      m.awayClubId === input.team.clubId,
  );
  const hasLeague = myMatches.some(
    (m) => m.competition !== "cup" && m.leagueId === input.league.id,
  );
  const hasCup = myMatches.some(
    (m) => m.competition === "cup" && m.leagueId === input.league.id,
  );
  const hasLib = myMatches.some(
    (m) => m.leagueId === LIBERTADORES_LEAGUE_ID,
  );
  const now = Date.now();
  const base = {
    saveId: input.saveId,
    clubId: input.team.clubId,
    year: input.year,
    createdAt: now,
  } as const;
  if (hasLeague) {
    out.push({
      ...base,
      id: crypto.randomUUID(),
      competitionId: "league",
      leagueId: input.league.id,
      name: input.league.name,
    });
  }
  if (hasCup) {
    out.push({
      ...base,
      id: crypto.randomUUID(),
      competitionId: "cup",
      leagueId: input.league.id,
      name: cupNameForCountry(input.league.country),
    });
  }
  if (hasLib) {
    out.push({
      ...base,
      id: crypto.randomUUID(),
      competitionId: "libertadores",
      leagueId: LIBERTADORES_LEAGUE_ID,
      name: "Libertadores",
    });
  }
  return out;
}

/**
 * Constrói as inscrições do clube para a temporada com base no que ele é
 * elegível a disputar. Usa o `team`/`league` do clube e a lista de
 * participantes da Libertadores do ano.
 */
export function buildUserEnrollments(input: {
  saveId: string;
  team: Team;
  league: League;
  year: number;
  libertadoresClubIds: string[];
}): CompetitionEnrollment[] {
  const now = Date.now();
  const out: CompetitionEnrollment[] = [
    {
      id: crypto.randomUUID(),
      saveId: input.saveId,
      clubId: input.team.clubId,
      competitionId: "league",
      leagueId: input.league.id,
      year: input.year,
      name: input.league.name,
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      saveId: input.saveId,
      clubId: input.team.clubId,
      competitionId: "cup",
      leagueId: input.league.id,
      year: input.year,
      name: cupNameForCountry(input.league.country),
      createdAt: now,
    },
  ];
  if (input.libertadoresClubIds.includes(input.team.clubId)) {
    out.push({
      id: crypto.randomUUID(),
      saveId: input.saveId,
      clubId: input.team.clubId,
      competitionId: "libertadores",
      leagueId: LIBERTADORES_LEAGUE_ID,
      year: input.year,
      name: "Libertadores",
      createdAt: now,
    });
  }
  return out;
}

interface KnockoutInput {
  id: InscriptionId;
  name: string;
  matches: Match[];
  myClubId: string;
  link: string;
  finalRound: number;
  roundLabel: (round: number) => string;
}

function aggregateOutcome(
  matches: Match[],
  myClubId: string,
): { won: boolean; loss: boolean } {
  const byOpponent = new Map<string, { my: number; theirs: number }>();
  for (const m of matches) {
    if (m.homeScore == null || m.awayScore == null) continue;
    const opponentId =
      m.homeClubId === myClubId ? m.awayClubId : m.homeClubId;
    const my = m.homeClubId === myClubId ? m.homeScore : m.awayScore;
    const theirs = m.homeClubId === myClubId ? m.awayScore : m.homeScore;
    const cur = byOpponent.get(opponentId) ?? { my: 0, theirs: 0 };
    cur.my += my;
    cur.theirs += theirs;
    byOpponent.set(opponentId, cur);
  }
  let won = false;
  let loss = false;
  for (const v of byOpponent.values()) {
    if (v.my > v.theirs) won = true;
    else if (v.my < v.theirs) loss = true;
  }
  return { won, loss };
}

function knockoutInscription(input: KnockoutInput): Inscription | null {
  const myMatches = input.matches.filter(
    (m) =>
      m.homeClubId === input.myClubId || m.awayClubId === input.myClubId,
  );
  if (myMatches.length === 0) return null;

  const total = myMatches.length;
  const played = myMatches.filter((m) => m.played).length;
  const lastRoundUserPlayed = Math.max(
    ...myMatches.map((m) => m.cupRound ?? m.round),
  );
  const lastRoundLabel = input.roundLabel(lastRoundUserPlayed);

  const upcoming = myMatches
    .filter((m) => !m.played)
    .sort((a, b) => a.date - b.date);
  if (upcoming.length > 0) {
    const next = upcoming[0];
    const opponent =
      next.homeClubId === input.myClubId ? next.awayClubId : next.homeClubId;
    return {
      id: input.id,
      name: input.name,
      status: "active",
      played,
      total,
      link: input.link,
      currentRoundLabel: input.roundLabel(next.cupRound ?? next.round),
      nextOpponentClubId: opponent,
      lastRoundLabel,
    };
  }

  const lastRoundMatches = myMatches.filter(
    (m) => (m.cupRound ?? m.round) === lastRoundUserPlayed,
  );
  const { won, loss } = aggregateOutcome(lastRoundMatches, input.myClubId);

  if (lastRoundUserPlayed === input.finalRound) {
    if (won) {
      return {
        id: input.id,
        name: input.name,
        status: "champion",
        played,
        total,
        link: input.link,
        lastRoundLabel,
      };
    }
    if (loss) {
      return {
        id: input.id,
        name: input.name,
        status: "runner_up",
        played,
        total,
        link: input.link,
        lastRoundLabel,
      };
    }
    return {
      id: input.id,
      name: input.name,
      status: "finished",
      played,
      total,
      link: input.link,
      lastRoundLabel,
    };
  }

  return {
    id: input.id,
    name: input.name,
    status: "eliminated",
    played,
    total,
    link: input.link,
    lastRoundLabel,
  };
}

export interface ComputeInscriptionsInput {
  matches: Match[];
  team: Team;
  saveId: string;
  enrollments: CompetitionEnrollment[];
}

export function computeInscriptions(
  input: ComputeInscriptionsInput,
): Inscription[] {
  const out: Inscription[] = [];
  const { matches, team, saveId, enrollments } = input;

  for (const e of enrollments) {
    if (e.clubId !== team.clubId) continue;
    if (e.competitionId === "league") {
      const leagueMatches = matches.filter(
        (m) =>
          m.competition !== "cup" &&
          m.leagueId === e.leagueId &&
          (m.homeClubId === team.clubId || m.awayClubId === team.clubId),
      );
      const total = leagueMatches.length;
      const played = leagueMatches.filter((m) => m.played).length;
      out.push({
        id: "league",
        name: e.name,
        status: total === 0 || played < total ? "active" : "finished",
        played,
        total,
        link: `/carreira/${saveId}/tabela`,
      });
      continue;
    }

    if (e.competitionId === "cup") {
      const cupMatches = matches.filter(
        (m) => m.competition === "cup" && m.leagueId === e.leagueId,
      );
      out.push(
        emptyOrKnockout({
          id: "cup",
          name: e.name,
          matches: cupMatches,
          myClubId: team.clubId,
          link: `/carreira/${saveId}/copa`,
          finalRound: CUP_FINAL_ROUND,
          roundLabel: cupRoundLabel,
        }),
      );
      continue;
    }

    if (e.competitionId === "libertadores") {
      const libMatches = matches.filter(
        (m) => m.leagueId === LIBERTADORES_LEAGUE_ID,
      );
      out.push(
        emptyOrKnockout({
          id: "libertadores",
          name: e.name,
          matches: libMatches,
          myClubId: team.clubId,
          link: `/carreira/${saveId}/libertadores`,
          finalRound: LIBERTADORES_FINAL_ROUND,
          roundLabel: libertadoresRoundLabel,
        }),
      );
    }
  }

  return out;
}

function emptyOrKnockout(input: KnockoutInput): Inscription {
  const insc = knockoutInscription(input);
  if (insc) return insc;
  return {
    id: input.id,
    name: input.name,
    status: "active",
    played: 0,
    total: 0,
    link: input.link,
    currentRoundLabel: "Aguardando sorteio",
  };
}

const LIB_LABELS: Record<number, string> = {
  1: "Pré-eliminatória",
  2: "Oitavas",
  3: "Quartas",
  4: "Semifinais",
  5: "Final",
};

function libertadoresRoundLabel(round: number): string {
  return LIB_LABELS[round] ?? `Rodada ${round}`;
}

export function inscriptionStatusLabel(
  status: InscriptionStatus,
): string {
  switch (status) {
    case "active":
      return "Em disputa";
    case "champion":
      return "Campeão";
    case "runner_up":
      return "Vice-campeão";
    case "eliminated":
      return "Eliminado";
    case "finished":
      return "Encerrado";
  }
}
