import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { publicEnv } from "@/lib/env";
import { resolveAppOrigin } from "@/server/http";
import { renderBusinessEmail, type BusinessEmailInput } from "./template";

const DEFAULT_RESEND_FROM = "Quizzzz <onboarding@resend.dev>";

function smtpConfig() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass) return null;
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT?.trim() || "465");
  return { host, port: Number.isFinite(port) && port > 0 ? port : 465, user, pass };
}

export function isMailerConfigured(): boolean {
  return Boolean(smtpConfig() || process.env.RESEND_API_KEY?.trim());
}

let cachedSmtpKey: string | undefined;
let cachedTransporter: Transporter | undefined;

function getSmtpTransporter(smtp: NonNullable<ReturnType<typeof smtpConfig>>): Transporter {
  const key = `${smtp.host}:${smtp.port}:${smtp.user}:${smtp.pass}`;
  if (!cachedTransporter || cachedSmtpKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: { user: smtp.user, pass: smtp.pass },
    });
    cachedSmtpKey = key;
  }
  return cachedTransporter;
}

export async function sendBusinessEmail(params: {
  to: string;
  subject: string;
  content: Omit<BusinessEmailInput, "siteUrl">;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { html, text } = renderBusinessEmail({
    ...params.content,
    siteUrl: resolveAppOrigin(publicEnv.NEXT_PUBLIC_APP_URL),
  });

  const smtp = smtpConfig();
  if (smtp) {
    const from = process.env.EMAIL_FROM?.trim() || `Quizzzz <${smtp.user}>`;
    try {
      const transporter = getSmtpTransporter(smtp);
      await transporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        html,
        text,
      });
      return { ok: true };
    } catch (err) {
      console.error("[mailer] SMTP error sending email:", err);
      return { ok: false, error: "Could not send email via SMTP." };
    }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { ok: false, error: "Mailer is not configured." };

  const from = process.env.EMAIL_FROM?.trim() || DEFAULT_RESEND_FROM;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html,
        text,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("[mailer] Resend API error:", res.status, detail);
      return { ok: false, error: "Could not send email." };
    }
    return { ok: true };
  } catch (err) {
    console.error("[mailer] Network error sending email:", err);
    return { ok: false, error: "Could not reach email provider." };
  }
}
