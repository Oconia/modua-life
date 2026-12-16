export const localOrigin = 'http://127.0.0.1:4173';
export const mockAttemptId = '11111111-1111-4111-8111-111111111111';
export const mockMemberId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const otherMockMemberId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export function createLifeMock() {
  const state = { authorized: false, memberPublicId: mockMemberId, profile: null, logoutStatus: 200, checkoutCalls: [], attemptLookups: [], checkoutStatus: 'PENDING', statusOverride: null, latestAttemptId: null, checkoutDelayMs: 0, attemptDelayMs: 0, abortCheckout: false, attempts: new Map(), aliases: new Map(), attemptOwners: new Map([[mockAttemptId,mockMemberId]]) };
  state.memberProfile={};state.prefill={};state.memberProfileCalls=[];state.memberProfileStatus=200;state.adminAllowed=false;state.applicationCalls=[];state.applicationRecords=new Map();state.applicationNonces=new Map();state.applicationAbort=false;state.applicationStatus=200;
  const headers = { 'Access-Control-Allow-Origin': localOrigin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
  const consent = { version: 'test', documents: ['eligibility-donor','collection-donor','donation','transfer-donor'], acceptedAt: '2026-12-02T00:00:00.000Z' };
  const seeded = { attemptId: mockAttemptId, status: 'PAID', amount: 30000, request: { name: '화면검증', phone: '01000000000', payDay: 'GEF_DEFAULT', payment: 'card', consent }, billingDaySupported: false };
  state.handle = async route => {
    const request = route.request(), url = new URL(request.url());
    // Contract tests isolate the real public sharing key; SDK delivery is checked separately.
    if(url.origin===localOrigin && url.pathname==='/sharing/kakao-settings.js'){await route.fulfill({status:200,contentType:'text/javascript',body:'window.ModuaLifeShareKakao ||= Object.freeze({});'});return true;}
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
    if (url.pathname === '/api/life/session') { await json({ configured: true, authorized: state.authorized, memberPublicId: state.authorized ? state.memberPublicId : null, csrf: 'local-mock-csrf', regularReady: true, operationsReady:true, adminAccess:{allowed:state.authorized&&state.adminAllowed}, billingDaySupported: false, ...(state.authorized && state.profile ? {profile:state.profile} : {}), ...(state.authorized && state.latestAttemptId && state.attemptOwners.get(state.latestAttemptId)===state.memberPublicId ? { attemptId: state.latestAttemptId } : {}) }); return true; }
    if (/^\/api\/life\/login\/(kakao|naver|google)$/.test(url.pathname)) { await json({ url: 'https://api.gef.kr/__local-test-login' }); return true; }
    if (url.pathname === '/api/life/logout') { if(state.logoutStatus===200)state.authorized = false; await json({ ok: state.logoutStatus===200 },state.logoutStatus); return true; }
    if (!state.authorized) { await json({ code: 'AUTH_REQUIRED' }, 401); return true; }
    if (url.pathname === '/api/life/member' && request.method()==='GET') {
      state.memberProfileCalls.push(state.memberPublicId);
      if(state.memberProfileBarrier)await state.memberProfileBarrier;
      if(state.memberProfileStatus!==200){await json({code:'PROFILE_UNAVAILABLE'},state.memberProfileStatus);return true;}
      const prefill={...state.prefill};if(typeof state.memberProfile.name==='string'&&state.memberProfile.name.trim())prefill.name=state.memberProfile.name;
      const savedPhone=state.memberProfile.phone?.replace(/[\s()-]/g,'').replace(/^\+82(?:0)?/,'0');if(/^01[016789]\d{7,8}$/.test(savedPhone||''))prefill.phone=savedPhone;
      await json({item:{id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',status:'active',version:1,displayName:state.memberProfile.name||'',...state.memberProfile},memberPublicId:state.profileOwner||state.memberPublicId,prefill});return true;
    }
    if (url.pathname === '/api/life/checkout' && request.method() === 'POST') {
      const payload = request.postDataJSON(); state.checkoutCalls.push(payload);
      state.attempts.set(mockAttemptId, { attemptId: mockAttemptId, status: state.checkoutStatus, amount: payload.amount, request: { name: payload.name, phone: payload.phone, payment: payload.payment, payDay: payload.payDay, consent: payload.consent }, billingDaySupported: false });
      state.aliases.set(payload.nonce, mockAttemptId); state.latestAttemptId = mockAttemptId;
      state.attemptOwners.set(mockAttemptId,state.memberPublicId);
      if (state.abortCheckout) { await route.abort('timedout'); return true; }
      if (state.checkoutDelayMs) await new Promise(resolve => setTimeout(resolve, state.checkoutDelayMs));
      await json({ attemptId: mockAttemptId, launchUrl: 'https://api.gef.kr/__local-test-checkout' }); return true;
    }
    if (url.pathname === '/api/life/points') {await json({enabled:false,balance:null,items:[],reason:'POINTS_SOURCE_NOT_CONNECTED'});return true;}
    if (url.pathname === '/api/life/applications' && request.method()==='GET') {await json({items:[...state.applicationRecords.values()].filter(item=>item.owner===state.memberPublicId).map(({owner,...item})=>item),nextCursor:null});return true;}
    if (url.pathname === '/api/life/applications' && request.method()==='POST') {
      const body=request.postDataJSON(),owner=state.memberPublicId;state.applicationCalls.push(body);
      if(state.applicationStatus!==200){await json({code:'APPLICATION_STORAGE_UNAVAILABLE'},state.applicationStatus);return true;}
      let item=state.applicationRecords.get(state.applicationNonces.get(owner+':'+body.nonce));
      if(!item){item={id:crypto.randomUUID(),owner,type:body.type,status:'received',version:1,createdAt:Date.now(),contact:{name:body.name,phone:body.phone,...(body.birthDate?{birthDate:body.birthDate,residentRegistrationFirstDigit:body.residentRegistrationFirstDigit}:{})},units:body.units||1};state.applicationRecords.set(item.id,item);state.applicationNonces.set(owner+':'+body.nonce,item.id);}
      if(state.applicationBarrier)await state.applicationBarrier;
      if(state.applicationAbort){await route.abort('timedout');return true;}
      const {owner:ignored,...view}=item;await json({item:view});return true;
    }
    const applicationMatch=/^\/api\/life\/applications\/(?:nonce\/)?([a-f0-9-]+)$/i.exec(url.pathname);
    if(applicationMatch){const key=url.pathname.includes('/nonce/')?state.applicationNonces.get(state.memberPublicId+':'+applicationMatch[1]):applicationMatch[1];const item=state.applicationRecords.get(key);if(!item||item.owner!==state.memberPublicId){await json({code:'APPLICATION_NOT_FOUND'},404);return true;}const {owner,...view}=item;await json({item:view,membership:item.type==='existing'?{qualificationStatus:'unverified',coverageStatus:'not_started',verificationEnabled:false}:null});return true;}
    const match = /^\/api\/life\/attempts\/([a-f0-9-]+)$/i.exec(url.pathname);
    if (match) {
      state.attemptLookups.push(match[1]);
      const id = state.aliases.get(match[1]) || match[1];
      const record = state.attempts.get(id) || (id === mockAttemptId ? seeded : null);
      if (!record || state.attemptOwners.get(id)!==state.memberPublicId) { await json({ code: 'ATTEMPT_NOT_FOUND' }, 404); return true; }
      const status = state.statusOverride || record.status;
      if(state.attemptBarrier)await state.attemptBarrier;
      if(state.attemptDelayMs)await new Promise(resolve=>setTimeout(resolve,state.attemptDelayMs));
      await json({ ...record, request: state.nullRequest?null:record.request, status, canRetry: ['FAILED','CANCELLED'].includes(status) }); return true;
    }
    await json({ code: 'NOT_FOUND' }, 404); return true;
  };
  return state;
}
