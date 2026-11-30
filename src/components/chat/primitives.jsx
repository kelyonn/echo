// Small presentational pieces shared by the chat screen.
import { useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const AVATAR_COLORS = [
  { bg: 'rgba(30,58,138,0.14)',  text: '#1e3a8a' },
  { bg: 'rgba(13,110,74,0.14)',  text: '#0d6e4a' },
  { bg: 'rgba(109,30,138,0.14)', text: '#6d1e8a' },
  { bg: 'rgba(138,61,30,0.14)',  text: '#8a3d1e' },
  { bg: 'rgba(30,106,138,0.14)', text: '#1e6a8a' },
  { bg: 'rgba(138,110,30,0.14)', text: '#8a6e1e' },
];

function getAvatarColor(user) {
  let h = 0;
  for (let i = 0; i < user.length; i++) h = user.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

export function Avatar({ user, size = 32 }) {
  const c = getAvatarColor(user);
  return (
    <div
      style={{
        width: size, height: size, borderRadius: '50%',
        background: c.bg, color: c.text,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 600, fontSize: size * 0.38, flexShrink: 0,
        border: `1.5px solid ${c.text}44`,
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      {user[0].toUpperCase()}
    </div>
  );
}

// ─── Markdown renderer ────────────────────────────────────────────────────────

marked.setOptions({ breaks: true, gfm: true });

export function MarkdownText({ text }) {
  // Highlight @mentions before markdown processing
  const processed = (text || '').replace(/@(\w+)/g, '<span class="md-mention">@$1</span>');
  const html = DOMPurify.sanitize(marked.parse(processed), {
    ADD_TAGS: ['span'],
    ADD_ATTR: ['class'],
  });
  return (
    <div
      className="md-content"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: html }}
      style={{ margin: 0 }}
    />
  );
}

// ─── IconBtn ─────────────────────────────────────────────────────────────────

export function IconBtn({ onClick, title, children, dark, active = false, style = {} }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: 36, height: 36, borderRadius: '50%',
        border: dark
          ? (active || hovered ? '1px solid rgba(255,255,255,0.2)' : '1px solid rgba(255,255,255,0.1)')
          : (active || hovered ? '1px solid rgba(255,255,255,0.8)' : '1px solid rgba(255,255,255,0.55)'),
        background: dark
          ? (hovered ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.07)')
          : (hovered ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.5)'),
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
        transition: 'all 0.18s ease',
        outline: 'none',
        color: dark ? 'rgba(238,242,255,0.6)' : 'rgba(17,24,39,0.55)',
        ...style,
      }}
    >
      {children}
    </button>
  );
}

// ─── ActionIconBtn (message hover toolbar) ───────────────────────────────────

export function ActionIconBtn({ onClick, title, children, danger = false, active = false }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: 26, height: 26, borderRadius: 6, border: 'none',
        background: hovered
          ? (danger ? 'rgba(239,68,68,0.14)' : 'rgba(96,165,250,0.13)')
          : 'transparent',
        cursor: 'pointer', outline: 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: danger
          ? (hovered ? '#ef4444' : 'inherit')
          : (active ? '#60a5fa' : 'inherit'),
        transition: 'all 0.12s ease',
        flexShrink: 0,
      }}
    >
      {children}
    </button>
  );
}
