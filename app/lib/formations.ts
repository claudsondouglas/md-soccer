import type { Player, PlayerPosition } from "./db";
import type { Formation } from "./leagues";

export const FORMATION_SLOTS: Record<
  Formation,
  Record<PlayerPosition, number>
> = {
  "4-4-2": { GK: 1, DF: 4, MF: 4, FW: 2 },
  "4-3-3": { GK: 1, DF: 4, MF: 3, FW: 3 },
  "5-3-2": { GK: 1, DF: 5, MF: 3, FW: 2 },
};

const ORDER: PlayerPosition[] = ["GK", "DF", "MF", "FW"];

export interface SquadSplit {
  starters: Player[];
  reserves: Player[];
  startersByPosition: Record<PlayerPosition, Player[]>;
  reservesByPosition: Record<PlayerPosition, Player[]>;
}

export function splitSquad(squad: Player[], formation: Formation): SquadSplit {
  const slots = FORMATION_SLOTS[formation];
  const starters: Player[] = [];
  const reserves: Player[] = [];
  const startersByPosition: Record<PlayerPosition, Player[]> = {
    GK: [],
    DF: [],
    MF: [],
    FW: [],
  };
  const reservesByPosition: Record<PlayerPosition, Player[]> = {
    GK: [],
    DF: [],
    MF: [],
    FW: [],
  };

  for (const pos of ORDER) {
    const all = squad
      .filter((p) => p.position === pos)
      .sort((a, b) => b.overall - a.overall);
    const count = slots[pos];
    const top = all.slice(0, count);
    const rest = all.slice(count);
    starters.push(...top);
    reserves.push(...rest);
    startersByPosition[pos] = top;
    reservesByPosition[pos] = rest;
  }

  return { starters, reserves, startersByPosition, reservesByPosition };
}
