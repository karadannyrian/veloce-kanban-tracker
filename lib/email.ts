import { after } from "next/server";
import { takeToken } from "@/lib/rate-limit";

/**
 * Transactional email, two interchangeable providers:
 *  - SMTP (e.g. a Gmail account + app password): SMTP_USER / SMTP_PASS. No domain needed. Node runtimes only (Vercel).
 *  - Resend's REST API: RESEND_API_KEY. Plain fetch, also works on Workers, but needs a verified domain to mail strangers.
 * SMTP wins if both are set. With neither, email is "disabled": verification is not required and
 * password reset is hidden, so the app still works locally and on a fresh deploy.
 */
const smtpConfigured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
const resendConfigured = Boolean(process.env.RESEND_API_KEY);
export const emailEnabled = smtpConfigured || resendConfigured;

const FROM =
  process.env.EMAIL_FROM ??
  (smtpConfigured ? `Veloce <${process.env.SMTP_USER}>` : "Veloce <onboarding@resend.dev>");

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Message = { to: string; subject: string; html: string; text: string };

async function sendViaSmtp(message: Message): Promise<void> {
  // Imported lazily so builds for runtimes without TCP sockets never load it unless SMTP is configured.
  const { default: nodemailer } = await import("nodemailer");
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: Number(process.env.SMTP_PORT ?? 465) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS?.replace(/\s+/g, "") },
  });
  await transporter.sendMail({ from: FROM, ...message });
}

async function sendEmail(message: Message): Promise<void> {
  if (smtpConfigured) return sendViaSmtp(message);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, ...message }),
  });
  if (!response.ok) {
    throw new Error(`Resend rejected the email (${response.status}): ${await response.text()}`);
  }
}

/** Per-address cap (anti email-bombing) and a daily total (keeps Gmail/Resend quotas from being drained). */
const PER_ADDRESS_LIMIT = 3; // emails of one kind to one address per hour
const DAILY_LIMIT = Number(process.env.EMAIL_DAILY_LIMIT ?? (smtpConfigured ? 400 : 90));

async function allowed(kind: string, to: string): Promise<boolean> {
  const address = await takeToken(`email:${kind}:${to.trim().toLowerCase()}`, PER_ADDRESS_LIMIT, 3600);
  if (!address.ok) {
    console.warn(`[email] ${kind} suppressed: per-address limit`);
    return false;
  }
  const daily = await takeToken("email:daily", DAILY_LIMIT, 86_400);
  if (!daily.ok) console.warn(`[email] ${kind} suppressed: daily limit of ${DAILY_LIMIT} reached`);
  return daily.ok;
}

/**
 * Send without making the HTTP response wait for (or reveal the timing of) delivery.
 * That keeps "forgot password" from leaking which addresses have accounts. Suppressed
 * sends are silent for the same reason: the caller always sees the same response.
 */
function inBackground(kind: string, message: Message): void {
  const task = (async () => {
    if (await allowed(kind, message.to)) await sendEmail(message);
  })().catch((error) => console.error("[email] send failed", error));
  try {
    after(task);
  } catch {
    void task; // outside a request scope (scripts): just let it run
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
  inBackground("verify", { to, subject: "Confirm your email for Veloce", html, text });
}

export function sendPasswordResetEmail(to: string, name: string | null | undefined, url: string): void {
  const { html, text } = layout(
    "Reset your password",
    `Hi ${name?.trim() || "there"}, we received a request to reset your Veloce password. The link works for one hour.`,
    "Choose a new password",
    url,
    "If you didn't ask for this, you can ignore this message; your password stays the same.",
  );
  inBackground("reset", { to, subject: "Reset your Veloce password", html, text });
}
