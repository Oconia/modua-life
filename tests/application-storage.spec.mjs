import {fillConsultationIdentity} from './synthetic-applicant.mjs';
import {test as base,expect} from '@playwright/test';
import {createLifeMock,localOrigin,mockMemberId,otherMockMemberId} from './life-api-mock.mjs';
const test=base.extend({lifeMock:[async({context,page},use)=>{const mock=createLifeMock();const external=[],errors=[];page.on('pageerror',error=>errors.push(error.message));await context.route('**/*',async route=>{if(await mock.handle(route))return;if(new URL(route.request().url()).origin===localOrigin)return route.continue();external.push(new URL(route.request().url()).origin);return route.abort('blockedbyclient');});await use(mock);expect(external).toEqual([]);expect(errors).toEqual([]);},{auto:true}]});
const name='합성접수확인',phone='01000000000';
async function review(page,mock){mock.authorized=true;await page.goto('/');await page.locator('#ways [data-type="normal"][data-action="apply"]').click();const form=page.locator('#applicationForm');await form.locator('[name="name"]').fill(name);await form.locator('[name="phone"]').fill(phone);await fillConsultationIdentity(form);for(const field of ['ageAgree','privacyAgree','transferAgree'])await form.locator('[name="'+field+'"]').check();await form.getByRole('button',{name:'신청 내용 확인',exact:true}).click();await expect(page.locator('.dialog [data-action="submit-application"]')).toBeVisible();}
async function noContactHistory(page){const value=await page.evaluate(()=>JSON.stringify(history.state));expect(value).not.toContain(name);expect(value).not.toContain(phone);}

test('application receipt appears only after server storage and is readable after reload',async({page,lifeMock})=>{
 await review(page,lifeMock);expect(lifeMock.applicationCalls).toHaveLength(0);let release;lifeMock.applicationBarrier=new Promise(resolve=>release=resolve);
 try{await page.locator('[data-action="submit-application"]').click();await expect.poll(()=>lifeMock.applicationCalls.length).toBe(1);await expect(page.locator('.success-title')).toHaveCount(0);await expect(page.locator('[data-action="submit-application"]')).toBeDisabled();release();await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');await noContactHistory(page);}finally{release();}
 await page.reload();await page.locator('.header [data-action="account"]').click();await page.locator('.dialog [data-action="requests"]').click();await expect(page.locator('.request-card')).toHaveCount(1);await page.locator('.request-card').click();await expect(page.locator('.dialog')).toContainText(name);await expect(page.locator('.dialog')).toContainText('접수 상태는 가입 계약이나 멤버십 개시 확정과 다릅니다.');await noContactHistory(page);expect(lifeMock.checkoutCalls).toHaveLength(0);
});

test('an ambiguous saved response is recovered by the same member nonce without another application POST',async({page,lifeMock})=>{
 await review(page,lifeMock);lifeMock.applicationAbort=true;await page.locator('[data-action="submit-application"]').click();await expect.poll(()=>lifeMock.applicationCalls.length).toBe(1);await expect(page.locator('#toast')).toBeVisible();await expect(page.locator('.success-title')).toHaveCount(0);const nonce=lifeMock.applicationCalls[0].nonce;expect(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('modua.life.application')).nonce)).toBe(nonce);
 lifeMock.applicationAbort=false;await review(page,lifeMock);await page.locator('[data-action="submit-application"]').click();await expect(page.locator('.success-title')).toHaveText('신청을 접수했어요.');expect(lifeMock.applicationCalls).toHaveLength(1);expect(lifeMock.applicationRecords.size).toBe(1);await noContactHistory(page);
});

test('failed storage never displays a successful receipt or discards the review',async({page,lifeMock})=>{
 await review(page,lifeMock);lifeMock.applicationStatus=503;await page.locator('[data-action="submit-application"]').click();await expect(page.locator('#toast')).toBeVisible();await expect(page.locator('.success-title')).toHaveCount(0);await expect(page.locator('.dialog')).toContainText(name);expect(lifeMock.applicationRecords.size).toBe(0);await noContactHistory(page);expect(lifeMock.checkoutCalls).toHaveLength(0);
});

test('a delayed previous-member receipt cannot replace the current member screen',async({page,lifeMock})=>{
 await review(page,lifeMock);let release;lifeMock.applicationBarrier=new Promise(resolve=>release=resolve);try{await page.locator('[data-action="submit-application"]').click();await expect.poll(()=>lifeMock.applicationCalls.length).toBe(1);await page.getByRole('button',{name:'모두아 홈',exact:true}).click();lifeMock.memberPublicId=otherMockMemberId;await page.locator('.header [data-action="account"]').click();await expect(page.locator('.dialog')).toContainText('오늘도, 함께해요.');release();await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,50)));await expect(page.locator('.success-title')).toHaveCount(0);await expect(page.locator('.dialog')).not.toContainText(name);expect(await page.evaluate(()=>sessionStorage.getItem('modua.life.application'))).toBeNull();await noContactHistory(page);}finally{release();}
});

test('only the currently server-authorized member sees the administration entry',async({page,lifeMock})=>{
 lifeMock.authorized=true;await page.goto('/');await page.locator('.header [data-action="account"]').click();await expect(page.locator('.admin-entry')).toHaveCount(0);await page.getByRole('button',{name:'모두아 홈',exact:true}).click();lifeMock.adminAllowed=true;await page.locator('.header [data-action="account"]').click();await expect(page.locator('.admin-entry')).toHaveAttribute('href','/admin/');await page.getByRole('button',{name:'모두아 홈',exact:true}).click();lifeMock.adminAllowed=false;await page.locator('.header [data-action="account"]').click();await expect(page.locator('.admin-entry')).toHaveCount(0);
});

test('existing membership records remain readable without a new application or donation',async({page,lifeMock})=>{
 lifeMock.authorized=true;
 const id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 lifeMock.applicationRecords.set(id,{id,owner:mockMemberId,type:'existing',status:'received',version:1,createdAt:Date.now(),contact:{name,phone},units:1});
 await page.goto('/?entry=existing');
 await expect(page.locator('.dialog')).toContainText('현재 기획 중');
 await expect(page.locator('#applicationForm')).toHaveCount(0);
 await page.getByRole('button',{name:'기존 신청 내역',exact:true}).click();
 await expect(page.locator('.request-card')).toHaveCount(1);
 await page.locator('.request-card').click();
 await expect(page.locator('.dialog')).toContainText(name);
 await expect(page.locator('.dialog')).toContainText('기존 후원자 신청');
 await expect(page.locator('.dialog')).toContainText('접수 상태는 가입 계약이나 멤버십 개시 확정과 다릅니다.');
 await noContactHistory(page);
 expect(lifeMock.applicationCalls).toHaveLength(0);
 expect(lifeMock.checkoutCalls).toHaveLength(0);
});
