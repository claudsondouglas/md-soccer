import type {
  MatchEvent,
  MatchEventType,
  MatchPlayerRating,
  Player,
  PlayerPosition,
} from "./db";
import { splitSquad } from "./formations";
import { effectiveStatFactor } from "./injuries";
import type { Formation } from "./leagues";

export interface SimulationResult {
  homeScore: number;
  awayScore: number;
  events: MatchEvent[];
  ratings: MatchPlayerRating[];
  stoppage: number;
  /** Players sent off during this match (red cards or 2nd yellow). */
  redCardPlayerIds: string[];
}

export interface SimulateMatchInput {
  homeClubId: string;
  awayClubId: string;
  homeForm?: number;
  awayForm?: number;
  homeRating?: number;
  awayRating?: number;
  homeSquad: Player[];
  awaySquad: Player[];
  homeFormation: Formation;
  awayFormation: Formation;
  /** Stadium fill ratio [0..1]. Empty stadium gives little home advantage. */
  crowdFactor?: number;
}

const STOPPAGE_MAX = 5;
const HOME_ATTACK_BOOST_MAX = 6;
const HOME_DEFENSE_BOOST_MAX = 3;
const HOME_BOOST_FLOOR = 0.6;
/** Per-shot goal probability bonus for the home side, scales with crowd. */
const HOME_GOAL_BOOST_MAX = 0.03;
const HOME_GOAL_BOOST_FLOOR = 0.005;
const ASSIST_PROBABILITY = 0.78;
const MAX_SUBS_PER_TEAM = 5;
const SUB_WINDOWS = [55, 65, 75, 82];

const FORMATION_ATTACK: Record<Formation, number> = {
  "4-3-3": 4,
  "4-4-2": 0,
  "5-3-2": -3,
};
const FORMATION_DEFENSE: Record<Formation, number> = {
  "4-3-3": -2,
  "4-4-2": 0,
  "5-3-2": 4,
};

const GOAL_POSITION_WEIGHT: Record<PlayerPosition, number> = {
  FW: 4,
  MF: 2,
  DF: 0.6,
  GK: 0,
};

const ASSIST_POSITION_WEIGHT: Record<PlayerPosition, number> = {
  MF: 4,
  FW: 3,
  DF: 1,
  GK: 0,
};

const FOUL_POSITION_WEIGHT: Record<PlayerPosition, number> = {
  DF: 4,
  MF: 3,
  FW: 1.5,
  GK: 0.3,
};

interface PlayerState {
  player: Player;
  side: "home" | "away";
  onField: boolean;
  enteredAt: number;
  exitedAt: number | null;
  stamina: number;
  yellows: number;
  rating: number;
  goals: number;
  assists: number;
  isStarter: boolean;
}

interface TeamState {
  side: "home" | "away";
  formation: Formation;
  formAttack: number;
  formDefense: number;
  rating: number;
  form: number;
  subsUsed: number;
  starters: Player[];
  bench: Player[];
  formationDfs: number;
  formationMfs: number;
  formationFws: number;
  /** Home-only crowd-derived attack boost. Zero for away. */
  attackBoost: number;
  /** Home-only crowd-derived defense boost. Zero for away. */
  defenseBoost: number;
  /** Per-shot goal probability bonus while attacking. Zero for away. */
  homeGoalBoost: number;
  /** Cached attack/defense indices (recomputed once at kickoff). */
  attackIndex: number;
  defenseIndex: number;
}

export function simulateMatch(input: SimulateMatchInput): SimulationResult {
  const stoppage = Math.floor(Math.random() * STOPPAGE_MAX) + 1;
  const totalMinutes = 90 + stoppage;

  const homeSplit = splitSquad(input.homeSquad, input.homeFormation);
  const awaySplit = splitSquad(input.awaySquad, input.awayFormation);
  const homeStarters = homeSplit.starters;
  const awayStarters = awaySplit.starters;
  const homeBench = input.homeSquad.filter((p) => !homeStarters.includes(p));
  const awayBench = input.awaySquad.filter((p) => !awayStarters.includes(p));

  const state = new Map<string, PlayerState>();
  for (const p of homeStarters) {
    state.set(p.id, makeStarterState(p, "home"));
  }
  for (const p of awayStarters) {
    state.set(p.id, makeStarterState(p, "away"));
  }

  const crowd = Math.max(0, Math.min(1, input.crowdFactor ?? 0.6));
  const homeAttackBoost = HOME_BOOST_FLOOR + crowd * HOME_ATTACK_BOOST_MAX;
  const homeDefenseBoost = HOME_BOOST_FLOOR + crowd * HOME_DEFENSE_BOOST_MAX;
  const homeGoalBoost = HOME_GOAL_BOOST_FLOOR + crowd * HOME_GOAL_BOOST_MAX;

  const homeTeam: TeamState = {
    side: "home",
    formation: input.homeFormation,
    formAttack: FORMATION_ATTACK[input.homeFormation],
    formDefense: FORMATION_DEFENSE[input.homeFormation],
    rating: input.homeRating ?? 0.5,
    form: input.homeForm ?? 0.5,
    subsUsed: 0,
    starters: homeStarters,
    bench: homeBench,
    formationDfs: countByPos(homeStarters, "DF"),
    formationMfs: countByPos(homeStarters, "MF"),
    formationFws: countByPos(homeStarters, "FW"),
    attackBoost: homeAttackBoost,
    defenseBoost: homeDefenseBoost,
    homeGoalBoost,
    attackIndex: 0,
    defenseIndex: 0,
  };
  const awayTeam: TeamState = {
    side: "away",
    formation: input.awayFormation,
    formAttack: FORMATION_ATTACK[input.awayFormation],
    formDefense: FORMATION_DEFENSE[input.awayFormation],
    rating: input.awayRating ?? 0.5,
    form: input.awayForm ?? 0.5,
    subsUsed: 0,
    starters: awayStarters,
    bench: awayBench,
    formationDfs: countByPos(awayStarters, "DF"),
    formationMfs: countByPos(awayStarters, "MF"),
    formationFws: countByPos(awayStarters, "FW"),
    attackBoost: 0,
    defenseBoost: 0,
    homeGoalBoost: 0,
    attackIndex: 0,
    defenseIndex: 0,
  };

  homeTeam.attackIndex = computeAttackIndex(homeTeam);
  homeTeam.defenseIndex = computeDefenseIndex(homeTeam);
  awayTeam.attackIndex = computeAttackIndex(awayTeam);
  awayTeam.defenseIndex = computeDefenseIndex(awayTeam);

  // Plan attacks: better team makes more attacks
  const homeAttacks = planAttackCount(homeTeam, awayTeam);
  const awayAttacks = planAttackCount(awayTeam, homeTeam);
  const homeAttackTimes = sortedRandomMinutes(homeAttacks, totalMinutes);
  const awayAttackTimes = sortedRandomMinutes(awayAttacks, totalMinutes);

  // Plan fouls/cards
  const numFouls = randInt(2, 6);
  const foulTimes = sortedRandomMinutes(numFouls, totalMinutes);
  const events: MatchEvent[] = [];
  const redCardPlayerIds: string[] = [];

  let h = 0;
  let a = 0;
  let f = 0;

  for (let minute = 1; minute <= totalMinutes; minute++) {
    // Stamina decay every minute for on-field players.
    for (const s of state.values()) {
      if (s.onField) {
        const fis = s.player.fis;
        // ~0.6 (high fis) to ~1.4 (low fis) per minute. fis 80 → ~0.85.
        const decay = 1.4 - (fis / 100) * 0.95 + (Math.random() - 0.5) * 0.1;
        s.stamina = Math.max(0, s.stamina - decay);
      }
    }

    // Substitution windows.
    if (SUB_WINDOWS.includes(minute)) {
      considerSubstitutions(homeTeam, state, events, minute);
      considerSubstitutions(awayTeam, state, events, minute);
    }

    // Cards / fouls.
    while (f < foulTimes.length && foulTimes[f] === minute) {
      f++;
      const homeFoul = Math.random() < 0.5;
      const team = homeFoul ? homeTeam : awayTeam;
      const onField = onFieldPlayers(state, team.side);
      if (onField.length === 0) continue;
      const fouler = pickWeighted(
        onField,
        (p) => FOUL_POSITION_WEIGHT[p.position],
      );
      if (!fouler) continue;
      const playerState = state.get(fouler.id);
      if (!playerState) continue;

      events.push({
        type: "yellow_card",
        minute,
        side: team.side,
        scorerId: fouler.id,
        assistId: null,
      });
      playerState.yellows += 1;
      playerState.rating -= 0.2;

      if (playerState.yellows >= 2) {
        events.push({
          type: "red_card",
          minute,
          side: team.side,
          scorerId: fouler.id,
          assistId: null,
        });
        playerState.onField = false;
        playerState.exitedAt = minute;
        playerState.rating -= 0.6;
        redCardPlayerIds.push(fouler.id);
      }
    }

    // Home attacks.
    while (h < homeAttackTimes.length && homeAttackTimes[h] === minute) {
      h++;
      const e = generateAttackEvent({
        attackingTeam: homeTeam,
        defendingTeam: awayTeam,
        state,
        minute,
      });
      if (e) {
        events.push(e);
        applyEventToState(e, state);
      }
    }

    // Away attacks.
    while (a < awayAttackTimes.length && awayAttackTimes[a] === minute) {
      a++;
      const e = generateAttackEvent({
        attackingTeam: awayTeam,
        defendingTeam: homeTeam,
        state,
        minute,
      });
      if (e) {
        events.push(e);
        applyEventToState(e, state);
      }
    }
  }

  // Final rating adjustments.
  finalizeRatings(state, events, totalMinutes);

  const homeScore = events.filter(
    (e) => e.type === "goal" && e.side === "home",
  ).length;
  const awayScore = events.filter(
    (e) => e.type === "goal" && e.side === "away",
  ).length;

  const ratings: MatchPlayerRating[] = [...state.values()].map((s) => ({
    playerId: s.player.id,
    rating: s.rating,
    goals: s.goals,
    assists: s.assists,
  }));

  return {
    homeScore,
    awayScore,
    events,
    ratings,
    stoppage,
    redCardPlayerIds,
  };
}

function makeStarterState(player: Player, side: "home" | "away"): PlayerState {
  return {
    player,
    side,
    onField: true,
    enteredAt: 0,
    exitedAt: null,
    stamina: 100,
    yellows: 0,
    rating: 6,
    goals: 0,
    assists: 0,
    isStarter: true,
  };
}

function countByPos(squad: Player[], pos: PlayerPosition): number {
  return squad.filter((p) => p.position === pos).length;
}

function planAttackCount(team: TeamState, opponent: TeamState): number {
  const delta = team.attackIndex - opponent.defenseIndex;
  return clampInt(9 + Math.round(delta * 0.22) + randInt(0, 4), 3, 22);
}

function computeAttackIndex(team: TeamState): number {
  const fws = team.starters.filter((p) => p.position === "FW");
  const mfs = team.starters.filter((p) => p.position === "MF");
  const dfs = team.starters.filter((p) => p.position === "DF");
  const fwAttack = avg(
    fws,
    (p) => ((p.fin + p.rit) / 2) * effectiveStatFactor(p),
  );
  const mfPass = avg(
    mfs,
    (p) => ((p.pas + p.con) / 2) * effectiveStatFactor(p),
  );
  const dfDef = avg(
    dfs,
    (p) => ((p.def + p.fis) / 2) * effectiveStatFactor(p),
  );
  let total =
    0.55 * fwAttack +
    0.3 * mfPass +
    0.1 * dfDef +
    8 * (team.form - 0.5) +
    14 * (team.rating - 0.5) +
    team.formAttack;
  total += team.attackBoost;
  return total;
}

function computeDefenseIndex(team: TeamState): number {
  const dfs = team.starters.filter((p) => p.position === "DF");
  const mfs = team.starters.filter((p) => p.position === "MF");
  const gk = team.starters.find((p) => p.position === "GK");
  const dfDef = avg(
    dfs,
    (p) => ((p.def + p.fis) / 2) * effectiveStatFactor(p),
  );
  const mfBalance = avg(
    mfs,
    (p) => ((p.def + p.con) / 2) * effectiveStatFactor(p),
  );
  const gkRating = gk
    ? ((gk.gl + gk.con) / 2) * effectiveStatFactor(gk)
    : 60;
  let total =
    0.55 * dfDef +
    0.2 * mfBalance +
    0.25 * gkRating +
    8 * (team.form - 0.5) +
    14 * (team.rating - 0.5) +
    team.formDefense;
  total += team.defenseBoost;
  return total;
}

function onFieldPlayers(
  state: Map<string, PlayerState>,
  side: "home" | "away",
): Player[] {
  const out: Player[] = [];
  for (const s of state.values()) {
    if (s.onField && s.side === side) out.push(s.player);
  }
  return out;
}

function generateAttackEvent(input: {
  attackingTeam: TeamState;
  defendingTeam: TeamState;
  state: Map<string, PlayerState>;
  minute: number;
}): MatchEvent | null {
  const attackers = onFieldPlayers(input.state, input.attackingTeam.side);
  const defenders = onFieldPlayers(input.state, input.defendingTeam.side);
  if (attackers.length === 0) return null;

  // Per-shot stamina factor: tired squads convert worse and concede more.
  const atkStamina = avgStamina(attackers, input.state);
  const defStamina = avgStamina(defenders, input.state);

  // Index-based skill differential — already bakes in OVR, form, club rating,
  // formation and (for home) the crowd boost.
  const indexDelta =
    (input.attackingTeam.attackIndex - input.defendingTeam.defenseIndex) / 18;
  const staminaDelta = (atkStamina - defStamina) / 100;
  const playerCountAdvantage = (attackers.length - defenders.length) * 0.04;
  const homeBonus = input.attackingTeam.homeGoalBoost;
  const skillDelta = clamp(
    indexDelta + staminaDelta * 0.4 + playerCountAdvantage,
    -3,
    3,
  );

  const goalP = clamp(0.1 + skillDelta * 0.04 + homeBonus, 0.02, 0.34);
  const bigChanceP = clamp(0.08 + skillDelta * 0.02, 0.04, 0.18);
  const saveP = clamp(0.13 - skillDelta * 0.03, 0.05, 0.22);
  const postP = clamp(0.03 + skillDelta * 0.004, 0.015, 0.05);
  const offsideP = 0.04;

  const r = Math.random();
  let cum = 0;
  cum += goalP;
  if (r < cum) {
    return makeShotEvent(
      "goal",
      input.attackingTeam.side,
      attackers,
      input.state,
      input.minute,
      true,
    );
  }
  cum += bigChanceP;
  if (r < cum) {
    return makeShotEvent(
      "big_chance",
      input.attackingTeam.side,
      attackers,
      input.state,
      input.minute,
      false,
    );
  }
  cum += saveP;
  if (r < cum) {
    return makeShotEvent(
      "save",
      input.attackingTeam.side,
      attackers,
      input.state,
      input.minute,
      false,
    );
  }
  cum += postP;
  if (r < cum) {
    return makeShotEvent(
      "post",
      input.attackingTeam.side,
      attackers,
      input.state,
      input.minute,
      false,
    );
  }
  cum += offsideP;
  if (r < cum) {
    return makeShotEvent(
      "offside",
      input.attackingTeam.side,
      attackers,
      input.state,
      input.minute,
      false,
    );
  }
  return makeShotEvent(
    "shot_off",
    input.attackingTeam.side,
    attackers,
    input.state,
    input.minute,
    false,
  );
}

function makeShotEvent(
  type: MatchEventType,
  side: "home" | "away",
  attackers: Player[],
  state: Map<string, PlayerState>,
  minute: number,
  withAssist: boolean,
): MatchEvent {
  const scorer = pickWeighted(attackers, (p) => {
    const st = state.get(p.id);
    const stamFactor = st ? 0.5 + (st.stamina / 100) * 0.5 : 1;
    return GOAL_POSITION_WEIGHT[p.position] * (p.fin / 100 + 0.3) * stamFactor;
  });
  let assistId: string | null = null;
  if (withAssist && Math.random() < ASSIST_PROBABILITY) {
    const candidates = attackers.filter((p) => p.id !== scorer.id);
    if (candidates.length > 0) {
      const assister = pickWeighted(candidates, (p) => {
        const st = state.get(p.id);
        const stamFactor = st ? 0.5 + (st.stamina / 100) * 0.5 : 1;
        return (
          ASSIST_POSITION_WEIGHT[p.position] * (p.pas / 100 + 0.2) * stamFactor
        );
      });
      assistId = assister.id;
    }
  }
  return { type, minute, side, scorerId: scorer.id, assistId };
}

function applyEventToState(
  e: MatchEvent,
  state: Map<string, PlayerState>,
): void {
  if (e.type === "goal") {
    const scorer = state.get(e.scorerId);
    if (scorer) {
      scorer.goals += 1;
      scorer.rating += 1.4;
    }
    if (e.assistId) {
      const a = state.get(e.assistId);
      if (a) {
        a.assists += 1;
        a.rating += 0.7;
      }
    }
  } else if (e.type === "save") {
    // Find opposing GK
    for (const s of state.values()) {
      if (s.onField && s.side !== e.side && s.player.position === "GK") {
        s.rating += 0.25;
        break;
      }
    }
  } else if (e.type === "big_chance") {
    const scorer = state.get(e.scorerId);
    if (scorer) scorer.rating -= 0.2;
  } else if (e.type === "post") {
    const scorer = state.get(e.scorerId);
    if (scorer) scorer.rating += 0.1;
  }
}

function considerSubstitutions(
  team: TeamState,
  state: Map<string, PlayerState>,
  events: MatchEvent[],
  minute: number,
): void {
  if (team.subsUsed >= MAX_SUBS_PER_TEAM) return;

  // Up to 1 sub per window per team.
  const candidates = [...state.values()].filter(
    (s) => s.onField && s.side === team.side && s.player.position !== "GK",
  );
  if (candidates.length === 0) return;

  // Score: lower is worse → first to be subbed.
  candidates.sort((a, b) => {
    const aScore = a.rating + a.stamina / 20;
    const bScore = b.rating + b.stamina / 20;
    return aScore - bScore;
  });
  const worst = candidates[0];

  // Sub if very tired or rating notably low.
  const shouldSub = worst.stamina < 55 || worst.rating < 5.5;
  if (!shouldSub) return;

  // Find replacement on bench: prefer same position, else any field player.
  const usedBenchIds = new Set<string>();
  for (const s of state.values()) {
    if (!s.isStarter && s.enteredAt > 0) usedBenchIds.add(s.player.id);
  }
  const benchPool = team.bench.filter(
    (p) => p.position !== "GK" && !usedBenchIds.has(p.id),
  );
  if (benchPool.length === 0) return;

  const samePos = benchPool.filter((p) => p.position === worst.player.position);
  const replacement = (samePos.length > 0 ? samePos : benchPool).sort(
    (a, b) => b.overall - a.overall,
  )[0];
  if (!replacement) return;

  // Bring sub on.
  worst.onField = false;
  worst.exitedAt = minute;
  state.set(replacement.id, {
    player: replacement,
    side: team.side,
    onField: true,
    enteredAt: minute,
    exitedAt: null,
    stamina: 100,
    yellows: 0,
    rating: 6,
    goals: 0,
    assists: 0,
    isStarter: false,
  });
  team.subsUsed += 1;

  events.push({
    type: "substitution",
    minute,
    side: team.side,
    scorerId: worst.player.id,
    assistId: replacement.id,
  });
}

function finalizeRatings(
  state: Map<string, PlayerState>,
  events: MatchEvent[],
  totalMinutes: number,
): void {
  const homeScore = events.filter(
    (e) => e.type === "goal" && e.side === "home",
  ).length;
  const awayScore = events.filter(
    (e) => e.type === "goal" && e.side === "away",
  ).length;

  for (const s of state.values()) {
    const won =
      (s.side === "home" && homeScore > awayScore) ||
      (s.side === "away" && awayScore > homeScore);
    const lost =
      (s.side === "home" && homeScore < awayScore) ||
      (s.side === "away" && awayScore < homeScore);
    if (won) s.rating += 0.3;
    else if (lost) s.rating -= 0.3;

    const conceded = s.side === "home" ? awayScore : homeScore;
    if (s.player.position === "GK") {
      if (conceded === 0) s.rating += 0.6;
      else s.rating -= conceded * 0.25;
    } else if (s.player.position === "DF" && conceded > 2) {
      s.rating -= 0.15 * (conceded - 2);
    }

    // Time on field — players that played little have less variance.
    const exitedAt = s.exitedAt ?? totalMinutes;
    const timePlayed = exitedAt - s.enteredAt;
    const fullMatchFraction = clamp(timePlayed / 90, 0, 1.2);
    // Subs that played little hover around 6.
    if (timePlayed < 20 && !s.isStarter) {
      s.rating = 6 + (s.rating - 6) * 0.3;
    } else if (fullMatchFraction < 0.5) {
      s.rating = 6 + (s.rating - 6) * 0.7;
    }

    // Stamina penalty for ending dead-tired.
    if (s.onField && s.stamina < 30) {
      s.rating -= (30 - s.stamina) * 0.01;
    }

    s.rating += (Math.random() - 0.5) * 0.4;
    s.rating = clamp(s.rating, 3, 10);
    s.rating = Math.round(s.rating * 10) / 10;
  }
}

function pickWeighted<T>(items: T[], weight: (item: T) => number): T {
  const weights = items.map((i) => Math.max(0, weight(i)));
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return items[Math.floor(Math.random() * items.length)];
  let r = Math.random() * sum;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function avg(arr: Player[], get: (p: Player) => number): number {
  if (arr.length === 0) return 60;
  return arr.reduce((s, p) => s + get(p), 0) / arr.length;
}

function avgStamina(
  players: Player[],
  state: Map<string, PlayerState>,
): number {
  if (players.length === 0) return 100;
  let sum = 0;
  for (const p of players) {
    const st = state.get(p.id);
    sum += st ? st.stamina : 100;
  }
  return sum / players.length;
}

function sortedRandomMinutes(count: number, totalMinutes: number): number[] {
  const minutes: number[] = [];
  for (let i = 0; i < count; i++) {
    minutes.push(Math.floor(Math.random() * totalMinutes) + 1);
  }
  return minutes.sort((a, b) => a - b);
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clampInt(n: number, min: number, max: number): number {
  return Math.round(clamp(n, min, max));
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}
