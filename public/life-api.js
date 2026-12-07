(() => {
'use strict';

const DEFAULT_ORIGIN = 'https://media.modua.co.kr';
const PAYMENT_ORIGINS = new Set(['https://api.gef.kr', 'https://pay.toss.im']);
const PROVIDERS = new Set(['kakao', 'naver', 'google']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROLS = /[\u0000-\u0020\u007f-\u009f]/;
const TIMEOUT_MS = 15000;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validId = value => typeof value === 'string' && UUID.test(value);

class LifeAPIError extends Error {
  constructor(status, code, message = '', attemptId, requiredVersion) {
    super(typeof message === 'string' ? message.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, 500) : '');
    this.name = 'ModuaLifeAPIError';
    this.status = Number.isInteger(status) ? status : 0;
    this.code = typeof code === 'string' && /^[a-z0-9_.-]{1,64}$/i.test(code) ? code : 'API_ERROR';
    if (validId(attemptId)) this.attemptId = attemptId;
    if (this.status === 409 && this.code === 'CONSENT_POLICY_UPDATED' && ['2026-12-01.2','2026-12-03.1'].includes(requiredVersion)) this.requiredVersion = requiredVersion;
  }
}

function invalid(code = 'INVALID_RESPONSE', attemptId) {
  return new LifeAPIError(0, code, '', attemptId);
}

function httpsUrl(value, allowedOrigins, attemptId) {
  if (typeof value !== 'string' || !value || value.length > 4096 || CONTROLS.test(value)) throw invalid('UNSAFE_REDIRECT_URL', attemptId);
  let url;
  try { url = new URL(value); } catch { throw invalid('UNSAFE_REDIRECT_URL', attemptId); }
  const authority = value.match(/^https:\/\/([^/?#]*)/i)?.[1];
  if (url.protocol !== 'https:' || !authority || authority.includes('@') || authority.includes(':') || url.username || url.password || url.port || !url.hostname) throw invalid('UNSAFE_REDIRECT_URL', attemptId);
  if (allowedOrigins && !allowedOrigins.has(url.origin)) throw invalid('UNSAFE_REDIRECT_URL', attemptId);
  // Keep the provider's original authorize URL, including its exact query.
  return value;
}

function resolveOrigin() {
  const override = window.MODUA_LIFE_API_ORIGIN;
  if (override === undefined) return DEFAULT_ORIGIN;
  if (typeof override !== 'string' || CONTROLS.test(override)) return null;
  let candidate, current;
  try { candidate = new URL(override); current = new URL(window.location.origin); } catch { return null; }
  if (candidate.username || candidate.password || candidate.pathname !== '/' || candidate.search || candidate.hash) return null;
  const authority = override.match(/^[a-z]+:\/\/([^/?#]*)/i)?.[1] || '';
  if(authority.includes('@'))return null;
  if(candidate.origin===DEFAULT_ORIGIN&&!authority.includes(':'))return DEFAULT_ORIGIN;
  const local = current.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(current.hostname);
  return local && candidate.origin === current.origin ? current.origin : null;
}

const apiOrigin = resolveOrigin();
let cachedSession = null;
let pendingSession = null;
let sessionVersion = 0;
let checkoutPending = false;

function clearSession() {
  sessionVersion++;
  cachedSession = null;
  pendingSession = null;
}

function jsonCopy(value, limit = 32768) {
  let serialized;
  try {
    serialized = JSON.stringify(value, (key, item) => {
      if (typeof item === 'bigint' || typeof item === 'function' || typeof item === 'symbol' || item === undefined || (typeof item === 'number' && !Number.isFinite(item))) throw invalid('INVALID_REQUEST');
      return item;
    });
  } catch { throw invalid('INVALID_REQUEST'); }
  if (typeof serialized !== 'string' || serialized.length > limit) throw invalid('INVALID_REQUEST');
  return JSON.parse(serialized);
}

async function request(path, method = 'GET', data) {
  if (!apiOrigin) throw invalid('INVALID_API_ORIGIN');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(apiOrigin + path, {
      method,
      credentials: 'include',
      mode: 'cors',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
    const contentType = response.headers.get('content-type') || '';
    let payload = null;
    if (/^application\/(?:[a-z0-9.-]+\+)?json(?:\s*;|$)/i.test(contentType)) {
      const raw = await response.text();
      if (raw.length <= 65536) {
        try { payload = JSON.parse(raw); } catch {}
      }
    }
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) clearSession();
      const detail = isRecord(payload?.error) ? payload.error : payload;
      throw new LifeAPIError(response.status, detail?.code || 'HTTP_ERROR', detail?.message, payload?.attemptId || detail?.attemptId, detail?.requiredVersion ?? payload?.requiredVersion);
    }
    if (!isRecord(payload)) throw invalid();
    return payload;
  } catch (error) {
    if (error instanceof LifeAPIError) throw error;
    throw invalid(controller.signal.aborted ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

function sessionView(payload) {
  for (const key of ['configured', 'authorized', 'regularReady', 'billingDaySupported']) if (typeof payload[key] !== 'boolean') throw invalid();
  if (payload.authorized ? !validId(payload.memberPublicId) : payload.memberPublicId !== null) throw invalid('INVALID_MEMBER_ID');
  if (typeof payload.csrf !== 'string' || payload.csrf.length > 1024 || CONTROLS.test(payload.csrf) || (payload.configured && !payload.csrf)) throw invalid();
  const result = {
    configured: payload.configured, authorized: payload.authorized, csrf: payload.csrf,
    memberPublicId: payload.authorized ? payload.memberPublicId.toLowerCase() : null,
    regularReady: payload.regularReady, billingDaySupported: payload.billingDaySupported,
    operationsReady: payload.operationsReady === true,
    adminAccess: Object.freeze({ allowed: payload.authorized && isRecord(payload.adminAccess) && payload.adminAccess.allowed === true }),
  };
  if (payload.profile !== undefined && payload.profile !== null) {
    if (!isRecord(payload.profile)) throw invalid();
    const profile = {};
    for (const key of ['name', 'phone']) {
      if (payload.profile[key] === undefined || payload.profile[key] === null) continue;
      if (typeof payload.profile[key] !== 'string' || payload.profile[key].length > 200) throw invalid();
      profile[key] = payload.profile[key];
    }
    result.profile = Object.freeze(profile);
  }
  if(payload.attemptId!==undefined&&payload.attemptId!==null){if(!validId(payload.attemptId))throw invalid();result.attemptId=payload.attemptId;}
  return Object.freeze(result);
}

async function session(force = false) {
  if (typeof force !== 'boolean') throw invalid('INVALID_REQUEST');
  if (!force && cachedSession) return cachedSession;
  if (pendingSession) return pendingSession;
  const version = sessionVersion;
  const pending = request('/api/life/session').then(sessionView).then(value => {
    if (version === sessionVersion) cachedSession = value;
    return value;
  });
  pendingSession = pending;
  try { return await pending; }
  finally { if (pendingSession === pending) pendingSession = null; }
}

async function csrfSession() {
  const current = await session();
  if (!current.csrf) throw new LifeAPIError(403, 'CSRF_REQUIRED');
  return current;
}

async function login(provider, returnTo = '/') {
  if (!PROVIDERS.has(provider)) throw invalid('INVALID_PROVIDER');
  if (!['/', '/admin/'].includes(returnTo)) throw invalid('INVALID_RETURN_PATH');
  const current = await csrfSession();
  const payload = await request('/api/life/login/' + provider, 'POST', { csrf: current.csrf, returnTo });
  return Object.freeze({ url: httpsUrl(payload.url) });
}

async function logout() {
  try {
    const current = await csrfSession();
    return await request('/api/life/logout', 'POST', { csrf: current.csrf });
  } finally { clearSession(); }
}

function checkoutData(data) {
  if (!isRecord(data) || !validId(data.nonce) || !Number.isSafeInteger(data.amount) || data.amount < 1 || data.payment !== 'card' || data.payDay !== 'GEF_DEFAULT') throw invalid('INVALID_REQUEST');
  for (const key of ['name', 'phone']) if (typeof data[key] !== 'string' || !data[key].trim() || data[key].length > 100 || /[\u0000-\u001f\u007f-\u009f]/.test(data[key])) throw invalid('INVALID_REQUEST');
  if (!isRecord(data.consent)) throw invalid('INVALID_REQUEST');
  if (data.expectedMemberPublicId !== undefined && !validId(data.expectedMemberPublicId)) throw invalid('INVALID_REQUEST');
  return {
    nonce: data.nonce, amount: data.amount, payment: 'card', payDay: 'GEF_DEFAULT',
    name: data.name.trim(), phone: data.phone.trim(), consent: jsonCopy(data.consent),
    ...(data.expectedMemberPublicId === undefined ? {} : { expectedMemberPublicId: data.expectedMemberPublicId }),
  };
}

async function checkout(data) {
  if (checkoutPending) throw new LifeAPIError(409, 'CHECKOUT_IN_PROGRESS');
  const body = checkoutData(data);
  checkoutPending = true;
  try {
    const current = await csrfSession();
    if (!current.authorized) throw new LifeAPIError(401, 'AUTH_REQUIRED');
    if (body.expectedMemberPublicId !== undefined && body.expectedMemberPublicId !== current.memberPublicId) throw new LifeAPIError(409, 'ACCOUNT_CHANGED');
    if (!current.regularReady) throw new LifeAPIError(503, 'REGULAR_NOT_READY');
    const payload = await request('/api/life/checkout', 'POST', { ...body, csrf: current.csrf });
    if (!validId(payload.attemptId)) throw invalid();
    const result = { attemptId: payload.attemptId };
    if (payload.launchUrl !== undefined && payload.launchUrl !== null) result.launchUrl = httpsUrl(payload.launchUrl, PAYMENT_ORIGINS, payload.attemptId);
    return Object.freeze(result);
  } finally { checkoutPending = false; }
}

async function attempt(attemptId) {
  if (!validId(attemptId)) throw invalid('INVALID_ATTEMPT_ID');
  const payload = await request('/api/life/attempts/' + encodeURIComponent(attemptId));
  if (!validId(payload.attemptId) || !['PENDING', 'PAID', 'FAILED', 'CANCELLED'].includes(payload.status) || !Number.isSafeInteger(payload.amount) || payload.amount < 1 || (payload.request!==null&&(!isRecord(payload.request)||payload.request.payment!=='card'||payload.request.payDay!=='GEF_DEFAULT')) || typeof payload.billingDaySupported !== 'boolean') throw invalid('INVALID_RESPONSE', attemptId);
  if(payload.request!==null){for(const key of ['name','phone'])if(typeof payload.request[key]!=='string'||payload.request[key].length>100)throw invalid('INVALID_RESPONSE',attemptId);if(!isRecord(payload.request.consent))throw invalid('INVALID_RESPONSE',attemptId);}
  const result = {
    attemptId: payload.attemptId, status: payload.status, amount: payload.amount,
    request: payload.request===null?null:{ name: payload.request.name, phone: payload.request.phone, payDay: 'GEF_DEFAULT', payment: 'card', consent: jsonCopy(payload.request.consent) },
    billingDaySupported: payload.billingDaySupported,
  };
  for (const key of ['message', 'reason']) {
    if (payload[key] === undefined || payload[key] === null) continue;
    if (typeof payload[key] !== 'string' || payload[key].length > 500) throw invalid('INVALID_RESPONSE', attemptId);
    result[key] = payload[key];
  }
  if (payload.canRetry !== undefined) {
    if (typeof payload.canRetry !== 'boolean') throw invalid('INVALID_RESPONSE', attemptId);
    result.canRetry = payload.canRetry;
  }
  return Object.freeze(result);
}

async function memberProfile(expectedMemberPublicId){
 if(!validId(expectedMemberPublicId))throw invalid('INVALID_MEMBER_ID');
 const payload=await request('/api/life/member');
 if(payload.memberPublicId!==expectedMemberPublicId||!isRecord(payload.item)||!validId(payload.item.id)||payload.item.status!=='active')throw invalid('ACCOUNT_CHANGED');
 if(payload.prefill!==undefined&&!isRecord(payload.prefill))throw invalid();
 const source=payload.prefill||payload.item,result={};
 for(const key of ['name','phone','birthDate']){const value=source[key];if(value===undefined||value===null)continue;if(typeof value!=='string'||value.length>200)throw invalid();result[key]=value;}
 return Object.freeze(result);
}
window.ModuaLifeAPI = Object.freeze({ session, login, logout, checkout, attempt, memberProfile });
})();
