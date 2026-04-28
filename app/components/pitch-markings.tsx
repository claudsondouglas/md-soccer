export function PitchMarkings() {
  return (
    <svg
      viewBox="0 0 100 133"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full text-white/30"
      aria-hidden
    >
      <defs>
        <pattern
          id="pitch-stripes"
          width="100"
          height="14"
          patternUnits="userSpaceOnUse"
        >
          <rect width="100" height="14" fill="rgba(255,255,255,0.03)" />
          <rect y="7" width="100" height="7" fill="rgba(0,0,0,0.04)" />
        </pattern>
      </defs>
      <rect width="100" height="133" fill="url(#pitch-stripes)" />
      <rect
        x="2"
        y="2"
        width="96"
        height="129"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.4"
      />
      <line
        x1="2"
        y1="66.5"
        x2="98"
        y2="66.5"
        stroke="currentColor"
        strokeWidth="0.4"
      />
      <circle
        cx="50"
        cy="66.5"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.4"
      />
      <circle cx="50" cy="66.5" r="0.6" fill="currentColor" />
      <rect
        x="22"
        y="2"
        width="56"
        height="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.4"
      />
      <rect
        x="34"
        y="2"
        width="32"
        height="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.4"
      />
      <rect
        x="22"
        y="117"
        width="56"
        height="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.4"
      />
      <rect
        x="34"
        y="126"
        width="32"
        height="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.4"
      />
    </svg>
  );
}
