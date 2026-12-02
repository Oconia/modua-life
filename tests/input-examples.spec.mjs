import { test as base, expect } from '@playwright/test';
import { createLifeMock, mockAttemptId } from './life-api-mock.mjs';

const localOrigin = 'http://127.0.0.1:4173';

// These checks exercise local forms only; they never submit an application or payment.
const test = base.extend({
  isolatedForms: [async ({ context, page }, use) => {
    const mock = createLifeMock();
    const externalRequests = [];
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await context.route('**/*', async route => {
      if (await mock.handle(route)) return;
      if (new URL(route.request().url()).origin === localOrigin) return route.continue();
      externalRequests.push(route.request().url());
      return route.abort('blockedbyclient');
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    });
    await use();
    expect(externalRequests, 'Input checks must not contact external services').toEqual([]);
    expect(pageErrors, 'Input dialogs must not throw JavaScript errors').toEqual([]);
  }, { auto: true }],
});

async function openApplication(page, type) {
  await page.goto('/');
  const entry = type === 'existing'
    ? page.getByRole('button', { name: '이미 후원하고 있어요', exact: true })
    : page.locator('#ways [data-action="apply"][data-type="' + type + '"]');
  await entry.click();
  await page.locator('.dialog [data-action="social"][data-provider="kakao"]').click();
  if (type === 'existing') {
    await expect(page.locator('.dialog [data-action="existing-apply"]')).toBeVisible();
    await page.goto('/?donation=' + mockAttemptId);
    await expect(page.locator('.success-title')).toContainText('첫 후원금');
    await page.locator('.dialog [data-action="home"]').click();
    await page.getByRole('button', { name: '이미 후원하고 있어요', exact: true }).click();
    await page.locator('.dialog [data-action="existing-apply"]').click();
  }
  await expect(page.locator('#applicationForm')).toBeVisible();
}

async function placeholderFits(field) {
  const sizes = await field.evaluate(input => {
    const style = getComputedStyle(input);
    const sample = document.createElement('span');
    sample.textContent = input.placeholder;
    Object.assign(sample.style, {
      position: 'fixed', left: '-10000px', whiteSpace: 'pre',
      fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight,
      fontStyle: style.fontStyle, fontStretch: style.fontStretch,
      letterSpacing: style.letterSpacing,
    });
    document.body.appendChild(sample);
    const text = sample.getBoundingClientRect().width;
    sample.remove();
    return {
      text,
      available: input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    };
  });
  expect(sizes.text, 'The input example must fit without clipping').toBeLessThanOrEqual(sizes.available + 1);
}

async function captureDialog(page, testInfo, name) {
  await page.evaluate(() => document.fonts.ready);
  const filename = testInfo.outputPath(name + '.png');
  await page.locator('.dialog').screenshot({ path: filename, animations: 'disabled' });
  await testInfo.attach(name, { path: filename, contentType: 'image/png' });
}

for (const type of ['normal', 'donor', 'existing']) {
  test(type + ' identity examples are blank, accessible and preserved after consent', async ({ page }, testInfo) => {
    await openApplication(page, type);
    const form = page.locator('#applicationForm');
    const name = form.getByRole('textbox', { name: '이름', exact: true });
    const phone = form.getByRole('textbox', { name: '휴대전화', exact: true });
    await expect(name).toHaveValue('');
    await expect(phone).toHaveValue('');
    await expect(name).toHaveAttribute('placeholder', '이름 · 예: 홍길동');
    await expect(phone).toHaveAttribute('placeholder', '휴대전화 · 예: 010-1234-5678');
    await placeholderFits(name);
    await placeholderFits(phone);
    await captureDialog(page, testInfo, type + '-input-examples');

    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 740 });
    await placeholderFits(name);
    await placeholderFits(phone);
    const overflow = await page.locator('.dialog').evaluate(dialog => dialog.scrollWidth - dialog.clientWidth);
    expect(overflow, 'The narrow mobile form must not overflow horizontally').toBeLessThanOrEqual(1);
    await page.setViewportSize(viewport);

    await name.fill('화면검증');
    await phone.fill('1234');
    expect(await phone.evaluate(input => input.validity.patternMismatch)).toBe(true);
    await phone.fill('01012345678');
    await form.locator('[data-legal="collection-' + type + '"]').click();
    await page.getByRole('button', { name: '신청서로 돌아가기', exact: true }).click();
    await expect(name).toHaveValue('화면검증');
    await expect(phone).toHaveValue('01012345678');
    await expect(name).toHaveAttribute('placeholder', '이름 · 예: 홍길동');
    await expect(phone).toHaveAttribute('placeholder', '휴대전화 · 예: 010-1234-5678');
  });
}

test('custom donation and point examples preserve their numeric limits', async ({ page }, testInfo) => {
  await openApplication(page, 'donor');
  const form = page.locator('#applicationForm');
  await form.locator('[data-amount="custom"]').click();
  const amount = form.getByRole('spinbutton', { name: '직접 입력 후원금액' });
  await expect(amount).toHaveValue('');
  await expect(amount).toHaveAttribute('placeholder', '예: 50,000원 (3만원 이상)');
  await expect(amount).toHaveAttribute('inputmode', 'numeric');
  await placeholderFits(amount);
  await amount.fill('29000');
  expect(await amount.evaluate(input => input.validity.rangeUnderflow)).toBe(true);
  await amount.fill('35000');
  expect(await amount.evaluate(input => input.checkValidity())).toBe(true);
  await amount.clear();
  await captureDialog(page, testInfo, 'custom-donation-example');

  await page.locator('.dialog [data-action="home"]').click();
  await page.locator('.header [data-action="account"]').click();
  await page.locator('.dialog [data-action="wallet"]').click();
  await page.locator('.dialog [data-action="point-donate"]').click();
  const points = page.getByRole('spinbutton', { name: '후원할 포인트', exact: true });
  await expect(points).toHaveValue('');
  await expect(points).toHaveAttribute('placeholder', '포인트 · 예: 5,000P');
  await expect(points).toHaveAttribute('inputmode', 'numeric');
  await placeholderFits(points);
  const maximum = Number(await points.getAttribute('max'));
  await points.fill(String(maximum + 1));
  expect(await points.evaluate(input => input.validity.rangeOverflow)).toBe(true);
  await points.fill(String(Math.min(5000, maximum)));
  expect(await points.evaluate(input => input.checkValidity())).toBe(true);
  await points.clear();
  await captureDialog(page, testInfo, 'point-donation-example');
});

test('search example fits the viewport and the share link stays a real readonly URL', async ({ page }, testInfo) => {
  await page.goto('/');
  const activate = locator => testInfo.project.use.hasTouch ? locator.tap() : locator.click();
  const headerSearch = page.locator('.header [data-action="search"]');
  if (await headerSearch.isVisible()) await activate(headerSearch);
  else {
    await activate(page.locator('.header [data-action="menu"]'));
    await activate(page.locator('.dialog [data-action="search"]'));
  }
  const search = page.getByRole('searchbox', { name: '서비스 검색', exact: true });
  await expect(search).toHaveValue('');
  await expect(search).toHaveAttribute('placeholder', '검색 · 예: 상조, 포인트');
  await placeholderFits(search);
  await captureDialog(page, testInfo, 'search-input-example');
  await search.fill('포인트');
  await expect(page.locator('#searchResults')).toContainText('포인트');
  await page.locator('.dialog [data-action="home"]').click();
  await page.locator('.hero-slide.active .hero-share').click();
  const sharedUrl = page.getByRole('textbox', { name: '공유 링크', exact: true });
  await expect(sharedUrl).toHaveJSProperty('readOnly', true);
  await expect(sharedUrl).toHaveValue('https://life.modua.co.kr/stories/normal/');
});

test('mobile menu search returns to the menu without adding a fragment', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.header [data-action="menu"]').click();
  await page.locator('.dialog [data-action="search"]').click();
  await expect(page.getByRole('searchbox', { name: '서비스 검색', exact: true })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(page.locator('.dialog .mobile-menu-links')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
});
