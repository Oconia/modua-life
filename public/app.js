(() => {
'use strict';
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
// Pre-launch interaction: SNS controls establish a local signed-in state.
function savedSignIn(){try{return sessionStorage.getItem('modua.signedIn')==='1';}catch{return false;}}
function setSignIn(value){state.session=value;try{if(value)sessionStorage.setItem('modua.signedIn','1');else sessionStorage.removeItem('modua.signedIn');}catch{}}
const state = {
 session:savedSignIn(), stack:[], drafts:{}, requests:[], pledge:null,
 points:18000, usedPoints:0, walletLog:[], selectedOrg:'', selectedAmount:30000,
 slide:0, paused:matchMedia('(prefers-reduced-motion: reduce)').matches, manualUntil:0,
 heroVisible:true, scrollBefore:0, focusBefore:null
};
let toastTimer;
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3200);}
const origin = window.SITE_ORIGIN || 'https://life.modua.co.kr';
const shareTitle = {
 normal:'모두아 상조 | 나의 준비가 누군가의 힘으로',membership:'모두의기부 정기후원 | 재단이 함께 돌보는 상조 멤버십',
 points:'모두아 후원 포인트 | 18,000원 납부하면 다음 달 18,000P',health:'나와 가족을 위한 건강 케어 | 모두아 상조',
 farewell:'소중한 순간, 곁을 지키는 준비 | 모두아 상조',resort:'일상에 쉼을 더하는 소노 멤버십',cruise:'가고 싶던 곳, 새로운 선택 | 모두아 상조',benefits:'내 일상에 맞는 혜택 | 모두아 상조'
};
Object.assign(shareTitle,Object.fromEntries((window.HeroStories||[]).map(s=>[s.key,s.shareTitle])));
function shareURL(key){return key?`${origin}/stories/${key}/`:`${origin}/`;}
async function share(key){
 const title=shareTitle[key]||shareTitle.normal;const url=shareURL(key);
 const text=(window.HeroStories||[]).find(s=>s.key===key)?.shareDescription || (key==='benefits'?'여행, 레저, 배움. 삶의 변화에 맞는 서비스로 전환할 수 있습니다.':key==='points'?'일반 상조 가입자 · 납부 다음 달 동일 금액 후원 포인트 · 1년간 제공':key==='membership'?'월 3만원 이상 정기후원자 상조 멤버십 · 후원 종료 시 혜택 종료':'나의 오늘과 모두의 내일을 함께하는 모두아 상조');
 if(navigator.share){try{await navigator.share({title,text,url});return;}catch(e){if(e.name==='AbortError')return;}}
 openLayer({kind:'share',key:key||'normal',url,title});
}
function rememberDraft(){const form=$('#applicationForm');if(form){const type=form.dataset.type;state.drafts[type]={...Object.fromEntries(new FormData(form)),...(type==='donor'?{payment:'card'}:{}),amount:currentAmount(form),units:Number(form.elements.units?.value||1)};}}
function rememberLayerView(){
 const top=state.stack.at(-1),dialog=$('.dialog');
 if(!top||!dialog)return;
 top.viewState={scrollTop:dialog.scrollTop,openDetails:$$('details',dialog).map((el,i)=>el.open?i:-1).filter(i=>i>=0)};
 history.replaceState({modua:true,layers:state.stack},'',location.href);
}
function openLayer(desc,replace=false){
 rememberDraft();rememberLayerView();
 if(!state.stack.length){state.scrollBefore=window.scrollY;state.focusBefore=document.activeElement;}
 state.stack=replace?[...state.stack.slice(0,-1),desc]:[...state.stack,desc];
 const next={modua:true,layers:state.stack};
 if(replace)history.replaceState(next,'',location.href);else history.pushState(next,'',location.href);
 renderLayer();
}
function closeLayer(){if(!state.stack.length)return;rememberDraft();history.back();}
function renderLayer(){
 const top=state.stack.at(-1);const root=$('#overlayRoot');
 if(!top){root.innerHTML='';document.body.classList.remove('modal-open');$$('.header,main,.footer,.mobile-bar,.topline').forEach(el=>el.inert=false);window.scrollTo(0,state.scrollBefore);state.focusBefore?.focus?.({preventScroll:true});return;}
 document.body.classList.add('modal-open');$$('.header,main,.footer,.mobile-bar,.topline').forEach(el=>el.inert=true);
 const view=views[top.kind](top);
 root.innerHTML=`<div class="overlay-backdrop" data-overlay-backdrop><section class="dialog ${view.class||''}" role="dialog" aria-modal="true" aria-label="${esc(view.label)}" tabindex="-1"><div class="dialog-top"><button class="icon-btn" data-action="close" aria-label="뒤로가기">${icon('back')}</button><strong>${esc(view.label)}</strong><div class="dialog-top-actions">${top.kind==='story'?`<button class="icon-btn" data-action="share" data-story="${top.key}" aria-label="콘텐츠 공유">${icon('share')}</button>`:''}<button class="icon-btn" data-action="home" aria-label="모두아 홈">${icon('home')}</button><button class="icon-btn" data-action="close" aria-label="닫기">${icon('close')}</button></div></div>${view.html}</section></div>`;
 paintIcons(root);bindLayer(top);
 const dialog=$('.dialog');
 if(top.viewState)$$('details',dialog).forEach((el,i)=>el.open=top.viewState.openDetails.includes(i));
 requestAnimationFrame(()=>{dialog.focus({preventScroll:true});if(top.viewState)dialog.scrollTop=top.viewState.scrollTop;});
}
window.addEventListener('popstate',e=>{rememberDraft();state.stack=e.state?.modua?e.state.layers||[]:[];renderLayer();});
function goHome(){rememberDraft();state.stack=[];state.scrollBefore=0;history.replaceState({modua:true,layers:[]},'','/');renderLayer();window.scrollTo({top:0,behavior:'smooth'});}
function gate(next){if(state.session){openLayer(next);return;}openLayer({kind:'login',next});}
function apply(type){gate({kind:type==='existing'?'eligibility':'apply',type});}
function currentAmount(form){const c=form?.querySelector('[name="customAmount"]');return c&&!c.hidden&&c.value?Number(c.value):state.selectedAmount;}
function selectedTypeLabel(type){return type==='normal'?'일반 상조 가입':type==='existing'?'후원자 상조 멤버십':'모두의기부 정기후원';}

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
 story(d){const s=Catalog.story(d.key);let body=s.body;
  if(d.key==='normal'){body+=`<div class="story-full-catalog">${[['funeral','장례 서비스 전체'],['health','헬스케어 전체'],['life','전환·생활 혜택'],['cards','제휴카드'],['terms','납입·환급 조건']].map(([tab,title])=>`<details class="faq-item"><summary>${title}</summary><div class="faq-answer">${Catalog.html(tab)}</div></details>`).join('')}</div>`;}
  return {label:d.key==='normal'?'SONO 450':s.kicker,class:'full-mobile',html:`${s.asset?`<div class="dialog-hero"><img src="${s.asset}" alt="${esc(s.title)}"></div>`:''}<div class="dialog-body"><p class="dialog-kicker">${s.kicker}</p><h2 class="dialog-title">${s.title}</h2><div class="story-body">${body}</div></div><div class="dialog-bottom"><button class="btn btn-dark" data-action="${s.actionType==='points'?'wallet':'apply'}" data-type="${s.actionType}">${s.actionLabel}</button></div>`};},
 login(d){return {label:'SNS 회원가입·로그인',class:'narrow',html:`<div class="dialog-body"><div class="wordmark">modua<span class="brand-dot">.</span></div><h2 class="login-title">좋은 일상,<br>함께 시작해요.</h2><p class="login-sub">모두아 계정으로 이어집니다.</p><button class="social-btn kakao" data-action="social" data-provider="kakao"><span class="social-glyph">●</span>카카오로 계속하기</button><button class="social-btn naver" data-action="social" data-provider="naver"><span class="social-glyph">N</span>네이버로 계속하기</button><button class="social-btn google" data-action="social" data-provider="google"><svg class="google-mark" aria-hidden="true" viewBox="0 0 18 18"><path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.482h4.844a4.14 4.14 0 0 1-1.797 2.716v2.258h2.909c1.702-1.567 2.684-3.875 2.684-6.615Z"/><path fill="#34A853" d="M9 18c2.43 0 4.468-.806 5.956-2.18l-2.909-2.258c-.806.54-1.835.86-3.047.86-2.344 0-4.328-1.585-5.036-3.715H.957v2.332A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.592.102-1.168.282-1.707V4.961H.957A9 9 0 0 0 0 9c0 1.452.347 2.827.957 4.039l3.007-2.332Z"/><path fill="#EA4335" d="M9 3.578c1.321 0 2.507.454 3.439 1.346l2.58-2.58C13.464.891 11.425 0 9 0A9 9 0 0 0 .957 4.961l3.007 2.332C4.672 5.163 6.656 3.578 9 3.578Z"/></svg>구글로 계속하기</button></div>`};},
 apply(d){const type=d.type;const normal=type==='normal';const existing=type==='existing';const draft=state.drafts[type]||{};if(type==='donor')draft.payment='card';
  if(draft.amount)state.selectedAmount=draft.amount;
  const label=selectedTypeLabel(type);
  return {label,class:'medium full-mobile',html:`<div class="dialog-body"><div class="my-head"><h2>${normal?'나를 위한 준비.':existing?'마음에 더하는 돌봄.':'함께하는 마음.'}</h2></div><form id="applicationForm" data-type="${type}">
  ${!normal&&!existing?`<h3 class="form-heading">매월 후원할 금액</h3><div class="choice-row" id="amountChoices">${[30000,50000,100000].map(n=>`<button type="button" class="choice-btn ${state.selectedAmount===n?'selected':''}" data-amount="${n}">${money(n)}원</button>`).join('')}<button type="button" class="choice-btn ${![30000,50000,100000].includes(state.selectedAmount)?'selected':''}" data-amount="custom">직접 입력</button></div><div class="field" style="margin-top:14px"><input name="customAmount" aria-label="직접 입력 후원금액" type="number" inputmode="numeric" min="30000" step="1000" placeholder="예: 50,000원 (3만원 이상)" ${![30000,50000,100000].includes(state.selectedAmount)?`value="${state.selectedAmount}" required`:'hidden'}></div><p class="small-note">월 3만원 이상 정기후원자에게 재단의 상조 멤버십을 제공합니다.</p>`:''}
  ${existing?`<div class="notice-box"><strong>월 ${money(state.pledge?.amount||30000)}원 정기후원 · 자격 확인</strong><p>상조 비용은 재단이 부담합니다.<br>후원 종료 시 상조 혜택도 종료됩니다.</p></div>`:''}
  <h3 class="form-heading">${normal||existing?'신청자 정보':'후원자 정보'}</h3><div class="form-grid"><div class="field"><input id="personName" name="name" aria-label="이름" placeholder="이름 · 예: 홍길동" autocomplete="name" required maxlength="30" value="${esc(draft.name||'')}"></div><div class="field"><input id="personPhone" name="phone" aria-label="휴대전화" autocomplete="tel" inputmode="tel" required pattern="01[016789]-?[0-9]{3,4}-?[0-9]{4}" placeholder="휴대전화 · 예: 010-1234-5678" value="${esc(draft.phone||'')}"></div>${normal?`<div class="field full"><label for="units">가입 희망 구좌</label><select name="units" id="units">${[1,2,3].map(n=>`<option value="${n}"${Number(draft.units||1)===n?' selected':''}>${n}구좌</option>`).join('')}</select></div>`:''}</div>
  ${!normal&&!existing?`<h3 class="form-heading">후원 방식</h3><div class="choice-row"><button type="button" class="choice-btn selected" data-payment="card">신용·체크카드</button><button type="button" class="choice-btn" data-payment="bank" disabled>계좌 자동이체 · 준비 중</button></div><input type="hidden" name="payment" value="card"><div class="field" style="margin-top:18px"><label for="payDay">매월 후원일</label><select name="payDay" id="payDay"><option value="5"${String(draft.payDay||5)==='5'?' selected':''}>매월 5일</option><option value="15"${String(draft.payDay||5)==='15'?' selected':''}>매월 15일</option><option value="25"${String(draft.payDay||5)==='25'?' selected':''}>매월 25일</option></select></div>`:''}
  <div class="form-summary" id="formSummary">${summaryHtml(type,draft)}</div>
  <div class="consents"><div class="consent-line"><label class="consent"><input name="ageAgree" type="checkbox" required ${draft.ageAgree?'checked':''}><span>${normal?'만 19세 이상이며, 본인 명의 휴대전화 또는 카드를 보유하고 있습니다.':'만 19세 이상이며, 본인이 신청합니다.'}</span></label><button type="button" data-action="legal" data-legal="eligibility-${type}" aria-label="신청 자격 확인 내용 보기">보기</button></div>
  <div class="consent-line"><label class="consent"><input name="privacyAgree" type="checkbox" required ${draft.privacyAgree?'checked':''}><span>[필수] 개인정보 수집·이용 동의</span></label><button type="button" data-action="legal" data-legal="collection-${type}" aria-label="개인정보 수집·이용 동의 내용 보기">보기</button></div>
  ${type==='donor'?`<div class="consent-line"><label class="consent"><input name="donationAgree" type="checkbox" required ${draft.donationAgree?'checked':''}><span>[필수] 정기후원 신청 및 환불 기준에 동의합니다.</span></label><button type="button" data-action="legal" data-legal="donation" aria-label="정기후원 및 환불 기준 보기">보기</button></div>`:''}
  ${existing?`<div class="consent-line"><label class="consent"><input name="endAgree" type="checkbox" required><span>[필수] 멤버십 개시 조건과 후원 종료 시 혜택 종료를 확인했습니다.</span></label><button type="button" data-action="legal" data-legal="membership" aria-label="멤버십 이용기준 보기">보기</button></div>`:''}
  <div class="consent-line"><label class="consent"><input name="transferAgree" type="checkbox" required ${draft.transferAgree?'checked':''}><span>[필수] ${normal?'상조 상담':existing?'멤버십 신청':'정기후원 신청'}을 위한 개인정보 제3자 제공 동의<small class="consent-recipient">${normal?'주식회사 에이앤젯드림':'재단법인 글로벌청년창업가재단'}</small></span></label><button type="button" data-action="legal" data-legal="transfer-${type}" aria-label="개인정보 제3자 제공 동의 내용 보기">보기</button></div></div><p class="inline-error" id="formError" role="alert"></p><button class="btn btn-dark block" type="submit">신청 내용 확인</button></form></div>`};},
 review(d){const x=d.data;if(d.type==='donor')x.payment='card';const normal=d.type==='normal';return {label:'신청 내용 확인',class:'medium',html:`<div class="dialog-body"><div class="my-head"><h2>${selectedTypeLabel(d.type)}</h2></div><div class="form-summary">${summaryHtml(d.type,x)}<div class="summary-row"><span>이름</span><span>${esc(x.name)}</span></div><div class="summary-row"><span>연락처</span><span>${esc(x.phone)}</span></div>${d.type==='donor'?`<div class="summary-row"><span>후원 방식</span><span>신용·체크카드</span></div><div class="summary-row"><span>매월 후원일</span><span>${esc(x.payDay)}일</span></div>`:''}</div>${!normal?'<p>후원 종료 시 상조 멤버십 혜택도 종료됩니다.</p>':'<p>본사 콜센터의 가입 안내를 거쳐 계약이 진행됩니다.</p>'}${consentReviewHtml(d.type)}<button class="btn btn-dark block" data-action="save-request">${d.type==='donor'?'정기후원 신청':'가입 신청'}</button><button class="text-btn block" data-action="close">수정하기</button></div>`};},
 result(d){return {label:'신청 내역',class:'medium',html:`<div class="dialog-body"><div class="state-icon">${icon('check')}</div><h2 class="success-title">신청서를 저장했어요.</h2><p class="success-body">${d.type==='donor'?'후원 신청 내용을 확인할 수 있습니다.':'선택한 가입 내용을 확인할 수 있습니다.'}</p><div class="form-summary"><div class="summary-row"><span>신청 유형</span><strong>${selectedTypeLabel(d.type)}</strong></div><div class="summary-row"><span>진행 상태</span><span>${d.type==='donor'?'후원 신청서 저장 · 결제 전':d.type==='existing'?'멤버십 신청서 저장 · 확인 전':'신청서 저장 · 본사 전달 전'}</span></div></div><div class="status-line active"><span class="status-number">1</span><div><p>${d.type==='donor'?'후원 신청서 작성':'신청서 작성'}</p><small>작성 내용 저장</small></div></div><div class="status-line"><span class="status-number">2</span><div><p>${d.type==='donor'?'정기후원 결제':d.type==='existing'?'후원 자격 확인':'본사 전달'}</p><small>${d.type==='donor'?'결제 전':d.type==='existing'?'확인 전':'전달 전'}</small></div></div><div class="status-line"><span class="status-number">3</span><div><p>${d.type==='donor'?'후원 시작':d.type==='existing'?'법인 단체가입 안내':'계약 진행'}</p><small>${d.type==='donor'?'결제 완료 후 반영':d.type==='existing'?'재단의 법인 단체계약으로 제공':'본사 안내 후 진행'}</small></div></div><div style="margin-top:25px"><button class="btn btn-dark block" data-action="account">내 신청 보기</button>${d.type==='donor'?'<button class="text-btn block" data-action="eligibility">상조 멤버십 알아보기</button>':''}</div></div>`};},
 eligibility(){return {label:'후원자 멤버십',class:'medium',html:`<div class="dialog-body"><div class="my-head"><h2>나누는 마음에,<br>재단의 돌봄을.</h2></div><div class="notice-box"><strong>월 3만원 이상 정기후원자</strong><p>이미 후원하고 계시다면 기존 내역으로 자격을 확인합니다.</p></div><div class="form-summary"><div class="summary-row"><span>월 정기후원</span><strong>${money(state.pledge?.amount||30000)}원</strong></div><div class="summary-row"><span>후원 상태</span><span>${state.pledge?.ended?'종료':state.pledge?.pending?'결제 전':'정상 후원'}</span></div><div class="summary-row"><span>기부금 수령</span><span>글로벌청년창업가재단</span></div><div class="summary-row"><span>상조 가입</span><span>재단의 법인 단체계약</span></div><div class="summary-row"><span>상조 비용</span><span>재단 부담</span></div></div><p class="small-note">후원 종료 시 상조 멤버십 혜택도 종료됩니다.</p><button class="btn btn-dark block" style="margin-top:25px" data-action="existing-apply" ${state.pledge?.ended||state.pledge?.pending?'disabled':''}>상조 멤버십 신청</button></div>`};},
 account(){const count=state.requests.length;return {label:'나의 모두아',class:'medium full-mobile',html:`<div class="dialog-body"><div class="my-head"><h2>오늘도, 함께해요.</h2></div><div class="account-grid"><div class="account-card accent"><h3>내 후원 포인트</h3><strong>${money(state.points)}P</strong><p>납입 다음 달, 마음을 나눌 기회.</p><button class="btn btn-dark" data-action="wallet">포인트로 후원하기</button></div><div class="account-card"><h3>내 가입 신청</h3><strong>${count}건</strong><p>${count?'작성한 신청 내역을 확인하세요.':'새로운 일상을 준비해요.'}</p><button class="btn btn-outline" data-action="requests">신청 내역</button></div><div class="account-card"><h3>정기후원</h3><strong>${state.pledge?.ended?'종료':money(state.pledge?.amount||30000)+'원'}</strong><p>${state.pledge?.ended?'후원 종료 반영':state.pledge?.pending?'정기결제 확인을 기다립니다.':'매월 이어지는 좋은 마음.'}</p><button class="btn btn-outline" data-action="donation-manage">후원 관리</button></div><div class="account-card"><h3>상조 멤버십</h3><strong>${state.pledge?.ended?'혜택 종료':state.pledge?.pending?'결제 확인 전':'신청 가능'}</strong><p>${state.pledge?.ended?'정기후원 종료에 따라 혜택 종료':'월 3만원 이상 정기후원자'}</p><button class="btn btn-outline" data-action="eligibility">멤버십 확인</button></div></div><div class="my-menu"><button data-action="apply" data-type="normal">일반 상조 가입 ${icon('chevron')}</button><button data-action="legal" data-legal="notice">상품 중요정보 ${icon('chevron')}</button><button data-action="logout">로그아웃 ${icon('chevron')}</button></div></div>`};},
 requests(){return {label:'내 신청 내역',class:'medium',html:`<div class="dialog-body"><h2 class="dialog-title">내가 준비한 내일.</h2>${state.requests.length?state.requests.map((r,i)=>`<div class="account-card" style="margin-bottom:15px"><h3>${selectedTypeLabel(r.type)}</h3><strong style="font-size:20px">신청서 저장</strong><p>${esc(r.date)} · ${r.type==='donor'?'결제 전':r.type==='existing'?'멤버십 확인 전':'본사 전달 전'}</p><button class="text-btn" data-action="request-result" data-index="${i}">신청 내역 확인</button></div>`).join(''):'<div class="empty-state">아직 작성한 신청서가 없어요.</div>'}</div>`};},
 wallet(){return {label:'후원 포인트',class:'medium',html:`<div class="dialog-body"><div class="my-head"><h2>내 마음이 닿는 곳.</h2></div><div class="balance-card"><p>사용 가능한 후원 포인트</p><strong>${money(state.points)}P</strong><p>일반 상조 납입액과 동일하게 · 익월 지급 · 1년간</p></div><button class="btn btn-dark block" data-action="point-donate" ${state.points<=0?'disabled':''}>단체 후원하기</button><div class="wallet-list"><button class="policy-link" data-action="legal" data-legal="points">포인트 유효기간·이용기준</button><h3>지급·사용 내역</h3>${state.walletLog.map(r=>`<div class="wallet-row"><div><p>${esc(r.org)}</p><small>포인트 후원</small></div><strong>−${money(r.amount)}P</strong></div>`).join('')}<div class="wallet-row"><div><p>상조 납입 후 포인트 지급</p><small>납입액 18,000원</small></div><strong class="strong-orange">+18,000P</strong></div><div class="wallet-row"><div><p>다음 지급 예정</p><small>납부 확인 후 다음 달</small></div><strong>18,000P</strong></div></div></div>`};},
 pointDonate(){const orgs=[['table','이웃의 식탁','돌봄 단체','bowl',''],['earth','함께 지키는 바다','환경 단체','leaf','green'],['learn','내일을 배우는 아이들','지역아동센터','book','blue']];return {label:'포인트로 후원하기',class:'medium',html:`<div class="dialog-body"><h2 class="dialog-title">마음이 가는 곳에.</h2><p>사용 가능한 포인트 <strong>${money(state.points)}P</strong></p><div class="org-list">${orgs.map(([key,title,desc,symbol,color])=>`<button class="org-option ${state.selectedOrg===key?'selected':''}" data-org="${key}" data-org-title="${title}"><span class="org-symbol ${color}">${icon(symbol)}</span><span><strong>${title}</strong><small>${desc}</small></span></button>`).join('')}</div><form id="pointForm"><div class="field"><label for="pointAmount">후원할 포인트</label><input id="pointAmount" name="pointAmount" type="number" inputmode="numeric" min="1" max="${state.points}" step="1" required placeholder="포인트 · 예: ${money(Math.min(5000,state.points))}P"></div><button class="text-btn" type="button" data-action="all-points">전액 사용</button><p id="pointError" class="inline-error" role="alert"></p><button class="btn btn-dark block" type="submit">후원 내용 확인</button></form></div>`};},
 pointReview(d){return {label:'포인트 후원 확인',class:'narrow',html:`<div class="dialog-body"><h2 class="dialog-title">이 마음을 전할까요?</h2><div class="form-summary"><div class="summary-row"><span>후원 단체</span><strong>${esc(d.orgTitle)}</strong></div><div class="summary-row"><span>후원 포인트</span><strong>${money(d.amount)}P</strong></div><div class="summary-row"><span>후원 후 잔액</span><span>${money(state.points-d.amount)}P</span></div></div><button class="btn btn-dark block" data-action="confirm-points">포인트 후원하기</button></div>`};},
 pointResult(d){return {label:'후원 포인트',class:'narrow',html:`<div class="dialog-body"><div class="state-icon">${icon('heart')}</div><h2 class="success-title">따뜻한 마음을<br>담았어요.</h2><div class="form-summary"><p>${esc(d.orgTitle)}</p><strong style="font-size:30px">${money(d.amount)}P</strong></div><button class="btn btn-dark block" data-action="wallet">포인트 내역 확인</button></div>`};},
 donationManage(){return {label:'정기후원 관리',class:'medium',html:`<div class="dialog-body"><div class="my-head"><h2>꾸준한 마음의 기록.</h2></div><div class="form-summary"><div class="summary-row"><span>월 후원금</span><strong>${money(state.pledge?.amount||30000)}원</strong></div><div class="summary-row"><span>상태</span><span>${state.pledge?.ended?'후원 종료':state.pledge?.pending?'결제 전':'정상 후원'}</span></div><div class="summary-row"><span>상조 멤버십</span><span>${state.pledge?.ended?'혜택 종료':state.pledge?.pending?'결제 확인 전':'신청 가능'}</span></div></div><button class="btn btn-outline block" data-action="end-donation" ${state.pledge?.ended||state.pledge?.pending?'disabled':''}>후원 종료</button></div>`};},
 endDonation(){return {label:'후원 종료',class:'narrow',html:`<div class="dialog-body"><h2 class="dialog-title">후원을 종료하시겠어요?</h2><div class="notice-box"><strong>상조 멤버십 혜택도 함께 종료됩니다.</strong><p>정기후원 종료 시 재단이 제공하는 상조 혜택이 종료됩니다.</p></div><label class="consent"><input id="endConfirm" type="checkbox"><span>후원 종료와 상조 혜택 종료를 확인했습니다.</span></label><button class="btn btn-dark block" data-action="confirm-end" disabled>후원 종료</button><button class="text-btn block" data-action="close">후원 이어가기</button></div>`};},
 search(){return {label:'서비스 검색',class:'medium',html:`<div class="dialog-body"><input class="search-input" id="serviceSearch" type="search" placeholder="검색 · 예: 상조, 포인트" aria-label="서비스 검색"><div class="search-results" id="searchResults"></div></div>`};},
 menu(){return {label:'모두아 상조',class:'narrow',html:`<div class="dialog-body"><nav class="mobile-menu-links">${[['ways','함께하는 방식'],['care','라이프 케어'],['giving','정기후원·멤버십'],['points','후원 포인트'],['benefits','라이프 혜택'],['product','상품 전체 구성']].map(([id,title])=>`<a href="#${id}" data-action="nav-section" data-section="${id}">${title}</a>`).join('')}<a href="#serviceSearch" data-action="search">서비스 검색</a></nav></div>`};},
 share(d){return {label:'공유하기',class:'narrow',html:`<div class="dialog-body"><h2 class="dialog-title">좋은 이야기는 함께.</h2><p style="margin-bottom:22px">${esc(d.title)}</p><div class="share-url"><input readonly value="${esc(d.url)}" aria-label="공유 링크"><button class="btn btn-dark" data-action="copy-link" data-url="${esc(d.url)}">링크 복사</button></div></div>`};},
 legal(d){return {label:d.key==='notice'?'상품 중요정보':ModuaLegal.title(d.key),class:'medium full-mobile',html:`<div class="dialog-body legal-copy">${legalContent(d.key)}</div>${d.returnLabel?`<div class="dialog-bottom"><button class="btn btn-dark" data-action="close">${esc(d.returnLabel)}</button></div>`:''}`};}
};
function summaryHtml(type,x={}){if(type==='normal'){const units=Number(x.units||1);return `<div class="summary-row"><span>가입 상품</span><strong>SONO 450 · ${units}구좌</strong></div><div class="summary-row"><span>월 납입금</span><strong>${money(18000*units)}원</strong></div><div class="summary-row"><span>납입 조건</span><span>250회 · 총 ${money(4500000*units)}원</span></div><div class="summary-row"><span>익월 후원 포인트</span><strong>${money(18000*units)}P</strong></div><p class="small-note">납부 확인 후 익월 지급 · 1년간</p>`;}return `<div class="summary-row"><span>${type==='existing'?'기존 월 정기후원':'월 정기후원금'}</span><strong>${money(x.amount||state.selectedAmount)}원${type==='existing'?' 이상':''}</strong></div><div class="summary-row"><span>기부금 수령</span><span>글로벌청년창업가재단</span></div><div class="summary-row"><span>상조 가입</span><span>재단의 법인 단체계약</span></div><div class="summary-row"><span>상조 비용</span><span>재단 부담</span></div><p class="small-note">후원 종료 시 상조 멤버십 혜택 종료</p>`;}
function legalContent(key){return key==='notice'?Catalog.html('terms')+ModuaLegal.supplement():ModuaLegal.html(key);}
function bindLayer(top){
 if(top.kind==='brochure')window.bindBrochureReader($('[data-brochure-reader]'));
 const form=$('#applicationForm');if(form){const draft=state.drafts[top.type]||{};for(const n of ['endAgree']){if(form.elements[n])form.elements[n].checked=Boolean(draft[n]);}form.addEventListener('submit',e=>{e.preventDefault();const x=Object.fromEntries(new FormData(form));x.units=Number(x.units||1);x.amount=currentAmount(form);if(top.type==='donor')x.payment='card';if(top.type==='donor'&&x.amount<30000){$('#formError').textContent='월 30,000원 이상으로 입력해 주세요.';return;}state.drafts[top.type]=x;openLayer({kind:'review',type:top.type,data:x});});form.addEventListener('input',()=>{const x=Object.fromEntries(new FormData(form));x.amount=currentAmount(form);$('#formSummary').innerHTML=summaryHtml(top.type,x);});}
 const search=$('#serviceSearch');if(search){const render=()=>renderSearch(search.value);search.addEventListener('input',render);render();}
 const pointForm=$('#pointForm');if(pointForm)pointForm.addEventListener('submit',e=>{e.preventDefault();const org=$('.org-option.selected');const amount=Number($('#pointAmount').value);if(!org){$('#pointError').textContent='마음을 전할 단체를 선택해 주세요.';return;}if(!Number.isInteger(amount)||amount<1||amount>state.points){$('#pointError').textContent='사용 가능한 포인트를 확인해 주세요.';return;}openLayer({kind:'pointReview',org:org.dataset.org,orgTitle:org.dataset.orgTitle,amount});});
 $('#endConfirm')?.addEventListener('change',e=>{$('[data-action="confirm-end"]').disabled=!e.target.checked;});
}
function renderSearch(query){const items=[['normal','일반 상조 가입','월 18,000원 · SONO 450 · 총 450만원'],['membership','정기후원자 멤버십','월 3만원 이상 · 재단 비용 부담'],['points','후원 포인트','납입 다음 달 동일 금액 · 1년간'],['health','헬스케어','6회 납부 · 24개월 · 본인과 직계가족'],['farewell','장례 서비스','장례지도사 · 의전 · 차량 · 상복'],['resort','소노 멤버십','리조트 · 오션월드 · 비발디파크'],['cruise','전환 서비스','크루즈 · 해외여행 · 골프 · 어학연수']];const q=query.trim().toLowerCase();const filtered=items.filter(row=>!q||row.join(' ').toLowerCase().includes(q));$('#searchResults').innerHTML=filtered.length?filtered.map(([key,title,desc])=>`<button class="search-result" data-action="detail" data-story="${key}"><span><strong>${title}</strong><p>${desc}</p></span>${icon('chevron')}</button>`).join(''):'<p class="empty-state">찾는 이야기가 없어요. 다른 단어로 검색해 주세요.</p>';}
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-action]');
 if(btn){const action=btn.dataset.action;const top=state.stack.at(-1);if(['home','nav-section','brochure'].includes(action))e.preventDefault();
 switch(action){
  case 'home':goHome();break;case 'close':closeLayer();break;
  case 'brochure':openLayer({kind:'brochure'});break;
  case 'detail':openLayer({kind:'story',key:btn.dataset.story});break;
  case 'apply':apply(btn.dataset.type||'normal');break;
  case 'account':gate({kind:'account'});break;case 'wallet':gate({kind:'wallet'});break;
  case 'search':openLayer({kind:'search'});break;case 'menu':openLayer({kind:'menu'});break;
  case 'share':share(btn.dataset.story);break;case 'share-home':share();break;
  case 'legal':openLayer({kind:'legal',key:btn.dataset.legal,returnLabel:top?.kind==='apply'?'신청서로 돌아가기':top?.kind==='review'?'신청 내용으로 돌아가기':top?.kind==='legal'?'이전 안내로 돌아가기':null});break;
  case 'social':{setSignIn(true);const next=top?.next||{kind:'account'};openLayer(next,true);break;}
  case 'save-request':{if(!state.session||top?.kind!=='review')return;if(top.type==='donor')top.data.payment='card';if(!consentDocuments(top.type).every(([field])=>top.data[field]==='on'))return;const r={type:top.type,data:top.data,date:new Date().toLocaleDateString('ko-KR'),consent:{version:ModuaLegal.version,acceptedAt:new Date().toISOString(),documents:consentDocuments(top.type).map(([,key])=>key)}};state.requests.push(r);if(top.type==='donor')state.pledge={amount:top.data.amount,ended:false,pending:true};openLayer({kind:'result',type:top.type},true);break;}
  case 'eligibility':gate({kind:'eligibility'});break;
  case 'existing-apply':state.selectedAmount=state.pledge?.amount||30000;openLayer({kind:'apply',type:'existing'});break;
  case 'requests':openLayer({kind:'requests'});break;
  case 'request-result':openLayer({kind:'result',type:state.requests[Number(btn.dataset.index)].type});break;
  case 'donation-manage':openLayer({kind:'donationManage'});break;
  case 'end-donation':openLayer({kind:'endDonation'});break;
  case 'confirm-end':{if(!state.session||!$('#endConfirm')?.checked)return;state.pledge={...state.pledge,ended:true};openLayer({kind:'donationManage'},true);toast('후원과 상조 혜택이 종료되었습니다.');break;}
  case 'point-donate':state.selectedOrg='';openLayer({kind:'pointDonate'});break;
  case 'all-points':$('#pointAmount').value=state.points;break;
  case 'confirm-points':{if(!state.session||top?.kind!=='pointReview')return;if(top.amount>state.points){toast('사용 가능한 포인트를 확인해 주세요.');return;}state.points-=top.amount;state.walletLog.unshift({org:top.orgTitle,amount:top.amount});openLayer({kind:'pointResult',orgTitle:top.orgTitle,amount:top.amount},true);break;}
  case 'logout':setSignIn(false);goHome();toast('로그아웃했어요.');break;
  case 'copy-link':try{await navigator.clipboard.writeText(btn.dataset.url);toast('링크를 복사했어요.');}catch{$('.share-url input')?.select();toast('링크를 선택했어요. 복사해 주세요.');}break;
  case 'nav-section':{const id=btn.dataset.section;state.stack=[];history.replaceState({modua:true,layers:[]},'',('/')+'#'+id);renderLayer();$('#'+id)?.scrollIntoView({behavior:'smooth'});break;}
  case 'pause':state.paused=!state.paused;btn.innerHTML=icon(state.paused?'play':'pause');btn.setAttribute('aria-label',state.paused?'자동 넘김 재생':'자동 넘김 일시정지');break;
 }
 return;}
 const tab=e.target.closest('[data-tab]');if(tab){selectTab(tab.dataset.tab);return;}
 const dot=e.target.closest('[data-slide-to]');if(dot){setSlide(Number(dot.dataset.slideTo),true);return;}
 const amount=e.target.closest('[data-amount]');if(amount){$$('[data-amount]').forEach(b=>b.classList.toggle('selected',b===amount));const c=$('[name="customAmount"]');c.hidden=amount.dataset.amount!=='custom';c.required=!c.hidden;if(c.hidden){state.selectedAmount=Number(amount.dataset.amount);c.value='';}else c.focus();$('#formSummary').innerHTML=summaryHtml('donor',{amount:currentAmount($('#applicationForm'))});return;}
 const payment=e.target.closest('[data-payment]');if(payment){if(payment.disabled||payment.dataset.payment!=='card')return;$('[data-payment]').forEach(b=>b.classList.toggle('selected',b.dataset.payment==='card'));$('[name="payment"]').value='card';return;}
 const org=e.target.closest('[data-org]');if(org){state.selectedOrg=org.dataset.org;$$('[data-org]').forEach(b=>b.classList.toggle('selected',b===org));return;}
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
setInterval(()=>{if(!state.paused&&!document.hidden&&state.heroVisible&&!state.stack.length&&Date.now()>state.manualUntil&&!hero.querySelector(':focus-visible'))setSlide(state.slide+1);},8000);
history.replaceState({modua:true,layers:[]},'',location.href);
paintIcons();selectTab('funeral');setSlide(0);
$('#faqList').innerHTML=Catalog.faq.map(q=>`<details class="faq-item"><summary>${esc(q.q)}</summary><div class="faq-answer">${esc(q.a)}</div></details>`).join('');
const initial=window.INITIAL_STORY||location.pathname.match(/^\/stories\/([^/]+)/)?.[1];if(initial&&shareTitle[initial])openLayer({kind:'story',key:initial});
})();
