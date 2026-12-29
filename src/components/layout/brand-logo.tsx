export const BRAND_COLORS = {
  primary: "#3e30d9",
  accent: "#51b206",
  white: "#ffffff",
} as const;

export const BRAND_RING_PATH = "M 28.58 43.33 A 13.6 13.6 0 1 1 43.20 26.51";
export const BRAND_BOLT_PATH =
  "M 35.16 30.01 L 46.19 35.95 L 40.11 38.35 L 47.81 49.03 L 34.73 44.29 L 40.60 41.82 Z";

/** Shared Quizzzz geometric mark: Urbanist-inspired open "Q" ring with a lightning-bolt tail. */
export function BrandLogo({ className = "size-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`brand-logo ${className}`.trim()}
    >
      <rect width="64" height="64" rx="16" fill={BRAND_COLORS.primary} />
      <path
        d={BRAND_RING_PATH}
        stroke={BRAND_COLORS.white}
        strokeWidth="8.4"
        strokeLinecap="round"
        fill="none"
      />
      <path
        className="brand-logo-bolt"
        d={BRAND_BOLT_PATH}
        fill={BRAND_COLORS.accent}
        stroke={BRAND_COLORS.accent}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
