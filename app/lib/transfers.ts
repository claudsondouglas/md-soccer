import {
  db,
  hasTable,
  type FinanceEntry,
  type Match,
  type Player,
  type PlayerPosition,
  type Transfer,
  type TransferOffer,
} from "./db";
import { findClub, findClubAnywhere, type Club, type League } from "./leagues";
import { formatCompact } from "./finance";
import {
  pushNotification,
  pushTransferOfferLetter,
  resolveNotificationsForOffer,
} from "./notifications";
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
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
/** Quanto tempo a oferta de IA fica em pé na caixa do usuário. */
const TRANSFER_OFFER_LIFETIME_DAYS = 14;
/** Janela mínima entre rodadas automáticas da IA. */
export const AI_TRANSFER_ROUND_INTERVAL_DAYS = 14;

/**
 * Multiplicador de preço pela posição da janela de transferências.
 * Mês 1–3: IA está pechinchando (lowball ~85%).
 * Mês 4–9: oferta justa.
 * Mês 10–12: IA pressiona, paga acima do mercado pra fechar antes do fim.
 */
export function urgencyMultiplier(currentDate: number): number {
  const month = new Date(currentDate).getUTCMonth();
  if (month <= 2) return 0.85;
  if (month <= 8) return 1.0;
  if (month <= 10) return 1.05;
  return 1.12;
}

/**
 * Heurística do "perfil de venda" do clube. Caixa baixo (relativo à média da
 * liga) → leiloa pra quem oferece mais. Caixa folgado → favorece a melhor
 * estrutura (manter elenco). Implementação v1: pondera pelo caixa relativo.
 */
interface SellerProfile {
  cashRatio: number; // 0..1, 0 = quebrado relativo à liga, 1 = mais rico
}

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

interface Proposal {
  buyerId: string;
  buyerRating: number;
  sellerId: string;
  sellerRating: number;
  player: Player;
  position: PlayerPosition;
  /** Preço base (effectivePrice × urgencyMultiplier). */
  price: number;
  /** Quanto o jogador supera a média da posição do comprador (desempate). */
  fitScore: number;
}

function computeSellerProfiles(
  cashByClub: Map<string, number>,
  clubIds: string[],
): Map<string, SellerProfile> {
  const cashes = clubIds
    .map((id) => cashByClub.get(id) ?? 0)
    .filter((c) => Number.isFinite(c));
  if (cashes.length === 0) return new Map();
  const max = Math.max(...cashes, 1);
  const result = new Map<string, SellerProfile>();
  for (const id of clubIds) {
    const cash = cashByClub.get(id) ?? 0;
    result.set(id, { cashRatio: Math.max(0, Math.min(1, cash / max)) });
  }
  return result;
}

/**
 * Ordena propostas competidoras pelo critério do vendedor:
 * - Vendedor com caixa apertado (cashRatio < 0.3): cash imediato vence.
 * - Vendedor folgado: prefere a oferta com maior `fitScore × price` (qualidade
 *   estrutural pra liga + cash).
 * Em ambos os casos preço é o desempate principal.
 */
function pickWinningProposal(
  proposals: Proposal[],
  profile: SellerProfile,
): Proposal {
  const sorted = [...proposals].sort((a, b) => {
    if (profile.cashRatio < 0.3) {
      return b.price - a.price;
    }
    const aScore = a.price * (1 + a.fitScore * 0.05);
    const bScore = b.price * (1 + b.fitScore * 0.05);
    return bScore - aScore;
  });
  return sorted[0];
}

export async function runAiTransferRound(input: {
  saveId: string;
  date: number;
  league: League;
  clubIds: string[];
  userClubId: string;
}): Promise<{ executed: number; offersToUser: number }> {
  const finances = await db.clubFinance
    .where({ saveId: input.saveId })
    .toArray();
  const cashByClub = new Map(finances.map((f) => [f.clubId, f.cash]));

  const allPlayers = await db.players
    .where({ saveId: input.saveId })
    .toArray();
  const playersByClub = new Map<string, Player[]>();
  for (const p of allPlayers) {
    // Categorias de base não entram no mercado de transferências.
    if (p.category && p.category !== "pro") continue;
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
  const userClub = leagueClubs.find((c) => c.id === input.userClubId);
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
  if (userClub) analyses.set(userClub.id, rebuildAnalysis(userClub.id));

  // AI marca seus próprios sellCandidates como `listed`. Não mexe na lista do
  // usuário — a vontade dele de listar continua valendo.
  for (const an of analyses.values()) {
    if (an.clubId === input.userClubId) continue;
    const sellSet = new Set(an.sellCandidates.map((p) => p.id));
    for (const p of an.squad) {
      const shouldList = sellSet.has(p.id);
      if ((p.listed ?? false) !== shouldList) {
        await db.players.update(p.id, { listed: shouldList });
        p.listed = shouldList;
      }
    }
  }

  const urgency = urgencyMultiplier(input.date);

  // FASE 1: cada AI declara intenção em todas as posições fracas, gerando
  // propostas para os melhores candidatos da liga (incluindo o usuário).
  const proposalsByPlayer = new Map<string, Proposal[]>();
  const buyOrder = [...aiClubs].sort(() => Math.random() - 0.5);

  for (const buyer of buyOrder) {
    const buyerAn = analyses.get(buyer.id);
    if (!buyerAn) continue;
    const buyerCash = cashByClub.get(buyer.id) ?? 0;

    for (const pos of buyerAn.weakPositions) {
      let bestCandidate: {
        seller: Club;
        player: Player;
        price: number;
        fitScore: number;
      } | null = null;

      for (const seller of leagueClubs) {
        if (seller.id === buyer.id) continue;
        const sellerAn = analyses.get(seller.id);
        if (!sellerAn) continue;
        if (sellerAn.squad.length <= MIN_SQUAD_SIZE) continue;

        const isUserSeller = seller.id === input.userClubId;
        // Para clubes da IA: só mira `sellCandidates` (jogador em má fase ou
        // posição superlotada). Para o usuário: TODOS os jogadores são alvo
        // potencial, já que ele não publica intenção de venda.
        const candidates = isUserSeller
          ? sellerAn.squad
          : sellerAn.sellCandidates;

        for (const player of candidates) {
          if (player.position !== pos) continue;
          if (player.overall <= buyerAn.posAvg[pos]) continue;

          const base = effectivePrice({
            player,
            sellerRating: seller.rating,
            buyerRating: buyer.rating,
          });
          // Carteirar o usuário custa um pouco mais — jogador não está listado.
          const userPremium = isUserSeller && !player.listed ? 1.10 : 1.0;
          const price = Math.round(base * urgency * userPremium);
          if (buyerCash < price) continue;

          const fitScore = player.overall - buyerAn.posAvg[pos];
          if (
            !bestCandidate ||
            fitScore > bestCandidate.fitScore ||
            (fitScore === bestCandidate.fitScore &&
              price < bestCandidate.price)
          ) {
            bestCandidate = { seller, player, price, fitScore };
          }
        }
      }

      if (!bestCandidate) continue;
      const list = proposalsByPlayer.get(bestCandidate.player.id) ?? [];
      list.push({
        buyerId: buyer.id,
        buyerRating: buyer.rating,
        sellerId: bestCandidate.seller.id,
        sellerRating: bestCandidate.seller.rating,
        player: bestCandidate.player,
        position: pos,
        price: bestCandidate.price,
        fitScore: bestCandidate.fitScore,
      });
      proposalsByPlayer.set(bestCandidate.player.id, list);
    }
  }

  // FASE 2: para cada jogador disputado, vendedor escolhe a melhor proposta.
  const sellerProfiles = computeSellerProfiles(
    cashByClub,
    leagueClubs.map((c) => c.id),
  );
  const winners: Proposal[] = [];
  for (const [, proposals] of proposalsByPlayer) {
    const sellerId = proposals[0].sellerId;
    const profile = sellerProfiles.get(sellerId) ?? { cashRatio: 0.5 };
    winners.push(pickWinningProposal(proposals, profile));
  }

  // FASE 3: executa AI↔AI imediatamente; AI→usuário vira carta com ação.
  let executed = 0;
  let offersToUser = 0;
  const usedBuyerCash = new Map<string, number>();

  for (const w of winners) {
    const cashSpent = usedBuyerCash.get(w.buyerId) ?? 0;
    const buyerCash = (cashByClub.get(w.buyerId) ?? 0) - cashSpent;
    if (buyerCash < w.price) continue; // outro deal já consumiu o caixa

    if (w.sellerId === input.userClubId) {
      // Carta para o usuário decidir.
      const aiYears = 2 + Math.floor(Math.random() * 3);
      const offer: TransferOffer = {
        id: crypto.randomUUID(),
        saveId: input.saveId,
        date: input.date,
        expiresAt: input.date + TRANSFER_OFFER_LIFETIME_DAYS * ONE_DAY_MS,
        playerId: w.player.id,
        playerName: w.player.name,
        fromClubId: w.sellerId,
        toClubId: w.buyerId,
        amount: w.price,
        salary: expectedSalary(w.player),
        durationYears: aiYears,
      };
      if (hasTable("transferOffers")) {
        await db.transferOffers.add(offer);
        await pushTransferOfferLetter({
          saveId: input.saveId,
          date: input.date,
          offer,
          buyerName:
            findClubAnywhere(w.buyerId)?.name ?? w.buyerId,
        });
        usedBuyerCash.set(w.buyerId, cashSpent + w.price);
        offersToUser++;
      }
      continue;
    }

    const aiYears = 2 + Math.floor(Math.random() * 3);
    await executeTransfer({
      saveId: input.saveId,
      player: w.player,
      fromClubId: w.sellerId,
      toClubId: w.buyerId,
      amount: w.price,
      date: input.date,
      userClubId: input.userClubId,
      leagueId: input.league.id,
      salary: expectedSalary(w.player),
      contractUntil: contractEndAt(input.date, aiYears),
    });

    usedBuyerCash.set(w.buyerId, cashSpent + w.price);
    cashByClub.set(w.buyerId, buyerCash - w.price);
    cashByClub.set(
      w.sellerId,
      (cashByClub.get(w.sellerId) ?? 0) + w.price,
    );

    const sList = playersByClub.get(w.sellerId) ?? [];
    const idx = sList.indexOf(w.player);
    if (idx >= 0) sList.splice(idx, 1);
    playersByClub.set(w.sellerId, sList);

    const bList = playersByClub.get(w.buyerId) ?? [];
    bList.push({ ...w.player, clubId: w.buyerId });
    playersByClub.set(w.buyerId, bList);

    executed++;
  }

  return { executed, offersToUser };
}

/**
 * Aceita uma proposta da IA pelo jogador do usuário. Verifica que o elenco
 * ainda comporta a saída (>18) e que a IA ainda existe / tem caixa.
 */
export async function acceptTransferOffer(offerId: string): Promise<{
  ok: boolean;
  reason?: string;
}> {
  if (!hasTable("transferOffers")) return { ok: false, reason: "Indisponível" };
  const offer = await db.transferOffers.get(offerId);
  if (!offer) return { ok: false, reason: "Oferta não encontrada" };
  const player = await db.players.get(offer.playerId);
  if (!player) return { ok: false, reason: "Jogador não está mais no clube" };
  if (player.clubId !== offer.fromClubId) {
    await db.transferOffers.delete(offer.id);
    await resolveNotificationsForOffer(offer.saveId, offer.id);
    return { ok: false, reason: "Jogador foi negociado" };
  }
  const squad = await db.players
    .where("[saveId+clubId]")
    .equals([offer.saveId, offer.fromClubId])
    .toArray();
  if (squad.length <= MIN_SQUAD_SIZE) {
    return {
      ok: false,
      reason: `Elenco no mínimo (${MIN_SQUAD_SIZE} jogadores)`,
    };
  }

  await executeTransfer({
    saveId: offer.saveId,
    player,
    fromClubId: offer.fromClubId,
    toClubId: offer.toClubId,
    amount: offer.amount,
    date: offer.date,
    userClubId: offer.fromClubId,
    leagueId: undefined,
    salary: offer.salary,
    contractUntil: contractEndAt(offer.date, offer.durationYears),
  });

  // Limpa outras propostas pelo mesmo jogador.
  const competing = await db.transferOffers
    .where({ saveId: offer.saveId })
    .filter((o) => o.playerId === offer.playerId)
    .toArray();
  for (const c of competing) {
    await db.transferOffers.delete(c.id);
    await resolveNotificationsForOffer(offer.saveId, c.id);
  }

  return { ok: true };
}

export async function declineTransferOffer(offerId: string): Promise<void> {
  const offer = await db.transferOffers.get(offerId);
  await db.transferOffers.delete(offerId);
  if (offer) {
    await resolveNotificationsForOffer(offer.saveId, offer.id);
  }
}

export async function expireOldTransferOffers(input: {
  saveId: string;
  currentDate: number;
}): Promise<number> {
  if (!hasTable("transferOffers")) return 0;
  const all = await db.transferOffers
    .where({ saveId: input.saveId })
    .toArray();
  const expired = all.filter((o) => o.expiresAt < input.currentDate);
  if (expired.length === 0) return 0;
  await db.transferOffers.bulkDelete(expired.map((o) => o.id));
  for (const o of expired) {
    await resolveNotificationsForOffer(input.saveId, o.id);
  }
  return expired.length;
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
