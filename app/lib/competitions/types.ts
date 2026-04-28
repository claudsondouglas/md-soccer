import type { Match, NotificationType } from "../db";
import type { League } from "../leagues";

export interface CompetitionContext {
  saveId: string;
  league: League;
  clubIds: string[];
  year: number;
  userClubId: string;
  currentDate: number;
  /** IDs dos 18 participantes da Libertadores deste ano (quando aplicável). */
  libertadoresClubIds?: string[];
}

export interface ClubPayment {
  clubId: string;
  amount: number;
  description: string;
  year: number;
}

export interface QueuedNotification {
  type: NotificationType;
  title: string;
  body?: string;
}

export interface CompetitionResult {
  newMatches?: Match[];
  payments?: ClubPayment[];
  notifications?: QueuedNotification[];
}

export interface CompetitionStrategy {
  id: string;
  name: string;
  generateSeason(ctx: CompetitionContext): Match[];
  afterAdvance(ctx: CompetitionContext, target: number): Promise<CompetitionResult>;
  onSeasonEnd(ctx: CompetitionContext): Promise<CompetitionResult>;
}

export const EMPTY_RESULT: CompetitionResult = {};
