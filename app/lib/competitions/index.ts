import { CupCompetition } from "./cup";
import { LeagueCompetition } from "./league";
import { LibertadoresCompetition } from "./libertadores";
import type { CompetitionStrategy } from "./types";

export const COMPETITIONS: CompetitionStrategy[] = [
  new LeagueCompetition(),
  new CupCompetition(),
  new LibertadoresCompetition(),
];

export {
  LIB_CHAMPION_PRIZE,
  LIB_PARTICIPATION_PRIZE,
  LIB_RUNNER_UP_PRIZE,
  LibertadoresCompetition,
} from "./libertadores";

export {
  CUP_FINAL_ROUND,
  CUP_ROUNDS,
  cupNameForCountry,
  cupRoundLabel,
} from "./cup";
export type {
  ClubPayment,
  CompetitionContext,
  CompetitionResult,
  CompetitionStrategy,
  QueuedNotification,
} from "./types";
