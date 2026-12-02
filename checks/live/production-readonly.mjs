import { test as base, expect } from '@playwright/test';
import { createReadOnlyProxy } from './readonly-network.mjs';
const allowed=new Set(['https://life.modua.co.kr','https://media.modua.co.kr']);
const test=base.extend({
 qaProxy:[async({},use)=>{const proxy=await createReadOnlyProxy();try{await use(proxy);}finally{await proxy.close();}},{scope:'worker'}],
 browser:[async({playwright,qaProxy},use)=>{const browser=await playwright.chromium.launch({proxy:{server:qaProxy.server,bypass:'<-loopback>'},args:['--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp']});try{await use(browser);}finally{await browser.close();}},{scope:'worker'}],
 audit:[async({context,page,qaProxy},use,testInfo)=>{
 const blocked=[],errors=[],failed=[],before=qaProxy.snapshot();
 expect((await context.cookies()).length,'Each test starts without a user session').toBe(0);
 const observe=surface=>{
  surface.on('pageerror',error=>errors.push(error.message));
  surface.on('response',response=>{const url=new URL(response.url());if(allowed.has(url.origin)&&response.status()>=400)failed.push({path:url.pathname,status:response.status()});});
 };
 observe(page);context.on('page',observe);
 await context.routeWebSocket('**/*',socket=>{blocked.push({method:'WEBSOCKET',reason:'read-only QA'});socket.close({code:1008,reason:'Read-only QA'});});
 await context.route('**/*',route=>{const request=route.request(),url=new URL(request.url());if(!allowed.has(url.origin)||!['GET','HEAD','OPTIONS'].includes(request.method())){blocked.push({method:request.method(),origin:url.origin,path:url.pathname});return route.abort('blockedbyclient');}return route.continue();});
 try{await use();}finally{
 const after=qaProxy.snapshot(),proxy={deniedTunnels:after.deniedTunnels-before.deniedTunnels,deniedPlainHttp:after.deniedPlainHttp-before.deniedPlainHttp};
 await testInfo.attach('read-only-network-audit',{body:JSON.stringify({blocked,errors,failed,proxy,mockedResponses:0,userBrowser:false,freshAnonymousContext:true,tlsCertificateValidation:true,requestBodiesHeadersCookiesRecorded:false}),contentType:'application/json'});
 expect(proxy,'Unexpected egress was blocked before upstream; distinguish proxy policy denials from product HTTP failures').toEqual({deniedTunnels:0,deniedPlainHttp:0});
 expect(blocked,'External/write/WebSocket attempts are blocked and fail QA').toEqual([]);
 expect(errors,'No uncaught production JavaScript errors').toEqual([]);
 expect(failed,'Actual production resources must load').toEqual([]);
 }
 },{auto:true}]});
async function capture(page,testInfo,name,fullPage=false){await page.evaluate(()=>document.fonts.ready);await page.locator('img').evaluateAll(images=>Promise.all(images.map(image=>{image.loading='eager';return image.decode().catch(()=>{});})));const path=testInfo.outputPath(name+'.png');await page.screenshot({path,fullPage,animations:'disabled'});await testInfo.attach(name,{path,contentType:'image/png'});}
async function fits(page){const widths=await page.evaluate(()=>({document:document.documentElement.scrollWidth-document.documentElement.clientWidth,dialogs:[...document.querySelectorAll('.dialog')].map(x=>x.scrollWidth-x.clientWidth)}));expect(widths.document).toBeLessThanOrEqual(1);for(const width of widths.dialogs)expect(width).toBeLessThanOrEqual(1);}
async function openSearch(page){const search=page.locator('.header-actions [data-action="search"]');const viaMenu=!(await search.isVisible());if(!viaMenu)await search.click();else{await page.getByRole('button',{name:'메뉴 열기',exact:true}).click();await page.locator('.dialog [data-action="search"]').click();}await expect(page.locator('#serviceSearch')).toBeVisible();return viaMenu;}
test('anonymous live session and public home',async({page},testInfo)=>{
 await page.goto('/');await expect(page.locator('script[src="/app.js?v=19"]')).toHaveCount(1);await expect(page.locator('script[src="/life-api.js?v=17"]')).toHaveCount(1);await expect(page.locator('#heroTrack a.hero-title-link[href^="/stories/"]')).toHaveCount(8);await expect(page.locator('.hero-slide')).toHaveCount(8);await expect(page.locator('.hero-slide.active')).toHaveCount(1);
 const readiness=await page.evaluate(async()=>{const s=await window.ModuaLifeAPI.session();const response=await fetch('https://media.modua.co.kr/api/life/session',{method:'GET',credentials:'include',mode:'cors',cache:'no-store',referrerPolicy:'no-referrer'});if(!response.ok)throw new Error('Session contract HTTP '+response.status);const contract=await response.json();return {configured:s.configured,authorized:s.authorized,memberPublicId:s.memberPublicId===null?null:'unexpected-non-null',regularReady:s.regularReady,billingDaySupported:s.billingDaySupported,billingSchedule:contract.billingSchedule};});
 expect(readiness).toEqual({configured:true,authorized:false,memberPublicId:null,regularReady:true,billingDaySupported:false,billingSchedule:'GEF_DEFAULT'});
 await testInfo.attach('anonymous-ready-flags',{body:JSON.stringify(readiness),contentType:'application/json'});
 await fits(page);await capture(page,testInfo,'live-home',true);
});
test('search query and results survive detail back navigation',async({page},testInfo)=>{
 await page.goto('/');await openSearch(page);const search=page.locator('#serviceSearch');await search.fill('헬스케어');await expect(page.locator('.search-result')).toHaveCount(1);await capture(page,testInfo,'search-before');
 await page.locator('.search-result').click();await expect(page.locator('.dialog [data-action="share"]')).toBeVisible();await page.getByRole('button',{name:'뒤로가기',exact:true}).click();await expect(search).toBeVisible();await capture(page,testInfo,'search-after');
 await expect(search).toHaveValue('헬스케어');await expect(page.locator('.search-result')).toHaveCount(1);await fits(page);
 await page.locator('.search-result').click();await page.goBack();await expect(search).toHaveValue('헬스케어');
});
test('live details share entry and return retain expanded content',async({page},testInfo)=>{
 await page.goto('/stories/normal/');const dialog=page.locator('.dialog');await expect(dialog).toBeVisible();const details=dialog.locator('details').first();await details.locator('summary').click();await expect(details).toHaveAttribute('open','');
 await dialog.locator('[data-action="share"]').click();await expect(page.getByRole('textbox',{name:'공유 링크'})).toHaveValue('https://life.modua.co.kr/stories/normal/');await fits(page);await capture(page,testInfo,'live-share');
 await page.getByRole('button',{name:'뒤로가기',exact:true}).click();await expect(page.locator('.dialog details').first()).toHaveAttribute('open','');await fits(page);await capture(page,testInfo,'live-detail-return');
});
test('live four-page brochure paging and zoom',async({page},testInfo)=>{
 await page.goto('/');await page.locator('[data-action="brochure"]').first().click();await expect(page.locator('.brochure-page')).toHaveCount(4);
 for(let i=1;i<=4;i++){await page.getByRole('combobox',{name:'안내서 쪽 선택'}).selectOption(String(i));await expect(page.getByRole('combobox',{name:'안내서 쪽 선택'})).toHaveValue(String(i));const image=page.locator('.brochure-page[data-page="'+i+'"] img');await expect.poll(()=>image.evaluate(x=>x.complete&&x.naturalWidth>0)).toBe(true);}
 await expect(page.getByRole('button',{name:'다음 쪽',exact:true})).toBeDisabled();await page.getByRole('button',{name:'확대',exact:true}).click();await expect(page.locator('[data-reader-fit]')).toHaveText('150%');await page.getByRole('button',{name:'화면에 맞춤',exact:true}).click();await expect(page.locator('[data-reader-fit]')).toHaveText('100%');await fits(page);await capture(page,testInfo,'live-brochure-page4');
 await page.keyboard.press('Escape');await expect(page.locator('.dialog')).toHaveCount(0);
});
test('live donation entry stays behind real sign-in',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#ways [data-action="apply"][data-type="donor"]').click();await expect(page.locator('.dialog .social-btn')).toHaveCount(3);for(const provider of ['kakao','naver','google'])await expect(page.locator('.dialog [data-action="social"][data-provider="'+provider+'"]')).toBeEnabled();
 await expect(page.locator('#applicationForm')).toHaveCount(0);await fits(page);await capture(page,testInfo,'live-login');await page.keyboard.press('Escape');await expect(page.locator('.dialog')).toHaveCount(0);
});
test('live slide touch or mouse input wraps the eight images',async({page},testInfo)=>{
 await page.goto('/');const track=page.locator('#heroTrack');await track.scrollIntoViewIfNeeded();await page.evaluate(()=>{window.__inputAudit=[];const track=document.querySelector('#heroTrack');for(const type of ['pointerdown','pointerup','pointercancel'])track.addEventListener(type,e=>window.__inputAudit.push({type,pointerType:e.pointerType,trusted:e.isTrusted}));});
 const touch=Boolean(testInfo.project.use.hasTouch);const cdp=touch?await page.context().newCDPSession(page):null;
 try{for(let i=0;i<8;i++){await expect(page.locator('.hero-slide.active')).toHaveAttribute('data-slide',String(i));await expect.poll(()=>page.locator('.hero-slide.active img').evaluate(x=>x.naturalWidth)).toBeGreaterThan(0);if(i===7)await capture(page,testInfo,'live-slide7');
 const b=await track.boundingBox(),y=b.y+Math.min(70,b.height/5),a=b.x+b.width*.78,z=b.x+b.width*.22;
 if(touch){const p=x=>[{id:1,x,y,radiusX:1,radiusY:1,force:1}];await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:p(a)});for(let s=1;s<=8;s++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:p(a+(z-a)*s/8)});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else{await page.mouse.move(a,y);await page.mouse.down();await page.mouse.move(z,y,{steps:8});await page.mouse.up();}}
 }finally{if(cdp)await cdp.detach();}
 await expect(page.locator('.hero-slide.active')).toHaveAttribute('data-slide','0');const events=await page.evaluate(()=>window.__inputAudit);const actual=events.filter(e=>e.pointerType===(touch?'touch':'mouse'));expect(actual.filter(e=>e.type==='pointerup')).toHaveLength(8);expect(actual.every(e=>e.trusted)).toBe(true);await testInfo.attach('live-slide-input',{body:JSON.stringify({method:touch?'isolated-Chromium-CDP-touch':'isolated-Chromium-mouse',physicalDevice:false,events:actual}),contentType:'application/json'});await fits(page);
});
test('live autoplay passes the last slide and continues',async({page},testInfo)=>{
 test.skip(testInfo.project.name!=='desktop-1440','Real elapsed autoplay recorded once on desktop');test.setTimeout(110000);await page.goto('/');await page.mouse.move(0,0);await expect(page.locator('.hero')).toBeInViewport({ratio:.2});const sequence=[Number(await page.locator('.hero-slide.active').getAttribute('data-slide'))];const started=Date.now();
 for(let i=1;i<=9;i++){const next=(sequence[0]+i)%8;await expect(page.locator('.hero-slide.active')).toHaveAttribute('data-slide',String(next),{timeout:12000});sequence.push(next);}
 await testInfo.attach('live-autoplay-real-time',{body:JSON.stringify({sequence,elapsedMs:Date.now()-started,clockMock:false}),contentType:'application/json'});
});
test('live keyboard tabs and dialog escape',async({page},testInfo)=>{
 await page.goto('/');const tabs=page.locator('.product-tabs [data-tab]');await tabs.first().focus();await page.keyboard.press('ArrowRight');await expect(tabs.nth(1)).toHaveAttribute('aria-selected','true');await page.keyboard.press('End');await expect(tabs.last()).toHaveAttribute('aria-selected','true');await page.keyboard.press('Home');await expect(tabs.first()).toHaveAttribute('aria-selected','true');const viaMenu=await openSearch(page);await expect(page.locator('.dialog')).toBeFocused();await page.keyboard.press('Tab');await expect(page.getByRole('button',{name:'뒤로가기',exact:true})).toBeFocused();await capture(page,testInfo,'keyboard-dialog-focus');await page.keyboard.press('Escape');if(viaMenu){await expect(page.locator('.dialog .mobile-menu-links')).toBeVisible();await page.keyboard.press('Escape');}await expect(page.locator('.dialog')).toHaveCount(0);await fits(page);
});


test.describe('public discovery without application JavaScript',()=>{
 test.use({javaScriptEnabled:false});
 test('live public GET content and metadata exist without scripts',async({page},testInfo)=>{
  const evidence=[],titles=new Set();
  for(const route of ['/','/stories/normal/','/stories/membership/','/stories/health/']){
   const response=await page.goto(route);
   expect(response.status(),'Public HTML GET succeeds for '+route).toBe(200);
   expect(response.headers()['content-type']).toContain('text/html');
   const original=await response.text();
   expect(/<h1[\s>]/.test(original)).toBe(true);
   const canonical=await page.locator('link[rel="canonical"]').getAttribute('href');
   expect(canonical).toBe('https://life.modua.co.kr'+route);
   await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content',canonical);
   const title=await page.title(),description=await page.locator('meta[name="description"]').getAttribute('content');
   expect(title.length).toBeGreaterThan(10);expect(description.trim().length).toBeGreaterThan(30);titles.add(title);
   const robots=await page.locator('meta[name="robots"]').getAttribute('content');
   expect(robots).toMatch(/\bindex\b/);expect(robots).not.toMatch(/\bnoindex\b/);
   const image=new URL(await page.locator('meta[property="og:image"]').getAttribute('content'));
   expect(image.origin).toBe('https://life.modua.co.kr');
   const schema=JSON.parse(await page.locator('#site-structured-data').textContent());
   expect(schema['@context']).toBe('https://schema.org');
   expect(schema['@graph'].some(item=>item['@type']==='WebPage')).toBe(true);
   expect(schema['@graph'].some(item=>item['@type']==='Organization')).toBe(true);
   expect(await page.evaluate(()=>typeof window.ModuaLifeAPI)).toBe('undefined');
   await expect(page.locator('script[src="/app.js?v=19"]')).toHaveCount(1);
   await expect(page.locator('script[src="/life-api.js?v=17"]')).toHaveCount(1);
   if(route==='/'){
    const links=page.locator('#heroTrack a.hero-title-link[href^="/stories/"]');await expect(links).toHaveCount(8);
    for(const href of await links.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href'))))expect(href).toMatch(/^\/stories\/[a-z-]+\/$/);
    await expect(page.locator('#productPanel')).toContainText('장례');
    expect(await page.locator('#faqList details').count()).toBeGreaterThan(0);
   }else{
    await expect(page.locator('.dialog h1')).toBeVisible();
    expect((await page.locator('.dialog').innerText()).length).toBeGreaterThan(150);
   }
   await fits(page);
   evidence.push({route,title,canonical,descriptionLength:description.length,rawHtmlHasH1:true,applicationScriptsExecuted:false});
  }
  expect(titles.size).toBe(4);
  const guide=await page.goto('/guide/');expect(guide.status()).toBe(200);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href','https://life.modua.co.kr/guide/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content',/\bnoindex\b/);
  await expect(page.getByRole('heading',{name:'상품 안내서',exact:true})).toBeVisible();
  await testInfo.attach('public-get-nojs-metadata',{body:JSON.stringify({pages:evidence,guide:'public utility GET with noindex',apiResponsesMocked:0}),contentType:'application/json'});
 });
 test('live crawl directives include only public canonical pages',async({page},testInfo)=>{
  let response=await page.goto('/robots.txt');expect(response.status()).toBe(200);const robots=await response.text();
  expect(robots.includes('Disallow: /api/')).toBe(true);expect(robots.includes('Disallow: /auth/')).toBe(true);expect(robots.includes('Sitemap: https://life.modua.co.kr/sitemap.xml')).toBe(true);
  response=await page.goto('/sitemap.xml');expect(response.status()).toBe(200);const xml=await response.text();
  const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>new URL(match[1]));
  expect(urls.length).toBeGreaterThan(8);
  expect(urls.some(url=>url.pathname==='/stories/normal/')).toBe(true);
  for(const url of urls){expect(url.origin).toBe('https://life.modua.co.kr');expect(url.search).toBe('');expect(url.pathname).toMatch(/^\/$|^\/stories\/[a-z-]+\/$/);}
  await testInfo.attach('public-crawl-directives',{body:JSON.stringify({sitemapPages:urls.length,privateRoutesIncluded:false,actualIndexingObserved:false}),contentType:'application/json'});
 });
});
