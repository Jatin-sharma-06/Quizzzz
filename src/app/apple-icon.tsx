import { ImageResponse } from "next/og";
import { BRAND_BOLT_PATH, BRAND_COLORS, BRAND_RING_PATH } from "@/components/layout/brand-logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_COLORS.primary,
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="180"
          height="180"
          viewBox="0 0 64 64"
          fill="none"
        >
          <path
            d={BRAND_RING_PATH}
            stroke={BRAND_COLORS.white}
            strokeWidth="8.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={BRAND_BOLT_PATH}
            fill={BRAND_COLORS.accent}
            stroke={BRAND_COLORS.accent}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    { ...size },
  );
}
