import { register } from '../lib/registration.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  }
  if (Number(req.headers['content-length'] || 0) > 50_000) {
    return res.status(413).json({ ok: false, error: 'Payload muito grande.' });
  }
  let data = req.body;
  try {
    if (typeof data === 'string' || Buffer.isBuffer(data)) data = JSON.parse(data.toString());
    if (data !== undefined && Buffer.byteLength(JSON.stringify(data)) > 50_000) {
      return res.status(413).json({ ok: false, error: 'Payload muito grande.' });
    }
  } catch {
    return res.status(400).json({ ok: false, error: 'JSON inválido.' });
  }
  const result = await register(data);
  return res.status(result.status).json(result.body);
}
