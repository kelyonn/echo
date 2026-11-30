// Colour and surface tokens for the chat screen, light and dark.
export function chatTheme(dark) {
  const bg = dark
    ? 'linear-gradient(145deg, #070b12 0%, #090e18 50%, #07100e 100%)'
    : 'linear-gradient(145deg, #dce8f5 0%, #e8e0f8 50%, #d4eee4 100%)';

  const glassPanel = dark
    ? { background: 'rgba(8,14,24,0.72)', border: '1px solid rgba(255,255,255,0.08)' }
    : { background: 'rgba(255,255,255,0.52)', border: '1px solid rgba(255,255,255,0.72)' };

  const glassSurface = dark
    ? { background: 'rgba(10,16,26,0.65)', border: '1px solid rgba(255,255,255,0.09)' }
    : { background: 'rgba(255,255,255,0.6)', border: '1px solid rgba(255,255,255,0.78)' };

  const textPrimary   = dark ? '#eef2ff' : '#111827';
  const textSecondary = dark ? 'rgba(238,242,255,0.52)' : 'rgba(17,24,39,0.48)';
  const textTertiary  = dark ? 'rgba(238,242,255,0.28)' : 'rgba(17,24,39,0.28)';
  const dividerColor  = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';

  const myBubble = { background: 'linear-gradient(135deg, #1e4aaa, #0a5e40)', color: '#fff' };
  const otherBubble = dark
    ? { background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.1)', color: textPrimary }
    : { background: 'rgba(255,255,255,0.72)', border: '1px solid rgba(255,255,255,0.85)', color: textPrimary };

  return { bg, glassPanel, glassSurface, textPrimary, textSecondary, textTertiary, dividerColor, myBubble, otherBubble };
}
