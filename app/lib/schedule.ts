import type { Match } from "./db";
import type { KickoffSlot, League } from "./leagues";

const ONE_DAY = 24 * 60 * 60 * 1000;

interface Pairing {
  home: string;
  away: string;
}

export interface CalendarInput {
  saveId: string;
  league: League;
  clubIds: string[];
  year: number;
}

export function generateCalendar(input: CalendarInput): Match[] {
  return generateNationalChampionship(input);
}

/**
 * First Saturday on or after seasonStart for the given year.
 * Saturday = 6 in JS getUTCDay (0=Sun … 6=Sat).
 */
export function firstSaturdayOfYear(year: number): number {
  const seasonStart = Date.UTC(year, 1, 1);
  const dow = new Date(seasonStart).getUTCDay();
  const daysUntilSat = (6 - dow + 7) % 7;
  return seasonStart + daysUntilSat * ONE_DAY;
}

function generateNationalChampionship(input: CalendarInput): Match[] {
  const { saveId, league, clubIds, year } = input;
  const anchorSat = firstSaturdayOfYear(year);
  const slots = league.scheduleSlots;
  const rounds = buildRoundRobin(clubIds);
  const matches: Match[] = [];

  rounds.forEach((round, roundIndex) => {
    const weekendStart = anchorSat + roundIndex * 7 * ONE_DAY;
    // The round-robin circle method keeps the team at clubIds[0] in the same
    // pair index every round, which would lock that club into the same slot
    // all season. Shuffle so each team rotates through different kickoff slots.
    const shuffled = shuffle(round);
    shuffled.forEach((pairing, gameIndex) => {
      const slot = pickSlot(slots, gameIndex, shuffled.length);
      const matchDate = weekendStart + slot.dayOffset * ONE_DAY;
      matches.push({
        id: crypto.randomUUID(),
        saveId,
        leagueId: league.id,
        round: roundIndex + 1,
        date: matchDate,
        kickoffMinutes: slot.hour * 60 + slot.minute,
        homeClubId: pairing.home,
        awayClubId: pairing.away,
        homeScore: null,
        awayScore: null,
        played: false,
      });
    });
  });

  return matches;
}

function shuffle<T>(arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Picks a slot for the gameIndex-th match of a round. When games > slots we
 * cycle. When games < slots we spread proportionally so both days of the
 * weekend are used.
 */
function pickSlot(
  slots: KickoffSlot[],
  gameIndex: number,
  totalGames: number,
): KickoffSlot {
  if (slots.length === 0) {
    return { dayOffset: 0, hour: 16, minute: 0 };
  }
  if (totalGames >= slots.length) {
    return slots[gameIndex % slots.length];
  }
  const idx = Math.floor((gameIndex * slots.length) / totalGames);
  return slots[Math.min(idx, slots.length - 1)];
}

function buildRoundRobin(clubIds: string[]): Pairing[][] {
  const teams = [...clubIds];
  const hasBye = teams.length % 2 !== 0;
  if (hasBye) teams.push("__BYE__");

  const n = teams.length;
  const half = n / 2;
  const firstLeg: Pairing[][] = [];

  let rotation = teams.slice();
  for (let r = 0; r < n - 1; r++) {
    const round: Pairing[] = [];
    for (let i = 0; i < half; i++) {
      const a = rotation[i];
      const b = rotation[n - 1 - i];
      if (a === "__BYE__" || b === "__BYE__") continue;
      if (Math.random() < 0.5) {
        round.push({ home: a, away: b });
      } else {
        round.push({ home: b, away: a });
      }
    }
    firstLeg.push(round);
    rotation = [rotation[0], rotation[n - 1], ...rotation.slice(1, n - 1)];
  }

  const secondLeg = firstLeg.map((round) =>
    round.map(({ home, away }) => ({ home: away, away: home })),
  );

  return [...firstLeg, ...secondLeg];
}
