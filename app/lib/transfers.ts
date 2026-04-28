import {
  db,
  type FinanceEntry,
  type Match,
  type Player,
  type PlayerPosition,
  type Transfer,
} from "./db";
import { findClub, findClubAnywhere, type Club, type League } from "./leagues";
import { formatCompact } from "./finance";
import { pushNotification } from "./notifications";
import { effectivePrice } from "./values";
import { contractEndAt, expectedSalary } from "./salary";

const POSITION_SLOTS: Record<PlayerPosition, number> = {
  GK: 3,
  DF: 8,
  MF: 7,
  FW: 5,
};
const POSITIONS: PlayerPosition[] = ["GK", "DF", "MF", "FW"];
const POOR_FORM_THRESHOLD = 6.0;
const FORM_MIN_MATCHES = 3;
const POSITION_GAP_TRIGGER = 3;
const MIN_SQUAD_SIZE = 18;

export interface ExecuteTransferInput {
  saveId: string;
  player: Player;
  fromClubId: string;
  toClubId: string;
  amount: number;
  date: number;
  userClubId: string | null;
  leagueId?: string;
  /** Salário anual (R$) acordado com o jogador no novo clube. */
  salary: number;
  /** Timestamp UTC do fim do novo contrato. */
  contractUntil: number;
}

export async function executeTransfer(
  input: ExecuteTransferInput,
): Promise<void> {
  const isUserBuyer = input.userClubId === input.toClubId;
  const isUserSeller = input.userClubId === input.fromClubId;
  const year = new Date(input.date).getUTCFullYear();

  await db.transaction(
    "rw",
    [db.players, db.clubFinance, db.transfers, db.finance],
    async () => {
      await db.players.update(input.player.id, {
        clubId: input.toClubId,
        listed: false,
        salary: input.salary,
        contractUntil: input.contractUntil,
      });

      if (isUserBuyer) {
        const entry: FinanceEntry = {
          id: crypto.randomUUID(),
          saveId: input.saveId,
          year,
          type: "transfer_out",
          description: `Compra de ${input.player.name}`,
          amount: -input.amount,
          createdAt: input.date,
        };
        await db.finance.add(entry);
      } else {
        const buyer = await db.clubFinance
          .where("[saveId+clubId]")
          .equals([input.saveId, input.toClubId])
          .first();
        if (buyer) {
          await db.clubFinance.update(buyer.id, {
            cash: buyer.cash - input.amount,
          });
        }
      }

      if (isUserSeller) {
        const entry: FinanceEntry = {
          id: crypto.randomUUID(),
          saveId: input.saveId,
          year,
          type: "transfer_in",
          description: `Venda de ${input.player.name}`,
          amount: input.amount,
          createdAt: input.date,
        };
        await db.finance.add(entry);
      } else {
        const seller = await db.clubFinance
          .where("[saveId+clubId]")
          .equals([input.saveId, input.fromClubId])
          .first();
        if (seller) {
          await db.clubFinance.update(seller.id, {
            cash: seller.cash + input.amount,
          });
        }
      }

      const transfer: Transfer = {
        id: crypto.randomUUID(),
        saveId: input.saveId,
        date: input.date,
        playerId: input.player.id,
        playerName: input.player.name,
        fromClubId: input.fromClubId,
        toClubId: input.toClubId,
        amount: input.amount,
      };
      await db.transfers.add(transfer);
    },
  );

  if ((isUserBuyer || isUserSeller) && input.leagueId) {
    const otherClubId = isUserBuyer ? input.fromClubId : input.toClubId;
    const otherClub =
      findClub(input.leagueId, otherClubId) ?? findClubAnywhere(otherClubId);
    const action = isUserBuyer ? "Contratação" : "Venda";
    const preposition = isUserBuyer ? "de" : "para";
    await pushNotification({
      saveId: input.saveId,
      date: input.date,
      type: "transfer",
      title: `${action}: ${input.player.name}`,
      body: `${preposition} ${otherClub?.name ?? otherClubId} · ${formatCompact(input.amount)}`,
    });
  }
}

interface ClubAnalysis {
  clubId: string;
  rating: number;
  squad: Player[];
  posAvg: Record<PlayerPosition, number>;
  posCount: Record<PlayerPosition, number>;
  overallAvg: number;
  weakPositions: PlayerPosition[];
  overstockedPositions: PlayerPosition[];
  sellCandidates: Player[];
}

function computePlayerForms(matches: Match[]): Map<string, number> {
  const acc = new Map<string, { sum: number; count: number }>();
  for (const m of matches) {
    if (!m.played || !m.ratings) continue;
    for (const r of m.ratings) {
      const cur = acc.get(r.playerId) ?? { sum: 0, count: 0 };
      cur.sum += r.rating;
      cur.count += 1;
      acc.set(r.playerId, cur);
    }
  }
  const result = new Map<string, number>();
  for (const [id, v] of acc) {
    if (v.count >= FORM_MIN_MATCHES) {
      result.set(id, v.sum / v.count);
    }
  }
  return result;
}

function analyzeClub(
  clubId: string,
  rating: number,
  squad: Player[],
  forms: Map<string, number>,
): ClubAnalysis {
  const posCount: Record<PlayerPosition, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  const posSum: Record<PlayerPosition, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const p of squad) {
    posCount[p.position] += 1;
    posSum[p.position] += p.overall;
  }
  const posAvg: Record<PlayerPosition, number> = {
    GK: posCount.GK > 0 ? posSum.GK / posCount.GK : 0,
    DF: posCount.DF > 0 ? posSum.DF / posCount.DF : 0,
    MF: posCount.MF > 0 ? posSum.MF / posCount.MF : 0,
    FW: posCount.FW > 0 ? posSum.FW / posCount.FW : 0,
  };
  const overallAvg =
    squad.length > 0
      ? squad.reduce((s, p) => s + p.overall, 0) / squad.length
      : 0;

  const weakPositions = POSITIONS.filter(
    (pos) =>
      posCount[pos] < POSITION_SLOTS[pos] ||
      posAvg[pos] < overallAvg - POSITION_GAP_TRIGGER,
  );
  const overstockedPositions = POSITIONS.filter(
    (pos) => posCount[pos] > POSITION_SLOTS[pos] + 1,
  );

  const sellCandidates = squad.filter((p) => {
    const form = forms.get(p.id);
    const poorForm = form !== undefined && form < POOR_FORM_THRESHOLD;
    const overstocked = overstockedPositions.includes(p.position);
    return poorForm || overstocked;
  });

  return {
    clubId,
    rating,
    squad,
    posAvg,
    posCount,
    overallAvg,
    weakPositions,
    overstockedPositions,
    sellCandidates,
  };
}

export async function runAiTransferRound(input: {
  saveId: string;
  date: number;
  league: League;
  clubIds: string[];
  userClubId: string;
}): Promise<number> {
  const finances = await db.clubFinance
    .where({ saveId: input.saveId })
    .toArray();
  const cashByClub = new Map(finances.map((f) => [f.clubId, f.cash]));

  const allPlayers = await db.players
    .where({ saveId: input.saveId })
    .toArray();
  const playersByClub = new Map<string, Player[]>();
  for (const p of allPlayers) {
    const list = playersByClub.get(p.clubId) ?? [];
    list.push(p);
    playersByClub.set(p.clubId, list);
  }

  const matches = await db.matches.where({ saveId: input.saveId }).toArray();
  const forms = computePlayerForms(matches);

  const leagueClubs: Club[] = input.clubIds
    .map((id) => findClubAnywhere(id))
    .filter((c): c is Club => Boolean(c));
  const aiClubs = leagueClubs.filter((c) => c.id !== input.userClubId);
  const ratingByClub = new Map(leagueClubs.map((c) => [c.id, c.rating]));

  function rebuildAnalysis(clubId: string): ClubAnalysis {
    return analyzeClub(
      clubId,
      ratingByClub.get(clubId) ?? 0.5,
      playersByClub.get(clubId) ?? [],
      forms,
    );
  }

  const analyses = new Map<string, ClubAnalysis>();
  for (const c of aiClubs) analyses.set(c.id, rebuildAnalysis(c.id));

  for (const an of analyses.values()) {
    const sellSet = new Set(an.sellCandidates.map((p) => p.id));
    for (const p of an.squad) {
      const shouldList = sellSet.has(p.id);
      if ((p.listed ?? false) !== shouldList) {
        await db.players.update(p.id, { listed: shouldList });
        p.listed = shouldList;
      }
    }
  }

  const buyOrder = [...aiClubs].sort(() => Math.random() - 0.5);
  let executed = 0;

  for (const buyer of buyOrder) {
    let buyerAn = analyses.get(buyer.id);
    if (!buyerAn) continue;

    for (const pos of buyerAn.weakPositions) {
      let bestOption: {
        sellerId: string;
        player: Player;
        price: number;
      } | null = null;

      for (const seller of aiClubs) {
        if (seller.id === buyer.id) continue;
        const sellerAn = analyses.get(seller.id);
        if (!sellerAn) continue;
        if (sellerAn.squad.length <= MIN_SQUAD_SIZE) continue;

        for (const player of sellerAn.sellCandidates) {
          if (player.position !== pos) continue;
          if (player.overall <= buyerAn.posAvg[pos]) continue;

          const price = effectivePrice({
            player,
            sellerRating: seller.rating,
            buyerRating: buyer.rating,
          });
          if ((cashByClub.get(buyer.id) ?? 0) < price) continue;

          if (
            !bestOption ||
            player.overall > bestOption.player.overall ||
            (player.overall === bestOption.player.overall &&
              price < bestOption.price)
          ) {
            bestOption = { sellerId: seller.id, player, price };
          }
        }
      }

      if (!bestOption) continue;

      const aiYears = 2 + Math.floor(Math.random() * 3); // 2..4
      await executeTransfer({
        saveId: input.saveId,
        player: bestOption.player,
        fromClubId: bestOption.sellerId,
        toClubId: buyer.id,
        amount: bestOption.price,
        date: input.date,
        userClubId: input.userClubId,
        leagueId: input.league.id,
        salary: expectedSalary(bestOption.player),
        contractUntil: contractEndAt(input.date, aiYears),
      });

      cashByClub.set(
        buyer.id,
        (cashByClub.get(buyer.id) ?? 0) - bestOption.price,
      );
      cashByClub.set(
        bestOption.sellerId,
        (cashByClub.get(bestOption.sellerId) ?? 0) + bestOption.price,
      );

      const sList = playersByClub.get(bestOption.sellerId) ?? [];
      const idx = sList.indexOf(bestOption.player);
      if (idx >= 0) sList.splice(idx, 1);
      playersByClub.set(bestOption.sellerId, sList);

      const bList = playersByClub.get(buyer.id) ?? [];
      bList.push({ ...bestOption.player, clubId: buyer.id });
      playersByClub.set(buyer.id, bList);

      analyses.set(bestOption.sellerId, rebuildAnalysis(bestOption.sellerId));
      buyerAn = rebuildAnalysis(buyer.id);
      analyses.set(buyer.id, buyerAn);

      executed++;
    }
  }

  return executed;
}

export function findInterestedAiBuyer(input: {
  player: Player;
  league: League;
  clubIds: string[];
  userClubId: string;
  cashByClub: Map<string, number>;
  playersByClub: Map<string, Player[]>;
}): { clubId: string; price: number } | null {
  const candidates = input.clubIds
    .map((id) => findClubAnywhere(id))
    .filter((c): c is Club => Boolean(c))
    .filter((c) => c.id !== input.userClubId && c.id !== input.player.clubId)
    .slice()
    .sort(() => Math.random() - 0.5);

  const sellerClub =
    findClub(input.league.id, input.player.clubId) ??
    findClubAnywhere(input.player.clubId);
  const sellerRating = sellerClub?.rating ?? 0.5;

  for (const buyer of candidates) {
    const buyerSquad = input.playersByClub.get(buyer.id) ?? [];
    const inPos = buyerSquad.filter((p) => p.position === input.player.position);
    const avgOvr =
      inPos.length > 0
        ? inPos.reduce((s, p) => s + p.overall, 0) / inPos.length
        : 0;
    if (input.player.overall <= avgOvr - 2) continue;

    const price = effectivePrice({
      player: input.player,
      sellerRating,
      buyerRating: buyer.rating,
    });
    const cash = input.cashByClub.get(buyer.id) ?? 0;
    if (cash < price) continue;

    return { clubId: buyer.id, price };
  }
  return null;
}
