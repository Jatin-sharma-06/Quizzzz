import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { getAdmin } from "@/server/auth/session";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Quizzzz - live quiz competitions",
  description: "Host real-time quiz competitions with fair, server-timed scoring.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The Next.js dev "N" badge only exists in `next dev`. Hide it (and the dev error overlay) for everyone except the
  // Super Admin. Production builds never render it, so we skip the extra auth lookup there.
  const hideDevBadge = process.env.NODE_ENV !== "production" && !(await getAdmin());
  return (
    <html lang="en" suppressHydrationWarning>
      <head>{hideDevBadge && <style>{"nextjs-portal{display:none!important}"}</style>}</head>
      <body className={inter.variable + " font-sans"}>
        <ThemeProvider>
          {children}
          <Toaster richColors position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
