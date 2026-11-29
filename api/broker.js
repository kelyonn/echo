// Hands the browser its MQTT connection settings at runtime, so they are
// no longer compiled into the public JavaScript bundle. Anyone who can load
// Echo can still connect: the broker account should be scoped (in the
// HiveMQ console) to publish and subscribe on Echo's topics only.
const ALLOWED = (process.env.ECHO_ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function originAllowed(req) {
  if (ALLOWED.length === 0) return true;
  const origin = req.headers.origin || '';
  const referer = req.headers.referer || '';
  return ALLOWED.some((o) => origin === o || referer.startsWith(`${o}/`));
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'method not allowed' });
    return;
  }
  if (!originAllowed(req)) {
    res.status(403).json({ error: 'forbidden' });
    return;
  }
  const url = (process.env.MQTT_BROKER_URL || '').trim();
  const username = (process.env.MQTT_USERNAME || '').trim();
  const password = (process.env.MQTT_PASSWORD || '').trim();
  if (!url || !username || !password) {
    res.status(503).json({ error: 'broker not configured' });
    return;
  }
  res.status(200).json({ url, username, password });
}
