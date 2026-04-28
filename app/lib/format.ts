export function formatKickoff(kickoffMinutes: number | undefined): string {
  if (kickoffMinutes == null) return "";
  const h = Math.floor(kickoffMinutes / 60);
  const m = kickoffMinutes % 60;
  return `${h.toString().padStart(2, "0")}h${m.toString().padStart(2, "0")}`;
}
