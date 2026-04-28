import type { Player, PlayerPosition, TeamLineup } from "./db";
import type { Formation } from "./leagues";
import { FORMATION_SLOTS } from "./formations";

const POSITIONS: PlayerPosition[] = ["GK", "DF", "MF", "FW"];

export function emptyLineup(): TeamLineup {
  return { GK: [], DF: [], MF: [], FW: [] };
}

/**
 * Reconcile a saved lineup against the current squad and formation.
 * Keeps saved assignments where possible; backfills empty slots with the
 * highest-overall remaining players for each position.
 */
export function buildLineup(
  squad: Player[],
  formation: Formation,
  saved?: TeamLineup,
): TeamLineup {
  const slots = FORMATION_SLOTS[formation];
  const result = emptyLineup();
  const pool = new Map(squad.map((p) => [p.id, p] as const));

  for (const pos of POSITIONS) {
    const wanted = slots[pos];
    const ids: string[] = [];

    if (saved) {
      for (const id of saved[pos]) {
        if (ids.length >= wanted) break;
        const p = pool.get(id);
        if (p && p.position === pos) {
          ids.push(id);
          pool.delete(id);
        }
      }
    }

    if (ids.length < wanted) {
      const remaining = [...pool.values()]
        .filter((p) => p.position === pos)
        .sort((a, b) => b.overall - a.overall);
      for (const p of remaining) {
        if (ids.length >= wanted) break;
        ids.push(p.id);
        pool.delete(p.id);
      }
    }

    while (ids.length < wanted) ids.push("");
    result[pos] = ids;
  }

  return result;
}

export function getReserves(squad: Player[], lineup: TeamLineup): Player[] {
  const starters = new Set<string>([
    ...lineup.GK,
    ...lineup.DF,
    ...lineup.MF,
    ...lineup.FW,
  ]);
  return squad.filter((p) => !starters.has(p.id));
}

/**
 * Swap two players in the lineup. Handles starter↔starter, starter↔reserve,
 * and reserve↔reserve. Players must share the same position; otherwise the
 * lineup is returned unchanged.
 */
export function swapPlayers(
  lineup: TeamLineup,
  squad: Player[],
  aId: string,
  bId: string,
): TeamLineup {
  if (aId === bId) return lineup;
  const a = squad.find((p) => p.id === aId);
  const b = squad.find((p) => p.id === bId);
  if (!a || !b || a.position !== b.position) return lineup;

  const pos = a.position;
  const next: TeamLineup = {
    GK: [...lineup.GK],
    DF: [...lineup.DF],
    MF: [...lineup.MF],
    FW: [...lineup.FW],
  };
  const arr = next[pos];
  const ai = arr.indexOf(aId);
  const bi = arr.indexOf(bId);

  if (ai >= 0 && bi >= 0) {
    arr[ai] = bId;
    arr[bi] = aId;
  } else if (ai >= 0) {
    arr[ai] = bId;
  } else if (bi >= 0) {
    arr[bi] = aId;
  }
  return next;
}
