import type { FinanceEntry } from "./db";
import type { Club } from "./leagues";

/**
 * Receita anual base do clube derivada do rating: rating 1.0 = R$ 1 bi,
 * rating 0 = R$ 0 (na prática, piso pequeno). Curva quase-linear com leve
 * compressão para clubes muito grandes.
 *
 * Esta receita NÃO inclui patrocínios — eles entram via contratos próprios.
 */
export function annualRevenue(club: Club): number {
  const r = Math.max(0, Math.min(1, club.rating));
  // Pequeno piso (R$ 5M) para clubes pequenos terem caixa básico.
  const base = 5_000_000 + r * 1_000_000_000;
  return Math.round(base);
}

export function totalCash(entries: FinanceEntry[]): number {
  return entries.reduce((sum, e) => sum + e.amount, 0);
}

const moneyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

export function formatBRL(value: number): string {
  return moneyFormatter.format(value);
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}R$ ${(abs / 1_000_000_000).toFixed(2)} bi`;
  }
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(1).replace(".0", "")} mi`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${(abs / 1_000).toFixed(0)} k`;
  }
  return formatBRL(value);
}
