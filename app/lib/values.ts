import type { Player, PlayerPosition } from "./db";

const RATING_PRICE_FACTOR = 0.5;

interface Tier {
  min: number;
  max: number;
  perPoint: number;
}

const PRICE_TIERS: Tier[] = [
  { min: 50, max: 59, perPoint: 500_000 },
  { min: 60, max: 69, perPoint: 2_000_000 },
  { min: 70, max: 79, perPoint: 8_000_000 },
  { min: 80, max: 89, perPoint: 20_000_000 },
  { min: 90, max: 100, perPoint: 30_000_000 },
];

const POSITION_MULTIPLIER: Record<PlayerPosition, number> = {
  FW: 1.6,
  MF: 1.3,
  DF: 1.05,
  GK: 0.8,
};

const LISTED_DISCOUNT = 0.8;

export function playerValue(player: Player): number {
  const overall = clamp(player.overall, 0, 100);
  let value = 0;
  for (const tier of PRICE_TIERS) {
    if (overall < tier.min) break;
    const pointsInTier = Math.min(overall, tier.max) - tier.min + 1;
    value += pointsInTier * tier.perPoint;
  }
  const positionMult = POSITION_MULTIPLIER[player.position];
  const ageMult = ageMultiplier(player.age, overall);
  return Math.round(value * positionMult * ageMult);
}

function ageMultiplier(age: number, overall: number): number {
  let m: number;
  if (age <= 28) {
    m = 0.55 + ((age - 16) / 12) * 0.45;
  } else {
    m = 1.0 - ((age - 28) / 12) * 0.85;
  }
  if (age <= 22 && overall >= 80) {
    const talent = (overall - 80) / 20;
    const youth = (22 - age) / 6;
    m += talent * youth * 0.6;
  }
  return clamp(m, 0.1, 1.4);
}

export function effectivePrice(input: {
  player: Player;
  sellerRating: number;
  buyerRating: number;
}): number {
  const base = playerValue(input.player);
  const diff = input.sellerRating - input.buyerRating;
  const multiplier = clamp(1 + diff * RATING_PRICE_FACTOR, 0.5, 2);
  const listingMultiplier = input.player.listed ? LISTED_DISCOUNT : 1;
  return Math.round(base * multiplier * listingMultiplier);
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}
