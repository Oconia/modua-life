(() => {
'use strict';
const privateDocument=/^\/(?:admin|account|auth|payment)(?:\/|$)/.test(location.pathname)||['donation','lifeReturn','code','state'].some(key=>new URLSearchParams(location.search).has(key));
if(privateDocument){let robots=document.querySelector('meta[name="robots"]');if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.append(robots);}robots.content='noindex, nofollow';document.querySelector('#site-structured-data')?.remove();}

const $ = (s,r=document) => r.querySelector(s);
const $$ = (s,r=document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => Number(n).toLocaleString('ko-KR');
const icons = {
 share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
 heart:'<path d="M20.7 4.8a5.5 5.5 0 0 0-7.8 0L12 5.9l-.9-1.1a5.5 5.5 0 1 0-7.8 7.8L12 21l8.7-8.4a5.5 5.5 0 0 0 0-7.8Z"/>',
 care:'<path d="M12 3v18M3 12h18"/><rect x="3" y="3" width="18" height="18" rx="5"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.4 1.4m12.8 12.8 1.4 1.4m0-15.6-1.4 1.4M5.6 18.4l-1.4 1.4"/>',
 home:'<path d="m3 10 9-7 9 7v11H3Z"/><path d="M9 21v-8h6v8"/>',
 close:'<path d="m5 5 14 14M19 5 5 19"/>',
 back:'<path d="m15 5-7 7 7 7"/>',
 pause:'<path d="M8 5v14M16 5v14"/>',
 play:'<path d="m8 4 12 8-12 8Z"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 chevron:'<path d="m9 5 7 7-7 7"/>',
 leaf:'<path d="M20 3C9 2 2 8 5 16s15 3 15-13Z"/><path d="M4 21 15 9"/>',
 book:'<path d="M12 6C7 2 3 4 3 4v16s5-2 9 1c4-3 9-1 9-1V4s-4-2-9 2Z"/><path d="M12 6v15"/>',
 bowl:'<path d="M3 11h18a9 9 0 0 1-18 0ZM7 21h10M8 3v4m4-5v5m4-4v4"/>'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[name]||icons.heart}</svg>`;
function paintIcons(root=document){$$('[data-icon]',root).forEach(el=>el.innerHTML=icon(el.dataset.icon));}
const LIFE = window.ModuaLifeAPI;
const PRESENTATION = window.ModuaPresentation;
const ATTEMPT_KEY = 'modua.life.attempt';
const CONTINUE_KEY = 'modua.life.continue';
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function validAttempt(value){return typeof value==='string'&&ID_PATTERN.test(value);}
const CONSENT_VERSIONS=new Set(['2026-12-01.2','2026-12-03.1','2026-12-07.1']);
const policyVersion=type=>ModuaLegal.versionFor?.(type)||ModuaLegal.version;
const requiresIdentity=type=>type==='normal'&&policyVersion(type)==='2026-12-07.1';
function consentRevision(type){return state.consentUpdates[type]?.revision||0;}
function clearConsent(type,data={}){const draft={...data};for(const [field]of consentDocuments(type))delete draft[field];delete draft.consent;draft.consentVersion=policyVersion(type);draft.consentRevision=consentRevision(type);return draft;}
function currentConsentDraft(type){const draft=state.drafts[type]||{};return draft.consentVersion===policyVersion(type)&&draft.consentRevision===consentRevision(type)?draft:clearConsent(type,draft);}
function canSubmitConsent(type,data){return !state.consentUpdates[type]?.blocked&&CONSENT_VERSIONS.has(policyVersion(type))&&data?.consentVersion===policyVersion(type)&&data?.consentRevision===consentRevision(type)&&consentDocuments(type).every(([field])=>data[field]==='on');}
function requireConsentReview(type,data,error){
 const prior=state.consentUpdates[type];
 const required=error?.status===409&&error.code==='CONSENT_POLICY_UPDATED'?error.requiredVersion:prior?prior.requiredVersion:policyVersion(type);
 const available=CONSENT_VERSIONS.has(required)&&required===policyVersion(type);
 const message=available?'동의 내용을 다시 읽고 각 항목을 확인해 주세요.':'동의 내용이 변경되었습니다. 새로고침한 뒤 최신 내용을 확인해 주세요.';
 state.consentUpdates[type]={revision:consentRevision(type)+1,requiredVersion:required,blocked:!available,message};
 state.drafts[type]=clearConsent(type,data);
 for(const layer of state.privateLayers.values())if(layer.kind==='review'&&layer.type===type)layer.data=clearConsent(type,layer.data);
 const form=$('#applicationForm');if(form?.dataset.type===type){for(const [field]of consentDocuments(type))if(form.elements[field])form.elements[field].checked=false;form.dataset.consentVersion=policyVersion(type);form.dataset.consentRevision=String(consentRevision(type));}
 openLayer({kind:'apply',type},true);toast(message);
}
function applicationFormData(form){return {...Object.fromEntries(new FormData(form)),consentVersion:form.dataset.consentVersion,consentRevision:Number(form.dataset.consentRevision)};}
const PRIVATE_VIEWS = new Set(['apply','review','account','requests','requestDetail','applicationResult','result','donationManage','donationResult','wallet','pointDonate','pointReview','pointResult']);
const PUBLIC_VIEWS = new Set(['story','brochure','search','menu','share','legal','login','eligibility']);
const isPrivateView = layer => PRIVATE_VIEWS.has(layer?.kind);
function storedPayment(memberPublicId){try{const value=JSON.parse(sessionStorage.getItem(ATTEMPT_KEY)||'null');if(!value||value.memberPublicId!==memberPublicId)return {};return {attemptId:validAttempt(value.attemptId)?value.attemptId:null,unresolvedNonce:validAttempt(value.unresolvedNonce)?value.unresolvedNonce:null};}catch{return {};}}
function persistPayment(){if(!validAttempt(state.memberPublicId))return;try{sessionStorage.setItem(ATTEMPT_KEY,JSON.stringify({memberPublicId:state.memberPublicId,attemptId:state.lastAttemptId,unresolvedNonce:state.unresolvedNonce}));}catch{}}
function rememberAttempt(id){if(!validAttempt(id)||!state.session||!validAttempt(state.memberPublicId))return;state.lastAttemptId=id;state.unresolvedNonce=null;persistPayment();}
function rememberUnresolvedNonce(id){if(!validAttempt(id)||!validAttempt(state.memberPublicId))return;state.unresolvedNonce=id;persistPayment();}
function clearPrivateState(preserveApplicationFor=null){
 OPERATIONS.clear(preserveApplicationFor);
 const hadPrivate=state.stack.some(isPrivateView);
 for(const id of state.privateLayers.keys())state.viewCache.delete(id);
 state.privateLayers.clear();state.privateEpoch=crypto.randomUUID();state.navVersion++;
 state.drafts={};state.applicantProfile={};state.consentUpdates={};state.pledge=null;state.donationAttempt=null;state.lastAttemptId=null;
 state.checkoutBody=null;state.checkoutKey=null;state.unresolvedNonce=null;state.selectedAmount=30000;
 if(hadPrivate){state.stack=[];renderLayer();}
}
function applyAuth(auth){
 const member=auth?.authorized?auth.memberPublicId:null;
 if(state.memberPublicId!==member){const previous=state.memberPublicId;clearPrivateState(member);if(previous)try{sessionStorage.removeItem(CONTINUE_KEY);}catch{}}
 state.auth=auth;state.session=Boolean(auth?.authorized);state.memberPublicId=member;
 if(member&&!state.lastAttemptId&&!state.unresolvedNonce){const saved=storedPayment(member);state.lastAttemptId=saved.attemptId||auth.attemptId||null;state.unresolvedNonce=saved.unresolvedNonce||null;}
 if(!state.session)state.pledge=null;
}
function samePrivateContext(member,epoch){return state.session&&state.memberPublicId===member&&state.privateEpoch===epoch;}
function nextDestination(next){if(!next||typeof next!=='object')return {kind:'account'};if(next.type==='existing')return {kind:'eligibility'};if(next.kind==='donationReturn'&&validAttempt(next.attemptId))return {kind:'donationReturn',attemptId:next.attemptId};if(!['apply','eligibility','account','wallet','requests','donationManage'].includes(next.kind))return {kind:'account'};return {kind:next.kind,...(['normal','donor','existing'].includes(next.type)?{type:next.type}:{})};}
function rememberContinuation(next){try{sessionStorage.setItem(CONTINUE_KEY,JSON.stringify(nextDestination(next)));}catch{}}
function takeContinuation(){try{const value=JSON.parse(sessionStorage.getItem(CONTINUE_KEY)||'null');sessionStorage.removeItem(CONTINUE_KEY);return nextDestination(value);}catch{return {kind:'account'};}}
async function refreshAuth(force=true){try{const auth=await LIFE.session(force);applyAuth(auth);return auth;}catch(error){if(error.status===401||error.status===403||error.code==='INVALID_MEMBER_ID')applyAuth(null);else{rememberDraft();state.auth=null;state.session=false;state.pledge=null;if(state.stack.some(isPrivateView)){rememberLayerView(false);state.stack=[];renderLayer();}}throw error;}}
function apiMessage(error,fallback){return error?.message||fallback;}
async function loadApplicantProfile(){const member=state.memberPublicId,epoch=state.privateEpoch;try{const profile=await LIFE.memberProfile(member);if(samePrivateContext(member,epoch))state.applicantProfile=window.ModuaApplicantProfile.prefill(profile);}catch{if(samePrivateContext(member,epoch))state.applicantProfile={};}}
async function openDestination(next,replace=false){if(next.kind==='apply'){const member=state.memberPublicId,epoch=state.privateEpoch,navVersion=state.navVersion;await loadApplicantProfile();if(!samePrivateContext(member,epoch)||state.navVersion!==navVersion)return;}if(next.kind==='requests')return OPERATIONS.requests();if(next.kind==='wallet')return OPERATIONS.wallet();if(next.kind==='donationReturn')return restoreDonation(next.attemptId,true);openLayer(next,replace);}
async function startSocial(provider,button,next){if(state.authBusy)return;state.authBusy=true;$$('.social-btn').forEach(el=>el.disabled=true);try{rememberContinuation(next);const result=await LIFE.login(provider);window.location.assign(result.url);}catch(error){toast(apiMessage(error,'로그인을 연결하지 못했습니다. 다시 시도해 주세요.'));state.authBusy=false;$$('.social-btn').forEach(el=>el.disabled=false);}}
function applyAttempt(result){state.donationAttempt=result;rememberAttempt(result.attemptId);state.unresolvedNonce=null;const request=result.request;if(request){const draft=clearConsent('donor',{name:request.name,phone:request.phone,payment:'card',payDay:'GEF_DEFAULT',amount:result.amount});if(request.consent.version===ModuaLegal.version&&!state.consentUpdates.donor)for(const [field,key]of consentDocuments('donor'))if(request.consent.documents?.includes(key))draft[field]='on';state.drafts.donor=draft;}state.pledge=result.status==='PAID'?{amount:result.amount,verified:true,pending:false}:null;}
async function restoreDonation(id,show=true){if(!validAttempt(id))return null;state.checkingAttempt=true;let member,epoch;try{const auth=await refreshAuth(true);if(!auth.authorized){openLayer({kind:'login',next:{kind:'donationReturn',attemptId:id}});return null;}member=state.memberPublicId;epoch=state.privateEpoch;const result=await LIFE.attempt(id);if(!samePrivateContext(member,epoch))return null;applyAttempt(result);if(show)openLayer({kind:'donationResult',...result},state.stack.at(-1)?.kind==='donationResult');return result;}catch(error){if(member&&!samePrivateContext(member,epoch))return null;state.pledge=null;if(show)openLayer({kind:'donationResult',status:'PENDING',lookupId:id,message:apiMessage(error,'결제 결과를 아직 확인하지 못했습니다. 상태를 다시 확인해 주세요.')},state.stack.at(-1)?.kind==='donationResult');return null;}finally{state.checkingAttempt=false;}}
async function submitDonation(data,button){if(state.checkoutBusy)return;const member=state.memberPublicId,epoch=state.privateEpoch;state.checkoutBusy=true;button.disabled=true;try{if(state.unresolvedNonce){await restoreDonation(state.unresolvedNonce);return;}if(state.lastAttemptId){const prior=await restoreDonation(state.lastAttemptId,false);if(!prior||prior.status==='PENDING'||prior.status==='PAID'||!prior.canRetry){await restoreDonation(state.lastAttemptId);return;}state.checkoutBody=null;}
 const auth=await refreshAuth(true);if(!auth.authorized){openLayer({kind:'login',next:{kind:'apply',type:'donor'}});return;}
 if(!samePrivateContext(member,epoch)){toast('계정이 변경되었습니다. 신청 내용을 다시 확인해 주세요.');return;}
 if(!canSubmitConsent('donor',data)){requireConsentReview('donor',data);return;}
 state.drafts.donor={...data};
 if(!Number.isSafeInteger(data.amount)||data.amount<30000){toast('월 30,000원 이상으로 입력해 주세요.');return;}
 const key=JSON.stringify([data.name,data.phone,data.amount,ModuaLegal.version,data.consentRevision]);
 if(!state.checkoutBody||state.checkoutKey!==key){state.checkoutKey=key;state.checkoutBody={nonce:crypto.randomUUID(),expectedMemberPublicId:member,name:data.name,phone:data.phone,amount:data.amount,payment:'card',payDay:'GEF_DEFAULT',consent:{version:ModuaLegal.version,documents:consentDocuments('donor').map(([,key])=>key),acceptedAt:new Date().toISOString()}};}
 const created=await LIFE.checkout(state.checkoutBody);if(!samePrivateContext(member,epoch))return;rememberAttempt(created.attemptId);if(created.launchUrl){window.location.assign(created.launchUrl);return;}await restoreDonation(created.attemptId);
 }catch(error){if(!samePrivateContext(member,epoch))return;if(validAttempt(error.attemptId)){rememberAttempt(error.attemptId);await restoreDonation(error.attemptId);}else if(error.status===409&&error.code==='CONSENT_POLICY_UPDATED'){state.checkoutBody=null;state.checkoutKey=null;requireConsentReview('donor',data,error);}else if((error.status>=500||error.status===408||['REQUEST_TIMEOUT','NETWORK_ERROR','INVALID_RESPONSE','UNSAFE_REDIRECT_URL'].includes(error.code))&&state.checkoutBody){rememberUnresolvedNonce(state.checkoutBody.nonce);await restoreDonation(state.unresolvedNonce);}else toast(apiMessage(error,'결제를 연결하지 못했습니다. 다시 확인해 주세요.'));}
 finally{state.checkoutBusy=false;if(button.isConnected)button.disabled=false;}}
async function initializeLife(){const params=new URLSearchParams(location.search);const returning=params.get('lifeReturn')==='login';const donation=params.get('donation');if(returning||donation){const clean=new URL(location.href);clean.searchParams.delete('lifeReturn');clean.searchParams.delete('donation');clean.searchParams.delete('status');history.replaceState({modua:true,layers:[]},'',clean.pathname+clean.search+clean.hash);}
 if(donation){await restoreDonation(donation);return;}
 try{const auth=await refreshAuth(true);const latest=state.unresolvedNonce||state.lastAttemptId||auth.attemptId;if(auth.authorized&&latest)await restoreDonation(latest,false);if(returning){const next=takeContinuation();if(auth.authorized){const latest=state.unresolvedNonce||state.lastAttemptId||auth.attemptId;if(latest&&!state.donationAttempt)await restoreDonation(latest,false);await openDestination(next);}else openLayer({kind:'login',next});}}catch{if(returning)openLayer({kind:'login',next:takeContinuation()});}}
const state = {
 session:false, memberPublicId:null, auth:null, authBusy:false, gateBusy:false, checkoutBusy:false, checkingAttempt:false, checkoutBody:null, checkoutKey:null, unresolvedNonce:null, lastAttemptId:null, donationAttempt:null, stack:[], drafts:{}, applicantProfile:{}, consentUpdates:{}, pledge:null,
 privateEpoch:crypto.randomUUID(), privateLayers:new Map(), viewCache:new Map(), navVersion:0, selectedAmount:30000,
 slide:0, paused:matchMedia('(prefers-reduced-motion: reduce)').matches, manualUntil:0,
 heroVisible:true, scrollBefore:0, focusBefore:null
};
const OPERATIONS=window.createModuaConsumerOperations({state,esc,icon,refreshAuth,samePrivateContext,openLayer,toast,consentDocuments,policyVersion,selectedTypeLabel,canSubmitConsent,requireConsentReview});
let toastTimer;
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3200);}
const origin = window.SITE_ORIGIN || 'https://life.modua.co.kr';
const shareTitle = {
 normal:'모두아 상조 | 나의 준비가 누군가의 힘으로',membership:'모두의기부 정기후원 | 매월 이어지는 나눔',
 points:'모두아 후원 포인트 | 18,000원 납부하면 다음 달 18,000P',health:'나와 가족을 위한 건강 케어 | 모두아 상조',
 farewell:'소중한 순간, 곁을 지키는 준비 | 모두아 상조',resort:'일상에 쉼을 더하는 소노 멤버십',cruise:'가고 싶던 곳, 새로운 선택 | 모두아 상조',benefits:'내 일상에 맞는 혜택 | 모두아 상조'
};
Object.assign(shareTitle,Object.fromEntries((window.HeroStories||[]).map(s=>[s.key,s.shareTitle])));
function shareURL(key){return key?`${origin}/stories/${key}/`:`${origin}/`;}
async function share(key){
 if(window.ModuaLifeSharing){rememberLayerView();window.ModuaLifeSharing.open(key||'home',document.activeElement);return;}
 const title=shareTitle[key]||shareTitle.normal;const url=shareURL(key);
 const text=(window.HeroStories||[]).find(s=>s.key===key)?.shareDescription || (key==='benefits'?'여행, 레저, 배움. 삶의 변화에 맞는 서비스로 전환할 수 있습니다.':key==='points'?'일반 상조 가입자 · 납부 다음 달 동일 금액 후원 포인트 · 1년간 제공':key==='membership'?'상조 가입 여부와 관계없이 참여하는 재단 정기후원 · 월 3만원부터':'나의 오늘과 모두의 내일을 함께하는 모두아 상조');
 if(navigator.share){try{await navigator.share({title,text,url});return;}catch(e){if(e.name==='AbortError')return;}}
 openLayer({kind:'share',key:key||'normal',url,title});
}
window.addEventListener('modua:share-error',()=>toast('공유를 열지 못했습니다. 잠시 후 다시 시도해 주세요.'));
function rememberDraft(){const form=$('#applicationForm');if(form&&state.session&&validAttempt(state.memberPublicId)){const type=form.dataset.type;state.drafts[type]={...applicationFormData(form),...(type==='donor'?{payment:'card',payDay:'GEF_DEFAULT'}:{}),amount:currentAmount(form),units:Number(form.elements.units?.value||1)};}}
function historyLayers(){return state.stack.map(layer=>isPrivateView(layer)?{kind:layer.kind,entryId:layer.entryId,privateEpoch:layer.privateEpoch}:{...layer});}
function replaceLayerHistory(){history.replaceState({modua:true,layers:historyLayers()},'',location.href);}
function rememberLayerView(persist=true){
 const top=state.stack.at(-1),dialog=$('.dialog');
 if(!top||!dialog)return;
 top.viewState={scrollTop:dialog.scrollTop,openDetails:$$('details',dialog).map((el,i)=>el.open?i:-1).filter(i=>i>=0)};
 if(top.entryId)state.viewCache.set(top.entryId,top.viewState);
 if(persist)replaceLayerHistory();
}
function restoreHistoryLayers(layers){
 if(!Array.isArray(layers))return [];
 const restored=[];
 for(const ref of layers){
  if(!ref||typeof ref!=='object')return null;
  if(isPrivateView(ref)){
   const cached=state.privateLayers.get(ref.entryId);
   if(!state.session||ref.privateEpoch!==state.privateEpoch||!cached||cached.owner!==state.memberPublicId||cached.kind!==ref.kind)return null;
   restored.push(cached);
  }else if(PUBLIC_VIEWS.has(ref.kind))restored.push({...ref,entryId:validAttempt(ref.entryId)?ref.entryId:crypto.randomUUID()});
  else return null;
 }
 return restored;
}
function openLayer(desc,replace=false){
 if(desc?.type==='existing'&&['apply','review'].includes(desc.kind))desc={kind:'eligibility'};
 rememberDraft();rememberLayerView();
 if(isPrivateView(desc)&&(!state.session||!validAttempt(state.memberPublicId)))desc={kind:'login',next:nextDestination(desc)};
 const layer={...desc,entryId:crypto.randomUUID()};
 if(isPrivateView(layer)){layer.owner=state.memberPublicId;layer.privateEpoch=state.privateEpoch;state.privateLayers.set(layer.entryId,layer);}
 if(!state.stack.length){state.scrollBefore=window.scrollY;state.focusBefore=document.activeElement;}
 state.navVersion++;state.stack=replace?[...state.stack.slice(0,-1),layer]:[...state.stack,layer];
 const next={modua:true,layers:historyLayers()};
 const layerUrl=layer.kind==='story'?'/stories/'+encodeURIComponent(layer.key)+'/':location.href;
 if(replace)history.replaceState(next,'',layerUrl);else history.pushState(next,'',layerUrl);
 renderLayer();
}
function closeLayer(){if(!state.stack.length)return;rememberDraft();rememberLayerView();history.back();}
function renderLayer(){
 const top=state.stack.at(-1);const root=$('#overlayRoot');
 document.body.classList.toggle('static-story',top?.kind==='story');
 const privateLayer=isPrivateView(top)||Boolean(top&&['search','login'].includes(top.kind));
 const robots=document.querySelector('meta[name="robots"]');
 if(robots)robots.content=privateDocument||privateLayer?'noindex, nofollow':'index, follow, max-image-preview:large';
 if(privateDocument||privateLayer)document.querySelector('#site-structured-data')?.remove();else window.ModuaDiscovery.syncDocument(location.pathname);
 if(!top){root.innerHTML='';document.body.classList.remove('modal-open');$$('.header,main,.footer,.mobile-bar,.topline').forEach(el=>el.inert=false);window.scrollTo(0,state.scrollBefore);state.focusBefore?.focus?.({preventScroll:true});return;}
 document.body.classList.add('modal-open');$$('.header,main,.footer,.mobile-bar,.topline').forEach(el=>el.inert=true);
 const view=views[top.kind](top);
 root.innerHTML=PRESENTATION.overlay(view,top);
 paintIcons(root);bindLayer(top);
 const dialog=$('.dialog');
 const viewState=state.viewCache.get(top.entryId)||top.viewState;
 if(viewState)$$('details',dialog).forEach((el,i)=>el.open=Array.isArray(viewState.openDetails)&&viewState.openDetails.includes(i));
 requestAnimationFrame(()=>{dialog.focus({preventScroll:true});if(viewState)dialog.scrollTop=Number(viewState.scrollTop)||0;});
}
async function returnToHistory(snapshot){
 const version=++state.navVersion,layers=snapshot?.modua?snapshot.layers||[]:[];
 if(Array.isArray(layers)&&layers.some(isPrivateView)){
  state.stack=[];renderLayer();
  try{await refreshAuth(true);}catch{return;}
  if(version!==state.navVersion)return;
 }
 const restored=restoreHistoryLayers(layers);state.stack=restored||[];renderLayer();
 if(!restored)toast(state.session?'현재 계정에서 다시 확인해 주세요.':'로그인 후 다시 확인해 주세요.');
}
window.addEventListener('popstate',e=>{if(window.ModuaLifeSharing?.handlingHistory)return;rememberDraft();rememberLayerView(false);returnToHistory(e.state);});
function recheckPrivateView(){if(!state.stack.some(isPrivateView))return;rememberDraft();rememberLayerView(false);returnToHistory(history.state);}
window.addEventListener('pageshow',event=>{if(event.persisted)recheckPrivateView();});
window.addEventListener('focus',recheckPrivateView);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheckPrivateView();});
function goHome(){rememberDraft();state.navVersion++;state.stack=[];state.scrollBefore=0;history.replaceState({modua:true,layers:[]},'','/');renderLayer();window.scrollTo({top:0,behavior:'smooth'});}
async function gate(next){if(state.gateBusy)return;state.gateBusy=true;try{const auth=await refreshAuth(true);if(auth.authorized)await openDestination(next);else openLayer({kind:'login',next});}catch(error){openLayer({kind:'login',next});toast(apiMessage(error,'로그인 상태를 확인하지 못했습니다. 다시 시도해 주세요.'));}finally{state.gateBusy=false;}}
function apply(type){if(type==='existing'){openLayer({kind:'eligibility'});return;}gate({kind:'apply',type});}
function currentAmount(form){const c=form?.querySelector('[name="customAmount"]');return c&&!c.hidden&&c.value?Number(c.value):state.selectedAmount;}
function selectedTypeLabel(type){return type==='normal'?'일반 상조 가입 상담':type==='existing'?'기존 후원자 신청':'모두의기부 정기후원';}

function consentDocuments(type){return [
 ['ageAgree',`eligibility-${type}`,'신청 자격 확인'],
 ['privacyAgree',`collection-${type}`,'개인정보 수집·이용 동의'],
 ...(type==='donor'?[['donationAgree','donation','정기후원 신청·환불 기준']]:[]),
 ...(type==='existing'?[['endAgree','membership','멤버십 개시·종료 기준']]:[]),
 ['transferAgree',`transfer-${type}`,'개인정보 제3자 제공 동의']
];}
function consentReviewHtml(type){return `<div class="consent-review"><h3>확인한 동의</h3>${consentDocuments(type).map(([,key,title])=>`<div><span>${title}</span><button type="button" class="policy-link" data-action="legal" data-legal="${key}" aria-label="${title} 다시 보기">보기</button></div>`).join('')}</div>`;}

const views={
 brochure(){return {label:'상품 안내서',class:'brochure full-mobile',html:`<div class="brochure-reader" data-brochure-reader>
 <div class="brochure-toolbar" role="group" aria-label="안내서 보기 설정">
  <div class="brochure-paging"><button type="button" class="brochure-control previous" data-reader-prev aria-label="이전 쪽" disabled><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button><select data-reader-page aria-label="안내서 쪽 선택"><option value="1">1 / 4</option><option value="2">2 / 4</option><option value="3">3 / 4</option><option value="4">4 / 4</option></select><button type="button" class="brochure-control" data-reader-next aria-label="다음 쪽"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div>
  <div class="brochure-zoom"><button type="button" class="brochure-control" data-reader-out aria-label="축소" disabled>−</button><button type="button" class="brochure-fit" data-reader-fit aria-label="화면에 맞춤">100%</button><button type="button" class="brochure-control" data-reader-in aria-label="확대">+</button></div>
 </div>
 <div class="brochure-viewport" tabindex="0" role="region" aria-label="SONO 450 상품 안내서"><div class="brochure-pages"><figure class="brochure-page" data-page="1" aria-label="1쪽"><img src="/assets/brochure/sono450-1.webp" width="1654" height="2339" alt="SONO 450 상품 안내서 1쪽" decoding="async" loading="eager"></figure><figure class="brochure-page" data-page="2" aria-label="2쪽"><img src="/assets/brochure/sono450-2.webp" width="1654" height="2339" alt="SONO 450 상품 안내서 2쪽" decoding="async" loading="lazy"></figure><figure class="brochure-page" data-page="3" aria-label="3쪽"><img src="/assets/brochure/sono450-3.webp" width="1654" height="2339" alt="SONO 450 상품 안내서 3쪽" decoding="async" loading="lazy"></figure><figure class="brochure-page" data-page="4" aria-label="4쪽"><img src="/assets/brochure/sono450-4.webp" width="1654" height="2339" alt="SONO 450 상품 안내서 4쪽" decoding="async" loading="lazy"></figure></div></div>
</div>`};},
 story(d){return PRESENTATION.story(d.key);},
 login(d){return {label:'SNS 회원가입·로그인',class:'narrow',html:`<div class="dialog-body"><div class="wordmark">modua<span class="brand-dot">.</span></div><h2 class="login-title">좋은 일상,<br>함께 시작해요.</h2><p class="login-sub">모두아 계정으로 이어집니다.</p><button class="social-btn kakao" data-action="social" data-provider="kakao"><span class="social-glyph">●</span>카카오로 계속하기</button><button class="social-btn naver" data-action="social" data-provider="naver"><span class="social-glyph">N</span>네이버로 계속하기</button><button class="social-btn google" data-action="social" data-provider="google"><svg class="google-mark" aria-hidden="true" viewBox="0 0 18 18"><path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.482h4.844a4.14 4.14 0 0 1-1.797 2.716v2.258h2.909c1.702-1.567 2.684-3.875 2.684-6.615Z"/><path fill="#34A853" d="M9 18c2.43 0 4.468-.806 5.956-2.18l-2.909-2.258c-.806.54-1.835.86-3.047.86-2.344 0-4.328-1.585-5.036-3.715H.957v2.332A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.592.102-1.168.282-1.707V4.961H.957A9 9 0 0 0 0 9c0 1.452.347 2.827.957 4.039l3.007-2.332Z"/><path fill="#EA4335" d="M9 3.578c1.321 0 2.507.454 3.439 1.346l2.58-2.58C13.464.891 11.425 0 9 0A9 9 0 0 0 .957 4.961l3.007 2.332C4.672 5.163 6.656 3.578 9 3.578Z"/></svg>구글로 계속하기</button></div>`};},
 apply(d){const type=d.type;const normal=type==='normal';const existing=type==='existing';const draft=currentConsentDraft(type);for(const key of ['name','phone',...(requiresIdentity(type)?['birthDate']:[])])if(!Object.hasOwn(draft,key)&&state.applicantProfile[key])draft[key]=state.applicantProfile[key];state.drafts[type]=draft;if(type==='donor'){draft.payment='card';draft.payDay='GEF_DEFAULT';}
  if(draft.amount)state.selectedAmount=draft.amount;
  const label=selectedTypeLabel(type);
  return {label,class:'medium full-mobile',html:`<div class="dialog-body"><div class="my-head"><h2>${normal?'나를 위한 준비.':existing?'마음에 더하는 돌봄.':'함께하는 마음.'}</h2></div><form id="applicationForm" data-type="${type}">
  ${!normal&&!existing?`<h3 class="form-heading">매월 후원할 금액</h3><div class="choice-row" id="amountChoices">${[30000,50000,100000].map(n=>`<button type="button" class="choice-btn ${state.selectedAmount===n?'selected':''}" data-amount="${n}">${money(n)}원</button>`).join('')}<button type="button" class="choice-btn ${![30000,50000,100000].includes(state.selectedAmount)?'selected':''}" data-amount="custom">직접 입력</button></div><div class="field" style="margin-top:14px"><input name="customAmount" aria-label="직접 입력 후원금액" type="number" inputmode="numeric" min="30000" step="1000" placeholder="예: 50,000원 (3만원 이상)" ${![30000,50000,100000].includes(state.selectedAmount)?`value="${state.selectedAmount}" required`:'hidden'}></div><p class="small-note">상조 가입 여부와 관계없이 재단에 정기후원할 수 있습니다.</p>`:''}
  ${existing?`<div class="notice-box"><strong>월 ${state.pledge?.verified?money(state.pledge.amount)+'원 정기후원':'후원 내역 확인 전'} · 자격 확인</strong><p>후원자 멤버십의 제공 서비스와 이용 조건은 확정 후 안내합니다.</p></div>`:''}
  <h3 class="form-heading">${normal||existing?'신청자 정보':'후원자 정보'}</h3><div class="form-grid"><div class="field field-inset"><input id="personName" name="name" aria-label="이름" placeholder="이름 · 예: 홍길동" autocomplete="name" required maxlength="30" value="${esc(draft.name||'')}"><label class="field-caption" for="personName">이름</label></div><div class="field field-inset"><input id="personPhone" name="phone" aria-label="휴대전화" autocomplete="tel" inputmode="tel" required pattern="01[016789]-?[0-9]{3,4}-?[0-9]{4}" placeholder="휴대전화 · 예: 010-1234-5678" value="${esc(draft.phone||'')}"><label class="field-caption" for="personPhone">휴대전화</label></div>${requiresIdentity(type)?`<div class="field field-inset"><input id="personBirthDate" name="birthDate" aria-label="생년월일" placeholder="생년월일 · YYYY-MM-DD" autocomplete="bday" inputmode="numeric" required pattern="[0-9]{4}-?[0-9]{2}-?[0-9]{2}" maxlength="10" value="${esc(draft.birthDate||'')}"><label class="field-caption" for="personBirthDate">생년월일</label></div><div class="field field-inset"><input id="personResidentDigit" name="residentRegistrationFirstDigit" aria-label="주민등록번호 뒤 첫 자리" placeholder="주민등록번호 뒤 첫 자리" autocomplete="off" inputmode="numeric" required pattern="[0-9]" aria-describedby="residentDigitHint" value="${esc(draft.residentRegistrationFirstDigit||'')}"><label class="field-caption" for="personResidentDigit">주민등록번호 뒤 첫 자리</label><p id="residentDigitHint" class="small-note">뒤 첫 자리 1개만 입력해 주세요.</p></div>`:''}${normal?`<div class="field full"><label for="units">가입 희망 구좌</label><select name="units" id="units">${[1,2,3].map(n=>`<option value="${n}"${Number(draft.units||1)===n?' selected':''}>${n}구좌</option>`).join('')}</select></div>`:''}</div>
  ${!normal&&!existing?`<h3 class="form-heading">후원 방식</h3><div class="choice-row"><button type="button" class="choice-btn selected" data-payment="card">신용·체크카드</button><button type="button" class="choice-btn" data-payment="bank" disabled>계좌 자동이체 · 준비 중</button></div><input type="hidden" name="payment" value="card"><div class="field field-inset" style="margin-top:18px"><input id="payDay" value="신청·결제일 기준 매월 같은 날" readonly aria-label="매월 후원일"><label class="field-caption" for="payDay">매월 후원일</label><input type="hidden" name="payDay" value="GEF_DEFAULT"><p class="small-note">정기후원을 신청해 첫 결제를 마친 날을 기준으로 매월 같은 날 결제됩니다.</p></div>`:''}
  <div class="form-summary" id="formSummary">${summaryHtml(type,draft)}</div>
  <div class="consents"><div class="consent-line consent-all"><label class="consent"><input id="agreeAll" type="checkbox"><span>전체 동의</span></label></div><div class="consent-line"><label class="consent"><input name="ageAgree" type="checkbox" required ${draft.ageAgree?'checked':''}><span>${normal?'만 19세 이상이며, 본인 명의 휴대전화 또는 카드를 보유하고 있습니다.':'만 19세 이상이며, 본인이 신청합니다.'}</span></label><button type="button" data-action="legal" data-legal="eligibility-${type}" aria-label="신청 자격 확인 내용 보기">보기</button></div>
  <div class="consent-line"><label class="consent"><input name="privacyAgree" type="checkbox" required ${draft.privacyAgree?'checked':''}><span>[필수] 개인정보 수집·이용 동의</span></label><button type="button" data-action="legal" data-legal="collection-${type}" aria-label="개인정보 수집·이용 동의 내용 보기">보기</button></div>
  ${type==='donor'?`<div class="consent-line"><label class="consent"><input name="donationAgree" type="checkbox" required ${draft.donationAgree?'checked':''}><span>[필수] 정기후원 신청 및 환불 기준에 동의합니다.</span></label><button type="button" data-action="legal" data-legal="donation" aria-label="정기후원 및 환불 기준 보기">보기</button></div>`:''}
  ${existing?`<div class="consent-line"><label class="consent"><input name="endAgree" type="checkbox" required><span>[필수] 멤버십 개시 조건과 후원 종료 시 혜택 종료를 확인했습니다.</span></label><button type="button" data-action="legal" data-legal="membership" aria-label="멤버십 이용기준 보기">보기</button></div>`:''}
  <div class="consent-line"><label class="consent"><input name="transferAgree" type="checkbox" required ${draft.transferAgree?'checked':''}><span>[필수] ${normal?'상조 상담':existing?'멤버십 신청':'정기후원 신청'}을 위한 개인정보 제3자 제공 동의<small class="consent-recipient">${normal?'주식회사 에이앤젯드림':'재단법인 글로벌청년창업가재단'}</small></span></label><button type="button" data-action="legal" data-legal="transfer-${type}" aria-label="개인정보 제3자 제공 동의 내용 보기">보기</button></div></div><p class="inline-error" id="formError" role="alert"></p><button class="btn btn-dark block" type="submit">신청 내용 확인</button></form></div>`};},
 review(d){const x=d.data;if(d.type==='donor')x.payment='card';const normal=d.type==='normal';return {label:'신청 내용 확인',class:'medium',html:`<div class="dialog-body"><div class="my-head"><h2>${selectedTypeLabel(d.type)}</h2></div><div class="form-summary">${summaryHtml(d.type,x)}<div class="summary-row"><span>이름</span><span>${esc(x.name)}</span></div><div class="summary-row"><span>연락처</span><span>${esc(x.phone)}</span></div>${requiresIdentity(d.type)?`<div class="summary-row"><span>생년월일</span><span>${esc(x.birthDate)}</span></div><div class="summary-row"><span>주민등록번호 뒤 첫 자리</span><span>${esc(x.residentRegistrationFirstDigit)}••••••</span></div>`:''}${d.type==='donor'?`<div class="summary-row"><span>후원 방식</span><span>신용·체크카드</span></div><div class="summary-row"><span>매월 후원일</span><span>신청·결제일 기준 매월 같은 날</span></div>`:''}</div>${d.type==='donor'?'<p>후원금은 재단법인 글로벌청년창업가재단에 기부됩니다. 상조 가입과 별개로 진행됩니다.</p>':'<p>담당자 확인 후 에이앤젯드림 계약담당자가 전화로 상품 설명·녹취·전자청약을 진행합니다.</p>'}${consentReviewHtml(d.type)}${d.type==='donor'?'<button class="btn btn-dark block" data-action="save-request">정기후원 신청</button>':'<button class="btn btn-dark block" data-action="submit-application">신청 접수</button><p class="small-note">상담 신청만으로 상조 계약이 완료되지는 않습니다.</p>'}<button class="text-btn block" data-action="close">수정하기</button></div>`};},
 donationResult(d){const status=state.session&&state.donationAttempt&&state.donationAttempt.attemptId===d.attemptId?state.donationAttempt.status:'PENDING',paid=status==='PAID',failed=status==='FAILED',cancelled=status==='CANCELLED';const title=paid?'첫 후원금 결제를 확인했어요.':failed?'결제가 완료되지 않았어요.':cancelled?'결제가 취소되었어요.':'결제 결과 확인 중이에요.';const lookup=d.attemptId||d.lookupId;return {label:'정기후원 결제',class:'medium',html:'<div class="dialog-body"><div class="state-icon">'+icon(paid?'check':'heart')+'</div><h2 class="success-title">'+title+'</h2><p class="success-body">'+esc(d.message||(paid?'이후 후원금은 첫 결제일을 기준으로 매월 같은 날 결제됩니다.':failed||cancelled?'확인된 결제 내역을 기준으로 다시 신청할 수 있습니다.':'확인 전에는 새 결제를 만들지 않습니다.'))+'</p>'+(d.amount?'<div class="form-summary"><div class="summary-row"><span>월 정기후원금</span><strong>'+money(d.amount)+'원</strong></div><div class="summary-row"><span>후원 방식</span><span>신용·체크카드</span></div><div class="summary-row"><span>매월 후원일</span><span>신청·결제일 기준 매월 같은 날</span></div></div>':'')+(lookup?'<button class="btn btn-dark block" data-action="check-donation" data-attempt="'+esc(lookup)+'">결제 상태 확인</button>':'')+((failed||cancelled)&&d.canRetry?'<button class="text-btn block" data-action="retry-donation" data-attempt="'+esc(d.attemptId)+'">신청 내용 다시 확인</button>':'')+(paid?'<button class="text-btn block" data-action="donation-manage">내 후원 확인</button>':'')+'<button class="text-btn block" data-action="account">나의 모두아</button></div>'};},
 result(){return {label:'가입 문의',class:'medium',html:'<div class="dialog-body"><h2 class="dialog-title">가입 상담으로 이어가요.</h2><p>신청 접수와 계약은 상담으로 진행됩니다.</p><a class="btn btn-dark block" href="tel:16610068">가입 문의</a></div>'};},
 eligibility(){return {label:'후원자 멤버십 안내',class:'medium',html:'<div class="dialog-body"><div class="my-head"><h2>후원자 멤버십 안내.</h2></div><p>재단 후원자를 위한 멤버십 서비스는 현재 기획 중입니다. 상조는 여러 서비스 중 하나이며, 제공 서비스와 이용 조건은 확정 후 별도로 안내합니다.</p><p>기존 후원의 정상 여부는 재단 담당자가 GCA 결제 기록을 기준으로 확인합니다. 확인을 위해 새 후원 결제를 진행하지 않아도 됩니다.</p><button class="btn btn-dark block" data-action="donation-manage">내 후원 확인</button><button class="btn btn-outline block" data-action="requests">기존 신청 내역</button><a class="text-btn block" href="mailto:info@gef.kr">재단에 문의</a></div>'};},
 account(){return {label:'나의 모두아',class:'medium full-mobile',html:`<div class="dialog-body"><div class="my-head"><h2>오늘도, 함께해요.</h2></div><div class="account-grid"><div class="account-card accent"><h3>내 후원 포인트</h3><strong>확인 전</strong><p>납부 확인 후 지급 내역을 안내합니다.</p><button class="btn btn-dark" data-action="wallet">포인트 확인</button></div><div class="account-card"><h3>내 가입 신청</h3><strong>접수 내역</strong><p>내 신청과 처리 상태를 확인합니다.</p><button class="btn btn-outline" data-action="requests">신청 내역 보기</button></div><div class="account-card"><h3>정기후원</h3><strong>${state.pledge?.verified?money(state.pledge.amount)+'원':'확인 전'}</strong><p>${state.pledge?.verified?'첫 후원금 결제 확인':'후원 내역 확인 전'}</p><button class="btn btn-outline" data-action="donation-manage">후원 관리</button></div><div class="account-card"><h3>후원자 멤버십</h3><strong>서비스 안내</strong><p>기획 중인 멤버십과 기존 신청을 확인합니다.</p><button class="btn btn-outline" data-action="eligibility">멤버십 안내</button></div></div><div class="my-menu">${state.auth?.adminAccess?.allowed?'<a class="admin-entry" href="/admin/">관리자 화면 '+icon('chevron')+'</a>':''}<button data-action="apply" data-type="normal">일반 상조 가입 ${icon('chevron')}</button><button data-action="legal" data-legal="notice">상품 중요정보 ${icon('chevron')}</button><button data-action="logout">로그아웃 ${icon('chevron')}</button></div></div>`};},
 requests(){return {label:'신청 문의',class:'medium',html:'<div class="dialog-body"><h2 class="dialog-title">내 신청 내역 확인.</h2><p>신청 접수와 진행 상태는 가입 상담에서 확인해 주세요.</p><a class="btn btn-dark block" href="tel:16610068">가입 문의</a></div>'};},
 wallet(){return {label:'후원 포인트',class:'medium',html:'<div class="dialog-body"><div class="my-head"><h2>내 마음이 닿는 곳.</h2></div><div class="balance-card"><p>사용 가능한 후원 포인트</p><strong>확인 전</strong><p>잔액과 지급·사용 내역은 상담으로 확인해 주세요.</p></div><button class="btn btn-dark block" disabled>단체 후원하기</button><div class="wallet-list"><button class="policy-link" data-action="legal" data-legal="points">포인트 유효기간·이용기준</button></div><a class="btn btn-outline block" href="tel:16610068">포인트 문의</a></div>'};},
 donationManage(){const verified=state.session&&state.pledge?.verified===true;return {label:'정기후원 관리',class:'medium',html:'<div class="dialog-body"><div class="my-head"><h2>꾸준한 마음의 기록.</h2></div><div class="form-summary"><div class="summary-row"><span>월 후원금</span><strong>'+(verified?money(state.pledge.amount)+'원':'확인 전')+'</strong></div><div class="summary-row"><span>상태</span><span>'+(verified?'첫 후원금 결제 확인':'후원 내역 확인 전')+'</span></div><div class="summary-row"><span>매월 후원일</span><span>신청·결제일 기준 매월 같은 날</span></div></div>'+(state.lastAttemptId?'<button class="btn btn-outline block" data-action="check-donation" data-attempt="'+esc(state.lastAttemptId)+'">결제 상태 확인</button>':'')+'<p class="small-note">후원 내역 확인과 후원 종료는 재단에 요청해 주세요. 종료 요청은 결제일 3영업일 전까지 접수해 주세요.</p><a class="btn btn-outline block" href="mailto:info@gef.kr?subject=정기후원%20종료%20요청">재단에 종료 요청</a><p class="small-note">info@gef.kr</p></div>'};},
 endDonation(){return {label:'정기후원 관리',class:'narrow',html:'<div class="dialog-body"><h2 class="dialog-title">후원 중단 안내</h2><p>후원 종료는 재단에 요청해 주세요.</p><a class="btn btn-dark block" href="mailto:info@gef.kr?subject=정기후원%20종료%20요청">재단에 종료 요청</a><p class="small-note">info@gef.kr · 결제일 3영업일 전까지 요청</p><button class="text-btn block" data-action="close">돌아가기</button></div>'};},
 search(d){return {label:'서비스 검색',class:'medium',html:`<div class="dialog-body"><input class="search-input" id="serviceSearch" type="search" value="${esc(d.query||'')}" placeholder="검색 · 예: 상조, 포인트" aria-label="서비스 검색"><div class="search-results" id="searchResults"></div></div>`};},
 menu(){return {label:'모두아 상조',class:'narrow',html:`<div class="dialog-body"><nav class="mobile-menu-links">${[['ways','함께하는 방식'],['care','라이프 케어'],['giving','정기후원'],['points','후원 포인트'],['benefits','라이프 혜택'],['product','상품 전체 구성']].map(([id,title])=>`<a href="#${id}" data-action="nav-section" data-section="${id}">${title}</a>`).join('')}<a href="#serviceSearch" data-action="search">서비스 검색</a></nav></div>`};},
 share(d){return {label:'공유하기',class:'narrow',html:`<div class="dialog-body"><h2 class="dialog-title">좋은 이야기는 함께.</h2><p style="margin-bottom:22px">${esc(d.title)}</p><div class="share-url"><input readonly value="${esc(d.url)}" aria-label="공유 링크"><button class="btn btn-dark" data-action="copy-link" data-url="${esc(d.url)}">링크 복사</button></div></div>`};},
 legal(d){return {label:d.key==='notice'?'상품 중요정보':ModuaLegal.title(d.key),class:'medium full-mobile',html:`<div class="dialog-body legal-copy">${legalContent(d.key)}</div>${d.returnLabel?`<div class="dialog-bottom"><button class="btn btn-dark" data-action="close">${esc(d.returnLabel)}</button></div>`:''}`};}
};
Object.assign(views,OPERATIONS.views);
function summaryHtml(type,x={}){if(type==='normal'){const units=Number(x.units||1);return `<div class="summary-row"><span>가입 상품</span><strong>SONO 450 · ${units}구좌</strong></div><div class="summary-row"><span>월 납입금</span><strong>${money(18000*units)}원</strong></div><div class="summary-row"><span>납입 조건</span><span>250회 · 총 ${money(4500000*units)}원</span></div><div class="summary-row"><span>익월 후원 포인트</span><strong>${money(18000*units)}P</strong></div><p class="small-note">납부 확인 후 익월 지급 · 1년간</p>`;}return `<div class="summary-row"><span>월 정기후원금</span><strong>${money(x.amount||state.selectedAmount)}원</strong></div><div class="summary-row"><span>기부금 수령</span><span>재단법인 글로벌청년창업가재단</span></div>`;}
function legalContent(key){return key==='notice'?Catalog.html('terms')+ModuaLegal.supplement():ModuaLegal.html(key);}
function bindLayer(top){
 if(top.kind==='brochure')window.bindBrochureReader($('[data-brochure-reader]'));
 const form=$('#applicationForm');if(form){
  const draft=state.drafts[top.type]||{},update=state.consentUpdates[top.type];
  form.dataset.consentVersion=policyVersion(top.type);form.dataset.consentRevision=String(consentRevision(top.type));
  for(const [field]of consentDocuments(top.type))if(form.elements[field]){form.elements[field].checked=draft[field]==='on';form.elements[field].disabled=Boolean(update?.blocked);}
  const all=form.querySelector('#agreeAll'),agreements=consentDocuments(top.type).map(([key])=>form.elements[key]).filter(Boolean);
  const syncAll=()=>{const checked=agreements.filter(input=>input.checked).length;all.checked=checked===agreements.length;all.indeterminate=checked>0&&checked<agreements.length;all.disabled=Boolean(update?.blocked);};
  all.addEventListener('change',()=>{for(const input of agreements)if(!input.disabled)input.checked=all.checked;syncAll();rememberDraft();});
  for(const input of agreements)input.addEventListener('change',syncAll);syncAll();
  if(update){$('#formError').textContent=update.message;if(update.blocked){form.querySelector('[type="submit"]').disabled=true;$('#formError').insertAdjacentHTML('afterend','<button type="button" class="btn btn-outline block" data-action="reload-consent">새로고침하고 동의 내용 확인</button>');}}
  form.addEventListener('submit',e=>{e.preventDefault();if(state.consentUpdates[top.type]?.blocked)return;const x=applicationFormData(form);x.units=Number(x.units||1);x.amount=currentAmount(form);if(top.type==='donor'){x.payment='card';x.payDay='GEF_DEFAULT';}if(requiresIdentity(top.type)){const message=window.ModuaApplicantProfile.error(x);if(message){$('#formError').textContent=message;return;}x.birthDate=window.ModuaApplicantProfile.birthDate(x.birthDate);}if(top.type==='donor'&&x.amount<30000){$('#formError').textContent='월 30,000원 이상으로 입력해 주세요.';return;}if(!canSubmitConsent(top.type,x)){$('#formError').textContent='필수 동의 내용을 확인해 주세요.';return;}state.drafts[top.type]=x;openLayer({kind:'review',type:top.type,data:x});});
  form.addEventListener('input',()=>{const x=applicationFormData(form);x.amount=currentAmount(form);$('#formSummary').innerHTML=summaryHtml(top.type,x);});
 }
 const search=$('#serviceSearch');if(search){const render=()=>{top.query=search.value;renderSearch(top.query);replaceLayerHistory();};search.addEventListener('input',render);render();}
 $('#endConfirm')?.addEventListener('change',e=>{$('[data-action="confirm-end"]').disabled=!e.target.checked;});
}
function renderSearch(query){const items=[['normal','일반 상조 가입','월 18,000원 · SONO 450 · 총 450만원'],['membership','재단 정기후원','월 3만원부터 · 상조 가입 여부와 관계없이 참여'],['points','후원 포인트','납입 다음 달 동일 금액 · 1년간'],['health','헬스케어','6회 납부 · 24개월 · 본인과 직계가족'],['farewell','장례 서비스','장례지도사 · 의전 · 차량 · 상복'],['resort','소노 멤버십','리조트 · 오션월드 · 비발디파크'],['cruise','전환 서비스','크루즈 · 해외여행 · 골프 · 어학연수']];const q=query.trim().toLowerCase();const filtered=items.filter(row=>!q||row.join(' ').toLowerCase().includes(q));$('#searchResults').innerHTML=filtered.length?filtered.map(([key,title,desc])=>`<button class="search-result" data-action="detail" data-story="${key}"><span><strong>${title}</strong><p>${desc}</p></span>${icon('chevron')}</button>`).join(''):'<p class="empty-state">찾는 이야기가 없어요. 다른 단어로 검색해 주세요.</p>';}
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-action]');
 if(btn){const action=btn.dataset.action;const top=state.stack.at(-1);if(action==='detail'&&btn.tagName==='A'&&(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0))return;if(['home','nav-section','brochure','search','detail'].includes(action))e.preventDefault();
 switch(action){
  case 'home':goHome();break;case 'close':closeLayer();break;
  case 'brochure':openLayer({kind:'brochure'});break;
  case 'detail':openLayer({kind:'story',key:btn.dataset.story});break;
  case 'apply':apply(btn.dataset.type||'normal');break;
  case 'account':gate({kind:'account'});break;case 'wallet':gate({kind:'wallet'});break;
  case 'search':openLayer({kind:'search'});break;case 'menu':openLayer({kind:'menu'});break;
  case 'share':share(btn.dataset.story);break;case 'share-home':share();break;
  case 'legal':openLayer({kind:'legal',key:btn.dataset.legal,returnLabel:top?.kind==='apply'?'신청서로 돌아가기':top?.kind==='review'?'신청 내용으로 돌아가기':top?.kind==='legal'?'이전 안내로 돌아가기':null});break;
  case 'reload-consent':location.reload();break;
  case 'social':await startSocial(btn.dataset.provider,btn,top?.next||{kind:'account'});break;
  case 'save-request':{if(!state.session||top?.kind!=='review')return;if(top.type!=='donor'){toast('가입 문의에서 신청을 진행해 주세요.');break;}await submitDonation(top.data,btn);break;}
  case 'eligibility':openLayer({kind:'eligibility'});break;
  case 'existing-apply':openLayer({kind:'eligibility'});break;
  case 'requests':gate({kind:'requests'});break;
  case 'requests-more':await OPERATIONS.requests(btn.dataset.cursor);break;
  case 'request-detail':await OPERATIONS.detail(btn.dataset.id);break;
  case 'submit-application':{const top=state.stack.at(-1);if(top?.kind==='review'&&top.type==='normal')await OPERATIONS.submit(top.type,top.data,btn);break;}
  case 'donation-manage':openLayer({kind:'donationManage'});break;
  case 'end-donation':openLayer({kind:'endDonation'});break;
  case 'confirm-end':toast('후원 중단은 재단에 문의해 주세요.');break;
  case 'logout':{let failure=null;try{await LIFE.logout();}catch(error){failure=error;}clearPrivateState();state.session=false;state.memberPublicId=null;state.auth=null;state.stack=[];try{sessionStorage.removeItem(ATTEMPT_KEY);sessionStorage.removeItem(CONTINUE_KEY);}catch{}goHome();toast(failure?'화면의 개인정보를 지웠습니다. 로그아웃 상태는 다시 확인해 주세요.':'로그아웃했어요.');break;}
  case 'check-donation':if(!btn.disabled){btn.disabled=true;await restoreDonation(btn.dataset.attempt);if(btn.isConnected)btn.disabled=false;}break;
  case 'retry-donation':{const result=await restoreDonation(btn.dataset.attempt,false);if(result&&['FAILED','CANCELLED'].includes(result.status)&&result.canRetry){state.checkoutBody=null;state.checkoutKey=null;state.unresolvedNonce=null;openLayer({kind:'apply',type:'donor'});}else await restoreDonation(btn.dataset.attempt);break;}
  case 'copy-link':try{await navigator.clipboard.writeText(btn.dataset.url);toast('링크를 복사했어요.');}catch{$('.share-url input')?.select();toast('링크를 선택했어요. 복사해 주세요.');}break;
  case 'nav-section':{const id=btn.dataset.section;state.navVersion++;state.stack=[];history.replaceState({modua:true,layers:[]},'',('/')+'#'+id);renderLayer();$('#'+id)?.scrollIntoView({behavior:'smooth'});break;}
  case 'pause':state.paused=!state.paused;btn.innerHTML=icon(state.paused?'play':'pause');btn.setAttribute('aria-label',state.paused?'자동 넘김 재생':'자동 넘김 일시정지');break;
 }
 return;}
 const tab=e.target.closest('[data-tab]');if(tab){selectTab(tab.dataset.tab);return;}
 const dot=e.target.closest('[data-slide-to]');if(dot){setSlide(Number(dot.dataset.slideTo),true);return;}
 const amount=e.target.closest('[data-amount]');if(amount){$$('[data-amount]').forEach(b=>b.classList.toggle('selected',b===amount));const c=$('[name="customAmount"]');c.hidden=amount.dataset.amount!=='custom';c.required=!c.hidden;if(c.hidden){state.selectedAmount=Number(amount.dataset.amount);c.value='';}else c.focus();$('#formSummary').innerHTML=summaryHtml('donor',{amount:currentAmount($('#applicationForm'))});return;}
 const payment=e.target.closest('[data-payment]');if(payment){if(payment.disabled||payment.dataset.payment!=='card')return;$$('[data-payment]').forEach(b=>b.classList.toggle('selected',b.dataset.payment==='card'));$('[name="payment"]').value='card';return;}
 if(e.target.matches('[data-overlay-backdrop]'))closeLayer();
});
document.addEventListener('keydown',e=>{if(!state.stack.length)return;if(e.key==='Escape'){e.preventDefault();closeLayer();}if(e.key==='Tab'){const focusables=$$('button:not([disabled]),a[href],input:not([hidden]),select,textarea,[tabindex="0"]',$('.dialog')).filter(el=>el.offsetParent!==null);const first=focusables[0],last=focusables.at(-1);if(e.shiftKey&&(document.activeElement===first||document.activeElement===$('.dialog'))){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}});
function selectTab(tab){$$('[data-tab]').forEach(b=>{const chosen=b.dataset.tab===tab;b.setAttribute('aria-selected',String(chosen));b.tabIndex=chosen?0:-1;});$('#productPanel').innerHTML=Catalog.html(tab);$('#productPanel').setAttribute('aria-label',$(`[data-tab="${tab}"]`).textContent);}
$('.product-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tabs=$$('[data-tab]');let i=tabs.indexOf(document.activeElement);if(e.key==='Home')i=0;else if(e.key==='End')i=tabs.length-1;else i=(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;selectTab(tabs[i].dataset.tab);tabs[i].focus();});
function setSlide(index,manual=false){const slides=$$('.hero-slide');if(!slides.length)return;state.slide=((index%slides.length)+slides.length)%slides.length;slides.forEach((el,i)=>{el.classList.toggle('active',i===state.slide);el.setAttribute('aria-hidden',String(i!==state.slide));el.inert=i!==state.slide;});$$('[data-slide-to]').forEach((b,i)=>{b.classList.toggle('active',i===state.slide);b.setAttribute('aria-current',String(i===state.slide));});const nextImage=slides[(state.slide+1)%slides.length]?.querySelector('img');if(nextImage)nextImage.loading='eager';if(manual)state.manualUntil=Date.now()+12000;}
let startX=0,startY=0,down=false;
const hero=$('#heroTrack');hero.addEventListener('pointerdown',e=>{if(e.target.closest('button,a'))return;startX=e.clientX;startY=e.clientY;down=true;});hero.addEventListener('pointerup',e=>{if(!down)return;down=false;const dx=e.clientX-startX,dy=e.clientY-startY;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.25)setSlide(state.slide+(dx<0?1:-1),true);});hero.addEventListener('pointercancel',()=>down=false);hero.addEventListener('dragstart',e=>e.preventDefault());
new IntersectionObserver(entries=>state.heroVisible=entries[0].isIntersecting,{threshold:.2}).observe($('.hero'));
// Pointer clicks must not leave autoplay paused after a dialog returns focus.
// Keep the current story still while a keyboard user is interacting with it.
setInterval(()=>{if(!state.paused&&!document.hidden&&!window.ModuaLifeSharing?.isOpen&&state.heroVisible&&!state.stack.length&&Date.now()>state.manualUntil&&!hero.querySelector(':focus-visible'))setSlide(state.slide+1);},8000);
const legacyMembershipEntry=new URLSearchParams(location.search).get('entry')==='existing';
const initial=window.INITIAL_STORY||location.pathname.match(/^\/stories\/([^/]+)/)?.[1] || document.querySelector('meta[name="modua:share-resource"]')?.content;
history.replaceState({modua:true,layers:[]},'',initial?'/':location.href);
paintIcons();selectTab('funeral');setSlide(0);
$('#faqList').innerHTML=PRESENTATION.faq();
if(initial&&initial!=='home'&&shareTitle[initial])openLayer({kind:'story',key:initial});
initializeLife().then(()=>{if(legacyMembershipEntry&&!state.stack.length)openLayer({kind:'eligibility'});});
})();
