// Integração de inscrições do Studio Seller, compartilhada pelo servidor local
// (server.mjs) e pela função Vercel (api/inscricao.js). Mesmo desenho da
// lp-incricao-oberdan: a chave nunca sai do servidor e nada de resposta externa
// é repassado ao navegador.
const DEFAULT_API_URL = 'https://api.studioseller.com.br';
// Webinário da Rubi. O ID não é segredo (aparece nas URLs públicas); a chave
// da Conexão externa fica só na variável de ambiente STUDIO_SELLER_API_KEY.
// STUDIO_SELLER_WEBINAR_ID, quando definida, tem prioridade (ex.: dev).
const DEFAULT_WEBINAR_ID = 'ca9b2d0f-d522-4d9c-a3de-0d7771673354';
const MAX_LANDING_URL = 4096;

const failure = (status, error) => ({ status, body: { ok: false, error } });

// Aceita apenas URLs http/https dentro do limite do backend. Qualquer valor
// inválido é descartado em silêncio: a inscrição nunca falha por causa disso.
export const sanitizeLandingUrl = value => {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > MAX_LANDING_URL) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href.length > MAX_LANDING_URL ? null : url.href;
  } catch {
    return null;
  }
};

// Não filtramos parâmetros: o backend guarda a query inteira da landingUrl.
// Aqui só aproveitamos utm_source para preencher o utmSource da inscrição.
const utmSourceFrom = landingUrl => {
  if (!landingUrl) return 'landing-page';
  const value = new URL(landingUrl).searchParams.get('utm_source')?.trim();
  return value ? value.slice(0, 255) : 'landing-page';
};

export async function register(data, {
  apiKey = process.env.STUDIO_SELLER_API_KEY,
  apiUrl = process.env.STUDIO_SELLER_API_URL,
  webinarId = process.env.STUDIO_SELLER_WEBINAR_ID || DEFAULT_WEBINAR_ID,
  fetchImpl = fetch,
} = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return failure(400, 'Dados inválidos.');
  const nome = String(data.nome ?? '').trim();
  const email = String(data.email ?? '').trim();
  let phone = String(data.whatsapp ?? '').replace(/\D/g, '');
  if (phone.startsWith('55') && phone.length > 11) phone = phone.slice(2);
  const errors = {};
  if (nome.split(/\s+/).filter(Boolean).length < 2) errors.nome = 'Informe seu nome completo.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Informe um e-mail válido.';
  if (phone.length < 10 || phone.length > 11) errors.whatsapp = 'Informe um WhatsApp válido com DDD.';
  if (Object.keys(errors).length) return { status: 400, body: { ok: false, errors } };
  if (!apiKey?.trim()) return failure(503, 'Inscrições temporariamente indisponíveis.');
  if (!webinarId?.trim()) return failure(503, 'Inscrições temporariamente indisponíveis.');

  const base = (apiUrl?.trim() || DEFAULT_API_URL).replace(/\/+$/, '');
  const endpoint = `${base}/public/webinars/${encodeURIComponent(webinarId.trim())}/register`;
  const landingUrl = sanitizeLandingUrl(data.landingUrl);
  const payload = {
    email,
    name: nome,
    phone: `+55${phone}`,
    whatsappOptIn: true,
    utmSource: utmSourceFrom(landingUrl),
    fields: {},
  };
  if (landingUrl) payload.landingUrl = landingUrl;

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: `Bearer ${apiKey.trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 429) return failure(429, 'Muitas tentativas. Aguarde um momento antes de tentar novamente.');
    if (!response.ok) return failure(502, 'Não foi possível concluir sua inscrição agora.');
    const body = await response.json();
    if (typeof body?.registrationPublicId !== 'string' || !body.registrationPublicId ||
        typeof body?.leadPublicId !== 'string' || !body.leadPublicId ||
        typeof body?.registeredAt !== 'string' || !Number.isFinite(Date.parse(body.registeredAt))) {
      return failure(502, 'Não foi possível confirmar sua inscrição agora.');
    }
    return { status: 200, body: { ok: true, id: body.registrationPublicId, message: 'Inscrição confirmada.' } };
  } catch {
    // Nunca expor respostas externas, dados pessoais ou credenciais ao cliente/logs.
    // Sem repetição automática: a API pode ter concluído a inscrição antes de um timeout.
    return failure(502, 'Não foi possível confirmar sua inscrição agora.');
  }
}
