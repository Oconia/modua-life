export const localOrigin = 'http://127.0.0.1:4173';
export const mockAttemptId = '11111111-1111-4111-8111-111111111111';
export function createLifeMock() {
  const state = { authorized: false, checkoutCalls: [], attemptLookups: [], checkoutStatus: 'PENDING', statusOverride: null, latestAttemptId: null, checkoutDelayMs: 0, abortCheckout: false, attempts: new Map(), aliases: new Map() };
  const headers = { 'Access-Control-Allow-Origin': localOrigin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
  const consent = { version: 'test', documents: ['eligibility-donor','collection-donor','donation','transfer-donor'], acceptedAt: '2026-12-02T00:00:00.000Z' };
  const seeded = { attemptId: mockAttemptId, status: 'PAID', amount: 30000, request: { name: '화면검증', phone: '01000000000', payDay: 'GEF_DEFAULT', payment: 'card', consent }, billingDaySupported: false };
  state.handle = async route => {
    const request = route.request(), url = new URL(request.url());
    const json = (body, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.origin === 'https://api.gef.kr' && url.pathname === '/__local-test-login') {
      state.authorized = true;
      await route.fulfill({ status: 302, headers: { Location: localOrigin + '/?lifeReturn=login' } }); return true;
    }
    if (url.origin === 'https://api.gef.kr' && url.pathname === '/__local-test-checkout') {
      await route.fulfill({ status: 302, headers: { Location: localOrigin + '/?donation=' + mockAttemptId } }); return true;
    }
    if (url.origin !== 'https://media.modua.co.kr' || !url.pathname.startsWith('/api/life/')) return false;
    if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return true; }
    if (url.pathname === '/api/life/session') { await json({ configured: true, authorized: state.authorized, csrf: 'local-mock-csrf', regularReady: true, billingDaySupported: false, ...(state.latestAttemptId ? { attemptId: state.latestAttemptId } : {}) }); return true; }
    if (/^\/api\/life\/login\/(kakao|naver|google)$/.test(url.pathname)) { await json({ url: 'https://api.gef.kr/__local-test-login' }); return true; }
    if (url.pathname === '/api/life/logout') { state.authorized = false; await json({ ok: true }); return true; }
    if (!state.authorized) { await json({ code: 'AUTH_REQUIRED' }, 401); return true; }
    if (url.pathname === '/api/life/checkout' && request.method() === 'POST') {
      const payload = request.postDataJSON(); state.checkoutCalls.push(payload);
      state.attempts.set(mockAttemptId, { attemptId: mockAttemptId, status: state.checkoutStatus, amount: payload.amount, request: { name: payload.name, phone: payload.phone, payment: payload.payment, payDay: payload.payDay, consent: payload.consent }, billingDaySupported: false });
      state.aliases.set(payload.nonce, mockAttemptId); state.latestAttemptId = mockAttemptId;
      if (state.abortCheckout) { await route.abort('timedout'); return true; }
      if (state.checkoutDelayMs) await new Promise(resolve => setTimeout(resolve, state.checkoutDelayMs));
      await json({ attemptId: mockAttemptId, launchUrl: 'https://api.gef.kr/__local-test-checkout' }); return true;
    }
    const match = /^\/api\/life\/attempts\/([a-f0-9-]+)$/i.exec(url.pathname);
    if (match) {
      state.attemptLookups.push(match[1]);
      const id = state.aliases.get(match[1]) || match[1];
      const record = state.attempts.get(id) || (id === mockAttemptId ? seeded : null);
      if (!record) { await json({ code: 'ATTEMPT_NOT_FOUND' }, 404); return true; }
      const status = state.statusOverride || record.status;
      await json({ ...record, request: state.nullRequest?null:record.request, status, canRetry: ['FAILED','CANCELLED'].includes(status) }); return true;
    }
    await json({ code: 'NOT_FOUND' }, 404); return true;
  };
  return state;
}
