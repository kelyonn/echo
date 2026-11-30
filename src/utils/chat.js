// Pure helpers for the chat screen: message parsing, local history, labels and dates.
import { parseMessage } from './messageFormatter';
import { normalizeUsername, parseOneToOneTopic } from './topic';

export function formatChatLabel(topic, username) {
  const parsed = parseOneToOneTopic(topic);
  if (!parsed) return topic;
  const me = normalizeUsername(username);
  return normalizeUsername(parsed.userA) === me ? parsed.userB : parsed.userA;
}

export function nowTime() {
  const n = new Date();
  return `${n.getHours().toString().padStart(2, '0')}:${n.getMinutes().toString().padStart(2, '0')}`;
}

export function safeParse(raw) {
  try {
    const msg = parseMessage(raw);
    // Old builds sent DMs with content:'[Encrypted]' + an encrypted field.
    // We no longer have the decrypt key, so show a helpful fallback instead.
    if (msg.content === '[Encrypted]' || msg.encrypted) {
      return {
        ...msg,
        content: 'Message from an outdated client. Ask them to hard-refresh (Ctrl+Shift+R / Cmd+Shift+R).',
        encrypted: undefined,
      };
    }
    return msg;
  } catch {
    return {
      id: `msg_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      type: 'text',
      content: raw,
      sender: 'system',
      timestamp: new Date().toISOString(),
    };
  }
}

export const LS_PREFIX = 'echo_msgs_';
export const MAX_STORED = 200;

export function lsLoad(topic) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + topic);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function lsSave(topic, msgs) {
  try {
    // Never persist system messages — they're transient presence/event notices
    const toStore = msgs.filter(m => m.sender !== 'system').slice(-MAX_STORED);
    localStorage.setItem(LS_PREFIX + topic, JSON.stringify(toStore));
  } catch {
    // Storage full or blocked (private mode): history just isn't kept.
  }
}

export function formatDateDivider(ts) {
  const d    = new Date(ts);
  const now  = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString())  return 'Today';
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], {
    month: 'short', day: 'numeric',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

// ─── Slash commands ────────────────────────────────────────────────────────────

export const SLASH_CMDS = [
  { cmd: 'me',    args: '<action>', desc: 'Broadcast an action' },
  { cmd: 'shrug', args: '',         desc: 'Send ¯\\_(ツ)_/¯' },
  { cmd: 'clear', args: '',         desc: 'Clear chat history' },
  { cmd: 'help',  args: '',         desc: 'Show all commands' },
];

// ─── Disappearing message options ────────────────────────────────────────────

export const EXPIRY_OPTIONS = [
  { label: 'Off', ms: 0 },
  { label: '30s', ms: 30_000 },
  { label: '5m',  ms: 5 * 60_000 },
  { label: '1h',  ms: 60 * 60_000 },
  { label: '24h', ms: 24 * 60 * 60_000 },
];

// Simple beep for incoming messages (WebAudio, no asset needed)
export function playNotificationSound() {
  try {
    const ctx  = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // No audio context (old browser or blocked autoplay): stay silent.
  }
}
