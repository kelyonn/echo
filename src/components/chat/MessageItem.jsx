// One message in the list: date divider, bubble, hover toolbar, inline editor, receipts and reactions.
import React from 'react';
import { Check, CheckCheck, Edit3, Eye, EyeOff, Pin, Reply, Timer, Trash2 } from 'lucide-react';
import EnhancedFilePreview from '../EnhancedFilePreview';
import LocationShare from '../LocationShare';
import UrlPreview from '../UrlPreview';
import MessageReactions from '../MessageReactions';
import { ActionIconBtn, Avatar, MarkdownText } from './primitives';
import { formatDateDivider, nowTime } from '../../utils/chat';

export default function MessageItem({
  msg, prevMsg, itemKey, username, dark, isMobile,
  dividerColor, textTertiary, myBubble, otherBubble,
  hovered, onHover, isEditing, editingText, setEditingText, onCancelEdit, submitEdit,
  isPinned, seen, onSeen, lastReceived, reactions,
  setReplyTo, handleEdit, handlePin, handleDelete, scrollToMessage, openGallery,
  handleReactionAdd, handleReactionRemove,
}) {
  const isSelf   = msg.sender === username;
  const isSystem = msg.sender === 'system';
  const key      = itemKey;
      const showAvatar = !isSelf && !isSystem && prevMsg?.sender !== msg.sender;
  const isGrouped  = !isSelf && !isSystem && prevMsg?.sender === msg.sender;

  // Date divider — show when day changes between adjacent messages
  const showDivider = msg.timestamp && (
    !prevMsg?.timestamp ||
    new Date(msg.timestamp).toDateString() !== new Date(prevMsg.timestamp).toDateString()
  );

  const dateDivider = showDivider ? (
    <div
      key={`divider-${key}`}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '16px 0 8px',
      }}
    >
      <div style={{ flex: 1, height: 1, background: dividerColor }} />
      <span style={{
        fontSize: 11, fontWeight: 500, color: textTertiary,
        letterSpacing: '0.04em', whiteSpace: 'nowrap',
        background: dark ? 'rgba(8,14,24,0.7)' : 'rgba(255,255,255,0.6)',
        padding: '3px 10px', borderRadius: 99,
        border: `1px solid ${dividerColor}`,
        backdropFilter: 'blur(8px)',
      }}>
        {formatDateDivider(msg.timestamp)}
      </span>
      <div style={{ flex: 1, height: 1, background: dividerColor }} />
    </div>
  ) : null;

  if (isSystem) {
    return (
      <React.Fragment key={key}>
        {dateDivider}
        <div style={{ textAlign: 'center', fontSize: 11, color: textTertiary, padding: '6px 0' }}>
          {msg.content}
        </div>
      </React.Fragment>
    );
  }

  const timeStr = msg.timestamp
    ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : nowTime();

  // Read receipt: double-check when we've received any message after ours in this topic
  const lastRec = lastReceived || '';
  const isRead  = isSelf && lastRec && lastRec >= (msg.timestamp || '');

  return (
    <React.Fragment key={key}>
      {dateDivider}
      <div
        id={msg.id ? `message-${msg.id}` : undefined}
        style={{
          display: 'flex',
          flexDirection: isSelf ? 'row-reverse' : 'row',
          alignItems: 'flex-end',
          gap: 10,
          marginTop: isGrouped ? 2 : 14,
          position: 'relative',
        }}
        onMouseEnter={() => onHover(key)}
        onMouseLeave={() => onHover(null)}
      >
        {!isSelf && (
          <div style={{ width: 32, flexShrink: 0 }}>
            {showAvatar && <Avatar user={msg.sender || '?'} size={32} />}
          </div>
        )}
        <div style={{ maxWidth: isMobile ? '85%' : '62%', display: 'flex', flexDirection: 'column', alignItems: isSelf ? 'flex-end' : 'flex-start', position: 'relative' }}>
          {showAvatar && (
            <span style={{ fontSize: 11, fontWeight: 500, color: textTertiary, marginBottom: 4, paddingLeft: 2 }}>
              {msg.sender}
            </span>
          )}

          {/* Hover action toolbar */}
          {hovered && !isEditing && msg.id && (
            <div
              style={{
                position: 'absolute',
                top: showAvatar ? 18 : -36,
                [isSelf ? 'right' : 'left']: 0,
                display: 'flex', gap: 2,
                background: dark ? 'rgba(8,14,24,0.94)' : 'rgba(255,255,255,0.96)',
                border: dark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(0,0,0,0.08)',
                borderRadius: 10, padding: '3px 5px',
                backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
                boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
                zIndex: 12,
                color: dark ? 'rgba(238,242,255,0.7)' : 'rgba(17,24,39,0.6)',
              }}
            >
              <ActionIconBtn
                title="Reply"
                onClick={() => setReplyTo({ id: msg.id, sender: msg.sender, content: msg.content, type: msg.type })}
              >
                <Reply size={13} />
              </ActionIconBtn>
              {isSelf && msg.type === 'text' && (
                <ActionIconBtn title="Edit" onClick={() => handleEdit(msg.id)}>
                  <Edit3 size={13} />
                </ActionIconBtn>
              )}
              <ActionIconBtn
                title={isPinned ? 'Unpin' : 'Pin'}
                active={isPinned}
                onClick={() => handlePin(msg.id)}
              >
                <Pin size={13} />
              </ActionIconBtn>
              {isSelf && (
                <ActionIconBtn title="Delete" danger onClick={() => handleDelete(msg.id)}>
                  <Trash2 size={13} />
                </ActionIconBtn>
              )}
            </div>
          )}

          <div
            style={{
              ...(isSelf ? myBubble : otherBubble),
              backdropFilter: isSelf ? 'none' : 'blur(20px) saturate(180%)',
              WebkitBackdropFilter: isSelf ? 'none' : 'blur(20px) saturate(180%)',
              boxShadow: isSelf
                ? '0 4px 20px rgba(30,80,180,0.28)'
                : dark ? '0 2px 12px rgba(0,0,0,0.22)' : '0 2px 12px rgba(0,0,0,0.07)',
              padding: '10px 15px',
              borderRadius: isSelf ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
              fontSize: 14,
              lineHeight: 1.55,
              wordBreak: 'break-word',
            }}
          >
            {/* Reply quote strip */}
            {msg.replyTo && (
              <div
                onClick={() => msg.replyTo.id && scrollToMessage(msg.replyTo.id)}
                style={{
                  borderLeft: `2px solid ${isSelf ? 'rgba(255,255,255,0.38)' : (dark ? 'rgba(96,165,250,0.5)' : 'rgba(30,74,170,0.35)')}`,
                  paddingLeft: 8, marginBottom: 8,
                  cursor: msg.replyTo.id ? 'pointer' : 'default',
                  opacity: 0.8,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 2 }}>
                  {msg.replyTo.sender}
                </div>
                <div style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260, opacity: 0.75 }}>
                  {msg.replyTo.type === 'text'
                    ? (msg.replyTo.content || '').slice(0, 80)
                    : `[${msg.replyTo.type}]`}
                </div>
              </div>
            )}

            {/* Inline editor */}
            {isEditing ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <textarea
                  value={editingText}
                  onChange={e => setEditingText(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitEdit(msg.id); }
                    if (e.key === 'Escape') { onCancelEdit(); }
                  }}
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    border: '1px solid rgba(255,255,255,0.28)',
                    borderRadius: 8, padding: '6px 10px',
                    color: 'inherit', resize: 'none',
                    fontSize: 14, fontFamily: "'DM Sans', sans-serif",
                    outline: 'none', width: '100%', minHeight: 60,
                  }}
                  autoFocus
                />
                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => { onCancelEdit(); }}
                    style={{ fontSize: 11, padding: '4px 10px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.2)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontFamily: "'DM Sans', sans-serif" }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => submitEdit(msg.id)}
                    style={{ fontSize: 11, padding: '4px 10px', borderRadius: 6, border: 'none', background: 'rgba(255,255,255,0.22)', color: 'inherit', cursor: 'pointer', fontFamily: "'DM Sans', sans-serif" }}
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <>
                {msg.type === 'text' && <MarkdownText text={msg.content} />}
                {msg.type === 'file' && msg.viewOnce && msg.fileType?.startsWith('image/') ? (
                  seen ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 0', opacity: 0.5, fontSize: 12 }}>
                      <EyeOff size={14} />
                      Photo opened
                    </div>
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSeen(msg.id)}
                      onKeyDown={e => e.key === 'Enter' && onSeen(msg.id)}
                      style={{ cursor: 'pointer', position: 'relative', lineHeight: 0, borderRadius: 10, overflow: 'hidden', userSelect: 'none' }}
                    >
                      <img
                        src={msg.content}
                        alt="view once"
                        style={{ display: 'block', maxWidth: '100%', maxHeight: 200, filter: 'blur(22px)', borderRadius: 10 }}
                      />
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: 'rgba(0,0,0,0.22)' }}>
                        <Eye size={22} color="#fff" />
                        <span style={{ fontSize: 12, color: '#fff', fontWeight: 600, fontFamily: "'DM Sans', sans-serif" }}>Tap to view</span>
                      </div>
                    </div>
                  )
                ) : msg.type === 'file' ? (
                  <EnhancedFilePreview
                    file={{ name: msg.fileName, type: msg.fileType || '', size: msg.fileSize || 0, content: msg.content }}
                    dark={dark}
                    isSelf={isSelf}
                    onImageClick={msg.fileType?.startsWith('image/') ? openGallery : null}
                  />
                ) : null}
                {msg.type === 'gif' && msg.gifUrl && (
                  <div style={{ lineHeight: 0 }}>
                    <img
                      src={msg.gifUrl}
                      alt={msg.content || 'GIF'}
                      style={{ display: 'block', maxWidth: '100%', maxHeight: 260, borderRadius: 10, cursor: 'pointer' }}
                      onClick={() => window.open(msg.gifUrl, '_blank')}
                    />
                    <div style={{ fontSize: 10, color: isSelf ? 'rgba(255,255,255,0.45)' : textTertiary, marginTop: 4 }}>
                      GIF
                    </div>
                  </div>
                )}
                {msg.type === 'location' && <LocationShare location={msg} dark={dark} />}
                {msg.type === 'url' && (
                  <UrlPreview url={msg.url} title={msg.title} description={msg.description} image={msg.image} theme={dark ? 'dark' : 'light'} />
                )}
              </>
            )}
          </div>

          {/* Timestamp + edited + expiry + read receipt */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, paddingLeft: 2, paddingRight: 2 }}>
            <span style={{ fontSize: 10, color: textTertiary }}>{timeStr}</span>
            {msg.edited && (
              <span style={{ fontSize: 9, color: textTertiary, fontStyle: 'italic' }}>(edited)</span>
            )}
            {msg.expiresAt && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 9, color: '#f59e0b' }}>
                <Timer size={9} />
              </span>
            )}
            {msg.viewOnce && !seen && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 9, color: '#a78bfa' }}>
                <Eye size={9} />
              </span>
            )}
            {isSelf && (
              <span style={{ color: isRead ? (dark ? '#60a5fa' : '#1e4aaa') : textTertiary, display: 'flex', alignItems: 'center' }}>
                {isRead ? <CheckCheck size={12} /> : <Check size={12} />}
              </span>
            )}
          </div>

          {msg.id && (
            <MessageReactions
              messageId={msg.id}
              reactions={reactions || {}}
              onReactionAdd={handleReactionAdd}
              onReactionRemove={handleReactionRemove}
              dark={dark}
              username={username}
            />
          )}
        </div>
      </div>
    </React.Fragment>
  );
}
