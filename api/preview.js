// Fetches a link preview server-side so the linkpreview.net key never
// reaches the browser.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  const key = (process.env.LINKPREVIEW_API_KEY || '').trim();
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  let target;
  try {
    target = new URL(q);
  } catch {
    res.status(400).json({ error: 'invalid url' });
    return;
  }
  if (!['http:', 'https:'].includes(target.protocol)) {
    res.status(400).json({ error: 'invalid url' });
    return;
  }
  if (!key) {
    res.status(204).end();
    return;
  }
  try {
    const r = await fetch(
      `https://api.linkpreview.net/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(target.href)}`
    );
    if (!r.ok) {
      res.status(204).end();
      return;
    }
    const d = await r.json();
    res.status(200).json({ title: d.title, description: d.description, image: d.image, url: d.url });
  } catch {
    res.status(204).end();
  }
}
