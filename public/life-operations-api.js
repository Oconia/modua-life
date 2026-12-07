(() => {
'use strict';
const DEFAULT_ORIGIN = 'https://media.modua.co.kr';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = value => typeof value === 'string' && UUID.test(value);
const clean = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, 500) : '';
class ServiceError extends Error {
  constructor(status, code, message, requiredVersion) { super(clean(message)); this.name='ModuaLifeServiceError'; this.status=Number.isInteger(status)?status:0; this.code=typeof code==='string'&&/^[a-z0-9_.-]{1,80}$/i.test(code)?code:'API_ERROR'; if(this.status===409&&this.code==='CONSENT_POLICY_UPDATED'&&['2026-12-01.2','2026-12-03.1','2026-12-07.1'].includes(requiredVersion))this.requiredVersion=requiredVersion; }
}
const invalid = code => new ServiceError(0,code||'INVALID_RESPONSE');
const unsubmittedApplications=new WeakSet();
const isUnsubmittedApplicationError=error=>record(error)&&unsubmittedApplications.has(error);
function origin() {
  const override=window.MODUA_LIFE_API_ORIGIN;
  if(override===undefined)return DEFAULT_ORIGIN;
  if(typeof override!=='string'||/[\u0000-\u0020\u007f-\u009f]/.test(override))return null;
  try { const target=new URL(override),current=new URL(location.origin),authority=override.match(/^[a-z]+:\/\/([^/?#]*)/i)?.[1]||'';
    if(target.username||target.password||target.pathname!=='/'||target.search||target.hash||authority.includes('@'))return null;
    if(target.origin===DEFAULT_ORIGIN&&!authority.includes(':'))return DEFAULT_ORIGIN;
    return current.protocol==='http:'&&['127.0.0.1','localhost'].includes(current.hostname)&&target.origin===current.origin?current.origin:null;
  }catch{return null;}
}
const apiOrigin=origin();
async function request(path,method='GET',body) {
  if(!apiOrigin)throw invalid('INVALID_API_ORIGIN');
  if(typeof path!=='string'||!/^\/api\/life\/[a-z0-9/?=&%+_.:-]+$/i.test(path)||path.split('?')[0].includes('..')||!['GET','POST','PATCH'].includes(method))throw invalid('INVALID_REQUEST');
  let serialized;
  if(body!==undefined){try{serialized=JSON.stringify(body);}catch{throw invalid('INVALID_REQUEST');}if(!serialized||serialized.length>65536)throw invalid('INVALID_REQUEST');}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try {
    const response=await fetch(apiOrigin+path,{method,credentials:'include',mode:'cors',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal,headers:{Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:serialized})});
    let payload=null;
    if(/^application\/(?:[a-z0-9.-]+\+)?json(?:\s*;|$)/i.test(response.headers.get('content-type')||'')){const raw=await response.text();if(raw.length<=524288)try{payload=JSON.parse(raw);}catch{}}
    if(!response.ok){const detail=record(payload?.error)?payload.error:payload;const error=new ServiceError(response.status,detail?.code||'HTTP_ERROR',detail?.message,detail?.requiredVersion??payload?.requiredVersion);if([401,403].includes(response.status))window.dispatchEvent(new CustomEvent('modua-life-access-denied',{detail:{status:response.status}}));throw error;}
    if(!record(payload))throw invalid();
    return payload;
  } catch(error){if(error instanceof ServiceError)throw error;throw invalid(controller.signal.aborted?'REQUEST_TIMEOUT':'NETWORK_ERROR');}
  finally{clearTimeout(timer);}
}
function query(input={},allow=['q','status','cursor','limit']) {
  if(!record(input))throw invalid('INVALID_REQUEST');const params=new URLSearchParams();
  for(const key of allow){const value=input[key];if(value===undefined||value===null||value==='')continue;if(key==='limit'){if(!Number.isInteger(value)||value<1||value>100)throw invalid('INVALID_REQUEST');}else if(typeof value!=='string'||value.length>(key==='q'?80:1024)||/[\u0000-\u001f\u007f-\u009f]/.test(value))throw invalid('INVALID_REQUEST');params.set(key,String(value));}
  // URLSearchParams leaves '*' literal; encode it for the request path allowlist.
  return params.size?'?'+params.toString().replaceAll('*','%2A'):'';
}
function list(payload){if(!record(payload)||!Array.isArray(payload.items)||payload.items.length>100||!payload.items.every(record)||(payload.nextCursor!==null&&payload.nextCursor!==undefined&&(typeof payload.nextCursor!=='string'||payload.nextCursor.length>1024)))throw invalid();return payload;}
function item(payload){if(!record(payload)||!record(payload.item)||!id(payload.item.id))throw invalid();return payload;}
async function csrf(){if(!window.ModuaLifeAPI)throw invalid('AUTH_CLIENT_MISSING');const session=await window.ModuaLifeAPI.session(true);if(!session.authorized)throw new ServiceError(401,'LOGIN_REQUIRED');if(typeof session.csrf!=='string'||!session.csrf||session.csrf.length>1024)throw invalid('INVALID_CSRF');return session.csrf;}
async function applications(options={}){return list(await request('/api/life/applications'+query(options,['cursor','limit'])));}
async function application(applicationId){if(!id(applicationId))throw invalid('INVALID_APPLICATION_ID');return item(await request('/api/life/applications/'+applicationId));}
async function applicationByNonce(nonce){if(!id(nonce))throw invalid('INVALID_NONCE');return item(await request('/api/life/applications/nonce/'+nonce));}
async function wallet(){const payload=await request('/api/life/points');if(typeof payload.enabled!=='boolean'||(payload.enabled?(!Number.isSafeInteger(payload.balance)||!Array.isArray(payload.items)):payload.balance!==null))throw invalid();return payload;}
async function createApplication(data){
  let body;
  try{
    if(!record(data)||!id(data.nonce)||!id(data.expectedMemberPublicId)||!['normal','existing'].includes(data.type)||typeof data.name!=='string'||data.name.trim().length<1||data.name.trim().length>30||/[<>\u0000-\u001f\u007f]/.test(data.name.trim())||typeof data.phone!=='string'||data.phone.length>30||!/^01[016789]\d{7,8}$/.test(data.phone.replace(/[\s-]/g,''))||!record(data.consent))throw invalid('INVALID_APPLICATION');
    if(data.type==='normal'&&(!Number.isInteger(data.units)||data.units<1||data.units>3))throw invalid('INVALID_APPLICATION');
    const identity=data.type==='normal'&&data.consent.version==='2026-12-07.1';
    if(identity&&(!window.ModuaApplicantProfile||window.ModuaApplicantProfile.error(data)))throw invalid('INVALID_APPLICATION');
    if(!identity&&['birthDate','residentRegistrationFirstDigit'].some(key=>Object.hasOwn(data,key)))throw invalid('INVALID_APPLICATION');
    const current=await window.ModuaLifeAPI.session(true);
    if(!current.authorized)throw new ServiceError(401,'LOGIN_REQUIRED');
    if(current.memberPublicId!==data.expectedMemberPublicId)throw new ServiceError(409,'ACCOUNT_CHANGED','계정이 변경되었습니다. 신청 내용을 다시 확인해 주세요.');
    if(typeof current.csrf!=='string'||!current.csrf||current.csrf.length>1024)throw invalid('INVALID_CSRF');
    body={nonce:data.nonce,expectedMemberPublicId:data.expectedMemberPublicId,type:data.type,name:data.name.trim(),phone:data.phone,...(identity?{birthDate:window.ModuaApplicantProfile.birthDate(data.birthDate),residentRegistrationFirstDigit:data.residentRegistrationFirstDigit}:{}),...(data.type==='normal'?{units:data.units}:{}),consent:data.consent,csrf:current.csrf};
  }catch(error){if(record(error))unsubmittedApplications.add(error);throw error;}
  // Only preflight failures are marked: a POST or response failure may already have stored the application.
  return item(await request('/api/life/applications','POST',body));
}
window.ModuaLifeServiceTransport=Object.freeze({request,query,list,item,csrf,record,id,invalid,ServiceError});
window.ModuaLifeOperationsAPI=Object.freeze({applications,application,applicationByNonce,createApplication,isUnsubmittedApplicationError,wallet,points:wallet});
})();
