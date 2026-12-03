import { test as base, expect } from '@playwright/test';
import { createLifeMock, mockAttemptId } from './life-api-mock.mjs';

const localOrigin = 'http://127.0.0.1:4173';
const publicOrigin = 'https://life.modua.co.kr';

// Only the checked-out static site is reachable. Clipboard is kept in test memory.
const test = base.extend({
  localSiteAudit: [async ({ context, page }, use) => {
    const mock = createLifeMock();
    const externalRequests = [];
    const pageErrors = [];
    const failedResources = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) failedResources.push(response.status() + ' ' + response.url());
    });
    await context.route('**/*', async route => {
      if (await mock.handle(route)) return;
      if (new URL(route.request().url()).origin === localOrigin) return route.continue();
      externalRequests.push(route.request().url());
      return route.abort('blockedbyclient');
    });
    await page.addInitScript(() => {
      window.__copiedLinks = [];
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async value => { window.__copiedLinks.push(value); } },
      });
    });
    await use();
    expect(externalRequests, 'Consumer tests must never contact an external service').toEqual([]);
    expect(pageErrors, 'Consumer pages must have no uncaught JavaScript errors').toEqual([]);
    expect(failedResources, 'All requested static resources must load').toEqual([]);
  }, { auto: true }],
});

async function noHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    dialogs: [...document.querySelectorAll('.dialog')].map(dialog => dialog.scrollWidth - dialog.clientWidth),
  }));
  expect(overflow.document, 'Document has horizontal overflow').toBeLessThanOrEqual(1);
  for (const width of overflow.dialogs) expect(width, 'Dialog has horizontal overflow').toBeLessThanOrEqual(1);
}

async function capture(page, testInfo, name, fullPage = false) {
  await page.evaluate(() => document.fonts.ready);
  await page.locator('img').evaluateAll(images => Promise.all(images.map(image => {
    image.loading = 'eager';
    return image.decode().catch(() => {});
  })));
  const filename = testInfo.outputPath(name + '.png');
  await page.screenshot({ path: filename, fullPage, animations: 'disabled' });
  await testInfo.attach(name, { path: filename, contentType: 'image/png' });
}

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

async function fillSyntheticIdentity(page) {
  await page.locator('#applicationForm [name="name"]').fill('화면검증');
  await page.locator('#applicationForm [name="phone"]').fill('01000000000');
}

async function returnFromConsent(page, label = '신청서로 돌아가기') {
  await page.getByRole('button', { name: label, exact: true }).click();
  await expect(page.locator('#applicationForm')).toBeVisible();
}

test('home and all eight stories fit the consumer viewport', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.locator('.hero-slide')).toHaveCount(8);
  await expect(page.locator('.hero-controls')).toBeHidden();
  await expect(page.locator('.hero-slide.active')).toHaveAttribute('data-slide', '0');
  await noHorizontalOverflow(page);
  await capture(page, testInfo, 'home', true);

  const share = page.locator('.hero-slide.active .hero-share');
  await expect(share).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await share.hover();
  await expect(share).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');


  // Chromium-only protocol input; no DOM-dispatched synthetic touch events.
  // https://playwright.dev/docs/api/class-cdpsession
  // https://github.com/ChromeDevTools/devtools-protocol/blob/master/json/browser_protocol.json
  const touch = Boolean(testInfo.project.use.hasTouch);
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  testInfo.annotations.push({ type: 'input', description: touch ? 'Chromium CDP touch emulation (not a physical phone)' : 'Playwright desktop mouse' });
  await page.evaluate(() => {
    window.__heroInputAudit = [];
    const track = document.querySelector('#heroTrack');
    for (const type of ['pointerdown','pointerup','pointercancel']) {
      track.addEventListener(type, event => window.__heroInputAudit.push({
        type, pointerType: event.pointerType, trusted: event.isTrusted,
        x: event.clientX, y: event.clientY,
      }));
    }
  });

  try {
  for (let index = 0; index < 8; index++) {
    const active = page.locator('.hero-slide.active');
    await expect(active).toHaveAttribute('data-slide', String(index));
    await expect(active.locator('.hero-copy')).toBeVisible();
    await expect.poll(() => active.locator('.hero-photo').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await noHorizontalOverflow(page);
    const filename = testInfo.outputPath('story-' + index + '.png');
    await page.locator('.hero').screenshot({ path: filename, animations: 'disabled' });
    await testInfo.attach('story-' + index, { path: filename, contentType: 'image/png' });

    const hero = page.locator('#heroTrack');
    await hero.scrollIntoViewIfNeeded();
    const box = await hero.boundingBox();
    expect(box).not.toBeNull();
    const y = box.y + Math.min(90, box.height / 4);
    const x1 = box.x + box.width * 0.78, x2 = box.x + box.width * 0.22;
    if (touch) {
      const point = x => [{ id: 1, x, y, radiusX: 1, radiusY: 1, force: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(x1) }, { timeout: 5000 });
      for (let step = 1; step <= 8; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x1 + (x2 - x1) * step / 8) }, { timeout: 5000 });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, { timeout: 5000 });
    } else {
      await page.mouse.move(x1, y);
      await page.mouse.down();
      await page.mouse.move(x2, y, { steps: 8 });
      await page.mouse.up();
    }
  }
  await expect(page.locator('.hero-slide.active')).toHaveAttribute('data-slide', '0');

  } finally {
    if (cdp) await cdp.detach();
  }
  const events = await page.evaluate(() => window.__heroInputAudit);
  const pointerType = touch ? 'touch' : 'mouse';
  const actual = events.filter(event => event.pointerType === pointerType);
  expect(actual.filter(event => event.type === 'pointerdown')).toHaveLength(8);
  expect(actual.filter(event => event.type === 'pointerup')).toHaveLength(8);
  expect(actual.filter(event => event.type === 'pointercancel')).toHaveLength(0);
  expect(actual.every(event => event.trusted), 'Input must be generated by Chromium, not dispatchEvent').toBe(true);
  await testInfo.attach('hero-input-method', {
    body: JSON.stringify({ method: touch ? 'chromium-cdp-touch' : 'playwright-mouse', physicalDevice: false, events }),
    contentType: 'application/json',
  });
});

async function startAutoplayAudit(page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('.hero')).toBeInViewport({ ratio: 0.2 });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}

test('autoplay keeps wrapping through three complete cycles', async ({ page }, testInfo) => {
  await startAutoplayAudit(page);
  const active = page.locator('.hero-slide.active');
  const first = Number(await active.getAttribute('data-slide'));
  const sequence = [first];
  for (let step = 1; step <= 24; step++) {
    await page.clock.fastForward(8000);
    const expected = (first + step) % 8;
    await expect(active).toHaveAttribute('data-slide', String(expected));
    sequence.push(expected);
  }
  await testInfo.attach('autoplay-three-cycles', {
    body: JSON.stringify({ intervalMs: 8000, sequence }), contentType: 'application/json',
  });
});

test('autoplay resumes after pointer-opened dialogs and a manual swipe', async ({ page }) => {
  await startAutoplayAudit(page);
  const active = page.locator('.hero-slide.active');
  for (const selector of ['.hero-copy .btn', '.hero-share']) {
    const before = Number(await active.getAttribute('data-slide'));
    await active.locator(selector).click();
    await expect(page.locator('.dialog')).toBeVisible();
    await page.clock.fastForward(16000);
    await expect(active).toHaveAttribute('data-slide', String(before));
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await expect(page.locator('.dialog')).toHaveCount(0);
    await expect(active.locator(selector)).toBeFocused();
    await page.clock.fastForward(8000);
    await expect(active).toHaveAttribute('data-slide', String((before + 1) % 8));
  }

  const beforeSwipe = Number(await active.getAttribute('data-slide'));
  const box = await page.locator('#heroTrack').boundingBox();
  const y = box.y + Math.min(90, box.height / 4);
  await page.mouse.move(box.x + box.width * 0.78, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.22, y, { steps: 8 });
  await page.mouse.up();
  await expect(active).toHaveAttribute('data-slide', String((beforeSwipe + 1) % 8));
  await page.clock.fastForward(8000);
  await expect(active).toHaveAttribute('data-slide', String((beforeSwipe + 1) % 8));
  await page.clock.fastForward(8000);
  await expect(active).toHaveAttribute('data-slide', String((beforeSwipe + 2) % 8));
});

test('autoplay respects keyboard focus and resumes when focus leaves the hero', async ({ page }) => {
  await startAutoplayAudit(page);
  const active = page.locator('.hero-slide.active');
  const before = Number(await active.getAttribute('data-slide'));
  await active.locator('.hero-copy .btn').focus();
  await page.keyboard.press('Tab');
  await expect(active.locator('.hero-share')).toBeFocused();
  await page.clock.fastForward(16000);
  await expect(active).toHaveAttribute('data-slide', String(before));
  await page.keyboard.press('Tab');
  await page.clock.fastForward(8000);
  await expect(active).toHaveAttribute('data-slide', String((before + 1) % 8));
});

test('normal application keeps identity, units and consent choices', async ({ page }, testInfo) => {
  await openApplication(page, 'normal');
  await fillSyntheticIdentity(page);
  const form = page.locator('#applicationForm');
  await form.locator('[name="units"]').selectOption('2');
  for (const name of ['ageAgree', 'privacyAgree', 'transferAgree']) await form.locator('[name="' + name + '"]').check();
  await noHorizontalOverflow(page);
  await capture(page, testInfo, 'normal-application');

  await form.locator('[data-legal="collection-normal"]').click();
  await expect(page.locator('.dialog')).toContainText('개인정보 수집·이용 동의');
  await noHorizontalOverflow(page);
  await returnFromConsent(page);
  await expect(form.locator('[name="name"]')).toHaveValue('화면검증');
  await expect(form.locator('[name="phone"]')).toHaveValue('01000000000');
  await expect(form.locator('[name="units"]')).toHaveValue('2');
  await expect(form.locator('[name="privacyAgree"]')).toBeChecked();

  await form.locator('[name="privacyAgree"]').uncheck();
  await form.locator('[data-legal="collection-normal"]').click();
  await returnFromConsent(page);
  await expect(form.locator('[name="privacyAgree"]')).not.toBeChecked();
  await form.locator('[name="privacyAgree"]').check();
  await form.getByRole('button', { name: '신청 내용 확인', exact: true }).click();
  await expect(page.locator('.dialog .form-summary')).toContainText('36,000원');
  await expect(page.locator('.dialog .form-summary')).toContainText('9,000,000원');
  await expect(page.locator('.dialog .form-summary')).toContainText('36,000P');
  await page.locator('.dialog [data-legal="transfer-normal"]').click();
  await page.getByRole('button', { name: '신청 내용으로 돌아가기', exact: true }).click();
  await noHorizontalOverflow(page);
  await capture(page, testInfo, 'normal-review');
  await expect(page.locator('.dialog [data-action="save-request"]')).toHaveCount(0);
  await expect(page.locator('.dialog [data-action="submit-application"]')).toBeVisible();
  await expect(page.locator('.dialog')).toContainText('가입 계약과 멤버십 개시는 접수 후 별도로 확정됩니다.');
});

test('donor application preserves custom amount and payment selections', async ({ page }, testInfo) => {
  await openApplication(page, 'donor');
  await fillSyntheticIdentity(page);
  const form = page.locator('#applicationForm');
  await form.locator('[data-amount="custom"]').click();
  await form.locator('[name="customAmount"]').fill('35000');
  await expect(form.locator('[data-payment="bank"]')).toBeDisabled();
  await expect(form.locator('[data-payment="bank"]')).toContainText('준비 중');
  await form.locator('[data-payment="card"]').click();
  await expect(form.locator('#payDay')).toHaveJSProperty('readOnly', true);
  await expect(form.locator('#payDay')).toHaveValue('GEF 기본 청구일');
  await form.locator('[name="ageAgree"]').check();
  await form.locator('[name="privacyAgree"]').check();
  await form.locator('[data-legal="donation"]').click();
  await expect(page.locator('.dialog')).toContainText('정기후원·환불 기준');
  await noHorizontalOverflow(page);
  await capture(page, testInfo, 'donation-consent');
  await returnFromConsent(page);
  await expect(form.locator('[name="customAmount"]')).toHaveValue('35000');
  await expect(form.locator('[name="payment"]')).toHaveValue('card');
  await expect(form.locator('[name="payDay"]')).toHaveValue('GEF_DEFAULT');
  await expect(form.locator('[name="donationAgree"]')).not.toBeChecked();
  // A stale or manipulated bank value must never reach the donor review.
  await form.locator('[name="payment"]').evaluate(input => { input.value = 'bank'; });
  for (const name of ['donationAgree', 'transferAgree']) await form.locator('[name="' + name + '"]').check();
  await form.getByRole('button', { name: '신청 내용 확인', exact: true }).click();
  await expect(page.locator('.dialog .form-summary')).toContainText('35,000원');
  await expect(page.locator('.dialog .form-summary')).toContainText('신용·체크카드');
  await expect(page.locator('.dialog .form-summary')).not.toContainText('계좌 자동이체');
  await expect(page.locator('.dialog .form-summary')).toContainText('GEF 기본 청구일');
  await noHorizontalOverflow(page);
  await capture(page, testInfo, 'donation-review');
  await page.locator('.dialog [data-action="save-request"]').click();
  await expect(page.locator('.success-title')).toContainText('결제 결과 확인 중');
  await page.locator('.dialog [data-action="account"]').click();
  await page.locator('.dialog [data-action="eligibility"]').click();
  await expect(page.locator('.dialog [data-action="existing-apply"]')).toBeEnabled();
  await expect(page.locator('.dialog [data-action="existing-apply"]')).toHaveText('후원 내역 확인 요청');
  await expect(page.locator('.dialog')).toContainText('후원 내역 확인 전');
});

test('existing donors keep membership consent without a duplicate donation form', async ({ page }, testInfo) => {
  await openApplication(page, 'existing');
  await fillSyntheticIdentity(page);
  const form = page.locator('#applicationForm');
  await expect(form.locator('[name="customAmount"]')).toHaveCount(0);
  await expect(form.locator('[name="payment"]')).toHaveCount(0);
  await form.locator('[name="endAgree"]').check();
  await form.locator('[data-legal="membership"]').click();
  await expect(page.locator('.dialog')).toContainText('멤버십 이용기준');
  await noHorizontalOverflow(page);
  await returnFromConsent(page);
  await expect(form.locator('[name="endAgree"]')).toBeChecked();
  await form.locator('[name="endAgree"]').uncheck();
  await form.locator('[data-legal="membership"]').click();
  await returnFromConsent(page);
  await expect(form.locator('[name="endAgree"]')).not.toBeChecked();
  await expect(form.locator('[name="name"]')).toHaveValue('화면검증');
  await noHorizontalOverflow(page);
  await capture(page, testInfo, 'existing-donor-application');
});

test('benefits direct entry opens the detail and a usable share fallback', async ({ page }, testInfo) => {
  await page.goto('/stories/benefits/');
  await expect(page.locator('.dialog')).toContainText('내 일상에 맞는 혜택.');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', publicOrigin + '/stories/benefits/');
  await noHorizontalOverflow(page);
  await capture(page, testInfo, 'benefits-detail');
  await page.locator('.dialog [data-action="share"]').click();
  await expect(page.locator('.dialog')).toContainText('좋은 이야기는 함께.');
  await expect(page.getByRole('textbox', { name: '공유 링크' })).toHaveValue(publicOrigin + '/stories/benefits/');
  await page.getByRole('button', { name: '링크 복사', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__copiedLinks)).toEqual([publicOrigin + '/stories/benefits/']);
  await expect(page.locator('#toast')).toContainText('링크를 복사했어요.');
  await noHorizontalOverflow(page);
  await capture(page, testInfo, 'benefits-share-fallback');
});

test('search preserves its query across detail back, forward and escaped input', async ({ page }, testInfo) => {
  await page.goto('/');
  const headerSearch=page.locator('.header-actions [data-action="search"]');
  if(await headerSearch.isVisible())await headerSearch.click();
  else {await page.getByRole('button',{name:'메뉴 열기',exact:true}).click();await page.locator('.dialog [data-action="search"]').click();}
  const input=page.locator('#serviceSearch');
  await input.fill('헬스케어');
  await expect(page.locator('.search-result')).toHaveCount(1);
  await page.locator('.search-result').click();
  await page.getByRole('button',{name:'뒤로가기',exact:true}).click();
  await expect(input).toHaveValue('헬스케어');
  await expect(page.locator('.search-result')).toHaveCount(1);
  await page.locator('.search-result').click();
  await page.goBack();
  await expect(input).toHaveValue('헬스케어');
  await page.goForward();
  await expect(page.locator('.dialog')).toContainText('헬스케어');
  await page.goBack();
  await expect(input).toHaveValue('헬스케어');
  await noHorizontalOverflow(page);
  await capture(page,testInfo,'search-restored');
  const special='"><img src=x onerror=alert(1)>';
  await input.fill(special);
  await expect(page.locator('.search-result')).toHaveCount(0);
  await page.goBack();
  await page.goForward();
  await expect(input).toHaveValue(special);
  await expect(page.locator('#searchResults img')).toHaveCount(0);
  await expect(page.locator('.empty-state')).toBeVisible();
});
