import {test as base,expect} from '@playwright/test';
import {createLifeMock,localOrigin,otherMockMemberId} from './life-api-mock.mjs';
import {fillConsultationIdentity} from './synthetic-applicant.mjs';

// Every identity and service response below is synthetic. Production requests are blocked.
const test=base.extend({lifeMock:[async({context,page},use)=>{
  const mock=createLifeMock(),external=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await context.route('**/*',async route=>{
    if(await mock.handle(route))return;
    if(new URL(route.request().url()).origin===localOrigin)return route.continue();
    external.push(new URL(route.request().url()).origin);return route.abort('blockedbyclient');
  });
  await use(mock);expect(external).toEqual([]);expect(errors).toEqual([]);
},{auto:true}]});
async function open(page,mock,type='normal'){
  mock.authorized=true;await page.goto('/');
  await page.locator(`#ways [data-action="apply"][data-type="${type}"]`).click();
  await expect(page.locator('#applicationForm')).toBeVisible();
  return page.locator('#applicationForm');
}
async function fill(form){
  await form.locator('[name="name"]').fill('합성신청자');
  await form.locator('[name="phone"]').fill('01000000000');
  await fillConsultationIdentity(form);
}
async function privateStorage(page){
  const state=await page.evaluate(()=>JSON.stringify({history:history.state,local:{...localStorage},session:{...sessionStorage}}));
  for(const value of ['합성신청자','자동이름','01000000000','1990-01-15','residentRegistrationFirstDigit','birthDate'])expect(state).not.toContain(value);
}

test('available SNS name, international Korean phone and full date prefill without inferring the resident digit',async({page,lifeMock})=>{
  lifeMock.prefill={name:'자동이름',phone:'+82 10-0000-0000',birthDate:'1990-01-15',gender:'male',nationality:'KR'};
  const form=await open(page,lifeMock);
  await expect(form.locator('[name="name"]')).toHaveValue('자동이름');
  await expect(form.locator('[name="phone"]')).toHaveValue('01000000000');
  await expect(form.locator('[name="birthDate"]')).toHaveValue('1990-01-15');
  await expect(form.locator('[name="residentRegistrationFirstDigit"]')).toHaveValue('');
  await expect(form.locator('#agreeAll')).not.toBeChecked();
  await privateStorage(page);
});

test('saved member name and phone take precedence over upstream hints and the form remains editable',async({page,lifeMock})=>{
  lifeMock.memberProfile={name:'저장된이름',phone:'01011112222'};
  lifeMock.prefill={name:'자동이름',phone:'+82 10-0000-0000',birthDate:'1990-01-15'};
  const form=await open(page,lifeMock);
  await expect(form.locator('[name="name"]')).toHaveValue('저장된이름');
  await expect(form.locator('[name="phone"]')).toHaveValue('01011112222');
  await form.locator('[name="name"]').fill('합성신청자');
  await form.locator('[name="phone"]').fill('');
  await form.locator('[name="birthDate"]').fill('');
  await form.locator('[data-legal="collection-normal"]').click();
  await page.getByRole('button',{name:'신청서로 돌아가기',exact:true}).click();
  await expect(form.locator('[name="name"]')).toHaveValue('합성신청자');
  await expect(form.locator('[name="phone"]')).toHaveValue('');
  await expect(form.locator('[name="birthDate"]')).toHaveValue('');
  await privateStorage(page);
});

for(const scenario of ['none','partial','lookup-failed','other-member'])test(`missing profile fields remain blank and permit manual input: ${scenario}`,async({page,lifeMock})=>{
  if(scenario==='partial')lifeMock.prefill={name:'자동이름',birthDate:'0000-01-15',birthday:'01-15',nickname:'별명'};
  if(scenario==='lookup-failed')lifeMock.memberProfileStatus=503;
  if(scenario==='other-member'){lifeMock.prefill={name:'다른회원',phone:'01099998888',birthDate:'1990-01-15'};lifeMock.profileOwner=otherMockMemberId;}
  const form=await open(page,lifeMock);
  await expect(form.locator('[name="name"]')).toHaveValue(scenario==='partial'?'자동이름':'');
  await expect(form.locator('[name="phone"]')).toHaveValue('');
  await expect(form.locator('[name="birthDate"]')).toHaveValue('');
  await expect(form.locator('[name="residentRegistrationFirstDigit"]')).toHaveValue('');
  await fill(form);await form.locator('#agreeAll').check();
  await form.getByRole('button',{name:'신청 내용 확인',exact:true}).click();
  await expect(page.locator('[data-action="submit-application"]')).toBeVisible();
  await privateStorage(page);
});

test('normal application submits only one resident digit and the new displayed consent version',async({page,lifeMock},info)=>{
  const form=await open(page,lifeMock);await fill(form);await form.locator('#agreeAll').check();
  const overflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth-innerWidth,dialog:document.querySelector('.dialog').scrollWidth-document.querySelector('.dialog').clientWidth}));
  expect(overflow.page).toBeLessThanOrEqual(1);expect(overflow.dialog).toBeLessThanOrEqual(1);
  await page.locator('.dialog').evaluate(dialog=>{dialog.scrollTop=0;});
  const screenshot=info.outputPath('consultation-applicant.png');await page.screenshot({path:screenshot,animations:'disabled'});await info.attach('consultation-applicant',{path:screenshot,contentType:'image/png'});
  await form.getByRole('button',{name:'신청 내용 확인',exact:true}).click();
  await expect(page.locator('.dialog')).toContainText('1990-01-15');
  await page.getByRole('button',{name:'수정하기',exact:true}).click();
  await expect(form.locator('[name="birthDate"]')).toHaveValue('1990-01-15');
  await expect(form.locator('[name="residentRegistrationFirstDigit"]')).toHaveValue('1');
  await expect(form.locator('#agreeAll')).toBeChecked();
  await form.getByRole('button',{name:'신청 내용 확인',exact:true}).click();
  await page.locator('[data-action="submit-application"]').click();
  await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');
  expect(lifeMock.applicationCalls).toHaveLength(1);
  expect(lifeMock.applicationCalls[0]).toMatchObject({birthDate:'1990-01-15',residentRegistrationFirstDigit:'1',consent:{version:'2026-12-07.1'}});
  expect(lifeMock.applicationCalls[0].residentRegistrationFirstDigit).toHaveLength(1);
  expect(lifeMock.applicationCalls[0]).not.toHaveProperty('agreeAll');
  await privateStorage(page);
});

for(const type of ['normal','donor'])test(`${type}: whole consent tracks each required consent, indeterminate and clearing`,async({page,lifeMock})=>{
  const form=await open(page,lifeMock,type),all=form.locator('#agreeAll');
  const individual=form.locator('input[type="checkbox"][name]');
  await expect(all).not.toBeChecked();
  await all.check();
  for(const field of await individual.all())await expect(field).toBeChecked();
  await form.locator('[name="privacyAgree"]').uncheck();
  await expect(all).not.toBeChecked();await expect(all).toHaveJSProperty('indeterminate',true);
  await form.locator('[name="privacyAgree"]').check();await expect(all).toBeChecked();await expect(all).toHaveJSProperty('indeterminate',false);
  await all.uncheck();for(const field of await individual.all())await expect(field).not.toBeChecked();
  await expect(all).toHaveJSProperty('indeterminate',false);
  expect(lifeMock.applicationCalls).toHaveLength(0);expect(lifeMock.checkoutCalls).toHaveLength(0);
});

for(const [birthDate,digit] of [['1990-02-30','1'],['2090-01-15','3'],['2020-01-15','3'],['1990-01-15','3'],['1990-01-15','1234567']])test(`invalid consultation identity cannot proceed: ${birthDate}/${digit}`,async({page,lifeMock})=>{
  const form=await open(page,lifeMock);await fill(form);await form.locator('#agreeAll').check();
  await form.locator('[name="birthDate"]').fill(birthDate);
  // Programmatic overlength bypasses maxlength to verify validation does not silently accept an entire number.
  await form.locator('[name="residentRegistrationFirstDigit"]').evaluate((input,value)=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));},digit);
  await form.getByRole('button',{name:'신청 내용 확인',exact:true}).click();
  await expect(form).toBeVisible();await expect(page.locator('[data-action="submit-application"]')).toHaveCount(0);
  expect(lifeMock.applicationCalls).toHaveLength(0);
});

test('donations never collect consultation birth identity and retain their own consent scope',async({page,lifeMock})=>{
  lifeMock.prefill={name:'자동이름',phone:'+82 10-0000-0000',birthDate:'1990-01-15'};
  const form=await open(page,lifeMock,'donor');
  await expect(form.locator('[name="name"]')).toHaveValue('자동이름');
  await expect(form.locator('[name="birthDate"],[name="residentRegistrationFirstDigit"]')).toHaveCount(0);
  await expect(form).toHaveAttribute('data-consent-version','2026-12-03.1');
  await form.locator('#agreeAll').check();
  await form.getByRole('button',{name:'신청 내용 확인',exact:true}).click();
  await expect(page.locator('.dialog')).not.toContainText('1990-01-15');
  expect(lifeMock.checkoutCalls).toHaveLength(0);
});
test('a stored landline does not hide an actual upstream mobile number',async({page,lifeMock})=>{
 lifeMock.memberProfile={name:'저장된이름',phone:'02-000-0000'};
 lifeMock.prefill={name:'자동이름',phone:'+82 10-0000-0000',birthDate:'1990-01-15'};
 const form=await open(page,lifeMock);
 await expect(form.locator('[name="name"]')).toHaveValue('저장된이름');
 await expect(form.locator('[name="phone"]')).toHaveValue('01000000000');
});

test('a delayed member profile cannot reopen a form after the person navigated home',async({page,lifeMock})=>{
 lifeMock.authorized=true;let release;lifeMock.memberProfileBarrier=new Promise(resolve=>release=resolve);
 await page.goto('/');
 await page.locator('.header [data-action="account"]').click();
 await expect(page.locator('.dialog')).toContainText('오늘도, 함께해요.');
 const response=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/life/member');
 try{
  await page.locator('.dialog [data-action="apply"][data-type="normal"]').click();
  await expect.poll(()=>lifeMock.memberProfileCalls.length).toBe(1);
  await page.getByRole('button',{name:'모두아 홈',exact:true}).click();
  release();await response;await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await expect(page.locator('#applicationForm')).toHaveCount(0);
  await expect(page.locator('.dialog')).toHaveCount(0);
 }finally{release();}
 expect(lifeMock.applicationCalls).toHaveLength(0);
});