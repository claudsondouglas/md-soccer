import { useMemo } from "react";
import { createAvatar } from "@dicebear/core";
import * as miniavs from "@dicebear/miniavs";

interface PlayerAvatarProps {
  seed: string;
  size?: number;
  className?: string;
}

export function PlayerAvatar({
  seed,
  size = 32,
  className = "",
}: PlayerAvatarProps) {
  const dataUri = useMemo(
    () =>
      createAvatar(miniavs, {
        seed,
        size,
        hair: [
          "balndess",
          "slaughter",
          "curly",
          "stylish",
          "elvis",
          "classic02",
          "classic01",
        ],
        mustacheProbability: 50,
        glassesProbability: 0, // 👈
      }).toDataUri(),
    [seed, size],
  );
  return (
    <img
      src={dataUri}
      alt=""
      width={size}
      height={size}
      className={`rounded-full bg-white/10 ${className}`}
    />
  );
}
