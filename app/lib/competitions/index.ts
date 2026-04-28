import { CupCompetition } from "./cup";
import { LeagueCompetition } from "./league";
import type { CompetitionStrategy } from "./types";

export const COMPETITIONS: CompetitionStrategy[] = [
  new LeagueCompetition(),
  new CupCompetition(),
];

export { CUP_FINAL_ROUND, CUP_ROUNDS, cupRoundLabel } from "./cup";
export type {
  ClubPayment,
  CompetitionContext,
  CompetitionResult,
  CompetitionStrategy,
  QueuedNotification,
} from "./types";
