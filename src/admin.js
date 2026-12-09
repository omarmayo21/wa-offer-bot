// Admin gate: only the owner's own chats count. Everything else is ignored silently.
const userPart = (jid) => (jid ? String(jid).split('@')[0].split(':')[0] : '');
const isGroupish = (jid) => /@(g\.us|broadcast|newsletter)$/.test(jid || '') || jid === 'status@broadcast';

// msg: Baileys message {key:{remoteJid, remoteJidAlt, fromMe, participant}}
// own: {id, lid} of the linked account.  adminNumbers: digits-only list from config.
export function isAdminMessage(msg, own, adminNumbers) {
  const k = msg?.key;
  if (!k || !k.remoteJid || isGroupish(k.remoteJid)) return false;
  const chat = [k.remoteJid, k.remoteJidAlt].filter(Boolean).map(userPart);
  if (k.fromMe) {
    // Message typed by the owner on this account: counts only in his "message yourself" chat.
    const mine = [own?.id, own?.lid].filter(Boolean).map(userPart);
    return chat.some((c) => mine.includes(c));
  }
  // Message from another number: counts only if that number is one of the owner's listed numbers.
  return chat.some((c) => adminNumbers.includes(c));
}
// Where to send the reply.
export const replyJid = (msg) => msg.key.remoteJid;
