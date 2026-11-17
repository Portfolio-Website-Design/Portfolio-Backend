import { env } from "../config/env.js";

export function contactRecipient() {
  return env.MAIL_TO ?? env.ADMIN_EMAIL;
}

export function cleanHeaderValue(value: string) {
  return value.replace(/[\r\n]+/g, " ").trim();
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

type ContactNotification = {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
};

export function contactNotificationHtml(data: ContactNotification) {
  const row = (label: string, value: string) => `
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;width:110px;font-size:13px;color:#64748b;">${label}</td>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:15px;color:#0f172a;">${value}</td>
              </tr>`;

  return `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(15,23,42,0.10);">
            <tr>
              <td style="background:linear-gradient(135deg,#0f172a,#1e293b);padding:28px 32px;">
                <p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#f59e0b;">Nouveau message</p>
                <h1 style="margin:8px 0 0;font-size:22px;color:#ffffff;">${escapeHtml(data.subject || "Sans sujet")}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 8px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row("Nom", escapeHtml(data.name))}${row("E-mail", `<a href="mailto:${escapeHtml(data.email)}" style="color:#d97706;text-decoration:none;">${escapeHtml(data.email)}</a>`)}${row("Téléphone", escapeHtml(data.phone || "Non renseigné"))}
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 32px;">
                <p style="margin:0 0 10px;font-size:13px;color:#64748b;">Message</p>
                <div style="background:#fffbeb;border-left:4px solid #f59e0b;border-radius:10px;padding:20px;font-size:15px;line-height:1.7;color:#1e293b;white-space:pre-wrap;">${escapeHtml(data.message)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background:#f8fafc;font-size:12px;color:#64748b;">
                Cliquez sur « Répondre » pour écrire directement à ${escapeHtml(data.email)}.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

type OutgoingEmail = {
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  html?: string;
  fromName?: string;
};

export async function sendEmail(email: OutgoingEmail) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    console.error("Envoi d'e-mail non configuré (RESEND_API_KEY ou MAIL_FROM manquant)");
    return false;
  }

  const displayName = email.fromName?.replace(/["<>]/g, "").trim();
  const from = displayName ? `"${displayName}" <${env.MAIL_FROM}>` : env.MAIL_FROM;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email.to],
        reply_to: email.replyTo,
        subject: email.subject,
        text: email.text,
        html: email.html,
      }),
    });
    if (!response.ok) console.error("Resend", response.status, await response.text());
    return response.ok;
  } catch {
    console.error("Resend: requête échouée");
    return false;
  }
}
