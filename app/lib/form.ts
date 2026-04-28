import type { Match } from "./db";

const FORM_WINDOW = 10;
const RESULT_WIN = 1;
const RESULT_DRAW = 0.4;
const RESULT_LOSS = 0;
const RECENCY_DECAY = 0.06; // o jogo mais antigo na janela pesa ~40% do mais recente
const GOAL_DIFF_STEP = 0.04;
const GOAL_DIFF_CAP = 3;
const NEUTRAL_BASELINE = 0.5;

/**
 * Forma do clube em [0, 1] a partir dos últimos `FORM_WINDOW` jogos.
 *
 * Melhorias sobre a versão anterior (`vitórias × 0.2` em janela de 5):
 * - Janela de 10 jogos.
 * - Empates contam parcialmente (0.4) — não são tão ruins quanto derrotas.
 * - Peso de recência: jogos recentes pesam mais que antigos.
 * - Diferença de gols ajusta o resultado (4×0 > 1×0; -4 pior que -1).
 * - Sem histórico devolve neutro 0.5 em vez de 0 — assim no início da
 *   carreira ninguém é tratado como em péssima forma.
 */
export function computeForm(
  matches: Match[],
  clubId: string,
  asOfDate: number,
): number {
  const recent = matches
    .filter(
      (m) =>
        m.played &&
        m.date < asOfDate &&
        (m.homeClubId === clubId || m.awayClubId === clubId),
    )
    .sort((a, b) => b.date - a.date)
    .slice(0, FORM_WINDOW);

  if (recent.length === 0) return NEUTRAL_BASELINE;

  let weightedSum = 0;
  let weightTotal = 0;

  recent.forEach((m, i) => {
    const isHome = m.homeClubId === clubId;
    const myScore = isHome ? m.homeScore : m.awayScore;
    const oppScore = isHome ? m.awayScore : m.homeScore;
    if (myScore == null || oppScore == null) return;

    let result: number;
    if (myScore > oppScore) result = RESULT_WIN;
    else if (myScore === oppScore) result = RESULT_DRAW;
    else result = RESULT_LOSS;

    const diff = myScore - oppScore;
    if (diff !== 0) {
      const magnitude = Math.min(Math.abs(diff) - 1, GOAL_DIFF_CAP);
      const sign = diff > 0 ? 1 : -1;
      result = clamp01(result + sign * magnitude * GOAL_DIFF_STEP);
    }

    const recencyWeight = Math.max(0.3, 1 - i * RECENCY_DECAY);
    weightedSum += result * recencyWeight;
    weightTotal += recencyWeight;
  });

  if (weightTotal === 0) return NEUTRAL_BASELINE;
  return clamp01(weightedSum / weightTotal);
}

function clamp01(n: number): number {
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}
