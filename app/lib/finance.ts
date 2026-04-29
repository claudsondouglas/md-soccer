import type { FinanceEntry } from "./db";
import type { Club } from "./leagues";

/**
 * Receita anual "estatutária" do clube — TV, cotas regionais, sócio-
 * torcedor: o que NÃO está modelado em outros fluxos (patrocínio, bilheteria,
 * premiação, transferência). Fica metade do que era na primeira versão pra
 * dar espaço aos patrocínios da IA, que agora são creditados de verdade.
 *
 * Em termos de calibração: rating 1.0 ≈ R$ 500M/ano de "outros"; rating 0
 * ≈ R$ 2.5M (piso). Curva linear.
 */
export function annualRevenue(club: Club): number {
  const r = Math.max(0, Math.min(1, club.rating));
  const base = 2_500_000 + r * 500_000_000;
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
