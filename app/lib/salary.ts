import type { Player } from "./db";

/** Salário anual base (em R$) atingido por um jogador OVR 100 sem ajustes. */
const SALARY_CAP = 10_000_000;
/** Expoente da curva de potência: salary = CAP × (ovr/100)^EXP. */
const SALARY_CURVE_EXP = 4.5;

/** Limite de margem que o usuário pode oferecer ao redor da expectativa. */
export const NEGOTIATION_RANGE = 0.15;

/** Threshold abaixo do qual o jogador recusa qualquer oferta. */
const REJECT_THRESHOLD = 1 - NEGOTIATION_RANGE;

/** Salário esperado pelo jogador, levando em conta OVR e idade. */
export function expectedSalary(player: Player): number {
  const ovr = clamp(player.overall, 30, 100);
  const base = SALARY_CAP * Math.pow(ovr / 100, SALARY_CURVE_EXP);
  return Math.round(base * ageMultiplier(player.age));
}

function ageMultiplier(age: number): number {
  if (age <= 19) return 0.85;
  if (age <= 22) return 0.95;
  if (age <= 24) return 1.0;
  if (age <= 29) return 1.1;
  if (age <= 32) return 1.0;
  if (age <= 34) return 0.9;
  return 0.8;
}

export interface ContractOffer {
  /** Salário anual oferecido em R$. */
  salary: number;
  /** Duração do contrato em anos (1–5). */
  years: number;
}

export interface NegotiationDecision {
  accepted: boolean;
  /** Razão da recusa (apenas quando `accepted` é false). */
  reason?: string;
}

/**
 * Decide se o jogador aceita a oferta. Regras:
 * - Salário < 85% do esperado → recusa direta.
 * - Contratos longos (4–5 anos) exigem prêmio sobre o esperado.
 * - Contratos curtos (1 ano) aceitam ofertas próximas do mínimo.
 */
export function evaluateOffer(
  player: Player,
  offer: ContractOffer,
): NegotiationDecision {
  if (offer.years < 1 || offer.years > 5) {
    return { accepted: false, reason: "Duração inválida" };
  }
  const expected = expectedSalary(player);
  const ratio = offer.salary / expected;

  if (ratio < REJECT_THRESHOLD) {
    return {
      accepted: false,
      reason: `Pediu pelo menos ${formatPct(REJECT_THRESHOLD)} do esperado`,
    };
  }

  // Para contratos longos, jogador quer prêmio; para curtos, aceita corte.
  const minRatioByYears = minRatioFor(offer.years);
  if (ratio < minRatioByYears) {
    return {
      accepted: false,
      reason: `Contrato de ${offer.years} ano${offer.years === 1 ? "" : "s"} pede oferta maior`,
    };
  }
  return { accepted: true };
}

function minRatioFor(years: number): number {
  switch (years) {
    case 1:
      return 0.85;
    case 2:
      return 0.9;
    case 3:
      return 0.95;
    case 4:
      return 1.0;
    case 5:
    default:
      return 1.05;
  }
}

/** Calcula a data de fim de contrato a partir do dia atual. */
export function contractEndAt(currentDate: number, years: number): number {
  const d = new Date(currentDate);
  return Date.UTC(
    d.getUTCFullYear() + years,
    d.getUTCMonth(),
    d.getUTCDate(),
  );
}

/** Salário mensal (anual / 12, arredondado). */
export function monthlyWage(player: Player): number {
  return Math.round(player.salary / 12);
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function formatPct(n: number): string {
  return `${Math.round(n * 100)}%`;
}
