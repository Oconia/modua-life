(() => {
 'use strict';
 const referenceKey='modua.life.application';
 const labels={received:'접수',reviewing:'확인 중',needs_information:'추가 정보 확인',awaiting_partner:'제휴사 확인 중',contacted:'상담 중',closed:'처리 종결',withdrawn:'철회',cancelled:'취소',RECEIVED:'접수',IN_REVIEW:'확인 중',CONTACTED:'상담 중',CLOSED:'처리 종결',WITHDRAWN:'철회',CANCELLED:'취소'};
 window.createModuaConsumerOperations=({state,esc,icon,refreshAuth,samePrivateContext,openLayer,toast,consentDocuments,policyVersion,selectedTypeLabel,canSubmitConsent,requireConsentReview})=>{
  let busy=false,pending=null;
  const api=()=>window.ModuaLifeOperationsAPI;
  const current=()=>({member:state.memberPublicId,epoch:state.privateEpoch});
  const isCurrent=context=>samePrivateContext(context.member,context.epoch);
  const date=value=>{const parsed=typeof value==='number'?value:Date.parse(value);return Number.isFinite(parsed)?new Date(parsed).toLocaleDateString('ko-KR'):'접수일 확인';};
  function remember(nonce,version,revision){try{sessionStorage.setItem(referenceKey,JSON.stringify({memberPublicId:state.memberPublicId,nonce,consentVersion:version,consentRevision:revision}));}catch{}}
  function reference(){try{const item=JSON.parse(sessionStorage.getItem(referenceKey)||'null');return item?.memberPublicId===state.memberPublicId&&/^[a-f0-9-]{36}$/i.test(item.nonce||'')?{nonce:item.nonce,version:['2026-12-01.2','2026-12-03.1','2026-12-07.1'].includes(item.consentVersion)?item.consentVersion:'2026-12-01.2',revision:Number.isSafeInteger(item.consentRevision)?item.consentRevision:0}:null;}catch{return null;}}
  function forget(){try{sessionStorage.removeItem(referenceKey);}catch{}}
  function clear(preserveMember=null){pending=null;try{const saved=JSON.parse(sessionStorage.getItem(referenceKey)||'null');if(!preserveMember||saved?.memberPublicId!==preserveMember)forget();}catch{forget();}}
  const summary=item=>`<div class="summary-row"><span>신청 종류</span><strong>${esc(selectedTypeLabel(item.type))}</strong></div><div class="summary-row"><span>처리 상태</span><strong>${esc(labels[item.status]||'확인 중')}</strong></div><div class="summary-row"><span>접수일</span><span>${esc(date(item.createdAt))}</span></div>`;
  const views={
   requests(d){return {label:'내 신청 내역',class:'medium full-mobile',html:`<div class="dialog-body"><h2 class="dialog-title">내 신청 내역.</h2>${d.error?'<p role="alert">'+esc(d.error)+'</p>':!d.items?'<p role="status">신청 내역을 확인하고 있습니다.</p>':d.items.length?'<div class="wallet-list">'+d.items.map(item=>'<button class="request-card" data-action="request-detail" data-id="'+esc(item.id)+'"><strong>'+esc(selectedTypeLabel(item.type))+'</strong><span>'+esc(labels[item.status]||'확인 중')+' · '+esc(date(item.createdAt))+'</span>'+icon('chevron')+'</button>').join('')+'</div>':'<p>아직 접수한 신청이 없습니다.</p>'}${d.nextCursor?'<button class="btn btn-outline block" data-action="requests-more" data-cursor="'+esc(d.nextCursor)+'">이전 신청 더 보기</button>':''}<button class="btn btn-outline block" data-action="requests">새로 확인</button><a class="text-btn block" href="tel:16610068">가입 문의</a></div>`};},
   requestDetail(d){const item=d.item;return {label:'신청 상세',class:'medium',html:`<div class="dialog-body"><h2 class="dialog-title">신청 진행 상태.</h2>${item?'<div class="form-summary">'+summary(item)+(item.contact?.name?'<div class="summary-row"><span>신청자</span><span>'+esc(item.contact.name)+'</span></div>':'')+(item.contact?.phone?'<div class="summary-row"><span>휴대전화</span><span>'+esc(item.contact.phone)+'</span></div>':'')+'</div><p>접수 상태는 가입 계약이나 멤버십 개시 확정과 다릅니다.</p>':d.error?'<p role="alert">'+esc(d.error)+'</p>':'<p role="status">신청을 확인하고 있습니다.</p>'}<a class="btn btn-outline block" href="tel:16610068">가입 문의</a></div>`};},
   applicationResult(d){return {label:'신청 접수',class:'medium',html:`<div class="dialog-body"><div class="state-icon">${icon('check')}</div><h2 class="success-title">신청을 접수했어요.</h2><div class="form-summary">${summary(d.item)}</div><p>담당자가 내용을 확인한 뒤 안내합니다. 가입 계약과 멤버십 개시는 별도로 확정됩니다.</p><button class="btn btn-dark block" data-action="request-detail" data-id="${esc(d.item.id)}">접수 내역 보기</button><button class="btn btn-outline block" data-action="home">모두아 홈</button></div>`};},
   wallet(d){const balance=d.wallet?.enabled===true&&Number.isSafeInteger(d.wallet.balance)?d.wallet.balance:null;return {label:'후원 포인트',class:'medium',html:`<div class="dialog-body"><h2 class="dialog-title">내 마음이 닿는 곳.</h2><div class="balance-card"><p>사용 가능한 후원 포인트</p><strong>${balance===null?'확인 전':balance.toLocaleString('ko-KR')+'P'}</strong></div>${d.error?'<p role="alert">'+esc(d.error)+'</p>':d.loading?'<p role="status">포인트 내역을 확인하고 있습니다.</p>':balance===null?'<p>납부 확인 후 지급 내역을 안내합니다.</p>':''}<button class="btn btn-dark block" disabled>단체 후원하기</button><button class="text-btn block" data-action="wallet">내역 새로 확인</button><button class="policy-link" data-action="legal" data-legal="points">포인트 유효기간·이용기준</button><a class="btn btn-outline block" href="tel:16610068">포인트 문의</a></div>`};},
  };
  async function authorized(context){const auth=await refreshAuth(true);if(!auth.authorized||!isCurrent(context))return false;if(!auth.operationsReady)throw Error('지금은 신청 내역을 연결하지 못했습니다. 잠시 후 다시 확인해 주세요.');return true;}
  async function requests(cursor){const context=current();try{if(!await authorized(context))return;const previous=cursor&&state.stack.at(-1)?.kind==='requests'?state.stack.at(-1).items||[]:[];openLayer({kind:'requests',items:cursor?previous:null},Boolean(cursor));const entry=state.stack.at(-1);const result=await api().applications(cursor?{cursor}:{});if(!isCurrent(context)||state.stack.at(-1)!==entry)return;openLayer({kind:'requests',items:[...previous,...result.items],nextCursor:result.nextCursor},true);}catch(error){if(isCurrent(context))openLayer({kind:'requests',error:error.message||'신청 내역을 확인하지 못했습니다.'},state.stack.at(-1)?.kind==='requests');}}
  async function detail(id){const context=current();try{if(!await authorized(context))return;openLayer({kind:'requestDetail'});const entry=state.stack.at(-1);const result=await api().application(id);if(isCurrent(context)&&state.stack.at(-1)===entry)openLayer({kind:'requestDetail',item:result.item},true);}catch(error){if(isCurrent(context))openLayer({kind:'requestDetail',error:error.message||'신청을 확인하지 못했습니다.'},state.stack.at(-1)?.kind==='requestDetail');}}
  async function wallet(){const context=current();try{if(!await authorized(context))return;openLayer({kind:'wallet',loading:true});const entry=state.stack.at(-1);const result=await api().wallet();if(isCurrent(context)&&state.stack.at(-1)===entry)openLayer({kind:'wallet',wallet:result},true);}catch(error){if(isCurrent(context))openLayer({kind:'wallet',error:error.message||'포인트를 확인하지 못했습니다.'},state.stack.at(-1)?.kind==='wallet');}}
  async function submit(type,data,button){
   if(busy)return;busy=true;button.disabled=true;const context=current();let submitted=false,replaying=false;
   try{
    if(!await authorized(context))return;
    const version=typeof policyVersion==='function'?policyVersion(type):policyVersion;
    const identity=type==='normal'&&version==='2026-12-07.1';
    const key=JSON.stringify([type,data.name,data.phone,data.birthDate,data.residentRegistrationFirstDigit,Number(data.units||1),version,data.consentRevision]);
    const prior=reference(),priorNonce=prior?.nonce||(pending?.body.expectedMemberPublicId===context.member?pending.body.nonce:null);
    if(priorNonce){if(!api().applicationByNonce)throw Error('이전 신청의 접수 결과를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.');try{const found=await api().applicationByNonce(priorNonce);if(!isCurrent(context))return;forget();pending=null;state.drafts[type]={};openLayer({kind:'applicationResult',item:found.item},true);toast('이전에 접수된 신청을 확인했습니다.');return;}catch(error){if(error.status!==404)throw error;}}
    if(!isCurrent(context))return;
    if(!canSubmitConsent(type,data)){requireConsentReview(type,data);return;}
    // A lookup404 can race the original POST. Only its unchanged in-memory body is safe to retry.
    if(priorNonce&&(!pending||pending.body.expectedMemberPublicId!==context.member||pending.key!==key||pending.body.nonce!==priorNonce)){toast('이전 신청의 접수 결과를 확인하고 있습니다. 잠시 후 같은 신청에서 다시 확인해 주세요.');return;}
    if(!pending||pending.body.expectedMemberPublicId!==context.member)pending={key,body:{nonce:crypto.randomUUID(),expectedMemberPublicId:context.member,type,name:data.name,phone:data.phone,...(identity?{birthDate:data.birthDate,residentRegistrationFirstDigit:data.residentRegistrationFirstDigit}:{}),...(type==='normal'?{units:Number(data.units||1)}:{}),consent:{version,documents:consentDocuments(type).map(([,document])=>document),acceptedAt:new Date().toISOString()}}};
    remember(pending.body.nonce,version,data.consentRevision);
    submitted=true;replaying=Boolean(priorNonce);const result=await api().createApplication(pending.body);
    if(!isCurrent(context))return;
    forget();pending=null;state.drafts[type]={};openLayer({kind:'applicationResult',item:result.item},true);
   }catch(error){if(isCurrent(context)){if(submitted&&!replaying&&api().isUnsubmittedApplicationError?.(error)){pending=null;forget();toast(error.message||(error.code==='INVALID_APPLICATION'?'신청자 이름과 연락처, 구좌를 확인해 주세요.':'신청 내용을 확인한 뒤 다시 시도해 주세요.'));}else if(submitted&&error.status===409&&error.code==='CONSENT_POLICY_UPDATED'){if(replaying)toast('이전 신청의 접수 결과를 확인하고 있습니다. 잠시 후 같은 신청에서 다시 확인해 주세요.');else{pending=null;forget();requireConsentReview(type,data,error);}}else toast(error.message||'접수 결과를 확인하지 못했습니다. 같은 신청에서 다시 확인해 주세요.');}}
   finally{busy=false;if(button.isConnected)button.disabled=false;}
  }
  return Object.freeze({views,requests,detail,wallet,submit,clear});
 };
})();
