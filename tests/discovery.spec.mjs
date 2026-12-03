import {test as base,expect} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {createLifeMock} from './life-api-mock.mjs';
const local='http://127.0.0.1:4173',publicOrigin='https://life.modua.co.kr';
const test=base.extend({localAudit:[async({context},use)=>{const mock=createLifeMock(),external=[];await context.route('**/*',async route=>{if(await mock.handle(route))return;if(new URL(route.request().url()).origin===local)return route.continue();external.push(new URL(route.request().url()).origin);return route.abort('blockedbyclient');});await use();expect(external).toEqual([]);},{auto:true}]});
const keys=fs.readdirSync(path.resolve('public/stories')).filter(k=>fs.existsSync(path.resolve('public/stories',k,'index.html')));
test('each public story has its real readable document without JavaScript',async({browser},info)=>{
 test.skip(info.project.name!=='desktop-1440','Static documents checked once, responsive UI is covered separately');
 const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:1440,height:1000}});
 await context.route('**/*',route=>new URL(route.request().url()).origin===local?route.continue():route.abort('blockedbyclient'));
 const page=await context.newPage();
 try{for(const key of keys){const response=await page.goto(local+'/stories/'+key+'/');expect(response.status()).toBe(200);await expect(page.locator('.story-article h1')).toBeVisible();await expect(page.locator('.story-article .story-body')).not.toBeEmpty();await expect(page.locator('.source-note')).toBeVisible();await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',publicOrigin+'/stories/'+key+'/');const json=await page.locator('#site-structured-data').textContent();expect(JSON.parse(json)['@graph'].find(x=>x['@type']==='WebPage').url).toBe(publicOrigin+'/stories/'+key+'/');}
 await page.goto(local+'/');await expect(page.locator('#faqList details')).toHaveCount(12);expect(await page.locator('#productPanel .spec-row').count()).toBeGreaterThan(0);const links=await page.locator('a[href^="/stories/"]').evaluateAll(els=>[...new Set(els.map(el=>el.getAttribute('href')))]);expect(links.sort()).toEqual(keys.map(k=>'/stories/'+k+'/').sort());
 }finally{await context.close();}
});
test('public direct story hydrates and normal links preserve history and metadata',async({page})=>{
 await page.goto('/stories/benefits/');await expect(page.locator('.dialog .story-article h1')).toContainText('내 일상에 맞는 혜택.');await expect(page).toHaveURL(local+'/stories/benefits/');await page.getByRole('button',{name:'모두아 홈',exact:true}).click();await expect(page).toHaveURL(local+'/');await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',publicOrigin+'/');await expect(page.locator('.dialog')).toHaveCount(0);
 await page.getByRole('link',{name:'혜택 전체 보기',exact:true}).click();await expect(page).toHaveURL(local+'/stories/benefits/');await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',publicOrigin+'/stories/benefits/');await page.goBack();await expect(page.locator('.dialog')).toHaveCount(0);await page.goForward();await expect(page.locator('.dialog .story-article')).toBeVisible();
});
test('transient personal interfaces and payment return are not indexing targets',async({page})=>{
 await page.goto('/');const header=page.locator('.header-actions [data-action="search"]');if(await header.isVisible())await header.click();else{await page.getByRole('button',{name:'메뉴 열기',exact:true}).click();await page.locator('.dialog [data-action="search"]').click();}
 await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex, nofollow');await expect(page.locator('#site-structured-data')).toHaveCount(0);await page.getByRole('button',{name:'모두아 홈',exact:true}).click();await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','index, follow, max-image-preview:large');expect(JSON.parse(await page.locator('#site-structured-data').textContent())['@graph'].length).toBeGreaterThan(0);
 await page.goto('/?lifeReturn=login');await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex, nofollow');await expect(page.locator('#site-structured-data')).toHaveCount(0);
});
test('representative public pages have usable print output',async({page},info)=>{
 test.skip(info.project.name!=='desktop-1440','Print PDFs rendered once on desktop');
 for(const [name,url] of [['home','/'],['normal','/stories/normal/'],['health','/stories/health/'],['guide','/guide/']]){
  await page.goto(url);await page.locator('img').evaluateAll(images=>Promise.all(images.map(img=>{img.loading='eager';return img.decode().catch(()=>{});})));const initialDetails=await page.locator('details').evaluateAll(items=>items.map(item=>item.open));await page.evaluate(()=>window.addEventListener('beforeprint',()=>{const root=document.querySelector('.story-article')||document.querySelector('main');window.printedClosedDetails=root?[...root.querySelectorAll('details')].filter(item=>!item.open).length:0;},{once:true}));await page.emulateMedia({media:'print'});const target=info.outputPath('print-'+name+'.pdf');await page.pdf({path:target,format:'A4',printBackground:true,preferCSSPageSize:true});expect(fs.statSync(target).size).toBeGreaterThan(15000);expect(await page.evaluate(()=>window.printedClosedDetails)).toBe(0);expect(await page.locator('details').evaluateAll(items=>items.map(item=>item.open))).toEqual(initialDetails);await info.attach('print-'+name,{path:target,contentType:'application/pdf'});await page.emulateMedia({media:'screen'});
 }
});

test('donation stories and their metadata avoid unconfirmed membership promises',async({page})=>{
 for(const key of ['membership','steady-giving','foundation-care','good-keeps-going']){
  await page.goto('/stories/'+key+'/');
  await expect(page.locator('.story-article')).toContainText('상조 가입');
  await expect(page.locator('.story-article')).not.toContainText(/법인 단체계약|상조 비용 부담|후원 종료.*혜택 종료/);
  await expect(page.locator('.dialog-bottom [data-type="donor"]')).toHaveText('정기후원 시작하기');
  expect(await page.locator('meta[name="description"]').getAttribute('content')).not.toMatch(/상조 멤버십.*제공|재단.*부담|혜택 종료/);
 }
});
