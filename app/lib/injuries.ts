import {
  type InjuryState,
  type InjuryType,
  type Physique,
  type Player,
} from "./db";

const ONE_DAY = 24 * 60 * 60 * 1000;

const PHYSIQUE_WEIGHTS: { type: Physique; weight: number }[] = [
  { type: "fragil", weight: 10 },
  { type: "normal", weight: 60 },
  { type: "resistente", weight: 25 },
  { type: "durao", weight: 5 },
];

const PHYSIQUE_PRONENESS_RANGE: Record<Physique, [number, number]> = {
  fragil: [1.2, 1.5],
  normal: [0.85, 1.15],
  resistente: [0.7, 0.95],
  durao: [0.5, 0.7],
};

const PHYSIQUE_RECOVERY_RANGE: Record<Physique, [number, number]> = {
  fragil: [0.85, 1.2],
  normal: [0.85, 1.2],
  resistente: [0.9, 1.25],
  durao: [0.7, 1.05],
};

export const PHYSIQUE_LABEL: Record<Physique, string> = {
  fragil: "Frágil",
  normal: "Normal",
  resistente: "Resistente",
  durao: "Durão",
};

export const INJURY_LABEL: Record<InjuryType, string> = {
  fadiga: "Fadiga muscular",
  contusao: "Contusão",
  grave: "Lesão grave",
  cronica: "Lesão crônica",
};

export interface QueuedPlayerNotification {
  saveId: string;
  date: number;
  type: "system" | "transfer";
  title: string;
  body?: string;
}

export function rollPhysique(): Physique {
  const total = PHYSIQUE_WEIGHTS.reduce((s, w) => s + w.weight, 0);
  let r = Math.random() * total;
  for (const { type, weight } of PHYSIQUE_WEIGHTS) {
    r -= weight;
    if (r <= 0) return type;
  }
  return "normal";
}

export function rollInjuryProneness(physique: Physique): number {
  const [min, max] = PHYSIQUE_PRONENESS_RANGE[physique];
  return round2(min + Math.random() * (max - min));
}

export function rollRecoverySpeed(physique: Physique): number {
  const [min, max] = PHYSIQUE_RECOVERY_RANGE[physique];
  return round2(min + Math.random() * (max - min));
}

export function rollStamina(overall: number): number {
  const base = 50 + overall * 0.3;
  const noise = (Math.random() - 0.5) * 30;
  return clamp(Math.round(base + noise), 30, 99);
}

export function physiqueOf(player: Player): Physique {
  return player.physique ?? "normal";
}

export function conditionOf(player: Player): number {
  return player.condition ?? 100;
}

export function staminaOf(player: Player): number {
  return player.stamina ?? 70;
}

export function effectiveStatFactor(player: Player): number {
  const cond = conditionOf(player) / 100;
  const stam = staminaOf(player);
  const staminaFactor = 0.85 + (stam / 100) * 0.25;
  return clamp(0.7 + 0.3 * cond * staminaFactor, 0.6, 1.05);
}

/**
 * Tick de lesões em memória. Mutates `players` in place. Suporta
 * múltiplos dias de uma vez (skip de dias vazios). Devolve ids alterados
 * e notificações enfileiradas pra serem persistidas pelo chamador.
 */
export function progressInjuriesInPlace(input: {
  players: Player[];
  saveId: string;
  date: number;
  userClubId: string;
  days: number;
}): { changed: Set<string>; notifications: QueuedPlayerNotification[] } {
  const changed = new Set<string>();
  const notifications: QueuedPlayerNotification[] = [];
  if (input.days <= 0) return { changed, notifications };

  for (const p of input.players) {
    if (!p.injury) continue;
    const speed = p.recoverySpeed ?? 1.0;
    const dec = input.days * speed;
    const remaining = p.injury.daysRemaining - dec;
    if (remaining <= 0) {
      const oldType = p.injury.type;
      p.injury = null;
      p.condition = 60;
      changed.add(p.id);
      if (p.clubId === input.userClubId) {
        notifications.push({
          saveId: input.saveId,
          date: input.date,
          type: "system",
          title: `${p.name} recuperado da lesão`,
          body: `Voltou aos treinos com ${INJURY_LABEL[oldType]} curada.`,
        });
      }
    } else {
      p.injury = { ...p.injury, daysRemaining: round1(remaining) };
      changed.add(p.id);
    }
  }
  return { changed, notifications };
}

/**
 * Recupera +12 condition por dia (capado em 100) pra quem não jogou.
 * `playedTodayIds` é tipicamente vazio quando o avanço é multi-dia.
 */
export function applyDailyConditionRecoveryInPlace(input: {
  players: Player[];
  playedTodayIds: Set<string>;
  days: number;
}): Set<string> {
  const changed = new Set<string>();
  if (input.days <= 0) return changed;
  const totalRecovery = 12 * input.days;
  for (const p of input.players) {
    if (p.injury) continue;
    if (input.playedTodayIds.has(p.id)) continue;
    const cond = conditionOf(p);
    if (cond >= 100) continue;
    const next = Math.min(100, cond + totalRecovery);
    if (next !== cond) {
      p.condition = next;
      changed.add(p.id);
    }
  }
  return changed;
}

/**
 * Decai N pontos de `fatigueLoad` (1 por dia, floor 0).
 */
export function decayFatigueLoadInPlace(input: {
  players: Player[];
  days: number;
}): Set<string> {
  const changed = new Set<string>();
  if (input.days <= 0) return changed;
  for (const p of input.players) {
    const cur = p.fatigueLoad ?? 0;
    if (cur <= 0) continue;
    const next = Math.max(0, cur - input.days);
    if (next !== cur) {
      p.fatigueLoad = next;
      changed.add(p.id);
    }
  }
  return changed;
}

function conditionDropForMinutes(player: Player, minutes: number): number {
  const stam = staminaOf(player);
  const base = 35 + (1 - stam / 100) * 20;
  const minRatio = clamp(minutes / 90, 0, 1);
  return Math.round(base * minRatio);
}

function addFatigueLoad(player: Player, minutes: number): number {
  const cur = player.fatigueLoad ?? 0;
  return Math.min(100, cur + Math.round((minutes / 90) * 12));
}

interface InjuryRollInput {
  player: Player;
  minutes: number;
}

function pickInjuryType(player: Player): InjuryType {
  const seasonHistory = player.injuriesThisSeason ?? 0;
  const cronicaWeight = seasonHistory >= 3 ? 18 : 2;
  const graveWeight = seasonHistory >= 2 ? 12 : 8;
  const weights: { type: InjuryType; weight: number }[] = [
    { type: "fadiga", weight: 60 },
    { type: "contusao", weight: 30 },
    { type: "grave", weight: graveWeight },
    { type: "cronica", weight: cronicaWeight },
  ];
  const total = weights.reduce((s, w) => s + w.weight, 0);
  let r = Math.random() * total;
  for (const w of weights) {
    r -= w.weight;
    if (r <= 0) return w.type;
  }
  return "fadiga";
}

function rollInjuryDuration(type: InjuryType, recoverySpeed: number): number {
  const base =
    type === "fadiga"
      ? 3 + Math.random() * 4
      : type === "contusao"
        ? 7 + Math.random() * 14
        : type === "grave"
          ? 30 + Math.random() * 60
          : 60 + Math.random() * 120;
  return Math.max(1, Math.round(base / recoverySpeed));
}

function computeInjuryChance(input: InjuryRollInput): number {
  const { player, minutes } = input;
  const proneness = player.injuryProneness ?? 1.0;
  const cond = conditionOf(player);
  const conditionFactor = cond < 70 ? 1 + (70 - cond) / 30 : 1;
  const fatigue = player.fatigueLoad ?? 0;
  const fatigueFactor = 1 + fatigue / 100;
  const ageFactor = player.age > 30 ? 1 + (player.age - 30) * 0.05 : 1;
  const minutesFactor = clamp(minutes / 90, 0, 1);
  const RISK_BASE = 0.02;
  return (
    RISK_BASE *
    proneness *
    conditionFactor *
    fatigueFactor *
    ageFactor *
    minutesFactor
  );
}

export function rollPostMatchInjury(
  input: InjuryRollInput,
): InjuryState | null {
  const chance = computeInjuryChance(input);
  if (Math.random() > chance) return null;
  const type = pickInjuryType(input.player);
  const recovery = input.player.recoverySpeed ?? 1.0;
  const duration = rollInjuryDuration(type, recovery);
  return {
    type,
    severity: duration,
    daysRemaining: duration,
    occurredAt: Date.now(),
  };
}

/**
 * Aplica efeitos pós-partida em memória (drop de condition, +fatigue,
 * roll de lesão). Mutates `players` in place pelos ids em `playedIds`.
 */
export function applyMatchEffectsInPlace(input: {
  players: Player[];
  playerIndex: Map<string, Player>;
  playedIds: string[];
  estimatedMinutes?: number;
  matchDate: number;
  saveId: string;
  userClubId: string;
}): { changed: Set<string>; notifications: QueuedPlayerNotification[] } {
  const minutes = input.estimatedMinutes ?? 70;
  const changed = new Set<string>();
  const notifications: QueuedPlayerNotification[] = [];
  for (const id of input.playedIds) {
    const p = input.playerIndex.get(id);
    if (!p) continue;
    const drop = conditionDropForMinutes(p, minutes);
    p.condition = Math.max(0, conditionOf(p) - drop);
    p.fatigueLoad = addFatigueLoad(p, minutes);
    const injury = rollPostMatchInjury({ player: p, minutes });
    if (injury) {
      p.injury = injury;
      p.injuriesThisSeason = (p.injuriesThisSeason ?? 0) + 1;
      if (p.clubId === input.userClubId) {
        notifications.push({
          saveId: input.saveId,
          date: input.matchDate,
          type: "system",
          title: `${p.name} se lesionou`,
          body: `${INJURY_LABEL[injury.type]} · estimativa de ${injury.daysRemaining} dia${injury.daysRemaining === 1 ? "" : "s"} fora.`,
        });
      }
    }
    changed.add(p.id);
  }
  return { changed, notifications };
}

export function resetSeasonInjuryCountersInPlace(
  players: Player[],
): Set<string> {
  const changed = new Set<string>();
  for (const p of players) {
    if ((p.injuriesThisSeason ?? 0) > 0) {
      p.injuriesThisSeason = 0;
      changed.add(p.id);
    }
  }
  return changed;
}

/** Helper pra UI / filtros: jogador disponível pra escalar? */
export function isAvailableForMatch(player: Player): boolean {
  if (player.injury) return false;
  if ((player.suspensionGames ?? 0) > 0) return false;
  return true;
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export const PHYSIQUE_COLOR: Record<Physique, string> = {
  fragil: "text-rose-300",
  normal: "text-white/60",
  resistente: "text-emerald-300",
  durao: "text-amber-300",
};

void ONE_DAY;
