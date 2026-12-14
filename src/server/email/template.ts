/**
 * Gentle-business transactional email builder for Quizzzz.
 * Escapes all dynamic text and restricts action URLs to http(s) to prevent HTML/script injection.
 */

export type BusinessEmailInput = {
  title: string;
  greeting?: string;
  body: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
  siteUrl?: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHttpUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function renderBusinessEmail({
  title,
  greeting = "Hello,",
  body,
  ctaLabel,
  ctaUrl,
  footnote,
  siteUrl,
}: BusinessEmailInput): { html: string; text: string } {
  const safeTitle = escapeHtml(title);
  const safeGreeting = escapeHtml(greeting);
  const safeCtaUrl = safeHttpUrl(ctaUrl);
  const safeSiteUrl = safeHttpUrl(siteUrl);

  const paragraphsHtml = body
    .map((line) => `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#4b5565;">${escapeHtml(line)}</p>`)
    .join("\n                ");

  const ctaHtml =
    safeCtaUrl && ctaLabel
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
                  <tr>
                    <td align="center" style="background-color:#3e30d9;border-radius:999px;">
                      <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px;">
                        ${escapeHtml(ctaLabel)}
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#667085;">
                  If the button above does not work, copy and paste this link into your browser:
                </p>
                <p style="margin:0 0 24px 0;font-size:12px;line-height:1.5;word-break:break-all;color:#3e30d9;">
                  <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="color:#3e30d9;text-decoration:underline;">${escapeHtml(safeCtaUrl)}</a>
                </p>`
      : "";

  const footnoteHtml = footnote
    ? `<p style="margin:0;padding-top:20px;border-top:1px solid #eef1f6;font-size:13px;line-height:1.5;color:#667085;">${escapeHtml(footnote)}</p>`
    : "";

  const footerLink = safeSiteUrl
    ? ` · <a href="${escapeHtml(safeSiteUrl)}" target="_blank" rel="noopener noreferrer" style="color:#7b8496;text-decoration:underline;">${escapeHtml(safeSiteUrl)}</a>`
    : "";

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f1f3f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#181a25;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f3f7;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e3e7ef;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 20px 32px;border-bottom:1px solid #eef1f6;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="width:32px;height:32px;background-color:#3e30d9;border-radius:10px;text-align:center;vertical-align:middle;color:#ffffff;font-weight:700;font-size:16px;line-height:32px;">
                      Q
                    </td>
                    <td style="padding-left:10px;font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#181a25;">
                      Quizzzz
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;line-height:1.3;letter-spacing:-0.02em;color:#181a25;">
                  ${safeTitle}
                </h1>
                <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#4b5565;">
                  ${safeGreeting}
                </p>
                ${paragraphsHtml}
                ${ctaHtml}
                ${footnoteHtml}
              </td>
            </tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
            <tr>
              <td style="padding:20px 16px 0 16px;text-align:center;font-size:12px;line-height:1.5;color:#7b8496;">
                Sent by Quizzzz${footerLink}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textParts = [
    title,
    "",
    greeting,
    "",
    ...body,
    ...(safeCtaUrl && ctaLabel ? ["", `${ctaLabel}: ${safeCtaUrl}`] : []),
    ...(footnote ? ["", footnote] : []),
    ...(safeSiteUrl ? ["", `Quizzzz — ${safeSiteUrl}`] : ["", "Quizzzz"]),
  ];

  return { html, text: textParts.join("\n") };
}
