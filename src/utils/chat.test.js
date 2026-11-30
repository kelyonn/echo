import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatChatLabel, formatDateDivider, lsLoad, lsSave, MAX_STORED, safeParse, SLASH_CMDS } from './chat';
import { normalizeOneToOneTopic } from './topic';

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

describe('safeParse', () => {
  it('keeps a normal JSON message as sent', () => {
    const raw = JSON.stringify({ id: 'a1', type: 'text', content: 'hi', sender: 'amy' });
    expect(safeParse(raw)).toMatchObject({ id: 'a1', content: 'hi', sender: 'amy' });
  });

  it('replaces a message from the old encrypted client with a readable notice', () => {
    const raw = JSON.stringify({ id: 'b2', type: 'text', content: '[Encrypted]', encrypted: 'x', sender: 'bob' });
    const msg = safeParse(raw);
    expect(msg.content).toMatch(/outdated client/);
    expect(msg.encrypted).toBeUndefined();
    expect(msg.sender).toBe('bob');
  });

  it('never throws on garbage, and always returns a message with an id', () => {
    for (const raw of ['', 'not json', '{', 'amy: hello']) {
      const msg = safeParse(raw);
      expect(msg.id).toBeTruthy();
      expect(typeof msg.content).toBe('string');
    }
  });
});

describe('local history', () => {
  beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('round-trips messages for a topic', () => {
    const msgs = [{ id: '1', sender: 'amy', content: 'hi' }];
    lsSave('chat', msgs);
    expect(lsLoad('chat')).toEqual(msgs);
  });

  it('does not keep system notices', () => {
    lsSave('chat', [{ id: '1', sender: 'system', content: 'amy joined' }, { id: '2', sender: 'amy', content: 'hi' }]);
    expect(lsLoad('chat').map((m) => m.id)).toEqual(['2']);
  });

  it(`keeps only the newest ${MAX_STORED} messages`, () => {
    const msgs = Array.from({ length: MAX_STORED + 50 }, (_, i) => ({ id: String(i), sender: 'amy' }));
    lsSave('chat', msgs);
    const kept = lsLoad('chat');
    expect(kept).toHaveLength(MAX_STORED);
    expect(kept[0].id).toBe('50');
  });

  it('returns null for a topic with no history or corrupt history', () => {
    expect(lsLoad('nothing')).toBeNull();
    localStorage.setItem('echo_msgs_bad', '{not json');
    expect(lsLoad('bad')).toBeNull();
  });

  it('does not throw when storage is full', () => {
    vi.stubGlobal('localStorage', { ...fakeStorage(), setItem: () => { throw new Error('QuotaExceededError'); } });
    expect(() => lsSave('chat', [{ id: '1', sender: 'amy' }])).not.toThrow();
  });
});

describe('formatChatLabel', () => {
  const dm = normalizeOneToOneTopic('amy', 'zoe');
  it('shows the other person in a direct message, whichever side you are', () => {
    expect(formatChatLabel(dm, 'amy')).toBe('zoe');
    expect(formatChatLabel(dm, 'Zoe')).toBe('amy');
  });
  it('leaves a group topic as it is', () => {
    expect(formatChatLabel('chat', 'amy')).toBe('chat');
  });
});

describe('formatDateDivider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 30, 12, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('says Today and Yesterday by local calendar day', () => {
    expect(formatDateDivider(new Date(2026, 10, 30, 0, 5).toISOString())).toBe('Today');
    expect(formatDateDivider(new Date(2026, 10, 29, 23, 55).toISOString())).toBe('Yesterday');
  });
  it('adds the year only for another year', () => {
    expect(formatDateDivider(new Date(2026, 10, 2).toISOString())).not.toMatch(/2026/);
    expect(formatDateDivider(new Date(2025, 10, 2).toISOString())).toMatch(/2025/);
  });
});

describe('slash commands', () => {
  it('have unique names', () => {
    const names = SLASH_CMDS.map((c) => c.cmd);
    expect(new Set(names).size).toBe(names.length);
  });
});
