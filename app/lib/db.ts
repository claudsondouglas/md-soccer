import Dexie, { type EntityTable } from "dexie";
import type { Formation } from "./leagues";

export interface TeamLineup {
  GK: string[];
  DF: string[];
  MF: string[];
  FW: string[];
}

export interface Save {
  id: string;
  name: string;
  currentDate: number;
  createdAt: number;
  updatedAt: number;
  midSeasonAiYear?: number;
  /** Última data UTC em que rodou um pregão de transferências da IA. */
  lastAiTransferDate?: number;
}

export interface Team {
  id: string;
  saveId: string;
  leagueId: string;
  clubId: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  createdAt: number;
  formation?: Formation;
  lineup?: TeamLineup;
  /** Preço do ingresso definido pelo usuário (R$, 0–500). Sobrescreve o cálculo automático. */
  ticketPrice?: number;
}

export type MatchEventType =
  | "goal"
  | "big_chance"
  | "save"
  | "post"
  | "offside"
  | "shot_off"
  | "yellow_card"
  | "red_card"
  | "substitution";

export interface MatchEvent {
  type: MatchEventType;
  minute: number;
  side: "home" | "away";
  scorerId: string;
  assistId: string | null;
}

export interface MatchPlayerRating {
  playerId: string;
  rating: number;
  goals: number;
  assists: number;
}

export type Competition = "league" | "cup";

export interface Match {
  id: string;
  saveId: string;
  leagueId: string;
  round: number;
  date: number;
  kickoffMinutes?: number;
  homeClubId: string;
  awayClubId: string;
  homeScore: number | null;
  awayScore: number | null;
  played: boolean;
  events?: MatchEvent[];
  ratings?: MatchPlayerRating[];
  stoppage?: number;
  competition?: Competition;
  cupRound?: number;
  cupRoundLabel?: string;
  cupLeg?: number;
  /** Total fans in attendance (home + away). */
  attendance?: number;
  /** Stadium capacity used for this match. */
  capacity?: number;
}

export type NotificationType =
  | "transfer"
  | "draw"
  | "match"
  | "system"
  | "sponsor_offer"
  | "transfer_offer";

export interface Notification {
  id: string;
  saveId: string;
  date: number;
  type: NotificationType;
  title: string;
  body?: string;
  read?: boolean;
  /** Quando true, o calendário fica travado até o usuário responder. */
  requiresAction?: boolean;
  /** Marcado true quando o usuário toma uma decisão sobre a ação. */
  actionResolved?: boolean;
  /** Rota interna para resolver a ação (ex.: página de patrocínios). */
  actionLink?: string;
  /** Quando aplicável, vincula a uma oferta de patrocínio específica. */
  offerId?: string;
}

export interface FinanceEntry {
  id: string;
  saveId: string;
  year: number;
  type:
    | "annual_revenue"
    | "expense"
    | "transfer_in"
    | "transfer_out"
    | "prize"
    | "wages"
    | "gate"
    | "travel";
  description: string;
  amount: number;
  createdAt: number;
}

export interface ClubFinance {
  id: string;
  saveId: string;
  clubId: string;
  cash: number;
}

export interface Transfer {
  id: string;
  saveId: string;
  date: number;
  playerId: string;
  playerName: string;
  fromClubId: string;
  toClubId: string;
  amount: number;
}

/**
 * Proposta de compra feita pela IA ao clube do usuário. O usuário decide
 * via carta (notificação) se aceita, recusa ou deixa expirar.
 */
export interface TransferOffer {
  id: string;
  saveId: string;
  date: number;
  expiresAt: number;
  playerId: string;
  playerName: string;
  fromClubId: string;
  toClubId: string;
  amount: number;
  salary: number;
  durationYears: number;
}

export type ScoutKnowledge = 0 | 1 | 2 | 3;

export interface ScoutReport {
  id: string;
  saveId: string;
  /** Quem tem o relatório. */
  clubId: string;
  playerId: string;
  knowledgeLevel: ScoutKnowledge;
  /** OVR percebido (com ruído). Igual ao real apenas no nível 3. */
  perceivedOverall?: number;
  /** Potential percebido (com ruído). Igual ao real apenas no nível 3. */
  perceivedPotential?: number;
  lastUpdated: number;
}

export interface Scout {
  id: string;
  saveId: string;
  clubId: string;
  name: string;
  age: number;
  /** Qualidade técnica do olho (1-100). */
  ability: number;
  /** Sobe com missões concluídas (1-100). */
  experience: number;
  /** Folha mensal em R$. */
  salary: number;
  contractUntil: number;
  status: "idle" | "on_mission";
  /** id da missão ativa quando status === "on_mission". */
  currentMissionId?: string;
}

export type ScoutMissionType = "region";

export interface ScoutMission {
  id: string;
  saveId: string;
  scoutId: string;
  clubId: string;
  type: ScoutMissionType;
  /** Para 'region': nome do país (ex.: "Argentina"). */
  target: string;
  startedAt: number;
  endsAt: number;
  status: "in_progress" | "completed";
  /** Resultados: ids de jogadores descobertos. Preenchido ao completar. */
  resultPlayerIds?: string[];
  /** Custo da missão (viagem) em R$. */
  cost: number;
}

export interface LeagueComposition {
  id: string;
  saveId: string;
  leagueId: string;
  clubIds: string[];
}

export interface ClubFans {
  id: string;
  saveId: string;
  clubId: string;
  /** Fiéis: amam o clube, crescem/diminuem muito devagar. */
  loyal: number;
  /** Adeptos atraídos por títulos — vêm com taças, vão embora em jejum. */
  trophy: number;
  /** Modinha: voláteis, seguem a fase do clube. */
  bandwagon: number;
}

export type CompetitionId = "league" | "cup" | "libertadores";

export interface CompetitionEnrollment {
  id: string;
  saveId: string;
  clubId: string;
  competitionId: CompetitionId;
  /**
   * Liga onde a competição é disputada. Copa nacional usa o id da liga do
   * clube; Libertadores usa LIBERTADORES_LEAGUE_ID.
   */
  leagueId: string;
  year: number;
  name: string;
  createdAt: number;
}

export type SponsorSlot =
  | "material"
  | "master"
  | "sleeve_right"
  | "sleeve_left"
  | "shorts"
  | "collar";

export type SponsorTier = "elite" | "premium" | "mid" | "low";

export interface Sponsorship {
  id: string;
  saveId: string;
  clubId: string;
  slot: SponsorSlot;
  brandId: string;
  brandName: string;
  tier: SponsorTier;
  annualValue: number;
  yearSigned: number;
  durationYears: number;
}

export interface SponsorOffer {
  id: string;
  saveId: string;
  clubId: string;
  slot: SponsorSlot;
  brandId: string;
  brandName: string;
  tier: SponsorTier;
  annualValue: number;
  durationYears: number;
  /** Year the offer was generated; expires automatically next season. */
  yearOffered: number;
  /** Timestamp UTC: a partir desta data a oferta expira. */
  expiresAt?: number;
  /** True quando o usuário gerou a oferta procurando ativamente. */
  searched?: boolean;
  /** True quando é uma proposta de renovação do antigo patrocinador. */
  isRenewal?: boolean;
}

export type PlayerPosition = "GK" | "DF" | "MF" | "FW";

export type PlayerCategory = "sub15" | "sub17" | "sub20" | "pro";

export type Physique = "fragil" | "normal" | "resistente" | "durao";

export type InjuryType = "fadiga" | "contusao" | "grave" | "cronica";

export interface InjuryState {
  type: InjuryType;
  /** Duração total sorteada (em dias) — fica fixa pra exibir progresso. */
  severity: number;
  /** Dias restantes de afastamento. */
  daysRemaining: number;
  /** Timestamp UTC em que ocorreu. */
  occurredAt: number;
}

export interface Player {
  id: string;
  saveId: string;
  clubId: string;
  name: string;
  nationality?: string;
  position: PlayerPosition;
  overall: number;
  rit: number;
  fin: number;
  pas: number;
  con: number;
  def: number;
  fis: number;
  gl: number;
  age: number;
  retirementAge: number;
  /** Maximum overall the player can reach during their career. */
  potential?: number;
  createdAt: number;
  listed?: boolean;
  /** Number of upcoming matches the player must miss (red card / accumulated yellows). */
  suspensionGames?: number;
  /** Salário anual em R$. */
  salary: number;
  /** Timestamp UTC do fim do contrato. */
  contractUntil: number;
  /**
   * Categoria. Ausente equivale a "pro" — opcional pra compatibilidade com
   * saves anteriores ao sistema de base.
   */
  category?: PlayerCategory;
  /** Multiplicador 0.5..1.5 sobre a fórmula de evolução das categorias. */
  growthRate?: number;
  /** Arquétipo físico: fixo no nascimento. Default 'normal' quando ausente. */
  physique?: Physique;
  /** 0.5..1.5: multiplicador da chance de lesão. */
  injuryProneness?: number;
  /** 0.7..1.3: multiplicador da velocidade de recuperação de lesão. */
  recoverySpeed?: number;
  /** 0..100: fôlego permanente (separado do estado diário `condition`). */
  stamina?: number;
  /** 0..100: estado dinâmico de frescor. Default 100. */
  condition?: number;
  /** Lesão atual (ou null/undefined quando saudável). */
  injury?: InjuryState | null;
  /** Acumulador de carga aguda dos últimos dias — feeds risco de lesão. */
  fatigueLoad?: number;
  /** Quantas lesões o jogador teve nesta temporada (memória pra crônica). */
  injuriesThisSeason?: number;
}

export const SEASON_START = Date.UTC(2026, 1, 1);

export const db = new Dexie("soccer") as Dexie & {
  saves: EntityTable<Save, "id">;
  teams: EntityTable<Team, "id">;
  matches: EntityTable<Match, "id">;
  players: EntityTable<Player, "id">;
  finance: EntityTable<FinanceEntry, "id">;
  clubFinance: EntityTable<ClubFinance, "id">;
  transfers: EntityTable<Transfer, "id">;
  notifications: EntityTable<Notification, "id">;
  leagueCompositions: EntityTable<LeagueComposition, "id">;
  clubFans: EntityTable<ClubFans, "id">;
  sponsorships: EntityTable<Sponsorship, "id">;
  sponsorOffers: EntityTable<SponsorOffer, "id">;
  enrollments: EntityTable<CompetitionEnrollment, "id">;
  transferOffers: EntityTable<TransferOffer, "id">;
  scouts: EntityTable<Scout, "id">;
  scoutReports: EntityTable<ScoutReport, "id">;
  scoutMissions: EntityTable<ScoutMission, "id">;
};

db.version(1).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, name",
});

db.version(2)
  .stores({
    saves: "id, name, updatedAt",
    teams: "id, saveId, leagueId, clubId",
  })
  .upgrade((tx) => tx.table("teams").clear());

db.version(3)
  .stores({
    saves: "id, name, updatedAt",
    teams: "id, saveId, leagueId, clubId",
    matches: "id, saveId, [saveId+date], [saveId+round]",
  })
  .upgrade(async (tx) => {
    await tx
      .table("saves")
      .toCollection()
      .modify((s) => {
        if (s.currentDate == null) s.currentDate = SEASON_START;
      });
  });

db.version(4).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
});

db.version(5).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
});

db.version(6).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
  clubFinance: "id, saveId, clubId, [saveId+clubId]",
  transfers: "id, saveId, [saveId+date]",
});

db.version(7).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
  clubFinance: "id, saveId, clubId, [saveId+clubId]",
  transfers: "id, saveId, [saveId+date]",
  notifications: "id, saveId, [saveId+date], read",
});

db.version(8).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
  clubFinance: "id, saveId, clubId, [saveId+clubId]",
  transfers: "id, saveId, [saveId+date]",
  notifications: "id, saveId, [saveId+date], read",
  leagueCompositions: "id, saveId, [saveId+leagueId]",
});

db.version(9).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
  clubFinance: "id, saveId, clubId, [saveId+clubId]",
  transfers: "id, saveId, [saveId+date]",
  notifications: "id, saveId, [saveId+date], read",
  leagueCompositions: "id, saveId, [saveId+leagueId]",
  clubFans: "id, saveId, [saveId+clubId]",
});

db.version(10).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
  clubFinance: "id, saveId, clubId, [saveId+clubId]",
  transfers: "id, saveId, [saveId+date]",
  notifications: "id, saveId, [saveId+date], read",
  leagueCompositions: "id, saveId, [saveId+leagueId]",
  clubFans: "id, saveId, [saveId+clubId]",
  sponsorships: "id, saveId, [saveId+clubId], [saveId+clubId+slot]",
  sponsorOffers: "id, saveId, [saveId+clubId], [saveId+clubId+slot]",
});

db.version(11).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
  clubFinance: "id, saveId, clubId, [saveId+clubId]",
  transfers: "id, saveId, [saveId+date]",
  notifications: "id, saveId, [saveId+date], read",
  leagueCompositions: "id, saveId, [saveId+leagueId]",
  clubFans: "id, saveId, [saveId+clubId]",
  sponsorships: "id, saveId, [saveId+clubId], [saveId+clubId+slot]",
  sponsorOffers: "id, saveId, [saveId+clubId], [saveId+clubId+slot]",
  enrollments:
    "id, saveId, [saveId+year], [saveId+clubId+year], [saveId+year+competitionId]",
});

db.version(12).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
  clubFinance: "id, saveId, clubId, [saveId+clubId]",
  transfers: "id, saveId, [saveId+date]",
  notifications: "id, saveId, [saveId+date], read",
  leagueCompositions: "id, saveId, [saveId+leagueId]",
  clubFans: "id, saveId, [saveId+clubId]",
  sponsorships: "id, saveId, [saveId+clubId], [saveId+clubId+slot]",
  sponsorOffers: "id, saveId, [saveId+clubId], [saveId+clubId+slot]",
  enrollments:
    "id, saveId, [saveId+year], [saveId+clubId+year], [saveId+year+competitionId]",
  transferOffers: "id, saveId, [saveId+date], [saveId+playerId]",
});

db.version(13).stores({
  saves: "id, name, updatedAt",
  teams: "id, saveId, leagueId, clubId",
  matches: "id, saveId, [saveId+date], [saveId+round]",
  players: "id, saveId, clubId, [saveId+clubId], position",
  finance: "id, saveId, [saveId+year], year",
  clubFinance: "id, saveId, clubId, [saveId+clubId]",
  transfers: "id, saveId, [saveId+date]",
  notifications: "id, saveId, [saveId+date], read",
  leagueCompositions: "id, saveId, [saveId+leagueId]",
  clubFans: "id, saveId, [saveId+clubId]",
  sponsorships: "id, saveId, [saveId+clubId], [saveId+clubId+slot]",
  sponsorOffers: "id, saveId, [saveId+clubId], [saveId+clubId+slot]",
  enrollments:
    "id, saveId, [saveId+year], [saveId+clubId+year], [saveId+year+competitionId]",
  transferOffers: "id, saveId, [saveId+date], [saveId+playerId]",
  scouts: "id, saveId, [saveId+clubId], status",
  scoutReports:
    "id, saveId, [saveId+clubId], [saveId+clubId+playerId], playerId",
  scoutMissions: "id, saveId, [saveId+clubId], scoutId, status",
});

export function hasTable(name: string): boolean {
  return db.tables.some((t) => t.name === name);
}

export async function safeReadLeagueComposition(
  saveId: string,
  leagueId: string,
): Promise<LeagueComposition | null> {
  if (!hasTable("leagueCompositions")) return null;
  try {
    return (
      (await db.leagueCompositions
        .where("[saveId+leagueId]")
        .equals([saveId, leagueId])
        .first()) ?? null
    );
  } catch {
    return null;
  }
}

export async function safeReadAllCompositions(
  saveId: string,
): Promise<LeagueComposition[]> {
  if (!hasTable("leagueCompositions")) return [];
  try {
    return await db.leagueCompositions.where({ saveId }).toArray();
  } catch {
    return [];
  }
}

/**
 * Wipes the IndexedDB so the schema rebuilds from scratch on next open.
 * Useful as an escape hatch for users stuck on an old schema or after a
 * NotFoundError on an object store.
 */
export async function resetDatabase(): Promise<void> {
  try {
    await db.delete();
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  } catch (err) {
    console.error("Failed to reset database", err);
  }
}

if (typeof window !== "undefined") {
  (
    window as unknown as { soccerResetDatabase?: typeof resetDatabase }
  ).soccerResetDatabase = resetDatabase;
}
