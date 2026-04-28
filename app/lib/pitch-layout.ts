import type { PlayerPosition } from "./db";
import type { Formation } from "./leagues";

export interface SlotCoord {
  pos: PlayerPosition;
  /** Index within the position group (matches lineup[pos][index]). */
  index: number;
  /** 0–100, left to right. */
  x: number;
  /** 0–100, top (opponent goal) to bottom (own goal). */
  y: number;
}

const Y_GK = 90;
const Y_DF = 70;
const Y_MF = 47;
const Y_FW = 22;

function evenlySpaced(count: number, edge = 12): number[] {
  if (count <= 0) return [];
  if (count === 1) return [50];
  const span = 100 - edge * 2;
  return Array.from({ length: count }, (_, i) => edge + (span * i) / (count - 1));
}

const LAYOUTS: Record<Formation, SlotCoord[]> = {
  "4-4-2": [
    { pos: "GK", index: 0, x: 50, y: Y_GK },
    ...evenlySpaced(4).map((x, i) => ({ pos: "DF" as const, index: i, x, y: Y_DF })),
    ...evenlySpaced(4).map((x, i) => ({ pos: "MF" as const, index: i, x, y: Y_MF })),
    ...evenlySpaced(2, 30).map((x, i) => ({ pos: "FW" as const, index: i, x, y: Y_FW })),
  ],
  "4-3-3": [
    { pos: "GK", index: 0, x: 50, y: Y_GK },
    ...evenlySpaced(4).map((x, i) => ({ pos: "DF" as const, index: i, x, y: Y_DF })),
    ...evenlySpaced(3, 22).map((x, i) => ({ pos: "MF" as const, index: i, x, y: Y_MF })),
    ...evenlySpaced(3, 18).map((x, i) => ({ pos: "FW" as const, index: i, x, y: Y_FW })),
  ],
  "5-3-2": [
    { pos: "GK", index: 0, x: 50, y: Y_GK },
    ...evenlySpaced(5, 8).map((x, i) => ({ pos: "DF" as const, index: i, x, y: Y_DF })),
    ...evenlySpaced(3, 22).map((x, i) => ({ pos: "MF" as const, index: i, x, y: Y_MF })),
    ...evenlySpaced(2, 30).map((x, i) => ({ pos: "FW" as const, index: i, x, y: Y_FW })),
  ],
};

export function getPitchLayout(formation: Formation): SlotCoord[] {
  return LAYOUTS[formation];
}

export const FORMATIONS: Formation[] = ["4-4-2", "4-3-3", "5-3-2"];
