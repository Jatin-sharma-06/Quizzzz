import { BRAND_COLORS } from "./brand-logo";

type IconProps = { className?: string };

/** Celebration popper + #51b206 spark burst for quiz end screens. */
export function CelebrationIcon({ className = "size-5" }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4.1 19.2 C3.6 19.9 4.2 20.8 5.1 20.4 L13.8 16.0 C14.3 15.7 14.4 15.0 14.0 14.6 L9.4 10.0 C9.0 9.6 8.3 9.7 8.0 10.2 Z"
        fill="currentColor"
      />
      <path
        d="M10.4 7.0 Q9.9 4.5 11.7 3.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M16.8 13.6 Q19.2 13.9 20.5 12.1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M17.3 3.2 Q17.6 6.4 20.8 6.7 Q17.6 7.0 17.3 10.2 Q17.0 7.0 13.8 6.7 Q17.0 6.4 17.3 3.2 Z"
        fill={BRAND_COLORS.accent}
      />
      <circle cx="19.6" cy="17.2" r="1.45" fill={BRAND_COLORS.accent} />
      <circle cx="5.8" cy="7.4" r="1.35" fill="currentColor" />
    </svg>
  );
}

/** Geometric rounded key with a #51b206 spark for join/share codes. */
export function KeyCodeIcon({ className = "size-5" }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="7.6" cy="12.6" r="4.1" stroke="currentColor" strokeWidth="2.35" />
      <path
        d="M11.7 12.6 H20.4"
        stroke="currentColor"
        strokeWidth="2.35"
        strokeLinecap="round"
      />
      <path
        d="M16.6 12.6 V16.4 M20.4 12.6 V15.4"
        stroke="currentColor"
        strokeWidth="2.35"
        strokeLinecap="round"
      />
      <path
        d="M17.4 4.2 Q17.6 6.6 20.0 6.8 Q17.6 7.0 17.4 9.4 Q17.2 7.0 14.8 6.8 Q17.2 6.6 17.4 4.2 Z"
        fill={BRAND_COLORS.accent}
      />
    </svg>
  );
}

/** Rounded stopwatch with a #51b206 quarter sweep for quick quiz creation. */
export function MinutesIcon({ className = "size-5" }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M9.6 3.2 H14.4 M12 3.2 V5.8 M17.6 7.2 L19.4 5.4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="13.4" r="7.4" stroke="currentColor" strokeWidth="2.25" />
      <path
        d="M12 13.4 L12 8.7 A4.7 4.7 0 0 1 16.7 13.4 Z"
        fill={BRAND_COLORS.accent}
      />
      <circle cx="12" cy="13.4" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** Crisp geometric cup with a #51b206 spark for live play and final results. */
export function TrophyIcon({ className = "size-5" }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M6.6 6.6 H4.7 C3.8 6.6 3.2 7.4 3.4 8.4 C3.7 10.3 4.9 11.6 6.9 11.8 M17.4 6.6 H19.3 C20.2 6.6 20.8 7.4 20.6 8.4 C20.3 10.3 19.1 11.6 17.1 11.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M6.6 4.4 H17.4 V9.8 C17.4 13.0 15.0 15.4 12 15.4 C9.0 15.4 6.6 13.0 6.6 9.8 Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M12 15.4 V18.6 M8.0 19.6 H16.0"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M12 6.9 Q12.3 9.4 14.8 9.7 Q12.3 10.0 12 12.5 Q11.7 10.0 9.2 9.7 Q11.7 9.4 12 6.9 Z"
        fill={BRAND_COLORS.accent}
      />
    </svg>
  );
}

/** Bold rounded 3-point crown with a #51b206 center jewel for rank #1. */
export function CrownIcon({ className = "size-5" }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M3.8 8.4 L8.4 12.2 L12 5.6 L15.6 12.2 L20.2 8.4 L18.6 17.4 C18.5 18.1 17.9 18.6 17.2 18.6 H6.8 C6.1 18.6 5.5 18.1 5.4 17.4 Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="14.6" r="1.55" fill={BRAND_COLORS.accent} />
    </svg>
  );
}

/** Softly rounded 5-point star replacing literal Unicode star glyphs. */
export function StarBadgeIcon({ className = "size-5" }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M 12.00 4.20 L 14.29 9.24 L 19.80 9.87 L 15.71 13.61 L 16.82 19.03 L 12.00 16.30 L 7.18 19.03 L 8.29 13.61 L 4.20 9.87 L 9.71 9.24 Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
