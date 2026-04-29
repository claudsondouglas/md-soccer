import {
  db,
  type Player,
  type PlayerCategory,
  type PlayerPosition,
} from "./db";
import {
  rollInjuryProneness,
  rollPhysique,
  rollRecoverySpeed,
  rollStamina,
} from "./injuries";
import { findClubAnywhere, type Club } from "./leagues";
import { pushNotification } from "./notifications";

export type TalentTier = "regular" | "promessa" | "joia";

interface YouthIntakeInput {
  saveId: string;
  clubId: string;
  teamRating: number;
  country: string;
  /** Data atual em ms — usada como `createdAt` dos novatos. */
  currentDate: number;
}

const POSITIONS: PlayerPosition[] = ["GK", "DF", "MF", "FW"];

/** Idade na entrada da categoria. */
const CATEGORY_AGE: Record<PlayerCategory, number> = {
  sub15: 15,
  sub17: 17,
  sub20: 19,
  pro: 20,
};

/** Idade máxima ANTES de promover para a próxima categoria. */
const CATEGORY_MAX_AGE: Record<PlayerCategory, number> = {
  sub15: 16, // até 16 fica no sub-15; aos 17 sobe pra sub-17
  sub17: 18,
  sub20: 19,
  pro: 99,
};

const NEXT_CATEGORY: Record<PlayerCategory, PlayerCategory | null> = {
  sub15: "sub17",
  sub17: "sub20",
  sub20: "pro",
  pro: null,
};

export function categoryOf(player: Player): PlayerCategory {
  return player.category ?? "pro";
}

export function talentTierFromPotential(potential: number): TalentTier {
  if (potential >= 82) return "joia";
  if (potential >= 70) return "promessa";
  return "regular";
}

export const TALENT_LABEL: Record<TalentTier, string> = {
  regular: "Regular",
  promessa: "Promessa",
  joia: "Joia",
};

export const TALENT_COLOR: Record<TalentTier, string> = {
  regular: "text-white/60",
  promessa: "text-sky-300",
  joia: "text-amber-300",
};

export const CATEGORY_LABEL: Record<PlayerCategory, string> = {
  sub15: "Sub-15",
  sub17: "Sub-17",
  sub20: "Sub-20",
  pro: "Profissional",
};

/**
 * Quantos jovens entram no sub-15 do clube por temporada — modulado pelo
 * rating: clube grande tem mais base, capta mais. Faixa 2..6.
 */
function intakeSize(teamRating: number): number {
  const min = 2;
  const max = 6;
  const base = min + Math.round(teamRating * (max - min));
  // Pequeno jitter — clube tier alto pode pegar 1 a menos, pequeno pode pegar 1 a mais.
  const jitter = Math.random() < 0.4 ? (Math.random() < 0.5 ? -1 : 1) : 0;
  return Math.max(min, Math.min(max, base + jitter));
}

/**
 * Distribuição de potential com cauda longa. A chance de joia escala com o
 * rating do clube (1% pra clube pequeno, ~12% pra elite mundial).
 */
function rollYouthPotential(teamRating: number): number {
  const joiaChance = 0.01 + teamRating * 0.11;
  const promessaChance = 0.20 + teamRating * 0.10;
  const r = Math.random();
  if (r < joiaChance) {
    // Joia: 82..90 (raro chegar acima)
    return 82 + Math.floor(Math.random() * 9);
  }
  if (r < joiaChance + promessaChance) {
    // Promessa: 70..82
    return 70 + Math.floor(Math.random() * 13);
  }
  // Regular: 55..70
  return 55 + Math.floor(Math.random() * 16);
}

/** OVR inicial baixo, espelho da idade — sub-15 começa entre 40-52. */
function rollInitialOverall(potential: number): number {
  // Garante que ovr inicial nunca encosta no potential.
  const rawCap = Math.min(52, potential - 8);
  const min = 40;
  const max = Math.max(min + 1, rawCap);
  return min + Math.floor(Math.random() * (max - min + 1));
}

function rollGrowthRate(): number {
  // 0.5 a 1.5, viés normal centrado em 1.0.
  return Math.max(0.5, Math.min(1.5, 0.7 + Math.random() * 0.7));
}

interface YouthBuildInput {
  saveId: string;
  clubId: string;
  teamRating: number;
  country: string;
  currentDate: number;
  category: PlayerCategory;
}

function buildYouthPlayer(input: YouthBuildInput): Player {
  const potential = rollYouthPotential(input.teamRating);
  const overall = rollInitialOverall(potential);
  const position = POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
  const age = CATEGORY_AGE[input.category];
  const name = randomYouthName(input.country);
  const physique = rollPhysique();
  return {
    id: crypto.randomUUID(),
    saveId: input.saveId,
    clubId: input.clubId,
    name,
    nationality: defaultNationality(input.country),
    position,
    overall,
    rit: clamp(overall + Math.round((Math.random() - 0.5) * 8), 20, 99),
    fin: clamp(overall + Math.round((Math.random() - 0.5) * 8), 20, 99),
    pas: clamp(overall + Math.round((Math.random() - 0.5) * 8), 20, 99),
    con: clamp(overall + Math.round((Math.random() - 0.5) * 8), 20, 99),
    def: clamp(overall + Math.round((Math.random() - 0.5) * 8), 20, 99),
    fis: clamp(overall + Math.round((Math.random() - 0.5) * 8), 20, 99),
    gl: position === "GK"
      ? clamp(overall + 5, 20, 99)
      : clamp(overall - 30, 20, 99),
    age,
    retirementAge: 35 + Math.floor(Math.random() * 8),
    potential,
    createdAt: input.currentDate,
    salary: 0,
    contractUntil: 0,
    category: input.category,
    growthRate: rollGrowthRate(),
    physique,
    injuryProneness: rollInjuryProneness(physique),
    recoverySpeed: rollRecoverySpeed(physique),
    stamina: rollStamina(overall),
    condition: 100,
    injury: null,
    fatigueLoad: 0,
    injuriesThisSeason: 0,
  };
}

/**
 * Gera os novos jovens da pré-temporada para um clube. Insere direto no
 * banco. Devolve a lista para quem quiser logar / notificar.
 */
export async function generateYouthIntake(
  input: YouthIntakeInput,
): Promise<Player[]> {
  const count = intakeSize(input.teamRating);
  const players: Player[] = [];
  for (let i = 0; i < count; i++) {
    players.push(
      buildYouthPlayer({
        saveId: input.saveId,
        clubId: input.clubId,
        teamRating: input.teamRating,
        country: input.country,
        currentDate: input.currentDate,
        category: "sub15",
      }),
    );
  }
  if (players.length > 0) {
    await db.players.bulkAdd(players);
  }
  return players;
}

interface DevelopInput {
  saveId: string;
}

/**
 * Evolui jogadores das categorias de base. Fórmula:
 *   ganho = baseGrowth × growthRate × ageFactor × (1 - currentOvr/potential)
 * Quanto mais perto do potential, menor o ganho. Profissionais NÃO entram
 * aqui — eles têm a `applyPlayerDevelopment` baseada em forma/minutagem.
 */
export async function developYouthPlayers(input: DevelopInput): Promise<void> {
  const all = await db.players.where({ saveId: input.saveId }).toArray();
  const updated: Player[] = [];

  for (const p of all) {
    if (categoryOf(p) === "pro") continue;
    const ceiling = p.potential ?? p.overall;
    if (p.overall >= ceiling) continue;
    const growthRate = p.growthRate ?? 1.0;
    const baseGrowth = 4.5;
    const ageFactor = youthAgeFactor(p.age);
    const headroom = Math.max(0, 1 - p.overall / ceiling);
    let raw = baseGrowth * growthRate * ageFactor * headroom;
    raw *= 0.85 + Math.random() * 0.3;
    const intGrowth = Math.max(0, Math.round(raw));
    if (intGrowth === 0) continue;
    const newOvr = Math.min(ceiling, p.overall + intGrowth);
    if (newOvr === p.overall) continue;
    const realGrowth = newOvr - p.overall;
    updated.push({
      ...p,
      overall: newOvr,
      rit: clamp(p.rit + realGrowth, 20, 99),
      fin: clamp(p.fin + realGrowth, 20, 99),
      pas: clamp(p.pas + realGrowth, 20, 99),
      con: clamp(p.con + realGrowth, 20, 99),
      def: clamp(p.def + realGrowth, 20, 99),
      fis: clamp(p.fis + realGrowth, 20, 99),
      gl: clamp(p.gl + realGrowth, 20, 99),
    });
  }

  if (updated.length > 0) {
    await db.players.bulkPut(updated);
  }
}

function youthAgeFactor(age: number): number {
  if (age <= 15) return 1.4;
  if (age <= 17) return 1.2;
  if (age <= 19) return 1.0;
  return 0.7;
}

interface AgePromoteInput {
  saveId: string;
  date: number;
  userClubId: string;
}

/**
 * Aniversário coletivo no fim de temporada: todo player ganha +1 idade.
 * Promove categorias por idade e descarta sub-20 que não atingem o
 * threshold do clube na hora de virar profissional.
 */
export async function ageAndPromoteYouthPlayers(
  input: AgePromoteInput,
): Promise<void> {
  const all = await db.players.where({ saveId: input.saveId }).toArray();
  if (all.length === 0) return;

  const proSquadByClub = new Map<string, Player[]>();
  for (const p of all) {
    if (categoryOf(p) !== "pro") continue;
    const list = proSquadByClub.get(p.clubId) ?? [];
    list.push(p);
    proSquadByClub.set(p.clubId, list);
  }
  const ratingByClub = new Map<string, number>();

  const toUpdate: Player[] = [];
  const toDelete: string[] = [];
  const notifications: {
    title: string;
    body: string;
    type: "transfer";
  }[] = [];

  for (const p of all) {
    const newAge = p.age + 1;
    let category = categoryOf(p);

    if (category !== "pro") {
      const maxAge = CATEGORY_MAX_AGE[category];
      const next = NEXT_CATEGORY[category];
      if (newAge > maxAge && next) {
        if (next === "pro") {
          let rating = ratingByClub.get(p.clubId);
          if (rating == null) {
            rating = clubRating(p.clubId);
            ratingByClub.set(p.clubId, rating);
          }
          const threshold = Math.round(45 + rating * 30);
          if (p.overall < threshold) {
            toDelete.push(p.id);
            if (p.clubId === input.userClubId) {
              notifications.push({
                type: "transfer",
                title: `${p.name} dispensado da base`,
                body: `Sub-20 sem espaço no profissional · OVR ${p.overall}`,
              });
            }
            continue;
          }
          category = "pro";
          if (p.clubId === input.userClubId) {
            notifications.push({
              type: "transfer",
              title: `${p.name} promovido ao profissional`,
              body: `Sub-20 → Pro · OVR ${p.overall}`,
            });
          }
        } else {
          category = next;
        }
      }
    }

    if (category !== "pro" && newAge >= 16 && (p.potential ?? 0) >= 78) {
      const proSquad = proSquadByClub.get(p.clubId) ?? [];
      const pos = proSquad.filter((x) => x.position === p.position);
      const posAvg =
        pos.length > 0
          ? pos.reduce((s, x) => s + x.overall, 0) / pos.length
          : 0;
      if (posAvg > 0 && p.overall >= posAvg) {
        category = "pro";
        if (p.clubId === input.userClubId) {
          notifications.push({
            type: "transfer",
            title: `${p.name} antecipa subida ao profissional`,
            body: `Joia (${p.overall} OVR) já é melhor que a média da posição`,
          });
        }
      }
    }

    toUpdate.push({ ...p, age: newAge, category });
  }

  if (toDelete.length > 0) await db.players.bulkDelete(toDelete);
  if (toUpdate.length > 0) await db.players.bulkPut(toUpdate);
  for (const n of notifications) {
    await pushNotification({
      saveId: input.saveId,
      date: input.date,
      type: n.type,
      title: n.title,
      body: n.body,
    });
  }
}

function clubRating(clubId: string): number {
  const club = findClubAnywhere(clubId);
  return club?.rating ?? 0.4;
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

const YOUTH_FIRST_NAMES = [
  "Kauã",
  "Davi",
  "Yuri",
  "Lucca",
  "Ryan",
  "Gabriel",
  "Vitor",
  "Bernardo",
  "Théo",
  "Heitor",
  "Pedro",
  "Mateus",
  "Enzo",
  "Arthur",
  "Joaquim",
  "Rafael",
  "Henrique",
  "Murilo",
  "Bruno",
  "Caio",
  "Wesley",
  "Estêvão",
  "Endrick",
  "Iago",
  "Talles",
];

const YOUTH_LAST_NAMES = [
  "Silva",
  "Souza",
  "Pereira",
  "Costa",
  "Lima",
  "Rocha",
  "Oliveira",
  "Santos",
  "Cruz",
  "Andrade",
  "Mendes",
  "Pinto",
  "Cardoso",
  "Aguiar",
  "Vieira",
  "Moura",
  "Lopes",
  "Bento",
  "Henrique",
  "Reis",
];

function randomYouthName(_country: string): string {
  const first =
    YOUTH_FIRST_NAMES[Math.floor(Math.random() * YOUTH_FIRST_NAMES.length)];
  const last =
    YOUTH_LAST_NAMES[Math.floor(Math.random() * YOUTH_LAST_NAMES.length)];
  return `${first} ${last}`;
}

function defaultNationality(country: string): string {
  if (country === "Brasil") return "BR";
  if (country === "Argentina") return "AR";
  if (country === "Uruguai") return "UY";
  if (country === "Chile") return "CL";
  return "BR";
}

export function clubLeagueRating(club: Club | undefined): number {
  return club?.rating ?? 0.4;
}
