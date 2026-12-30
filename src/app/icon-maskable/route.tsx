import { ImageResponse } from "next/og";
import { BRAND_BOLT_PATH, BRAND_COLORS, BRAND_RING_PATH } from "@/components/layout/brand-logo";

export const runtime = "edge";

/** Dedicated 512x512 maskable icon sized inside Android's 61.1% adaptive safe zone. */
export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 512,
          height: 512,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_COLORS.primary,
        }}
      >
        <svg width="310" height="310" viewBox="0 0 32 32" fill="none">
          <path d={BRAND_RING_PATH} stroke={BRAND_COLORS.white} strokeWidth="3.6" strokeLinecap="round" />
          <path d={BRAND_BOLT_PATH} fill={BRAND_COLORS.accent} />
        </svg>
      </div>
    ),
    { width: 512, height: 512 },
  );
}
