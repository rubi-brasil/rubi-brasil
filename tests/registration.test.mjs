import test from 'node:test';
import assert from 'node:assert/strict';
import { register, sanitizeLandingUrl } from '../lib/registration.js';
import handler from '../api/inscricao.js';

const config = { apiKey: 'fake-test', webinarId: 'webinar-test' };
const endpoint = 'https://api.studioseller.com.br/public/webinars/webinar-test/register';
const input = { nome: 'Teste Local', email: 'teste@example.com', whatsapp: '(11) 99999-9999' };
const base = { name: 'Teste Local', email: 'teste@example.com', phone: '+5511999999999', whatsappOptIn: true, fields: {} };
const success = { leadPublicId: 'lead-test', registrationPublicId: 'registration-test', registeredAt: '2026-09-15T20:00:00Z' };
const forbidden = () => { throw new Error('Network must not be called'); };

test('missing config fails closed; invalid fields never contact upstream', async () => {
  assert.equal((await register(input, { ...config, apiKey: '', fetchImpl: forbidden })).status, 503);
  assert.equal((await register(input, { ...config, webinarId: '', fetchImpl: forbidden })).status, 503);
  assert.equal((await register({}, { ...config, fetchImpl: forbidden })).status, 400);
  assert.equal((await register(null, { ...config, fetchImpl: forbidden })).status, 400);
});

test('maps payload, forces server-side opt-in, sends secret only in authorization, confirms real identifiers', async () => {
  let count = 0;
  const result = await register({ ...input, whatsappOptIn: false, apiKey: 'injected', fields: { admin: true } }, {
    ...config,
    fetchImpl: async (url, options) => {
      count++;
      assert.equal(url, endpoint);
      assert.equal(options.headers.Authorization, 'Bearer fake-test');
      assert.equal(options.redirect, 'error');
      assert.deepEqual(JSON.parse(options.body), { ...base, utmSource: 'landing-page' });
      return new Response(JSON.stringify(success), { status: 201 });
    },
  });
  assert.equal(count, 1);
  assert.deepEqual(result, { status: 200, body: { ok: true, id: 'registration-test', message: 'Inscrição confirmada.' } });
});

test('landingUrl travels intact with every query parameter and feeds utmSource', async () => {
  const landingUrl = 'https://plataforma.rubibrasil.com.br/?affiliate=5567983&utm_source=ig&x=1';
  let sent;
  await register({ ...input, landingUrl }, {
    ...config,
    fetchImpl: async (_url, options) => { sent = JSON.parse(options.body); return new Response(JSON.stringify(success), { status: 201 }); },
  });
  assert.deepEqual(sent, { ...base, utmSource: 'ig', landingUrl });
});

test('invalid landingUrl is dropped instead of blocking the registration', async () => {
  for (const landingUrl of ['javascript:alert(1)', 'not a url', '', 42, null, `https://a.com/?q=${'x'.repeat(4096)}`]) {
    let sent;
    const result = await register({ ...input, landingUrl }, {
      ...config,
      fetchImpl: async (_url, options) => { sent = JSON.parse(options.body); return new Response(JSON.stringify(success), { status: 201 }); },
    });
    assert.equal(result.status, 200);
    assert.deepEqual(sent, { ...base, utmSource: 'landing-page' });
  }
  assert.equal(sanitizeLandingUrl('http://localhost:4174/?a=1'), 'http://localhost:4174/?a=1');
});

test('custom api url and webinar id compose the endpoint', async () => {
  let called;
  await register(input, {
    ...config,
    apiUrl: 'https://staging.studioseller.com.br/',
    webinarId: 'abc-123',
    fetchImpl: async url => { called = url; return new Response(JSON.stringify(success), { status: 201 }); },
  });
  assert.equal(called, 'https://staging.studioseller.com.br/public/webinars/abc-123/register');
});

test('without STUDIO_SELLER_WEBINAR_ID it registers in the Rubi webinar', async () => {
  let called;
  const saved = process.env.STUDIO_SELLER_WEBINAR_ID;
  delete process.env.STUDIO_SELLER_WEBINAR_ID;
  try {
    const result = await register(input, {
      apiKey: 'fake-test',
      fetchImpl: async url => { called = url; return new Response(JSON.stringify(success), { status: 201 }); },
    });
    assert.equal(result.status, 200);
  } finally {
    if (saved !== undefined) process.env.STUDIO_SELLER_WEBINAR_ID = saved;
  }
  assert.equal(called, 'https://api.studioseller.com.br/public/webinars/ca9b2d0f-d522-4d9c-a3de-0d7771673354/register');
});

test('upstream failures never expose upstream secrets or imply success', async () => {
  for (const status of [400, 401, 403, 409, 429, 500]) {
    const result = await register(input, { ...config, fetchImpl: async () => new Response('sensitive upstream body', { status }) });
    assert.equal(result.status, status === 429 ? 429 : 502);
    assert.ok(!JSON.stringify(result).includes('sensitive'));
  }
  for (const body of ['bad-json', '{}', JSON.stringify({ ...success, registeredAt: 'bad' })]) {
    assert.equal((await register(input, { ...config, fetchImpl: async () => new Response(body, { status: 201 }) })).status, 502);
  }
  let calls = 0;
  assert.equal((await register(input, { ...config, fetchImpl: async () => { calls++; throw new Error('secret'); } })).status, 502);
  assert.equal(calls, 1);
});

test('HTTP adapter rejects methods, malformed/oversized bodies before integration', async () => {
  const call = async (method, body, headers = {}) => {
    const out = {};
    await handler({ method, body, headers }, { setHeader() {}, status(s) { out.status = s; return this; }, json(b) { out.body = b; } });
    return out;
  };
  assert.equal((await call('GET', {})).status, 405);
  assert.equal((await call('POST', '{')).status, 400);
  assert.equal((await call('POST', {})).status, 400);
  assert.equal((await call('POST', {}, { 'content-length': '50001' })).status, 413);
  assert.equal((await call('POST', { text: 'x'.repeat(50001) })).status, 413);
});
