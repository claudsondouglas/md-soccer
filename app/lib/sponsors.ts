import {
  db,
  hasTable,
  type FinanceEntry,
  type Player,
  type SponsorOffer,
  type SponsorSlot,
  type SponsorTier,
  type Sponsorship,
} from "./db";
import { LEAGUES } from "./leagues";
import { totalFans } from "./fans";

interface BrandDef {
  id: string;
  name: string;
  tier: SponsorTier;
  /** Country preference. Undefined = global. */
  country?: string;
  /** Mid-point of the brand's annual value (used as base for rolls). */
  baseValue: number;
}

const ALL_SLOTS: SponsorSlot[] = [
  "material",
  "master",
  "sleeve_right",
  "sleeve_left",
  "shorts",
  "collar",
];

export const SLOT_LABEL: Record<SponsorSlot, string> = {
  material: "Material desportivo",
  master: "Patrocinador master",
  sleeve_right: "Manga direita",
  sleeve_left: "Manga esquerda",
  shorts: "Calção",
  collar: "Colarinho",
};

export const SLOT_CATEGORY_HINT: Record<SponsorSlot, string> = {
  material: "Marca esportiva",
  master: "Empresa master",
  sleeve_right: "Apostas / Finanças",
  sleeve_left: "Tecnologia / Telecom",
  shorts: "Mobilidade / Viagens",
  collar: "Bebidas / Alimentação",
};

export const TIER_LABEL: Record<SponsorTier, string> = {
  elite: "Elite",
  premium: "Premium",
  mid: "Médio",
  low: "Regional",
};

export const TIER_COLOR: Record<SponsorTier, string> = {
  elite: "text-amber-300",
  premium: "text-pink-300",
  mid: "text-sky-300",
  low: "text-white/60",
};

const BRANDS: Record<SponsorSlot, BrandDef[]> = {
  material: [
    { id: "nike", name: "Nike", tier: "elite", baseValue: 200_000_000 },
    { id: "adidas", name: "Adidas", tier: "elite", baseValue: 180_000_000 },
    { id: "puma", name: "Puma", tier: "premium", baseValue: 80_000_000 },
    {
      id: "new-balance",
      name: "New Balance",
      tier: "premium",
      baseValue: 60_000_000,
    },
    { id: "umbro", name: "Umbro", tier: "mid", baseValue: 25_000_000 },
    { id: "kappa", name: "Kappa", tier: "mid", baseValue: 15_000_000 },
    { id: "hummel", name: "Hummel", tier: "mid", baseValue: 12_000_000 },
    { id: "topper", name: "Topper", tier: "mid", baseValue: 10_000_000, country: "Brasil" },
    { id: "mizuno", name: "Mizuno", tier: "mid", baseValue: 14_000_000 },
    { id: "volt", name: "Volt", tier: "low", baseValue: 4_000_000, country: "Brasil" },
    { id: "icon", name: "Icon Sports", tier: "low", baseValue: 2_500_000 },
    { id: "regional-1", name: "Tata Sports", tier: "low", baseValue: 1_500_000 },
  ],
  master: [
    { id: "emirates", name: "Emirates", tier: "elite", baseValue: 350_000_000 },
    { id: "etihad", name: "Etihad Airways", tier: "elite", baseValue: 280_000_000 },
    { id: "chevrolet", name: "Chevrolet", tier: "elite", baseValue: 220_000_000 },
    { id: "rakuten", name: "Rakuten", tier: "elite", baseValue: 180_000_000 },
    { id: "qatar", name: "Qatar Airways", tier: "elite", baseValue: 250_000_000 },
    { id: "itau", name: "Itaú", tier: "premium", baseValue: 90_000_000, country: "Brasil" },
    { id: "bradesco", name: "Bradesco", tier: "premium", baseValue: 80_000_000, country: "Brasil" },
    { id: "santander", name: "Santander", tier: "premium", baseValue: 70_000_000 },
    { id: "bb", name: "Banco do Brasil", tier: "premium", baseValue: 75_000_000, country: "Brasil" },
    { id: "galicia", name: "Banco Galicia", tier: "premium", baseValue: 60_000_000, country: "Argentina" },
    { id: "ypf", name: "YPF", tier: "premium", baseValue: 55_000_000, country: "Argentina" },
    { id: "mercado-pago", name: "Mercado Pago", tier: "premium", baseValue: 65_000_000 },
    { id: "atacadao", name: "Atacadão", tier: "mid", baseValue: 22_000_000, country: "Brasil" },
    { id: "casas-bahia", name: "Casas Bahia", tier: "mid", baseValue: 18_000_000, country: "Brasil" },
    { id: "havan", name: "Havan", tier: "mid", baseValue: 16_000_000, country: "Brasil" },
    { id: "fiat", name: "Fiat", tier: "mid", baseValue: 25_000_000 },
    { id: "regional-master-1", name: "Construtora Local", tier: "low", baseValue: 4_000_000 },
    { id: "regional-master-2", name: "Supermercado Local", tier: "low", baseValue: 3_000_000 },
  ],
  sleeve_right: [
    { id: "bet365", name: "Bet365", tier: "elite", baseValue: 75_000_000 },
    { id: "pixbet", name: "Pixbet", tier: "elite", baseValue: 60_000_000, country: "Brasil" },
    { id: "betano", name: "Betano", tier: "premium", baseValue: 45_000_000 },
    { id: "sportingbet", name: "Sportingbet", tier: "premium", baseValue: 40_000_000 },
    { id: "stake", name: "Stake", tier: "premium", baseValue: 50_000_000 },
    { id: "galera-bet", name: "Galera Bet", tier: "premium", baseValue: 35_000_000, country: "Brasil" },
    { id: "binance", name: "Binance", tier: "premium", baseValue: 30_000_000 },
    { id: "betsson", name: "Betsson", tier: "mid", baseValue: 18_000_000 },
    { id: "kto", name: "KTO", tier: "mid", baseValue: 14_000_000, country: "Brasil" },
    { id: "regional-bet", name: "Bet Regional", tier: "low", baseValue: 3_000_000 },
  ],
  sleeve_left: [
    { id: "samsung", name: "Samsung", tier: "elite", baseValue: 60_000_000 },
    { id: "vivo", name: "Vivo", tier: "elite", baseValue: 55_000_000, country: "Brasil" },
    { id: "claro", name: "Claro", tier: "premium", baseValue: 35_000_000 },
    { id: "tim", name: "TIM", tier: "premium", baseValue: 30_000_000 },
    { id: "motorola", name: "Motorola", tier: "premium", baseValue: 28_000_000 },
    { id: "lg", name: "LG", tier: "premium", baseValue: 25_000_000 },
    { id: "movistar", name: "Movistar", tier: "premium", baseValue: 26_000_000, country: "Argentina" },
    { id: "personal", name: "Personal", tier: "mid", baseValue: 12_000_000, country: "Argentina" },
    { id: "oi", name: "Oi", tier: "mid", baseValue: 10_000_000, country: "Brasil" },
    { id: "regional-tech", name: "ISP Local", tier: "low", baseValue: 2_000_000 },
  ],
  shorts: [
    { id: "uber", name: "Uber", tier: "elite", baseValue: 40_000_000 },
    { id: "latam", name: "Latam Airlines", tier: "elite", baseValue: 35_000_000 },
    { id: "azul", name: "Azul", tier: "premium", baseValue: 22_000_000, country: "Brasil" },
    { id: "gol", name: "GOL", tier: "premium", baseValue: 20_000_000, country: "Brasil" },
    { id: "99", name: "99", tier: "premium", baseValue: 18_000_000, country: "Brasil" },
    { id: "aerolineas", name: "Aerolíneas Argentinas", tier: "premium", baseValue: 15_000_000, country: "Argentina" },
    { id: "renault", name: "Renault", tier: "mid", baseValue: 12_000_000 },
    { id: "volkswagen", name: "Volkswagen", tier: "mid", baseValue: 14_000_000 },
    { id: "regional-mob", name: "Transporte Local", tier: "low", baseValue: 1_500_000 },
  ],
  collar: [
    { id: "heineken", name: "Heineken", tier: "elite", baseValue: 45_000_000 },
    { id: "coca-cola", name: "Coca-Cola", tier: "elite", baseValue: 50_000_000 },
    { id: "brahma", name: "Brahma", tier: "premium", baseValue: 30_000_000, country: "Brasil" },
    { id: "antarctica", name: "Antarctica", tier: "premium", baseValue: 25_000_000, country: "Brasil" },
    { id: "quilmes", name: "Quilmes", tier: "premium", baseValue: 28_000_000, country: "Argentina" },
    { id: "skol", name: "Skol", tier: "premium", baseValue: 22_000_000, country: "Brasil" },
    { id: "guarana", name: "Guaraná Antarctica", tier: "mid", baseValue: 14_000_000, country: "Brasil" },
    { id: "ades", name: "Ades", tier: "mid", baseValue: 8_000_000 },
    { id: "regional-food", name: "Marca Local", tier: "low", baseValue: 1_200_000 },
  ],
};

interface ClubAttractivenessInput {
  squadAvgOverall: number; // 50..99
  totalFansCount: number;
  position: number; // 1 = best
  totalClubsInLeague: number;
}

/**
 * Returns a [0..100] score that drives both how often offers appear and how
 * juicy they are. Weights from the design spec:
 *   35% squad rating · 28% fans · 22% titles · 15% league position
 * Titles aren't tracked yet; we redistribute that 22% across the other three.
 */
interface SeedAttractivenessInput {
  clubRating: number; // 0..1
  squadAvgOverall: number;
  totalFansCount: number;
}

/**
 * Attractiveness for the FIRST season seed: anchors heavily on the static
 * club rating (which reflects the club's real-world stature) so big clubs
 * land elite contracts on day 1 even before any standings exist. Squad and
 * fans add a small premium on top.
 *
 * Weights: 65% rating · 20% squad · 15% fans.
 */
export function seedAttractivenessScore(input: SeedAttractivenessInput): number {
  const ratingScore = clamp(input.clubRating, 0, 1) * 100;
  const squadScore = clamp((input.squadAvgOverall - 50) / 49, 0, 1) * 100;
  const fansScore = clamp(
    Math.log10(Math.max(1, input.totalFansCount)) / 7.5,
    0,
    1,
  ) * 100;
  return clamp(
    ratingScore * 0.65 + squadScore * 0.20 + fansScore * 0.15,
    0,
    100,
  );
}

export function attractivenessScore(input: ClubAttractivenessInput): number {
  const squadScore = clamp((input.squadAvgOverall - 50) / 49, 0, 1) * 100;
  // Log scale on fans so 1k vs 1M doesn't sit at the same 100.
  const fansScore = clamp(
    Math.log10(Math.max(1, input.totalFansCount)) / 7.5,
    0,
    1,
  ) * 100;
  const positionScore =
    input.totalClubsInLeague > 1
      ? clamp(
          1 - (input.position - 1) / (input.totalClubsInLeague - 1),
          0,
          1,
        ) * 100
      : 50;
  // Weights (titles 22% redistributed): squad 50%, fans 35%, position 15%.
  return clamp(
    squadScore * 0.5 + fansScore * 0.35 + positionScore * 0.15,
    0,
    100,
  );
}

const TIER_RANGES: Record<SponsorTier, { min: number; max: number }> = {
  elite: { min: 0.6, max: 1.4 },
  premium: { min: 0.5, max: 1.2 },
  mid: { min: 0.4, max: 1.1 },
  low: { min: 0.3, max: 1.0 },
};

const TIER_REQUIREMENT: Record<SponsorTier, number> = {
  elite: 70,
  premium: 50,
  mid: 25,
  low: 0,
};

/**
 * Picks a brand for a given slot, weighted by attractiveness fit + country
 * affinity. Returns null if no brand matches the floor (very unlikely).
 */
function pickBrandForSlot(
  slot: SponsorSlot,
  attractiveness: number,
  country: string,
): BrandDef | null {
  const eligible = BRANDS[slot].filter(
    (b) => attractiveness >= TIER_REQUIREMENT[b.tier],
  );
  if (eligible.length === 0) return null;
  const weights = eligible.map((b) => {
    let w = 1;
    if (b.tier === "elite") w *= 0.4 + (attractiveness / 100) * 1.2;
    if (b.tier === "premium") w *= 0.6 + (attractiveness / 100) * 0.8;
    if (b.tier === "mid") w *= 1.0;
    if (b.tier === "low") w *= 1.5 - (attractiveness / 100) * 0.8;
    if (b.country && b.country !== country) w *= 0.4;
    if (b.country === country) w *= 1.6;
    return Math.max(0.05, w);
  });
  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < eligible.length; i++) {
    r -= weights[i];
    if (r <= 0) return eligible[i];
  }
  return eligible[eligible.length - 1];
}

function rollContractValue(brand: BrandDef, attractiveness: number): number {
  const range = TIER_RANGES[brand.tier];
  // attractiveness maps to position within the tier range
  const t = clamp(attractiveness / 100, 0, 1);
  const lerp = range.min + (range.max - range.min) * (0.4 + t * 0.7);
  const factor = lerp * (0.92 + Math.random() * 0.16);
  return Math.max(500_000, Math.round(brand.baseValue * factor));
}

function rollDuration(): number {
  const r = Math.random();
  if (r < 0.10) return 1;
  if (r < 0.45) return 2;
  if (r < 0.80) return 3;
  return 4;
}

export interface BuildOfferInput {
  saveId: string;
  clubId: string;
  slot: SponsorSlot;
  attractiveness: number;
  country: string;
  yearOffered: number;
}

export function buildOffer(input: BuildOfferInput): SponsorOffer | null {
  const brand = pickBrandForSlot(input.slot, input.attractiveness, input.country);
  if (!brand) return null;
  return {
    id: crypto.randomUUID(),
    saveId: input.saveId,
    clubId: input.clubId,
    slot: input.slot,
    brandId: brand.id,
    brandName: brand.name,
    tier: brand.tier,
    annualValue: rollContractValue(brand, input.attractiveness),
    durationYears: rollDuration(),
    yearOffered: input.yearOffered,
  };
}

export function offerToSponsorship(
  offer: SponsorOffer,
  yearSigned: number,
): Sponsorship {
  return {
    id: crypto.randomUUID(),
    saveId: offer.saveId,
    clubId: offer.clubId,
    slot: offer.slot,
    brandId: offer.brandId,
    brandName: offer.brandName,
    tier: offer.tier,
    annualValue: offer.annualValue,
    yearSigned,
    durationYears: offer.durationYears,
  };
}

export function isContractActive(c: Sponsorship, year: number): boolean {
  return year < c.yearSigned + c.durationYears;
}

interface ClubFactBundle {
  clubId: string;
  clubRating: number;
  squadAvgOverall: number;
  fansCount: number;
  position: number;
  totalClubsInLeague: number;
  country: string;
}

async function gatherClubFacts(
  saveId: string,
): Promise<Map<string, ClubFactBundle>> {
  const facts = new Map<string, ClubFactBundle>();
  // Squad averages
  const players = await db.players.where({ saveId }).toArray();
  const squadByClub = new Map<string, Player[]>();
  for (const p of players) {
    const list = squadByClub.get(p.clubId) ?? [];
    list.push(p);
    squadByClub.set(p.clubId, list);
  }

  const fansByClub = new Map<string, number>();
  if (hasTable("clubFans")) {
    try {
      const fansList = await db.clubFans.where({ saveId }).toArray();
      for (const f of fansList) fansByClub.set(f.clubId, totalFans(f));
    } catch {
      // ignore
    }
  }

  for (const league of LEAGUES) {
    for (const club of league.clubs) {
      const squad = squadByClub.get(club.id) ?? [];
      const squadAvg =
        squad.length > 0
          ? squad.reduce((s, p) => s + p.overall, 0) / squad.length
          : 60;
      facts.set(club.id, {
        clubId: club.id,
        clubRating: club.rating,
        squadAvgOverall: squadAvg,
        fansCount:
          fansByClub.get(club.id) ??
          Math.round(36_000_000 * Math.pow(club.rating, 1.7)),
        position: Math.round(league.clubs.length / 2),
        totalClubsInLeague: league.clubs.length,
        country: league.country,
      });
    }
  }
  return facts;
}

/**
 * Generates the initial sponsorship landscape for the save:
 *  - AI clubs receive offers and auto-sign the best per slot.
 *  - User club's slots stay empty; offers land in the pending queue so the
 *    manager can pick which deal to take in the Patrocínios screen.
 *
 * Uses the rating-heavy score so the first season's offers reflect each
 * club's real-world stature even before any matches are played.
 */
export async function seedSponsorshipsForSave(
  saveId: string,
  startingYear: number,
  userClubId: string,
): Promise<void> {
  if (!hasTable("sponsorships") || !hasTable("sponsorOffers")) {
    console.warn("sponsorship tables missing — skipping seed.");
    return;
  }
  const facts = await gatherClubFacts(saveId);
  const aiSignings: Sponsorship[] = [];
  const userOffers: SponsorOffer[] = [];

  for (const club of facts.values()) {
    const score = seedAttractivenessScore({
      clubRating: club.clubRating,
      squadAvgOverall: club.squadAvgOverall,
      totalFansCount: club.fansCount,
    });
    const offerCount = score > 60 ? 3 : score > 35 ? 2 : 1;

    for (const slot of ALL_SLOTS) {
      const offers: SponsorOffer[] = [];
      for (let i = 0; i < offerCount; i++) {
        const o = buildOffer({
          saveId,
          clubId: club.clubId,
          slot,
          attractiveness: score,
          country: club.country,
          yearOffered: startingYear,
        });
        if (o) offers.push(o);
      }
      if (offers.length === 0) continue;

      if (club.clubId === userClubId) {
        userOffers.push(...offers);
      } else {
        const best = offers.sort((a, b) => b.annualValue - a.annualValue)[0];
        aiSignings.push({
          ...offerToSponsorship(best, startingYear),
          // Stagger durations so AI renewals don't synchronize.
          durationYears: 1 + Math.floor(Math.random() * 3),
        });
      }
    }
  }

  try {
    await db.transaction("rw", db.sponsorships, db.sponsorOffers, async () => {
      await db.sponsorships.where({ saveId }).delete();
      await db.sponsorOffers.where({ saveId }).delete();
      if (aiSignings.length > 0) await db.sponsorships.bulkAdd(aiSignings);
      if (userOffers.length > 0) await db.sponsorOffers.bulkAdd(userOffers);
    });
  } catch (err) {
    console.warn("seedSponsorshipsForSave failed", err);
  }
}

export interface ProcessSponsorshipsInput {
  saveId: string;
  /** Year that just ended. Year payments are made at the START of next year. */
  year: number;
  userClubId: string;
  /** Maps clubId → final position in their league last season. */
  positions: Map<string, { position: number; total: number }>;
}

/**
 * Called at season end:
 * 1. Pays the user's active contracts (and AI clubs internally).
 * 2. Expires contracts whose duration has run out.
 * 3. Generates offers for empty slots:
 *    - AI: auto-signs the best.
 *    - User: stored as pending offers in `sponsorOffers` for review.
 */
export async function processSponsorships(
  input: ProcessSponsorshipsInput,
): Promise<void> {
  if (!hasTable("sponsorships") || !hasTable("sponsorOffers")) return;

  const facts = await gatherClubFacts(input.saveId);
  // Override position from current standings if available.
  for (const [clubId, pos] of input.positions) {
    const f = facts.get(clubId);
    if (f) {
      f.position = pos.position;
      f.totalClubsInLeague = pos.total;
    }
  }

  const allContracts = await db.sponsorships
    .where({ saveId: input.saveId })
    .toArray();
  const nextYear = input.year + 1;

  // 1. Pay active contracts for the upcoming season for the USER club only
  // (AI clubs use clubFinance — we don't model their sponsorship flows there).
  const userActive = allContracts.filter(
    (c) => c.clubId === input.userClubId && isContractActive(c, nextYear),
  );
  if (userActive.length > 0) {
    const entries: FinanceEntry[] = userActive.map((c) => ({
      id: crypto.randomUUID(),
      saveId: input.saveId,
      year: nextYear,
      type: "prize",
      description: `Patrocínio · ${SLOT_LABEL[c.slot]} · ${c.brandName}`,
      amount: c.annualValue,
      createdAt: Date.now(),
    }));
    await db.finance.bulkAdd(entries);
  }

  // 2. Expire & 3. Generate new offers for empty slots
  const expiredIds: string[] = [];
  const newOffers: SponsorOffer[] = [];
  for (const club of facts.values()) {
    const score = attractivenessScore({
      squadAvgOverall: club.squadAvgOverall,
      totalFansCount: club.fansCount,
      position: club.position,
      totalClubsInLeague: club.totalClubsInLeague,
    });
    const clubContracts = allContracts.filter((c) => c.clubId === club.clubId);
    const activeBySlot = new Map<SponsorSlot, Sponsorship>();
    for (const c of clubContracts) {
      if (isContractActive(c, nextYear)) {
        activeBySlot.set(c.slot, c);
      } else {
        expiredIds.push(c.id);
      }
    }
    for (const slot of ALL_SLOTS) {
      if (activeBySlot.has(slot)) continue;
      const offers: SponsorOffer[] = [];
      const offerCount =
        score > 60 ? 3 : score > 35 ? 2 : 1;
      for (let i = 0; i < offerCount; i++) {
        const o = buildOffer({
          saveId: input.saveId,
          clubId: club.clubId,
          slot,
          attractiveness: score,
          country: club.country,
          yearOffered: nextYear,
        });
        if (o) offers.push(o);
      }
      if (offers.length === 0) continue;
      if (club.clubId === input.userClubId) {
        newOffers.push(...offers);
      } else {
        // AI auto-signs best by annualValue.
        const best = offers.sort((a, b) => b.annualValue - a.annualValue)[0];
        await db.sponsorships.add(offerToSponsorship(best, nextYear));
      }
    }
  }

  // Wipe old user offers from prior seasons before inserting fresh ones.
  await db.sponsorOffers.where({ saveId: input.saveId }).delete();
  if (expiredIds.length > 0) {
    await db.sponsorships.bulkDelete(expiredIds);
  }
  if (newOffers.length > 0) {
    await db.sponsorOffers.bulkAdd(newOffers);
  }
}

/**
 * Accept a pending offer for the user. Replaces any existing contract in the
 * same slot, removes other competing offers for that slot, and credits the
 * first annual payment to the club's books right away.
 */
export async function acceptSponsorOffer(offerId: string): Promise<void> {
  const offer = await db.sponsorOffers.get(offerId);
  if (!offer) return;
  const yearSigned = offer.yearOffered;
  await db.transaction(
    "rw",
    db.sponsorships,
    db.sponsorOffers,
    db.finance,
    async () => {
      // Remove existing contract in this slot for the club.
      const existing = await db.sponsorships
        .where("[saveId+clubId+slot]")
        .equals([offer.saveId, offer.clubId, offer.slot])
        .toArray();
      for (const c of existing) await db.sponsorships.delete(c.id);
      await db.sponsorships.add(offerToSponsorship(offer, yearSigned));

      // Pay first year upfront — money lands in the club's cash now.
      await db.finance.add({
        id: crypto.randomUUID(),
        saveId: offer.saveId,
        year: yearSigned,
        type: "prize",
        description: `Patrocínio · ${SLOT_LABEL[offer.slot]} · ${offer.brandName}`,
        amount: offer.annualValue,
        createdAt: Date.now(),
      });

      // Drop other competing offers for the same slot.
      const competing = await db.sponsorOffers
        .where("[saveId+clubId+slot]")
        .equals([offer.saveId, offer.clubId, offer.slot])
        .toArray();
      for (const c of competing) await db.sponsorOffers.delete(c.id);
    },
  );
}

export async function declineSponsorOffer(offerId: string): Promise<void> {
  await db.sponsorOffers.delete(offerId);
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

export { ALL_SLOTS };
