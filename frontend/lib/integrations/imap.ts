import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { refreshGoogleAccessToken } from "./google-mail-oauth";
import { enqueueMail, readMailbox, type MailboxConfig } from "./mailbox-store";
import { htmlToText, parseOtaEmail } from "./mail";

async function readyMailbox(mailbox: MailboxConfig): Promise<MailboxConfig> {
  if (mailbox.authType !== "google_oauth") return mailbox;
  if (!mailbox.password) throw new Error("Reconnect this Gmail account with Sign in with Google.");
  const accessToken = await refreshGoogleAccessToken(mailbox.password);
  return { ...mailbox, accessToken };
}

function imapClient(mailbox: MailboxConfig) {
  const auth = mailbox.accessToken
    ? { user: mailbox.username, accessToken: mailbox.accessToken }
    : { user: mailbox.username, pass: mailbox.password };
  return new ImapFlow({
    host: mailbox.host,
    port: mailbox.port || 993,
    secure: true,
    auth,
    logger: false,
  });
}

function imapErrorMessage(error: unknown, mailbox: Pick<MailboxConfig, "host" | "authType">) {
  const detail = error && typeof error === "object" ? error as {
    message?: string;
    responseText?: string;
    serverResponseCode?: string;
    authenticationFailed?: boolean;
    code?: string;
  } : {};
  const blob = [detail.message, detail.responseText, detail.serverResponseCode, detail.code].filter(Boolean).join(" ");
  const rejected = detail.authenticationFailed || /auth|login|credential|invalid/i.test(blob);
  if (rejected) {
    if (mailbox.authType === "google_oauth" || /gmail\.com$/i.test(mailbox.host)) {
      return mailbox.authType === "google_oauth"
        ? "Google mail access expired or was revoked. Connect again with Sign in with Google."
        : "Gmail rejected this password. Use Sign in with Google, or a Google app password.";
    }
    return "The mail server rejected the username or password.";
  }
  return "Could not reach the mail server. Check the host and that port 993 is open.";
}

async function closeImap(client: ImapFlow) {
  try {
    await client.logout();
  } catch {
    try { await client.close(); } catch { /* already closed */ }
  }
}

/** Confirms host, port, username and password before an account is saved. */
export async function verifyImapLogin(mailbox: Pick<MailboxConfig, "host" | "port" | "username" | "password" | "folder"> & { authType?: MailboxConfig["authType"] }) {
  if (!mailbox.password) return { ok: false as const, error: "Enter the mailbox password." };
  const full: MailboxConfig = {
    method: "imap",
    authType: mailbox.authType || "password",
    host: mailbox.host,
    port: mailbox.port || 993,
    username: mailbox.username,
    password: mailbox.password,
    folder: mailbox.folder || "INBOX",
    webhookSecret: "",
    icalToken: "",
  };
  const client = imapClient(full);
  try {
    await client.connect();
    const lock = await client.getMailboxLock(full.folder || "INBOX");
    const exists = client.mailbox && typeof client.mailbox === "object" ? client.mailbox.exists : 0;
    lock.release();
    await closeImap(client);
    return { ok: true as const, exists };
  } catch (error) {
    await closeImap(client);
    return { ok: false as const, error: imapErrorMessage(error, full) };
  }
}

/** Logs into the hotel mailbox over IMAPS (port 993) and queues unseen OTA mail. */
export async function pollCpanelImapInbox(config?: MailboxConfig) {
  let mailbox: MailboxConfig;
  try {
    mailbox = await readyMailbox(config || await readMailbox());
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Mailbox credentials are unavailable." };
  }
  if (!mailbox.password && !mailbox.accessToken) {
    return { ok: false as const, error: "Add the mailbox password in Settings. InnSync does not store it in the browser." };
  }
  const client = imapClient(mailbox);
  let queued = 0;
  let duplicates = 0;
  let skipped = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock(mailbox.folder || "INBOX");
    try {
      const unseen = await client.search({ seen: false });
      const list = Array.isArray(unseen) ? unseen.slice(0, 25) : [];
      for (const seq of list) {
        const message = await client.fetchOne(String(seq), { source: true });
        if (!message || !message.source) continue;
        const parsed = await simpleParser(message.source);
        const text = parsed.text || htmlToText(String(parsed.html || ""));
        const mail = parseOtaEmail({
          from: parsed.from?.text || "",
          subject: parsed.subject || "",
          text,
          messageId: parsed.messageId || `imap-${seq}`,
        });
        if (mail && mail.checkOut > mail.checkIn) {
          const result = await enqueueMail("imap", mail);
          if (result.status === "queued") queued += 1;
          else duplicates += 1;
        } else skipped += 1;
        await client.messageFlagsAdd(String(seq), ["\\Seen"]);
      }
    } finally {
      lock.release();
    }
    await closeImap(client);
  } catch (error) {
    await closeImap(client);
    return { ok: false as const, error: imapErrorMessage(error, mailbox) };
  }
  return { ok: true as const, queued, duplicates, skipped };
}

export interface InboxRow {
  id: string;
  from: string;
  subject: string;
  date: string;
  seen: boolean;
}

/** Reads message text for assistant triage without changing read flags. */
export async function readImapPageForTriage(config: MailboxConfig, page: number, limit = 10) {
  const mailbox = await readyMailbox(config);
  const client = imapClient(mailbox);
  try {
    await client.connect();
    const lock = await client.getMailboxLock(mailbox.folder || "INBOX");
    try {
      const exists = client.mailbox && typeof client.mailbox === "object" ? client.mailbox.exists : 0;
      const end = Math.max(0, exists - (page - 1) * limit);
      const start = Math.max(1, end - limit + 1);
      if (end < start) return [];
      const messages: Array<{ id: string; from: string; subject: string; text: string }> = [];
      for await (const message of client.fetch(`${start}:${end}`, { envelope: true, uid: true, source: true })) {
        if (!message.source) continue;
        const parsed = await simpleParser(message.source);
        messages.push({
          id: String(message.uid || message.seq),
          from: parsed.from?.text || "",
          subject: parsed.subject || "(no subject)",
          text: (parsed.text || htmlToText(String(parsed.html || ""))).slice(0, 4000),
        });
      }
      return messages.reverse();
    } finally {
      lock.release();
    }
  } finally {
    await closeImap(client);
  }
}

/** Loads one message for staff reading: headers + plain text body. Does not change seen flags. */
export async function readImapMessage(config: MailboxConfig, messageId: string) {
  const mailbox = await readyMailbox(config);
  const client = imapClient(mailbox);
  try {
    await client.connect();
    const lock = await client.getMailboxLock(mailbox.folder || "INBOX");
    try {
      const fetched = await client.fetchOne(messageId, { envelope: true, uid: true, source: true, flags: true }, { uid: true });
      if (!fetched || !fetched.source) return null;
      const parsed = await simpleParser(fetched.source);
      const envelope = fetched.envelope;
      const from = envelope?.from?.[0];
      const toList = (envelope?.to || []).map((item) => item.address || item.name || "").filter(Boolean);
      const ccList = (envelope?.cc || []).map((item) => item.address || item.name || "").filter(Boolean);
      const text = (parsed.text || htmlToText(String(parsed.html || ""))).slice(0, 50000);
      return {
        id: String(fetched.uid || fetched.seq || messageId),
        from: from?.name && from?.address ? `${from.name} <${from.address}>` : from?.address || from?.name || parsed.from?.text || "Unknown sender",
        to: toList,
        cc: ccList,
        subject: envelope?.subject || parsed.subject || "(no subject)",
        date: envelope?.date ? new Date(envelope.date).toISOString() : (parsed.date ? parsed.date.toISOString() : ""),
        seen: Boolean(fetched.flags?.has("\\Seen")),
        text,
      };
    } finally {
      lock.release();
    }
  } finally {
    await closeImap(client);
  }
}

/** Loads envelope fields needed to send an approved reply. Does not return body text. */
export async function getImapReplyTarget(config: MailboxConfig, messageId: string) {
  const mailbox = await readyMailbox(config);
  const client = imapClient(mailbox);
  try {
    await client.connect();
    const lock = await client.getMailboxLock(mailbox.folder || "INBOX");
    try {
      const fetched = await client.fetchOne(messageId, { envelope: true, uid: true }, { uid: true });
      if (!fetched) return null;
      const envelope = fetched.envelope;
      if (!envelope) return null;
      const replyTo = envelope.replyTo?.[0] || envelope.from?.[0];
      const to = replyTo?.address || "";
      if (!to) return null;
      return {
        to,
        subject: envelope.subject || "(no subject)",
        messageId: envelope.messageId || "",
        references: envelope.messageId || "",
      };
    } finally {
      lock.release();
    }
  } finally {
    await closeImap(client);
  }
}

/** Reads recent inbox headers. Does not mark messages as read. */
export async function listImapInbox(limit = 20, config?: MailboxConfig, page = 1) {
  let mailbox: MailboxConfig;
  try {
    mailbox = await readyMailbox(config || await readMailbox());
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Mailbox credentials are unavailable." };
  }
  if (!mailbox.password && !mailbox.accessToken) {
    return { ok: false as const, error: "Save the mailbox password to see the inbox." };
  }
  const client = imapClient(mailbox);
  try {
    await client.connect();
    const lock = await client.getMailboxLock(mailbox.folder || "INBOX");
    try {
      const box = client.mailbox && typeof client.mailbox === "object" ? client.mailbox : null;
      const exists = box?.exists || 0;
      const unseenList = await client.search({ seen: false }, { uid: true });
      const unseen = Array.isArray(unseenList) ? unseenList.length : 0;
      const messages: InboxRow[] = [];
      if (exists > 0) {
        const end = Math.max(0, exists - (Math.max(1, page) - 1) * limit);
        const start = Math.max(1, end - Math.max(1, limit) + 1);
        if (end >= start) for await (const message of client.fetch(`${start}:${end}`, { envelope: true, flags: true, uid: true })) {
          const from = message.envelope?.from?.[0];
          messages.push({
            id: String(message.uid || message.seq),
            from: from?.name || from?.address || "Unknown sender",
            subject: message.envelope?.subject || "(no subject)",
            date: message.envelope?.date ? new Date(message.envelope.date).toISOString() : "",
            seen: Boolean(message.flags?.has("\\Seen")),
          });
        }
      }
      messages.reverse();
      return { ok: true as const, username: mailbox.username, host: mailbox.host, exists, unseen, page, pageSize: limit, pages: Math.ceil(exists / limit), messages };
    } finally {
      lock.release();
    }
  } catch (error) {
    return { ok: false as const, error: imapErrorMessage(error, mailbox) };
  } finally {
    await closeImap(client);
  }
}
