import {fillConsultationIdentity} from './synthetic-applicant.mjs';
import {test as base,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createLifeMock,localOrigin,mockMemberId,otherMockMemberId,mockAttemptId} from './life-api-mock.mjs';

// Exact historical archive, injected only for cached-form compatibility tests.
// The default route loads the current public/legal.js without an override.
const legacyLegal=await fs.readFile(new URL('./fixtures/legal.2026-12-01.2.legacy.js',import.meta.url),'utf8');
expect(createHash('sha256').update(legacyLegal).digest('hex')).toBe('b06342b968e52f1b37a99e9f0950597e2edf2dbf117220e19e35ebebae335795');
const oldVersion='2026-12-01.2',newVersion='2026-12-03.1',normalVersion='2026-12-07.1';
const donorDocuments=['eligibility-donor','collection-donor','donation','transfer-donor'];
const oldNonce='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const test=base.extend({lifeMock:[async({context,page},use)=>{
 const mock=createLifeMock();mock.policyVersion=null;mock.rejections=[];mock.rejectedBodies=[];
 const external=[],errors=[];page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===localOrigin&&url.pathname==='/legal.js'&&mock.policyVersion===oldVersion)return route.fulfill({contentType:'text/javascript;charset=utf-8',body:legacyLegal});
  if(url.origin==='https://media.modua.co.kr'&&request.method()==='POST'&&['/api/life/checkout','/api/life/applications'].includes(url.pathname)&&mock.rejections.length){
   const rejected=mock.rejections.shift();mock.rejectedBodies.push(request.postDataJSON());if(mock.rejectionBarrier)await mock.rejectionBarrier;
   return route.fulfill({status:rejected.status||409,headers:{'Access-Control-Allow-Origin':localOrigin,'Access-Control-Allow-Credentials':'true'},contentType:'application/json',body:JSON.stringify(rejected.body||{code:'CONSENT_POLICY_UPDATED',requiredVersion:rejected.version})});
  }
  if(await mock.handle(route))return;
  if(url.origin===localOrigin)return route.continue();external.push(url.origin);return route.abort('blockedbyclient');
 });
 await use(mock);expect(external).toEqual([]);expect(errors).toEqual([]);
},{auto:true}]});
async function review(page,mock,type='normal'){
 mock.authorized=true;await page.goto('/');
 await page.locator(`#ways [data-action="apply"][data-type="${type}"]`).click();
 await fillAndReview(page,type);
}
async function fillAndReview(page,type){
 const form=page.locator('#applicationForm');await expect(form).toBeVisible();
 await form.locator('[name="name"]').fill('합성동의검수');await form.locator('[name="phone"]').fill('01000000000'); await fillConsultationIdentity(form);
 for(const field of ['ageAgree','privacyAgree',...(type==='donor'?['donationAgree']:[]),'transferAgree'])await form.locator(`[name="${field}"]`).check();
 await form.getByRole('button',{name:'신청 내용 확인',exact:true}).click();
}
const send=async(page,type)=>page.locator(`[data-action="${type==='donor'?'save-request':'submit-application'}"]`).click();
async function sendAndWaitForMockCheckoutReturn(page){
 await Promise.all([page.waitForURL(url=>url.origin===localOrigin&&url.searchParams.get('donation')===mockAttemptId,{waitUntil:'domcontentloaded'}),send(page,'donor')]);
 await expect(page.locator('.success-title')).toContainText('결제 결과 확인 중');
}
async function noContactInHistory(page){const history=await page.evaluate(()=>JSON.stringify(window.history.state));expect(history).not.toContain('합성동의검수');expect(history).not.toContain('01000000000');}
function seedOldAttempt(mock,status){
 const request={name:'합성동의검수',phone:'01000000000',payment:'card',payDay:'GEF_DEFAULT',consent:{version:oldVersion,documents:donorDocuments,acceptedAt:'2026-12-02T00:00:00.000Z'}};
 const record={attemptId:mockAttemptId,status,amount:30000,request,billingDaySupported:false};
 mock.attempts.set(mockAttemptId,record);mock.latestAttemptId=mockAttemptId;mock.authorized=true;return record;
}

test('explicit legacy policy fixture retains its exact version with current account and CSRF',async({page,lifeMock})=>{
 lifeMock.policyVersion=oldVersion;await review(page,lifeMock);expect(await page.evaluate(()=>ModuaLegal.version)).toBe(oldVersion);await send(page,'normal');
 await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');
 expect(lifeMock.applicationCalls).toHaveLength(1);expect(lifeMock.applicationCalls[0]).toMatchObject({expectedMemberPublicId:mockMemberId,csrf:'local-mock-csrf',consent:{version:oldVersion}});await noContactInHistory(page);
});
test('the normal consultation policy submits the exact displayed version for a new application',async({page,lifeMock})=>{
 await review(page,lifeMock);expect(await page.evaluate(()=>ModuaLegal.version)).toBe(newVersion);await send(page,'normal');await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');expect(lifeMock.applicationCalls).toHaveLength(1);expect(lifeMock.applicationCalls[0]).toMatchObject({expectedMemberPublicId:mockMemberId,csrf:'local-mock-csrf',consent:{version:normalVersion,documents:['eligibility-normal','collection-normal','transfer-normal']}});await noContactInHistory(page);
});
for(const name of ['   ','<합성신청자>'])test(`a locally rejected name ${JSON.stringify(name)} can be corrected and submitted once`,async({page,lifeMock})=>{
 await review(page,lifeMock);await page.getByRole('button',{name:'수정하기',exact:true}).click();await page.locator('#applicationForm [name="name"]').fill(name);await page.locator('#applicationForm').getByRole('button',{name:'신청 내용 확인',exact:true}).click();await send(page,'normal');
 await expect(page.locator('#toast')).toContainText('신청자 이름과 연락처');await expect(page.locator('[data-action="submit-application"]')).toBeEnabled();expect(lifeMock.applicationCalls).toHaveLength(0);expect(lifeMock.rejectedBodies).toHaveLength(0);expect(await page.evaluate(()=>sessionStorage.getItem('modua.life.application'))).toBeNull();
 await page.getByRole('button',{name:'수정하기',exact:true}).click();await page.locator('#applicationForm [name="name"]').fill('정정한합성신청자');await page.locator('#applicationForm').getByRole('button',{name:'신청 내용 확인',exact:true}).click();await send(page,'normal');
 await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');expect(lifeMock.applicationCalls).toHaveLength(1);expect(lifeMock.applicationCalls[0].name).toBe('정정한합성신청자');await noContactInHistory(page);
});
for(const type of ['normal','donor'])test(`${type}: a newer server policy blocks cached form and history without changing displayed version`,async({page,lifeMock})=>{
 lifeMock.policyVersion=oldVersion;lifeMock.rejections.push({version:newVersion});await review(page,lifeMock,type);await send(page,type);
 const form=page.locator('#applicationForm');await expect(form).toBeVisible();await expect(form).toContainText('새로고침한 뒤 최신 내용을 확인');
 await expect(form.locator('[name="name"]')).toHaveValue('합성동의검수');await expect(form.locator('[name="privacyAgree"]')).not.toBeChecked();await expect(form.getByRole('button',{name:'신청 내용 확인',exact:true})).toBeDisabled();
 expect(await page.evaluate(()=>ModuaLegal.version)).toBe(oldVersion);await page.goBack();await expect(page.locator('#applicationForm')).toBeVisible();await expect(page.locator('#applicationForm [name="privacyAgree"]')).not.toBeChecked();await expect(page.locator('#applicationForm [type="submit"]')).toBeDisabled();
 expect(lifeMock.rejectedBodies).toHaveLength(1);expect(lifeMock.applicationCalls).toHaveLength(0);expect(lifeMock.checkoutCalls).toHaveLength(0);await noContactInHistory(page);
});
for(const version of [oldVersion,'2099-01-01.1',undefined])test(`different, unsupported or absent requiredVersion ${String(version)} holds donor submission without a downgrade`,async({page,lifeMock})=>{
 lifeMock.rejections.push({version});await review(page,lifeMock,'donor');await send(page,'donor');
 await expect(page.locator('[data-action="reload-consent"]')).toBeVisible();await expect(page.locator('#applicationForm [type="submit"]')).toBeDisabled();expect(lifeMock.rejectedBodies).toHaveLength(1);expect(lifeMock.checkoutCalls).toHaveLength(0);expect(await page.evaluate(()=>ModuaLegal.version)).toBe(newVersion);
});
for(const type of ['normal','donor'])test(`${type}: current known policy rejection requires new checks then one new nonce`,async({page,lifeMock})=>{
 lifeMock.policyVersion=newVersion;const version=type==='normal'?normalVersion:newVersion;lifeMock.rejections.push({version});await review(page,lifeMock,type);await send(page,type);
 await expect(page.locator('#applicationForm [name="privacyAgree"]')).not.toBeChecked();await expect(page.locator('#formError')).toContainText('다시 읽고');
 const rejected=lifeMock.rejectedBodies[0];expect(rejected.consent.version).toBe(version);
 await page.locator('[data-legal="collection-'+type+'"]').click();await expect(page.locator('.policy-document')).toContainText(type==='donor'?'임시 신청 원문':'항목별');
 await page.getByRole('button',{name:'신청서로 돌아가기',exact:true}).click();await expect(page.locator('#applicationForm [name="privacyAgree"]')).not.toBeChecked();
 await fillAndReview(page,type);if(type==='donor')await sendAndWaitForMockCheckoutReturn(page);else{await send(page,type);await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');}
 const calls=type==='donor'?lifeMock.checkoutCalls:lifeMock.applicationCalls;await expect.poll(()=>calls.length).toBe(1);
 expect(calls[0].nonce).not.toBe(rejected.nonce);expect(calls[0].consent.version).toBe(version);expect(calls[0].consent.acceptedAt).not.toBe(rejected.consent.acceptedAt);expect(calls[0].csrf).toBe('local-mock-csrf');await noContactInHistory(page);
});
for(const status of ['FAILED','CANCELLED'])test(`old ${status} preserves evidence and restores inputs without checking the new policy`,async({page,lifeMock})=>{
 lifeMock.policyVersion=newVersion;const old=seedOldAttempt(lifeMock,status),snapshot=JSON.stringify(old);
 await page.goto('/?donation='+mockAttemptId);await page.locator('[data-action="retry-donation"]').click();
 await expect(page.locator('#applicationForm [name="name"]')).toHaveValue('합성동의검수');for(const field of ['ageAgree','privacyAgree','donationAgree','transferAgree'])await expect(page.locator(`#applicationForm [name="${field}"]`)).not.toBeChecked();
 expect(lifeMock.checkoutCalls).toHaveLength(0);expect(JSON.stringify(old)).toBe(snapshot);
 await fillAndReview(page,'donor');await sendAndWaitForMockCheckoutReturn(page);await expect.poll(()=>lifeMock.checkoutCalls.length).toBe(1);expect(lifeMock.checkoutCalls[0].consent.version).toBe(newVersion);expect(lifeMock.checkoutCalls[0].consent.documents).toEqual(donorDocuments);expect(JSON.stringify(old)).toBe(snapshot);
});
for(const status of ['PENDING','PAID'])test(`old ${status} remains lookup-only after a new-policy form is explicitly submitted`,async({page,lifeMock})=>{
 lifeMock.policyVersion=newVersion;seedOldAttempt(lifeMock,status);await review(page,lifeMock,'donor');await send(page,'donor');await expect(page.locator('.success-title')).toContainText(status==='PAID'?'첫 후원금 결제를 확인':'결제 결과 확인 중');expect(lifeMock.checkoutCalls).toHaveLength(0);expect(lifeMock.attemptLookups).toContain(mockAttemptId);
});
for(const failure of [{status:503,body:{code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion}},{status:200,body:{unexpected:true}}])test(`ambiguous checkout ${failure.status} keeps one nonce and only restores`,async({page,lifeMock})=>{
 lifeMock.rejections.push(failure);await review(page,lifeMock,'donor');await send(page,'donor');await expect(page.locator('.success-title')).toContainText('결제 결과 확인 중');
 const rejected=lifeMock.rejectedBodies[0];expect(lifeMock.attemptLookups).toContain(rejected.nonce);expect(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('modua.life.attempt')).unresolvedNonce)).toBe(rejected.nonce);
 await page.locator('[data-action="check-donation"]').click();await expect.poll(()=>lifeMock.attemptLookups.filter(id=>id===rejected.nonce).length).toBeGreaterThanOrEqual(2);expect(lifeMock.rejectedBodies).toHaveLength(1);expect(lifeMock.checkoutCalls).toHaveLength(0);
});
test('old successful application nonce is recovered under the new displayed policy without another POST',async({page,lifeMock})=>{
 lifeMock.policyVersion=newVersion;const id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';lifeMock.applicationRecords.set(id,{id,owner:mockMemberId,type:'normal',status:'received',version:1,createdAt:Date.now()});lifeMock.applicationNonces.set(mockMemberId+':'+oldNonce,id);
 await page.addInitScript(({member,nonce})=>sessionStorage.setItem('modua.life.application',JSON.stringify({memberPublicId:member,nonce,consentVersion:'2026-12-01.2',consentRevision:0})),{member:mockMemberId,nonce:oldNonce});
 await review(page,lifeMock);await send(page,'normal');await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');expect(lifeMock.applicationCalls).toHaveLength(0);
});
for(const referenceVersion of [oldVersion,newVersion])test(`temporary404 for a ${referenceVersion} reference stays lookup-only until the original application appears`,async({page,lifeMock})=>{
 lifeMock.policyVersion=newVersion;const lookups=[];page.on('request',request=>{if(request.method()==='GET'&&new URL(request.url()).pathname==='/api/life/applications/nonce/'+oldNonce)lookups.push(request.url());});
 await page.addInitScript(({member,nonce,version})=>sessionStorage.setItem('modua.life.application',JSON.stringify({memberPublicId:member,nonce,consentVersion:version,consentRevision:3})),{member:mockMemberId,nonce:oldNonce,version:referenceVersion});
 await review(page,lifeMock);const stored=await page.evaluate(()=>sessionStorage.getItem('modua.life.application'));
 for(let attempt=1;attempt<=2;attempt++){
  await send(page,'normal');await expect.poll(()=>lookups.length).toBe(attempt);await expect(page.locator('[data-action="submit-application"]')).toBeEnabled();await expect(page.locator('#toast')).toContainText('이전 신청의 접수 결과');
  expect(lifeMock.applicationCalls).toHaveLength(0);expect(lifeMock.rejectedBodies).toHaveLength(0);expect(await page.evaluate(()=>sessionStorage.getItem('modua.life.application'))).toBe(stored);
 }
 const id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';lifeMock.applicationRecords.set(id,{id,owner:mockMemberId,type:'normal',status:'received',version:1,createdAt:Date.now()});lifeMock.applicationNonces.set(mockMemberId+':'+oldNonce,id);
 await send(page,'normal');await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');expect(lifeMock.applicationCalls).toHaveLength(0);expect(lookups).toHaveLength(3);expect(await page.evaluate(()=>sessionStorage.getItem('modua.life.application'))).toBeNull();await noContactInHistory(page);
});
test('an unresolved application retry policy409 preserves the original nonce through edited inputs and delayed completion',async({page,lifeMock})=>{
 lifeMock.rejections.push({status:503,body:{code:'STORAGE_UNAVAILABLE',message:'합성 저장 결과 미확정'}},{version:newVersion});await review(page,lifeMock);await send(page,'normal');
 await expect(page.locator('#toast')).toContainText('합성 저장 결과 미확정');await expect(page.locator('[data-action="submit-application"]')).toBeEnabled();const original=lifeMock.rejectedBodies[0],stored=await page.evaluate(()=>sessionStorage.getItem('modua.life.application'));
 await send(page,'normal');await expect.poll(()=>lifeMock.rejectedBodies.length).toBe(2);await expect(page.locator('[data-action="submit-application"]')).toBeEnabled();await expect(page.locator('#toast')).toContainText('이전 신청의 접수 결과');expect(lifeMock.rejectedBodies[1]).toEqual(original);expect(await page.evaluate(()=>sessionStorage.getItem('modua.life.application'))).toBe(stored);
 await page.getByRole('button',{name:'수정하기',exact:true}).click();await page.locator('#applicationForm [name="name"]').fill('수정한합성신청자');await page.locator('#applicationForm').getByRole('button',{name:'신청 내용 확인',exact:true}).click();await send(page,'normal');
 await expect(page.locator('[data-action="submit-application"]')).toBeEnabled();await expect(page.locator('#toast')).toContainText('이전 신청의 접수 결과');expect(lifeMock.rejectedBodies).toHaveLength(2);expect(lifeMock.applicationCalls).toHaveLength(0);expect(await page.evaluate(()=>sessionStorage.getItem('modua.life.application'))).toBe(stored);
 const id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';lifeMock.applicationRecords.set(id,{id,owner:mockMemberId,type:'normal',status:'received',version:1,createdAt:Date.now()});lifeMock.applicationNonces.set(mockMemberId+':'+original.nonce,id);
 await send(page,'normal');await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');expect(lifeMock.rejectedBodies).toHaveLength(2);expect(lifeMock.applicationCalls).toHaveLength(0);expect(await page.evaluate(()=>sessionStorage.getItem('modua.life.application'))).toBeNull();await noContactInHistory(page);
});
test('a delayed previous-account policy rejection cannot replace the current account screen',async({page,lifeMock})=>{
 let release;lifeMock.rejectionBarrier=new Promise(resolve=>release=resolve);lifeMock.rejections.push({version:newVersion});
 try{await review(page,lifeMock);await send(page,'normal');await expect.poll(()=>lifeMock.rejectedBodies.length).toBe(1);await page.locator('.dialog-top [data-action="home"]').click();lifeMock.memberPublicId=otherMockMemberId;await page.locator('.header [data-action="account"]').click();await expect(page.locator('.dialog')).toContainText('오늘도, 함께해요.');release();await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,50)));await expect(page.locator('#applicationForm')).toHaveCount(0);await expect(page.locator('.dialog')).not.toContainText('합성동의검수');expect(lifeMock.applicationCalls).toHaveLength(0);await noContactInHistory(page);}finally{release();}
});
test('a retried donation preserves edited inputs and current consent after a definite input error',async({page,lifeMock})=>{
 lifeMock.policyVersion=newVersion;const old=seedOldAttempt(lifeMock,'FAILED'),snapshot=JSON.stringify(old);
 lifeMock.rejections.push({status:400,body:{code:'INVALID_REQUEST',message:'입력 내용을 확인해 주세요.'}});
 await page.goto('/?donation='+mockAttemptId);await page.locator('[data-action="retry-donation"]').click();
 const form=page.locator('#applicationForm');await form.locator('[name="name"]').fill('수정한합성신청자');await form.locator('[name="phone"]').fill('01011112222');await form.locator('[data-amount="50000"]').click();
 for(const field of ['ageAgree','privacyAgree','donationAgree','transferAgree'])await form.locator(`[name="${field}"]`).check();
 await form.getByRole('button',{name:'신청 내용 확인',exact:true}).click();await send(page,'donor');await expect(page.locator('#toast')).toContainText('입력 내용을 확인');
 expect(lifeMock.rejectedBodies[0]).toMatchObject({name:'수정한합성신청자',phone:'01011112222',amount:50000,consent:{version:newVersion}});
 await page.getByRole('button',{name:'수정하기',exact:true}).click();await expect(page.locator('#applicationForm [name="name"]')).toHaveValue('수정한합성신청자');await expect(page.locator('#applicationForm [name="phone"]')).toHaveValue('01011112222');await expect(page.locator('#applicationForm [data-amount="50000"]')).toHaveClass(/selected/);await expect(page.locator('#applicationForm [name="privacyAgree"]')).toBeChecked();
 expect(lifeMock.checkoutCalls).toHaveLength(0);expect(JSON.stringify(old)).toBe(snapshot);await noContactInHistory(page);
});

test('published consent documents render through actual app modals, return safely, and print the current document',async({page,lifeMock},info)=>{
 lifeMock.policyVersion=newVersion;lifeMock.authorized=true;
 for(const type of ['normal','donor']){
  await page.goto('/');await page.locator(`#ways [data-action="apply"][data-type="${type}"]`).click();
  await page.locator('#applicationForm [name="name"]').fill('합성동의검수');await page.locator('#applicationForm [name="phone"]').fill('01000000000');
  const keys=[`eligibility-${type}`,`collection-${type}`,...(type==='donor'?['donation']:[]),`transfer-${type}`];
  for(const key of keys){
   await page.locator(`#applicationForm [data-legal="${key}"]`).click();const document=page.locator('.policy-document');
   await expect(document).toBeVisible();await expect(document).toContainText(type==='normal'?'신규 상담 신청 적용일 2026년 12월 7일':'게시일 및 시행일 2026년 12월 3일');await expect(document).not.toContainText(/검토본|운영 미적용|적용일 확정 전/);expect(await page.evaluate(()=>ModuaLegal.version)).toBe(newVersion);
   expect(await document.evaluate((element,id)=>element.outerHTML===ModuaLegal.html(id),key)).toBe(true);
   const overflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth-innerWidth,dialog:document.querySelector('.dialog').scrollWidth-document.querySelector('.dialog').clientWidth}));
   expect(overflow.page).toBeLessThanOrEqual(1);expect(overflow.dialog).toBeLessThanOrEqual(1);
   if(key.startsWith('collection-')){
    await expect(document).toContainText('항목별');if(type==='donor')await expect(document).toContainText('임시 신청 원문');
    const image=info.outputPath(key+'-modal.png');await page.screenshot({path:image,animations:'disabled'});await info.attach(key+'-modal',{path:image,contentType:'image/png'});
   }
   await expect(document.locator('.policy-date')).toHaveCount(1);await expect(document.locator('.policy-contact-date')).toHaveText('문의 이메일 변경일 2026년 12월 4일');
   await page.locator('.policy-date').scrollIntoViewIfNeeded();await expect(page.locator('.policy-date')).toBeInViewport();
   if(key==='collection-donor'&&info.project.name==='desktop-1440'){
    await page.evaluate(()=>document.fonts.ready);await page.emulateMedia({media:'print'});
    await expect(page.locator('body>main')).toBeHidden();await expect(page.locator('.dialog-top')).toBeHidden();await expect(page.locator('.dialog-bottom')).toBeHidden();
    const style=await document.evaluate(element=>({font:parseFloat(getComputedStyle(element).fontSize),position:getComputedStyle(element.closest('.dialog')).position,overflow:getComputedStyle(element.closest('.dialog')).overflow}));
    expect(style.font).toBeGreaterThanOrEqual(14.6);expect(style.position).toBe('static');expect(style.overflow).toBe('visible');
    const pdf=info.outputPath('actual-app-published-consent.pdf');await page.pdf({path:pdf,format:'A4',printBackground:true,preferCSSPageSize:true});expect((await fs.stat(pdf)).size).toBeGreaterThan(10000);await info.attach('actual-app-published-consent',{path:pdf,contentType:'application/pdf'});
    await page.emulateMedia({media:'screen'});
   }
   if(key===`collection-${type}`)await page.goBack();else await page.getByRole('button',{name:'신청서로 돌아가기',exact:true}).click();
   await expect(page.locator('#applicationForm')).toBeVisible();await expect(page.locator('#applicationForm [name="name"]')).toHaveValue('합성동의검수');await expect(page.locator('#applicationForm [name="privacyAgree"]')).not.toBeChecked();
  }
 }
 expect(lifeMock.applicationCalls).toHaveLength(0);expect(lifeMock.checkoutCalls).toHaveLength(0);expect(lifeMock.rejectedBodies).toHaveLength(0);await noContactInHistory(page);
});
