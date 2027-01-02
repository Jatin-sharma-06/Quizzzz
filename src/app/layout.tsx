import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Urbanist } from "next/font/google";
import { Toaster } from "sonner";
import { SwRegister } from "@/components/layout/sw-register";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { publicEnv } from "@/lib/env";
import { getAdmin } from "@/server/auth/session";
import "./globals.css";

const urbanist = Urbanist({ subsets: ["latin"], variable: "--font-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0466c8" },
    { media: "(prefers-color-scheme: dark)", color: "#001233" },
  ],
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
  title: "Quizzzz - live quiz competitions",
  description: "Host real-time quiz competitions and voting polls with fair, server-timed scoring.",
  appleWebApp: {
    capable: true,
    title: "Quizzzz",
    statusBarStyle: "default",
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The Next.js dev "N" badge only exists in `next dev`. Hide it (and the dev error overlay) for everyone except the
  // Super Admin. Production builds never render it, so we skip the extra auth lookup there.
  const hideDevBadge = process.env.NODE_ENV !== "production" && !(await getAdmin());
  return (
    <html lang="en" suppressHydrationWarning>
      <head>{hideDevBadge && <style>{"nextjs-portal{display:none!important}"}</style>}</head>
      <body className={`${urbanist.variable} ${mono.variable} font-sans`}>
        <ThemeProvider>
          {children}
          <Toaster richColors position="top-center" />
          <SwRegister />
        </ThemeProvider>
      </body>
    </html>
  );
}
