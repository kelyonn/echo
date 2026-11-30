// Full-screen image viewer with arrows, thumbnails, download and keyboard navigation.
import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

/** `state` is { images, index }; `setState(null)` closes the viewer. */
export default function ImageGallery({ state, setState }) {
  useEffect(() => {
    if (!state) return;
    const onKey = (e) => {
      if (e.key === 'ArrowLeft')  setState(s => s && { ...s, index: Math.max(0, s.index - 1) });
      if (e.key === 'ArrowRight') setState(s => s && { ...s, index: Math.min(s.images.length - 1, s.index + 1) });
      if (e.key === 'Escape')     setState(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [state, setState]);

  const { images, index } = state;
  const current = images[index];
  if (!current) return null;
  return (
    <div
      onClick={() => setState(null)}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.93)',
        backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        cursor: 'zoom-out',
      }}
    >
      {/* Top bar */}
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'absolute', top: 0, left: 0, right: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 20px',
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.6), transparent)',
        }}
      >
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)', fontFamily: "'DM Sans', sans-serif" }}>
          {index + 1} / {images.length}
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            title="Download"
            onClick={() => { const a = document.createElement('a'); a.href = current.content; a.download = current.fileName || 'image'; a.click(); }}
            style={{ width: 36, height: 36, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', outline: 'none' }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </button>
          <button
            type="button"
            title="Close"
            onClick={() => setState(null)}
            style={{ width: 36, height: 36, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', outline: 'none' }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Prev arrow */}
      {index > 0 && (
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setState(s => ({ ...s, index: s.index - 1 })); }}
          style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', width: 44, height: 44, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', outline: 'none', zIndex: 1 }}
        >
          <ChevronLeft size={20} />
        </button>
      )}

      {/* Image */}
      <img
        src={current.content}
        alt={current.fileName || ''}
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '84vw', maxHeight: '76vh', objectFit: 'contain', borderRadius: 10, boxShadow: '0 24px 80px rgba(0,0,0,0.6)', userSelect: 'none' }}
      />

      {/* Next arrow */}
      {index < images.length - 1 && (
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setState(s => ({ ...s, index: s.index + 1 })); }}
          style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', width: 44, height: 44, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', outline: 'none', zIndex: 1 }}
        >
          <ChevronRight size={20} />
        </button>
      )}

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <div
          onClick={e => e.stopPropagation()}
          style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            display: 'flex', justifyContent: 'center', gap: 6,
            padding: '14px 20px',
            background: 'linear-gradient(to top, rgba(0,0,0,0.6), transparent)',
            overflowX: 'auto',
          }}
        >
          {images.map((img, i) => (
            <button
              key={img.id || i}
              type="button"
              onClick={() => setState(s => ({ ...s, index: i }))}
              style={{
                width: 44, height: 44, borderRadius: 8, overflow: 'hidden',
                border: i === index ? '2px solid rgba(255,255,255,0.9)' : '2px solid transparent',
                padding: 0, cursor: 'pointer', flexShrink: 0,
                opacity: i === index ? 1 : 0.55,
                transition: 'all 0.15s ease',
              }}
            >
              <img src={img.content} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            </button>
          ))}
        </div>
      )}

      {/* Caption */}
      <div style={{ position: 'absolute', bottom: images.length > 1 ? 80 : 20, left: '50%', transform: 'translateX(-50%)', fontSize: 12, color: 'rgba(255,255,255,0.4)', fontFamily: "'DM Sans', sans-serif", whiteSpace: 'nowrap' }}>
        {current.fileName}
      </div>
    </div>
  );
}
