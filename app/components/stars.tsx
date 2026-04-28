interface StarsProps {
  rating: number;
  className?: string;
}

const STARS = [0, 1, 2, 3, 4];

export function Stars({ rating, className = "" }: StarsProps) {
  const safe = Math.max(0, Math.min(1, rating));
  const score = safe * 5;
  const label = `${(safe * 10).toFixed(1)} de 10`;

  return (
    <div
      className={`inline-flex gap-0.5 leading-none ${className}`}
      aria-label={label}
      title={label}
    >
      {STARS.map((i) => {
        const fill = Math.max(0, Math.min(1, score - i));
        return (
          <span key={i} className="relative inline-block">
            <span className="text-white/20">★</span>
            <span
              className="absolute inset-0 overflow-hidden text-yellow-400"
              style={{ width: `${fill * 100}%` }}
            >
              ★
            </span>
          </span>
        );
      })}
    </div>
  );
}
