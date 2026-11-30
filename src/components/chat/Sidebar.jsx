// The chat list panel: wordmark, profile and connection status, chats, notifications and sign-out.
import { LogOut, Moon, Plus, Sun, Volume2, X } from 'lucide-react';
import { Avatar, IconBtn } from './primitives';

export default function Sidebar({
  username, status, statusColor, dark, onToggleDark, onSignOut,
  tabs, activeTabIndex, onSelectChat, onNewChat, onLeaveChat,
  dividerColor, textPrimary, textSecondary, textTertiary,
}) {
  return (
  <>
    {/* Wordmark */}
    <div style={{ padding: '20px 20px 14px', borderBottom: `1px solid ${dividerColor}` }}>
      <div
        style={{
          fontFamily: "'DM Serif Display', serif",
          fontSize: 22, fontStyle: 'italic', lineHeight: 1,
          backgroundImage: dark
            ? 'linear-gradient(135deg, #e0eaff 0%, #88c8f0 100%)'
            : 'linear-gradient(135deg, #111827 0%, #1e4aaa 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
        }}
      >
        Echo
      </div>
      <div style={{ fontSize: 10, color: textTertiary, marginTop: 4, letterSpacing: '0.06em', fontWeight: 600 }}>
        MESH CHAT
      </div>
    </div>

    {/* Profile row */}
    <div
      style={{
        padding: '12px 16px',
        borderBottom: `1px solid ${dividerColor}`,
        display: 'flex', flexDirection: 'column', gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Avatar user={username} size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {username}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
            <span style={{ fontSize: 11, color: textTertiary }}>{status}</span>
          </div>
        </div>
        <IconBtn dark={dark} title={dark ? 'Light mode' : 'Dark mode'} onClick={onToggleDark}>
          {dark ? <Sun size={15} /> : <Moon size={15} />}
        </IconBtn>
      </div>
    </div>

    {/* Chats list */}
    <div style={{ flex: 1, overflowY: 'auto', padding: '10px 10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 8px 8px' }}>
        <span style={{ fontSize: 10, color: textTertiary, letterSpacing: '0.08em', fontWeight: 600, textTransform: 'uppercase' }}>
          Chats
        </span>
        <button
          type="button"
          title="New chat"
          onClick={onNewChat}
          style={{
            width: 22, height: 22, borderRadius: '50%',
            border: dark ? '1px solid rgba(255,255,255,0.14)' : '1px solid rgba(0,0,0,0.12)',
            background: 'transparent',
            cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: textTertiary,
            transition: 'all 0.18s ease',
          }}
        >
          <Plus size={13} />
        </button>
      </div>

      {tabs.map((tab, index) => {
        const active = activeTabIndex === index;
        return (
          <div
            key={tab.topic}
            onClick={() => {
              onSelectChat(index);
            }}
            style={{
              width: '100%',
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '9px 12px',
              borderRadius: 12,
              border: active
                ? dark ? '1px solid rgba(148,163,184,0.18)' : '1px solid rgba(30,80,180,0.16)'
                : '1px solid transparent',
              background: active
                ? dark ? 'rgba(96,165,250,0.1)' : 'rgba(30,80,180,0.07)'
                : 'transparent',
              cursor: 'pointer',
              marginBottom: 3,
              transition: 'all 0.18s ease',
              color: active ? textPrimary : textSecondary,
            }}
          >
            <div style={{
              width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
              background: active
                ? dark ? '#60a5fa' : '#1e4aaa'
                : dark ? 'rgba(255,255,255,0.18)' : 'rgba(17,24,39,0.18)',
            }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: active ? 500 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {tab.label}
              </div>
            </div>
            {index > 0 && (
              <button
                type="button"
                title="Leave chat"
                onClick={(e) => { e.stopPropagation(); onLeaveChat(tab.topic); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: textTertiary, padding: 0, lineHeight: 1, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: '50%' }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        );
      })}
    </div>

    {/* Enable notifications prompt */}
    {'Notification' in window && Notification.permission !== 'granted' && (
      <div style={{ padding: '0 12px 8px' }}>
        <button
          type="button"
          onClick={() => Notification.requestPermission()}
          style={{
            width: '100%', padding: '8px 12px', borderRadius: 10,
            border: dark ? '1px solid rgba(96,165,250,0.25)' : '1px solid rgba(30,74,170,0.2)',
            background: dark ? 'rgba(96,165,250,0.08)' : 'rgba(30,74,170,0.06)',
            cursor: 'pointer', fontSize: 11, fontWeight: 500,
            color: dark ? '#60a5fa' : '#1e4aaa',
            fontFamily: "'DM Sans', sans-serif",
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          }}
        >
          <Volume2 size={12} />
          {Notification.permission === 'denied' ? 'Notifications blocked in browser' : 'Enable notifications'}
        </button>
      </div>
    )}

    {/* Sign out */}
    <div style={{ padding: '10px 12px 16px' }}>
      <button
        type="button"
        onClick={onSignOut}
        style={{
          width: '100%', padding: '9px 12px', borderRadius: 12,
          border: dark ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.08)',
          background: 'transparent', cursor: 'pointer',
          fontSize: 12, color: textTertiary,
          fontFamily: "'DM Sans', sans-serif",
          transition: 'all 0.2s ease', textAlign: 'left',
          letterSpacing: '0.01em',
          display: 'flex', alignItems: 'center', gap: 8,
        }}
      >
        <LogOut size={13} />
        Sign out
      </button>
    </div>
  </>
  );
}
