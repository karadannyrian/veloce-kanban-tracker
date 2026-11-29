import { after } from "next/server";

/**
 * Transactional email through Resend's REST API (plain fetch: no SDK, works on Node and Workers).
 * Without RESEND_API_KEY email is "disabled": verification is not required and password
 * reset is hidden, so the app still works locally and on a fresh deploy.
 */
export const emailEnabled = Boolean(process.env.RESEND_API_KEY);

const FROM = process.env.EMAIL_FROM ?? "Veloce <onboarding@resend.dev>";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function sendEmail(message: { to: string; subject: string; html: string; text: string }): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, ...message }),
  });
  if (!response.ok) {
    throw new Error(`Resend rejected the email (${response.status}): ${await response.text()}`);
  }
}

/**
 * Send without making the HTTP response wait for (or reveal the timing of) delivery.
 * That keeps "forgot password" from leaking which addresses have accounts.
 */
function inBackground(task: Promise<void>): void {
  const guarded = task.catch((error) => console.error("[email] send failed", error));
  try {
    after(guarded);
  } catch {
    void guarded; // outside a request scope (scripts): just let it run
  }
}

function layout(heading: string, intro: string, action: string, url: string, outro: string) {
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f6f7;font-family:system-ui,sans-serif;color:#18181b">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
<p style="margin:0 0 16px;font-weight:600">Veloce</p>
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(heading)}</h1>
<p style="margin:0 0 24px;line-height:1.5">${escapeHtml(intro)}</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#18181b;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px">${escapeHtml(action)}</a></p>
<p style="margin:0 0 8px;font-size:13px;color:#52525b;word-break:break-all">Or paste this link into your browser:<br>${escapeHtml(url)}</p>
<p style="margin:16px 0 0;font-size:13px;color:#52525b">${escapeHtml(outro)}</p>
</div></body></html>`;
  const text = `${heading}\n\n${intro}\n\n${action}: ${url}\n\n${outro}`;
  return { html, text };
}

export function sendVerificationEmail(to: string, name: string | null | undefined, url: string): void {
  const { html, text } = layout(
    "Confirm your email",
    `Hi ${name?.trim() || "there"}, confirm your email address to finish setting up your Veloce account. The link works for one hour.`,
    "Confirm email",
    url,
    "If you didn't create a Veloce account, you can ignore this message.",
  );
  inBackground(sendEmail({ to, subject: "Confirm your email for Veloce", html, text }));
}

export function sendPasswordResetEmail(to: string, name: string | null | undefined, url: string): void {
  const { html, text } = layout(
    "Reset your password",
    `Hi ${name?.trim() || "there"}, we received a request to reset your Veloce password. The link works for one hour.`,
    "Choose a new password",
    url,
    "If you didn't ask for this, you can ignore this message; your password stays the same.",
  );
  inBackground(sendEmail({ to, subject: "Reset your Veloce password", html, text }));
}
