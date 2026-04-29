import {
  db,
  hasTable,
  type Player,
  type Scout,
  type ScoutKnowledge,
  type ScoutMission,
  type ScoutMissionType,
  type ScoutReport,
} from "./db";
import { findClubAnywhere, LEAGUES } from "./leagues";
import { pushNotification } from "./notifications";

const ONE_DAY = 24 * 60 * 60 * 1000;

/** Países com ligas modeladas — usados como destinos de missão. */
export const SCOUT_REGIONS = ["Brasil", "Argentina", "Uruguai", "Chile"] as const;
export type ScoutRegion = (typeof SCOUT_REGIONS)[number];

/** Idade do olheiro tem viés pra 35-55. */
function rollScoutAge(): number {
  const u1 = Math.random();
  const u2 = Math.random();
  const noise = Math.sqrt(-2 * Math.log(Math.max(0.001, u1))) *
    Math.cos(2 * Math.PI * u2);
  const raw = 45 + noise * 8;
  return Math.max(28, Math.min(65, Math.round(raw)));
}

/**
 * Quantos olheiros nascem com o save pra cada clube. Big club = mais.
 */
export function scoutSlotsForRating(rating: number): number {
  if (rating >= 0.85) return 5 + Math.floor(Math.random() * 3); // 5–7
  if (rating >= 0.65) return 4;
  if (rating >= 0.45) return 3;
  if (rating >= 0.30) return 2;
  return 1;
}

const SCOUT_FIRST_NAMES = [
  "Carlos",
  "Roberto",
  "Marcos",
  "Antonio",
  "Paulo",
  "Sérgio",
  "Eduardo",
  "Rafael",
  "Júlio",
  "Rogério",
  "Fernando",
  "Luís",
  "André",
  "Diego",
  "Hernán",
  "Esteban",
  "Mauricio",
  "Gabriel",
  "Tiago",
  "Renato",
];
const SCOUT_LAST_NAMES = [
  "Silva",
  "Oliveira",
  "Souza",
  "Lima",
  "Pereira",
  "Mendes",
  "Costa",
  "Andrade",
  "Cardoso",
  "Sá",
  "Rojas",
  "Sosa",
  "Vázquez",
  "Cabrera",
  "González",
];

function randomScoutName(): string {
  const f =
    SCOUT_FIRST_NAMES[Math.floor(Math.random() * SCOUT_FIRST_NAMES.length)];
  const l =
    SCOUT_LAST_NAMES[Math.floor(Math.random() * SCOUT_LAST_NAMES.length)];
  return `${f} ${l}`;
}

/**
 * Gera um olheiro novo. Ability cresce com o rating do clube — clube grande
 * contrata olheiros melhores. Salário escala com ability.
 */
export function rollScout(input: {
  saveId: string;
  clubId: string;
  clubRating: number;
  currentDate: number;
}): Scout {
  const baseAbility = 35 + input.clubRating * 50;
  const ability = clamp(
    Math.round(baseAbility + (Math.random() - 0.5) * 25),
    15,
    95,
  );
  const experience = clamp(
    Math.round(20 + Math.random() * 70),
    1,
    100,
  );
  // Salário mensal: 25k pra olheiro fraco até ~250k pra elite.
  const salary = Math.round(20_000 + (ability / 100) * 230_000);
  const age = rollScoutAge();
  const contractUntil =
    input.currentDate +
    (1 + Math.floor(Math.random() * 3)) * 365 * ONE_DAY;
  return {
    id: crypto.randomUUID(),
    saveId: input.saveId,
    clubId: input.clubId,
    name: randomScoutName(),
    age,
    ability,
    experience,
    salary,
    contractUntil,
    status: "idle",
  };
}

/**
 * Nasce um time inicial de olheiros pro clube. Quantidade modulada por
 * `scoutSlotsForRating`.
 */
export function generateScoutsForClub(input: {
  saveId: string;
  clubId: string;
  clubRating: number;
  currentDate: number;
}): Scout[] {
  const count = scoutSlotsForRating(input.clubRating);
  const scouts: Scout[] = [];
  for (let i = 0; i < count; i++) {
    scouts.push(rollScout(input));
  }
  return scouts;
}

/**
 * Cria reports do clube pros próprios jogadores. Default nível 2 (você
 * conhece o elenco que você gerencia, mas não sabe TUDO — nível 3 só com
 * scout dedicado ou observação completa).
 */
export function buildOwnSquadReports(input: {
  saveId: string;
  clubId: string;
  players: Player[];
  currentDate: number;
}): ScoutReport[] {
  return input.players.map((p) => ({
    id: crypto.randomUUID(),
    saveId: input.saveId,
    clubId: input.clubId,
    playerId: p.id,
    knowledgeLevel: 2 as ScoutKnowledge,
    perceivedOverall: p.overall,
    perceivedPotential: addNoise(p.potential ?? p.overall, scoutNoiseSigma(80, 2)),
    lastUpdated: input.currentDate,
  }));
}

/**
 * σ do ruído percebido. Cai conforme ability do scout sobe e conforme o
 * nível de conhecimento aumenta. Nível 3 = σ 0.
 */
function scoutNoiseSigma(ability: number, level: ScoutKnowledge): number {
  if (level >= 3) return 0;
  const baseSigma = (100 - ability) / 5; // ability 100 → 0, ability 50 → 10
  if (level === 2) return baseSigma / 2;
  return baseSigma; // nível 1
}

/** Box-Muller pra normal e clamp em [overall..99]. */
function addNoise(real: number, sigma: number): number {
  if (sigma <= 0) return Math.round(real);
  const u1 = Math.max(0.0001, Math.random());
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(40, Math.min(99, Math.round(real + z * sigma)));
}

interface RegionMissionInput {
  saveId: string;
  scout: Scout;
  region: ScoutRegion;
  currentDate: number;
}

/**
 * Duração da missão em dias: olheiro melhor termina antes. Faixa 14–35.
 */
function regionMissionDuration(scout: Scout): number {
  const base = 35;
  const speed = scout.ability / 100;
  const days = Math.round(base - speed * 18);
  return Math.max(14, days);
}

/** Custo da missão proporcional à duração. */
function regionMissionCost(durationDays: number): number {
  return durationDays * 4_000 + 10_000;
}

/**
 * Inicia missão por região. Cria o registro, marca o olheiro como
 * `on_mission` e debita o custo no caixa do clube. Retorna a missão criada
 * ou null se algo bloquear (sem caixa, scout ocupado).
 */
export async function startRegionMission(input: RegionMissionInput): Promise<
  | {
      ok: true;
      mission: ScoutMission;
    }
  | { ok: false; reason: string }
> {
  if (input.scout.status === "on_mission") {
    return { ok: false, reason: "Olheiro já está em missão" };
  }
  if (!hasTable("scoutMissions")) {
    return { ok: false, reason: "Banco indisponível" };
  }
  const days = regionMissionDuration(input.scout);
  const cost = regionMissionCost(days);
  const mission: ScoutMission = {
    id: crypto.randomUUID(),
    saveId: input.saveId,
    scoutId: input.scout.id,
    clubId: input.scout.clubId,
    type: "region",
    target: input.region,
    startedAt: input.currentDate,
    endsAt: input.currentDate + days * ONE_DAY,
    status: "in_progress",
    cost,
  };
  await db.scoutMissions.add(mission);
  await db.scouts.update(input.scout.id, {
    status: "on_mission",
    currentMissionId: mission.id,
  });

  // Debita custo da viagem no caixa do clube. Se for o usuário, usa
  // `db.finance` (entrada negativa); se for IA, mexe direto em
  // `clubFinance` — porém a IA não cria missões via essa função no MVP.
  const team = await db.teams.where({ saveId: input.saveId }).first();
  const isUser = team?.clubId === input.scout.clubId;
  const year = new Date(input.currentDate).getUTCFullYear();
  if (isUser) {
    await db.finance.add({
      id: crypto.randomUUID(),
      saveId: input.saveId,
      year,
      type: "travel",
      description: `Missão de scout · ${input.region}`,
      amount: -cost,
      createdAt: Date.now(),
    });
  } else {
    const cf = await db.clubFinance
      .where("[saveId+clubId]")
      .equals([input.saveId, input.scout.clubId])
      .first();
    if (cf) {
      await db.clubFinance.update(cf.id, { cash: cf.cash - cost });
    }
  }
  return { ok: true, mission };
}

/**
 * Completa missão por região: sorteia jogadores do país-alvo (preferência
 * por jovens) e gera reports nível 1 com OVR/potential ruidosos. Sobe a
 * experience do olheiro.
 */
async function completeRegionMission(input: {
  mission: ScoutMission;
  scout: Scout;
  date: number;
  userClubId: string;
}): Promise<number> {
  const region = input.mission.target;
  const leagueIds = LEAGUES.filter((l) => l.country === region).map(
    (l) => l.id,
  );
  if (leagueIds.length === 0) return 0;

  const allInRegion = await db.players
    .where({ saveId: input.mission.saveId })
    .filter((p) => {
      const club = findClubAnywhere(p.clubId);
      const inRegion = club ? leagueIds.some((id) => id) : false;
      // Filtra por país via league
      const playerCountry = club
        ? LEAGUES.find((l) => l.clubs.some((c) => c.id === p.clubId))?.country
        : undefined;
      return inRegion && playerCountry === region;
    })
    .toArray();

  if (allInRegion.length === 0) return 0;

  // Quantos descobre: 5 a 15, modulado por ability.
  const baseCount =
    Math.round(5 + (input.scout.ability / 100) * 8) +
    Math.floor(Math.random() * 4);
  const desiredCount = Math.min(baseCount, allInRegion.length);

  // Já conhecidos pelo clube (qualquer nível ≥ 1) — escolhe preferencialmente
  // os DESCONHECIDOS pra adicionar valor.
  const existingReports = await db.scoutReports
    .where("[saveId+clubId]")
    .equals([input.mission.saveId, input.mission.clubId])
    .toArray();
  const knownIds = new Set(
    existingReports
      .filter((r) => r.knowledgeLevel >= 1)
      .map((r) => r.playerId),
  );

  const candidates = [...allInRegion]
    .filter((p) => !knownIds.has(p.id))
    .sort((a, b) => {
      // Prefere jovens (sub-23) e jogadores com bom potential.
      const youthA = a.age <= 23 ? 1 : 0;
      const youthB = b.age <= 23 ? 1 : 0;
      if (youthA !== youthB) return youthB - youthA;
      const potA = a.potential ?? a.overall;
      const potB = b.potential ?? b.overall;
      return potB - potA;
    });

  const picked = candidates.slice(0, desiredCount);
  const reportsToAdd: ScoutReport[] = [];
  for (const p of picked) {
    const sigma = scoutNoiseSigma(input.scout.ability, 1);
    reportsToAdd.push({
      id: crypto.randomUUID(),
      saveId: input.mission.saveId,
      clubId: input.mission.clubId,
      playerId: p.id,
      knowledgeLevel: 1,
      perceivedOverall: addNoise(p.overall, sigma),
      perceivedPotential: addNoise(p.potential ?? p.overall, sigma),
      lastUpdated: input.date,
    });
  }
  if (reportsToAdd.length > 0) {
    await db.scoutReports.bulkAdd(reportsToAdd);
  }

  // Marca missão completa, libera olheiro, soma experience.
  await db.scoutMissions.update(input.mission.id, {
    status: "completed",
    resultPlayerIds: picked.map((p) => p.id),
  });
  await db.scouts.update(input.scout.id, {
    status: "idle",
    currentMissionId: undefined,
    experience: Math.min(100, input.scout.experience + 3),
  });

  if (input.scout.clubId === input.userClubId) {
    await pushNotification({
      saveId: input.mission.saveId,
      date: input.date,
      type: "system",
      title: `${input.scout.name} voltou da missão`,
      body: `${region}: ${reportsToAdd.length} novos jogadores no radar.`,
    });
  }
  return reportsToAdd.length;
}

/**
 * Tick diário: percorre missões em andamento e completa as que venceram.
 */
export async function progressScoutMissions(input: {
  saveId: string;
  date: number;
  userClubId: string;
}): Promise<void> {
  if (!hasTable("scoutMissions")) return;
  const due = await db.scoutMissions
    .where({ saveId: input.saveId })
    .filter(
      (m) => m.status === "in_progress" && m.endsAt <= input.date,
    )
    .toArray();
  for (const m of due) {
    const scout = await db.scouts.get(m.scoutId);
    if (!scout) continue;
    if (m.type === "region") {
      await completeRegionMission({
        mission: m,
        scout,
        date: input.date,
        userClubId: input.userClubId,
      });
    }
  }
}

export async function listScoutsOfClub(input: {
  saveId: string;
  clubId: string;
}): Promise<Scout[]> {
  if (!hasTable("scouts")) return [];
  return db.scouts
    .where("[saveId+clubId]")
    .equals([input.saveId, input.clubId])
    .toArray();
}

export async function listMissionsOfClub(input: {
  saveId: string;
  clubId: string;
}): Promise<ScoutMission[]> {
  if (!hasTable("scoutMissions")) return [];
  return db.scoutMissions
    .where("[saveId+clubId]")
    .equals([input.saveId, input.clubId])
    .toArray();
}

/** Retorna o knowledgeLevel atual de um jogador específico. */
export async function getScoutKnowledge(input: {
  saveId: string;
  clubId: string;
  playerId: string;
}): Promise<ScoutKnowledge> {
  if (!hasTable("scoutReports")) return 0;
  const r = await db.scoutReports
    .where("[saveId+clubId+playerId]")
    .equals([input.saveId, input.clubId, input.playerId])
    .first();
  return r?.knowledgeLevel ?? 0;
}

export const KNOWLEDGE_LABEL: Record<ScoutKnowledge, string> = {
  0: "Desconhecido",
  1: "Observado",
  2: "Analisado",
  3: "Conhecido",
};

void scoutMissionTypeNoop;
function scoutMissionTypeNoop(t: ScoutMissionType): void {
  void t;
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}
