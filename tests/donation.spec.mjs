import { test as base, expect } from '@playwright/test';
import { createLifeMock, localOrigin, mockAttemptId } from './life-api-mock.mjs';

const test = base.extend({
  lifeMock: [async ({ context, page }, use) => {
    const mock = createLifeMock(), external = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
      if (await mock.handle(route)) return;
      if (new URL(route.request().url()).origin === localOrigin) return route.continue();
      external.push(route.request().url()); return route.abort('blockedbyclient');
    });
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }));
    await use(mock);
    expect(external, 'All external calls must be explicitly mocked, never continued').toEqual([]);
    expect(errors).toEqual([]);
  }, { auto: true }],
});


async function captureDonation(page, testInfo, name) {
  await page.evaluate(() => document.fonts.ready);
  const filename = testInfo.outputPath(name + '.png');
  await page.locator('.dialog').screenshot({ path: filename, animations: 'disabled' });
  await testInfo.attach(name, { path: filename, contentType: 'image/png' });
}

async function donorReview(page) {
  await page.goto('/');
  await page.locator('#ways [data-action="apply"][data-type="donor"]').click();
  await page.locator('.dialog [data-action="social"][data-provider="kakao"]').click();
  const form = page.locator('#applicationForm');
  await expect(form).toBeVisible();
  await expect(form.locator('[name="endAgree"]')).toHaveCount(0);
  await expect(form).not.toContainText(/단체계약|상조 비용|멤버십을 제공합니다/);
  await form.getByRole('textbox', { name: '이름', exact: true }).fill('화면검증');
  await form.getByRole('textbox', { name: '휴대전화', exact: true }).fill('01000000000');
  await expect(form.locator('#payDay')).toHaveJSProperty('readOnly', true);
  await expect(form.locator('#payDay')).toHaveValue('신청·결제일 기준 매월 같은 날');
  await expect(form.locator('select[name="payDay"]')).toHaveCount(0);
  await expect(form.locator('[name="payDay"]')).toHaveValue('GEF_DEFAULT');
  for (const key of ['ageAgree','privacyAgree','donationAgree','transferAgree']) await form.locator('[name="'+key+'"]').check();
  await form.getByRole('button', { name: '신청 내용 확인', exact: true }).click();
}

test('independent card donation sends consent once and never creates a funeral or membership application', async ({ page, lifeMock }, testInfo) => {
  lifeMock.checkoutDelayMs = 250;
  await donorReview(page);
  await page.locator('.dialog [data-action="save-request"]').click({ clickCount: 2 });
  await expect(page.locator('.success-title')).toContainText('결제 결과 확인 중');
  await captureDonation(page, testInfo, 'donation-pending');
  expect(lifeMock.checkoutCalls).toHaveLength(1);
  const sent = lifeMock.checkoutCalls[0];
  expect(sent).toMatchObject({ payment: 'card', payDay: 'GEF_DEFAULT', amount: 30000, name: '화면검증', phone: '01000000000' });
  expect(sent.consent.documents).toEqual(['eligibility-donor','collection-donor','donation','transfer-donor']);
  expect(sent.consent.version).toBe('2026-12-03.1');
  expect(sent.consent.version).toBe(await page.evaluate(()=>ModuaLegal.version));
  expect(Number.isNaN(Date.parse(sent.consent.acceptedAt))).toBe(false);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('modua.life.attempt')).attemptId)).toBe(mockAttemptId);
  await page.locator('.dialog [data-action="account"]').click();
  await expect(page.locator('.dialog')).not.toContainText('신청 가능');
  await page.locator('.dialog [data-action="eligibility"]').click();
  await expect(page.locator('[data-action="existing-apply"]')).toHaveCount(0);
  await expect(page.locator('.dialog')).toContainText('현재 기획 중');
  expect(lifeMock.applicationCalls).toHaveLength(0);
  expect(lifeMock.checkoutCalls).toHaveLength(1);
  await page.locator('.dialog [data-action="home"]').click();
  await page.goto('/?donation=' + mockAttemptId);
  lifeMock.statusOverride = 'PAID';
  await page.locator('[data-action="check-donation"]').click();
  await expect(page.locator('.success-title')).toContainText('첫 후원금 결제를 확인');
  await captureDonation(page, testInfo, 'donation-paid');
  await expect(page.locator('.dialog [data-action="eligibility"]')).toHaveCount(0);
  await page.locator('.dialog [data-action="donation-manage"]').click();
  await expect(page.locator('.dialog')).toContainText('첫 후원금 결제 확인');
  await expect(page.locator('.dialog')).not.toContainText(/단체계약|상조 비용|혜택 종료/);
  expect(lifeMock.checkoutCalls).toHaveLength(1);
  expect(lifeMock.applicationCalls).toHaveLength(0);
  await captureDonation(page, testInfo, 'donation-paid-management');
});

test('a forged paid return query cannot create a paid state', async ({ page, lifeMock }, testInfo) => {
  lifeMock.authorized = true; lifeMock.statusOverride = 'PENDING';
  await page.goto('/?donation=' + mockAttemptId + '&status=PAID');
  await expect(page.locator('.success-title')).toContainText('결제 결과 확인 중');
  await expect(page.locator('.dialog')).not.toContainText('첫 후원금 결제를 확인했어요.');
  expect(lifeMock.checkoutCalls).toHaveLength(0);
  await captureDonation(page, testInfo, 'forged-return-remains-pending');
});

for (const status of ['FAILED','CANCELLED']) {
  test(status + ' is shown from server evidence without automatically charging again', async ({ page, lifeMock }, testInfo) => {
    lifeMock.authorized = true; lifeMock.statusOverride = status;
    await page.goto('/?donation=' + mockAttemptId);
    await expect(page.locator('.success-title')).toContainText(status === 'FAILED' ? '결제가 완료되지' : '결제가 취소');
    await captureDonation(page, testInfo, 'donation-' + status.toLowerCase());
    await page.locator('[data-action="retry-donation"]').click();
    await expect(page.locator('#applicationForm')).toBeVisible();
    await expect(page.getByRole('textbox', { name: '이름', exact: true })).toHaveValue('화면검증');
    expect(lifeMock.checkoutCalls).toHaveLength(0);
    await captureDonation(page, testInfo, 'donation-' + status.toLowerCase() + '-restored-form');
  });
}

test('an interrupted checkout reads the same nonce and never retries the charge automatically', async ({ page, lifeMock }, testInfo) => {
  lifeMock.abortCheckout = true;
  await donorReview(page);
  await page.locator('.dialog [data-action="save-request"]').click();
  await expect(page.locator('.success-title')).toContainText('결제 결과 확인 중');
  await captureDonation(page, testInfo, 'interrupted-checkout-pending');
  expect(lifeMock.checkoutCalls).toHaveLength(1);
  expect(lifeMock.attemptLookups).toContain(lifeMock.checkoutCalls[0].nonce);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('modua.life.attempt')).attemptId)).toBe(mockAttemptId);
  lifeMock.statusOverride = 'PAID';
  await page.locator('[data-action="check-donation"]').click();
  await expect(page.locator('.success-title')).toContainText('첫 후원금 결제를 확인');
  expect(lifeMock.checkoutCalls).toHaveLength(1);
  await captureDonation(page, testInfo, 'interrupted-checkout-paid');
});

test('the previous browser-only sign-in flag cannot authorize donation evidence', async ({ page, lifeMock }, testInfo) => {
  await page.addInitScript(() => sessionStorage.setItem('modua.signedIn','1'));
  await page.goto('/?donation=' + mockAttemptId + '&status=PAID');
  await expect(page.locator('.dialog')).toContainText('카카오로 계속하기');
  await expect(page.locator('.dialog')).not.toContainText('첫 후원금 결제를 확인했어요.');
  expect(lifeMock.checkoutCalls).toHaveLength(0);
  await captureDonation(page, testInfo, 'donation-sign-in-required');
});

test('a purged request retains payment evidence and links to the foundation for ending support', async ({ page, lifeMock }, testInfo) => {
  lifeMock.authorized = true; lifeMock.statusOverride = 'PAID'; lifeMock.nullRequest = true; lifeMock.latestAttemptId = mockAttemptId;
  await page.goto('/');
  await page.locator('.header [data-action="account"]').click();
  await expect(page.locator('.dialog')).toContainText('첫 후원금 결제 확인');
  await page.locator('.dialog [data-action="donation-manage"]').click();
  await expect(page.getByRole('link', { name: '재단에 종료 요청', exact: true })).toHaveAttribute('href', 'mailto:info@gef.kr?subject=정기후원%20종료%20요청');
  await expect(page.locator('.dialog')).not.toContainText('후원 종료 반영');
  expect(lifeMock.checkoutCalls).toHaveLength(0);
  await captureDonation(page, testInfo, 'donation-foundation-contact');
});
