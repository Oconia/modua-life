import {fillConsultationIdentity} from './synthetic-applicant.mjs';
import { test as base, expect } from '@playwright/test';
import { createLifeMock, localOrigin, mockAttemptId, mockMemberId, otherMockMemberId } from './life-api-mock.mjs';

const test = base.extend({
  lifeMock: [async ({ context, page }, use) => {
    const mock = createLifeMock(), external = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
      if (await mock.handle(route)) return;
      if (new URL(route.request().url()).origin === localOrigin) return route.continue();
      external.push(new URL(route.request().url()).origin);
      return route.abort('blockedbyclient');
    });
    await use(mock);
    expect(external, 'Privacy checks must never contact a production service').toEqual([]);
    expect(errors, 'Privacy checks must not produce uncaught application errors').toEqual([]);
  }, { auto: true }],
});

const marker = '합성검수A';
const phone = '01000000000';
async function openForm(page, mock, type = 'normal') {
  mock.authorized = true;
  await page.goto('/');
  await page.locator('#ways [data-action="apply"][data-type="normal"]').click();
  await expect(page.locator('#applicationForm')).toBeVisible();
}
async function fillReview(page, type = 'normal') {
  const form = page.locator('#applicationForm');
  await form.locator('[name="name"]').fill(marker);
  await form.locator('[name="phone"]').fill(phone);
  await fillConsultationIdentity(form);
  for (const name of ['ageAgree','privacyAgree',...(type === 'existing' ? ['endAgree'] : []),'transferAgree']) await form.locator('[name="'+name+'"]').check();
  await form.getByRole('button', { name: '신청 내용 확인', exact: true }).click();
  await expect(page.locator('.dialog')).toContainText(marker);
}
async function historyHasNoContactData(page) {
  const serialized = await page.evaluate(() => JSON.stringify(history.state));
  for (const value of [marker, phone, 'privacyAgree', 'acceptedAt', 'consent_documents']) expect(serialized).not.toContain(value);
  expect(await page.evaluate(() => history.state.layers.every(layer => !('data' in layer)))).toBe(true);
}
async function goBackToOldForm(page) {
  await page.goBack();
  const checked = page.waitForResponse(response => response.url().endsWith('/api/life/session'));
  await page.goBack();
  await checked;
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  await expect(page.locator('#applicationForm')).toHaveCount(0);
  await expect(page.locator('#overlayRoot')).not.toContainText(marker);
}

for (const type of ['normal']) {
  test(type + ' review retains input without pretending an application was saved', async ({ page, lifeMock }) => {
    await openForm(page, lifeMock, type);
    const form = page.locator('#applicationForm');
    await form.locator('[name="name"]').fill(marker);
    await form.locator('[name="phone"]').fill(phone);
  await fillConsultationIdentity(form);
    await form.locator('[data-legal="collection-'+type+'"]').click();
    await historyHasNoContactData(page);
    await page.getByRole('button', { name: '신청서로 돌아가기', exact: true }).click();
    await expect(form.locator('[name="name"]')).toHaveValue(marker);
    await fillReview(page, type);
    await historyHasNoContactData(page);
    await expect(page.locator('.dialog [data-action="save-request"]')).toHaveCount(0);
    await expect(page.locator('.dialog [data-action="submit-application"]')).toBeVisible();
    expect(lifeMock.applicationCalls).toHaveLength(0);
    await expect(page.locator('.dialog')).not.toContainText('신청서를 저장했어요');
    expect(lifeMock.checkoutCalls).toHaveLength(0);
  });
}

test('unconfirmed points and application records never become zero balances or invented transactions', async ({ page, lifeMock }) => {
  lifeMock.authorized = true;
  await page.goto('/');
  await page.locator('.header [data-action="account"]').click();
  await expect(page.locator('.account-card').first().locator('strong')).toHaveText('확인 전');
  await expect(page.locator('.account-card').nth(1)).not.toContainText(/\d+건/);
  await page.locator('.dialog [data-action="wallet"]').click();
  await expect(page.locator('.balance-card strong')).toHaveText('확인 전');
  await expect(page.getByRole('button', { name: '단체 후원하기', exact: true })).toBeDisabled();
  await expect(page.locator('.wallet-row, #pointForm')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '포인트 문의', exact: true })).toHaveAttribute('href', 'tel:16610068');
  await page.getByRole('button', { name: '뒤로가기', exact: true }).click();
  await page.locator('.dialog [data-action="requests"]').click();
  await expect(page.locator('.dialog').getByRole('link', { name: '가입 문의', exact: true })).toHaveAttribute('href', 'tel:16610068');
  await expect(page.locator('.dialog')).not.toContainText('신청서 저장');
  expect(lifeMock.checkoutCalls).toHaveLength(0);
});

test('a different authenticated member cannot reuse an earlier draft or private history entry', async ({ page, lifeMock }) => {
  await openForm(page, lifeMock);
  await fillReview(page);
  await page.getByRole('button', { name: '모두아 홈', exact: true }).click();
  lifeMock.memberPublicId = otherMockMemberId;
  lifeMock.profile = { name: '합성검수B', phone: '01011111111' }; lifeMock.memberProfile={name:'합성검수B',phone:'01011111111'};
  await page.locator('.header [data-action="account"]').click();
  await expect(page.locator('.dialog')).toContainText('오늘도, 함께해요.');
  await historyHasNoContactData(page);
  await goBackToOldForm(page);
  await page.locator('#ways [data-action="apply"][data-type="normal"]').click();
  await expect(page.locator('#applicationForm [name="name"]')).toHaveValue('합성검수B');
  await expect(page.locator('#applicationForm [name="phone"]')).toHaveValue('01011111111');
  await expect(page.locator('#applicationForm [name="privacyAgree"]')).not.toBeChecked();
});

for (const logoutStatus of [200,503]) {
  test('logout status '+logoutStatus+' clears local contact data and invalidates old private history', async ({ page, lifeMock }) => {
    await openForm(page, lifeMock);
    await fillReview(page);
    await page.getByRole('button', { name: '모두아 홈', exact: true }).click();
    await page.locator('.header [data-action="account"]').click();
    lifeMock.logoutStatus = logoutStatus;
    await page.locator('.dialog [data-action="logout"]').click();
    await expect(page.locator('.dialog')).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem('modua.life.attempt'))).toBeNull();
    if (logoutStatus !== 200) await expect(page.locator('#toast')).toContainText('개인정보를 지웠습니다');
    await goBackToOldForm(page);
    expect(lifeMock.checkoutCalls).toHaveLength(0);
  });
}

test('public detail back and forward retain scroll and expanded content without overwriting the target entry', async ({ page }) => {
  await page.goto('/stories/normal/');
  const dialog = page.locator('.dialog');
  await dialog.locator('details').first().locator('summary').click();
  await dialog.evaluate(element => { element.scrollTop = 480; });
  const before = await dialog.evaluate(element => element.scrollTop);
  expect(before).toBeGreaterThan(100);
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await page.goForward();
  await expect(dialog.locator('details').first()).toHaveAttribute('open','');
  await expect.poll(() => dialog.evaluate(element => element.scrollTop)).toBe(before);
  expect(await page.evaluate(() => history.state.layers.at(-1).kind)).toBe('story');
});

test('an authorized response without a valid member identifier cannot open private views', async ({ page, lifeMock }) => {
  lifeMock.authorized = true;
  lifeMock.memberPublicId = 'not-a-member-id';
  await page.goto('/');
  await page.locator('.header [data-action="account"]').click();
  await expect(page.locator('.dialog .social-btn')).toHaveCount(3);
  await expect(page.locator('.account-grid')).toHaveCount(0);
});

test('a verified own attempt survives an old pointer while another member cannot inherit it', async ({ page, lifeMock }) => {
  lifeMock.authorized = true;
  lifeMock.latestAttemptId = mockAttemptId;
  await page.addInitScript(id => { if(!sessionStorage.getItem('modua.life.attempt'))sessionStorage.setItem('modua.life.attempt', id); }, mockAttemptId);
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => { try{return JSON.parse(sessionStorage.getItem('modua.life.attempt')).memberPublicId;}catch{return null;} })).toBe(mockMemberId);
  await page.locator('.header [data-action="account"]').click();
  await expect(page.locator('.dialog')).toContainText('첫 후원금 결제 확인');
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('modua.life.attempt')).memberPublicId)).toBe(mockMemberId);
  const previousLookups = lifeMock.attemptLookups.length;
  lifeMock.memberPublicId = otherMockMemberId;
  lifeMock.latestAttemptId = null;
  await page.goto('/');
  await page.locator('.header [data-action="account"]').click();
  await expect(page.locator('.account-card').nth(2).locator('strong')).toHaveText('확인 전');
  expect(lifeMock.attemptLookups).toHaveLength(previousLookups);
});

test('a delayed previous-member payment lookup cannot replace the current member view', async ({ page, lifeMock }) => {
  lifeMock.authorized = true;
  await page.goto('/?donation='+mockAttemptId);
  await expect(page.locator('.success-title')).toContainText('첫 후원금');
  let release;
  lifeMock.attemptBarrier = new Promise(resolve => { release = resolve; });
  const started = page.waitForRequest(request => request.url().endsWith('/api/life/attempts/'+mockAttemptId));
  const finished = page.waitForResponse(response => response.url().endsWith('/api/life/attempts/'+mockAttemptId));
  try {
    await page.locator('[data-action="check-donation"]').click();
    await started;
    lifeMock.memberPublicId = otherMockMemberId;
    lifeMock.latestAttemptId = null;
    await page.getByRole('button', { name: '모두아 홈', exact: true }).click();
    await page.locator('.header [data-action="account"]').click();
    await expect(page.locator('.dialog')).toContainText('오늘도, 함께해요.');
    release();
    await finished;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    await expect(page.locator('.success-title')).toHaveCount(0);
    await expect(page.locator('.account-card').nth(2).locator('strong')).toHaveText('확인 전');
    await historyHasNoContactData(page);
  } finally { release(); }
  expect(lifeMock.memberPublicId).not.toBe(mockMemberId);
  expect(lifeMock.checkoutCalls).toHaveLength(0);
});

test('saved membership continuation becomes guidance without new identity collection', async ({ page, lifeMock }) => {
  lifeMock.authorized=true;
  await page.addInitScript(() => sessionStorage.setItem('modua.life.continue', JSON.stringify({kind:'apply',type:'existing'})));
  await page.goto('/?lifeReturn=login');
  await expect(page.locator('.dialog')).toContainText('현재 기획 중');
  await expect(page.locator('#applicationForm')).toHaveCount(0);
  await expect(page.locator('.dialog input')).toHaveCount(0);
  await historyHasNoContactData(page);
  expect(lifeMock.applicationCalls).toHaveLength(0);
  expect(lifeMock.checkoutCalls).toHaveLength(0);
});
