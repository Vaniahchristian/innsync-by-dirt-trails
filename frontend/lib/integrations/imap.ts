import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { enqueueMail, readMailbox } from "./mailbox-store";
import { htmlToText, parseOtaEmail } from "./mail";

/** Logs into the hotel mailbox over IMAPS (port 993) and queues unseen OTA mail. */
export async function pollCpanelImapInbox() {
  const mailbox = await readMailbox();
  if (!mailbox.password) {
    return { ok: false as const, error: "Add the mailbox password in Settings. InnSync does not store it in the browser." };
  }
  const client = new ImapFlow({
    host: mailbox.host,
    port: mailbox.port || 993,
    secure: true,
    auth: { user: mailbox.username, pass: mailbox.password },
    logger: false,
  });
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
    await client.logout();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Mailbox connection failed";
    const rejected = /auth|login|credential|invalid/i.test(message);
    return { ok: false as const, error: rejected ? "The mail server rejected the username or password." : "Could not reach the mail server. Check the host and that port 993 is open." };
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

/** Reads recent inbox headers. Does not mark messages as read. */
export async function listImapInbox(limit = 20) {
  const mailbox = await readMailbox();
  if (!mailbox.password) {
    return { ok: false as const, error: "Save the mailbox password to see the inbox." };
  }
  const client = new ImapFlow({
    host: mailbox.host,
    port: mailbox.port || 993,
    secure: true,
    auth: { user: mailbox.username, pass: mailbox.password },
    logger: false,
  });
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
        const start = Math.max(1, exists - Math.max(1, limit) + 1);
        for await (const message of client.fetch(`${start}:*`, { envelope: true, flags: true, uid: true })) {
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
      return { ok: true as const, username: mailbox.username, host: mailbox.host, exists, unseen, messages };
    } finally {
      lock.release();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Mailbox connection failed";
    const rejected = /auth|login|credential|invalid/i.test(message);
    return { ok: false as const, error: rejected ? "The mail server rejected the username or password." : "Could not reach the mail server. Check the host and that port 993 is open." };
  } finally {
    try {
      await client.logout();
    } catch {
      try { await client.close(); } catch { /* already closed */ }
    }
  }
}
