import { db } from "../db";
import { formatCompact } from "../finance";
import { leaguePrize } from "../prizes";
import { generateCalendar } from "../schedule";
import { computeStandings } from "../standings";
import {
  EMPTY_RESULT,
  type CompetitionContext,
  type CompetitionResult,
  type CompetitionStrategy,
} from "./types";

export class LeagueCompetition implements CompetitionStrategy {
  id = "league";
  name = "Brasileirão Série A";

  generateSeason(ctx: CompetitionContext) {
    return generateCalendar({
      saveId: ctx.saveId,
      league: ctx.league,
      clubIds: ctx.clubIds,
      year: ctx.year,
    });
  }

  async afterAdvance(): Promise<CompetitionResult> {
    return EMPTY_RESULT;
  }

  async onSeasonEnd(ctx: CompetitionContext): Promise<CompetitionResult> {
    const leagueMatches = await db.matches
      .where({ saveId: ctx.saveId })
      .filter((m) => m.competition !== "cup")
      .toArray();
    const standings = computeStandings(leagueMatches, ctx.clubIds);

    const result: CompetitionResult = {
      payments: [],
      notifications: [],
    };

    standings.forEach((row, i) => {
      const position = i + 1;
      const amount = leaguePrize(ctx.league, position);
      if (amount > 0) {
        result.payments!.push({
          clubId: row.clubId,
          amount,
          description: `${ctx.league.name} ${ctx.year} · ${position}º lugar`,
          year: ctx.year,
        });
      }
    });

    const myPos =
      standings.findIndex((r) => r.clubId === ctx.userClubId) + 1;
    if (myPos > 0) {
      const myPrize = leaguePrize(ctx.league, myPos);
      result.notifications!.push({
        type: "system",
        title: `${ctx.league.name} ${ctx.year}: ${myPos}º lugar`,
        body:
          myPrize > 0
            ? `Premiação ${formatCompact(myPrize)}`
            : "Sem premiação",
      });
    }

    return result;
  }
}
