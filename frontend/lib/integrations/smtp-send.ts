import { createTransport, type Transporter } from "nodemailer";
import { refreshGoogleAccessToken } from "./google-mail-oauth";
import type { MailboxConfig } from "./mailbox-store";

function smtpHostFor(mailbox: MailboxConfig) {
  if (mailbox.authType === "google_oauth" || /gmail\.com$/i.test(mailbox.host)) return "smtp.gmail.com";
  if (/ionos\./i.test(mailbox.host)) return "smtp.ionos.com";
  return mailbox.host.replace(/^imap\./i, "smtp.") || mailbox.host;
}

export async function sendMailboxReply(
  mailbox: MailboxConfig,
  input: { to: string; subject: string; text: string; inReplyTo?: string; references?: string },
) {
  const to = input.to.trim();
  const text = input.text.trim();
  if (!to || !text) throw new Error("Reply needs a recipient and message body.");

  const subject = /^(re:\s*)/i.test(input.subject) ? input.subject : `Re: ${input.subject || "(no subject)"}`;
  let transporter: Transporter;

  if (mailbox.authType === "google_oauth") {
    if (!mailbox.password) throw new Error("Reconnect this Gmail account with Sign in with Google.");
    const accessToken = await refreshGoogleAccessToken(mailbox.password);
    transporter = createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { type: "OAuth2", user: mailbox.username, accessToken },
    });
  } else {
    if (!mailbox.password) throw new Error("Mailbox password is missing. Reconnect the IMAP account.");
    transporter = createTransport({
      host: smtpHostFor(mailbox),
      port: 465,
      secure: true,
      auth: { user: mailbox.username, pass: mailbox.password },
    });
  }

  await transporter.sendMail({
    from: mailbox.username,
    to,
    subject,
    text,
    inReplyTo: input.inReplyTo || undefined,
    references: input.references || input.inReplyTo || undefined,
  });
}
