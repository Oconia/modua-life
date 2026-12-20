import fs from 'node:fs';
import {test as base,expect} from '@playwright/test';
import {createLifeMock} from './life-api-mock.mjs';
const local='http://127.0.0.1:4173',origin='https://life.modua.co.kr';
const activeId=JSON.parse(fs.readFileSync('sharing/active.json','utf8')).campaignId;
const activeConfig=JSON.parse(fs.readFileSync('sharing/campaigns/'+activeId+'.json','utf8'));

const test=base.extend({audit:[async({context,page},use,info)=>{
 const mock=createLifeMock(),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  if(await mock.handle(route))return;
  if(new URL(route.request().url()).origin===local)return route.continue();
  external.push(route.request().url());return route.abort('blockedbyclient');
 });
 await page.addInitScript(({mobile})=>{
  window.__calls=[];window.__copies=[];window.__native=[];
  if(mobile)Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'});
  window.ModuaLifeShareKakao={existingSdk:{isInitialized:()=>true,Share:{sendDefault(payload){window.__calls.push({payload,active:navigator.userActivation.isActive});}}}};
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(value){if(window.__copyDenied)return Promise.reject(new Error('denied'));window.__copies.push(value);return Promise.resolve();}}});
  Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
  Object.defineProperty(navigator,'share',{configurable:true,value(payload){window.__native.push({payload,active:navigator.userActivation.isActive});if(window.__cancelNative){window.__cancelNative=false;return Promise.reject(new DOMException('cancel','AbortError'));}return Promise.resolve();}});
 },{mobile:info.project.name==='mobile-390'});
 await use();expect(errors).toEqual([]);expect(external).toEqual([]);
},{auto:true}]});
const host=page=>page.locator('modua-share-sheet');
const dialog=page=>host(page).locator('dialog[open]');
async function open(page,selector='.topline [data-action="share-home"]'){
 await page.locator(selector).click();
 await expect(dialog(page)).toBeVisible();
 await expect(dialog(page).getByRole('button',{name:'카카오톡으로 공유',exact:true})).toBeEnabled();
}
test('Life sharing sheet preserves underlying story, focus and viewport',async({page},info)=>{
 await page.goto('/stories/health/');
 const share='.dialog [data-action="share"]';await open(page,share);
 await expect(dialog(page).getByRole('button',{name:'카카오톡으로 공유'})).toHaveCSS('background-color','rgb(254, 229, 0)');
 const box=await dialog(page).boundingBox(),viewport=page.viewportSize();
 expect(box.x).toBeGreaterThanOrEqual(-1);expect(box.x+box.width).toBeLessThanOrEqual(viewport.width+1);
 expect(box.y+box.height).toBeLessThanOrEqual(viewport.height+1);
 await page.screenshot({path:info.outputPath('life-share-'+info.project.name+'.png')});
 await page.keyboard.press('Escape');await expect(dialog(page)).toHaveCount(0);
 await expect(page.locator('.story-article')).toContainText('건강');
 await expect.poll(()=>page.evaluate(()=>Boolean(history.state?.moduaShare))).toBe(false);
 await expect(page.locator('.dialog [data-action="share"]')).toBeFocused();
});
test('Kakao uses matching approved image and original destination in the user click',async({page})=>{
 await page.goto('/stories/normal/');await open(page,'.dialog [data-action="share"]');
 await dialog(page).getByRole('button',{name:'카카오톡으로 공유',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__calls.length)).toBe(1);
 const call=await page.evaluate(()=>window.__calls[0]);expect(call.active).toBe(true);
 expect(call.payload.content.link.webUrl).toBe(origin+'/stories/normal/');
 expect(call.payload.content.imageUrl).toContain(origin+'/assets/sharing/life-20261215-v11/');
 expect(call.payload.content.title).toContain('SONO 450');
 await expect(dialog(page)).toHaveCount(0);
});
test('native sharing or PC copying uses the immutable preview route',async({page},info)=>{
 await page.goto('/');await open(page);
 const mobile=info.project.name==='mobile-390';
 const name=mobile?'다른 앱으로 공유':'링크 복사';
 await dialog(page).getByRole('button',{name,exact:true}).click();
 const expected=origin+'/share/'+activeId+'/home/'+activeConfig.resources.home.order[0]+'/';
 if(mobile){
  await expect.poll(()=>page.evaluate(()=>window.__native.length)).toBe(1);
  const event=await page.evaluate(()=>window.__native[0]);expect(event.payload.url).toBe(expected);expect(event.active).toBe(true);
 }else{
  await expect.poll(()=>page.evaluate(()=>window.__copies)).toEqual([expected]);
  await expect(dialog(page).getByRole('status')).toHaveText('링크를 복사했습니다.');
 }
});
test('browser Back closes sharing without leaving the current story',async({page})=>{
 await page.goto('/stories/benefits/');await open(page,'.dialog [data-action="share"]');
 await page.goBack();await expect(dialog(page)).toHaveCount(0);
 await expect(page).toHaveURL(/\/stories\/benefits\/$/);
 await expect(page.locator('.story-article')).toContainText('내 일상');
});
test('generic share document contains full original page before JavaScript',async({browser},info)=>{
 test.skip(info.project.name!=='desktop-1440');
 const context=await browser.newContext({javaScriptEnabled:false});
 await context.route('**/*',r=>new URL(r.request().url()).origin===local?r.continue():r.abort());
 const page=await context.newPage();
 try{
  const res=await page.goto(local+'/share/life-20261215-v11/normal/original/');
  expect(res.status()).toBe(200);await expect(page.locator('.story-article h1')).toBeVisible();
  await expect(page.locator('.story-body')).toContainText('250');
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',origin+'/share/life-20261215-v11/normal/original/');
 }finally{await context.close();}
});
test('shared URL restores the actual story and application entry',async({page})=>{
 await page.goto('/share/life-20261215-v11/health/original/');
 await expect(page.locator('.story-article')).toContainText('건강');
 await page.locator('.dialog-bottom [data-action="apply"]').click();
 await expect(page.locator('.dialog')).toBeVisible();
 await expect(page.locator('modua-share-sheet dialog[open]')).toHaveCount(0);
});
test('missing SDK configuration keeps the copy or native path usable',async({page},info)=>{
 await page.addInitScript(()=>{window.ModuaLifeShareKakao={};});
 await page.goto('/');await page.locator('.topline [data-action="share-home"]').click();
 await expect(dialog(page)).toBeVisible();
 await expect(dialog(page).getByRole('button',{name:'카카오톡으로 공유'})).toBeDisabled();
 await expect(dialog(page).getByRole('button',{name:info.project.name==='mobile-390'?'다른 앱으로 공유':'링크 복사',exact:true})).toBeEnabled();
 await expect(dialog(page).getByRole('status')).toContainText('다른 공유 방법');
});
test('0, 1 and N image browser behavior preserves retry and sequence',async({page})=>{
 await page.goto('/');await open(page);await dialog(page).getByRole('button',{name:'공유창 닫기'}).click();
 await expect.poll(()=>page.evaluate(()=>Boolean(history.state?.moduaShare))).toBe(false);
 await page.evaluate(async()=>{
  const {createShareSheet}=await import('/sharing/v11/share-sheet.js');
  const {config}=await import('/sharing/config.js');
  const base=structuredClone(config.resources.home),one=structuredClone(base.images[base.order[0]]);
  const fixed={...base,order:['original'],images:{original:one}};
  const images={a:one,b:{...one,url:config.origin+'/assets/og-health.jpg'},c:{...one,url:config.origin+'/assets/og-cruise.jpg'}};
  const fixture={...config,campaignId:'local-validation',resources:{zero:{...base,order:[],images:{}},one:fixed,many:{...base,order:['a','b','c'],images}}};
  window.__testSheet=createShareSheet(fixture,{mode:'mobile',kakao:window.ModuaLifeShareKakao});
  window.__testOpen=id=>window.__testSheet.open(id);
 });
 const fixture=page.locator('modua-share-sheet').last().locator('dialog');
 for(const id of ['zero','one','many','many','many','many']){
  await page.evaluate(id=>window.__testOpen(id),id);
  const button=fixture.getByRole('button',{name:'카카오톡으로 공유',exact:true});await expect(button).toBeEnabled();await button.click();
  await expect(fixture).not.toBeVisible();
 }
 const calls=await page.evaluate(()=>window.__calls.map(v=>v.payload));
 expect(calls[0].objectType).toBe('text');expect(calls[1].content.imageUrl).toContain('/assets/sharing/');
 expect(calls.slice(2).map(v=>v.content.imageUrl)).toEqual([calls[1].content.imageUrl,origin+'/assets/og-health.jpg',origin+'/assets/og-cruise.jpg',calls[1].content.imageUrl]);
 await page.evaluate(()=>{window.__testSheet.open('many');window.__cancelNative=true;});
 const native=fixture.getByRole('button',{name:'다른 앱으로 공유',exact:true});await expect(native).toBeEnabled();await native.click();
 await expect(fixture.getByRole('status')).toContainText('취소');
 await native.click();await expect(fixture).not.toBeVisible();
 const received=await page.evaluate(()=>window.__native.map(v=>v.payload.url));
 expect(received[0]).toBe(received[1]);expect(received[0]).toContain('/many/b/');
});

test('the loaded SDK is initialized before its Share API is inspected',async({page,context})=>{
 await page.addInitScript(()=>{window.ModuaLifeShareKakao={javascriptKey:'33333333333333333333333333333333'};});
 await context.route('https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:`window.Kakao={isInitialized:()=>Boolean(window.__sdkInitialized),init(key){window.__sdkInitialized=true;this.Share={sendDefault(payload){window.__calls.push({payload,active:navigator.userActivation.isActive});}};}};`}));
 await page.goto('/');await open(page);
 await dialog(page).getByRole('button',{name:'카카오톡으로 공유',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__calls.length)).toBe(1);
 expect(await page.evaluate(()=>window.__sdkInitialized)).toBe(true);
 await expect(dialog(page)).toHaveCount(0);
});


test('active approved campaign rotates every resource, wraps and shares the channel sequence',async({page},info)=>{
 test.setTimeout(180000);
 for(const [id,resource]of Object.entries(activeConfig.resources)){
  await page.goto(new URL(resource.url).pathname);
  const trigger=id==='home'?'.topline [data-action="share-home"]':'.dialog [data-action="share"]';
  await open(page,trigger);await dialog(page).getByRole('button',{name:'공유창 닫기'}).click();
  await expect.poll(()=>page.evaluate(()=>Boolean(history.state?.moduaShare))).toBe(false);
  for(let index=0;index<=resource.order.length;index++){
   await open(page,trigger);
   const variant=resource.order[index%resource.order.length];
   if(index%2===0){
    const before=await page.evaluate(()=>window.__calls.length);
    await dialog(page).getByRole('button',{name:'카카오톡으로 공유',exact:true}).click();
    await expect.poll(()=>page.evaluate(()=>window.__calls.length)).toBe(before+1);
    const call=await page.evaluate(()=>window.__calls.at(-1));
    expect(call.payload.content.imageUrl).toBe(resource.images[variant].url);
    expect(call.payload.content.link.webUrl).toBe(resource.url);
    expect(call.active).toBe(true);
   }else{
    const mobile=info.project.name==='mobile-390';
    await dialog(page).getByRole('button',{name:mobile?'다른 앱으로 공유':'링크 복사',exact:true}).click();
    const wanted=origin+'/share/'+activeId+'/'+id+'/'+variant+'/';
    if(mobile)await expect.poll(()=>page.evaluate(()=>window.__native.at(-1)?.payload.url)).toBe(wanted);
    else{
     await expect.poll(()=>page.evaluate(()=>window.__copies.at(-1))).toBe(wanted);
     await expect(dialog(page).getByRole('status')).toHaveText('링크를 복사했습니다.');
     await dialog(page).getByRole('button',{name:'링크 복사',exact:true}).click();
     expect(await page.evaluate(()=>window.__copies.at(-1))).toBe(wanted);
     await dialog(page).getByRole('button',{name:'공유창 닫기'}).click();
    }
   }
   await expect(dialog(page)).toHaveCount(0);
   await expect.poll(()=>page.evaluate(()=>Boolean(history.state?.moduaShare))).toBe(false);
  }
 }
});
test('active rotation persists after reload and keeps shared pages on the matching original content',async({page,request})=>{
 await page.goto('/stories/health/');await open(page,'.dialog [data-action="share"]');
 await dialog(page).getByRole('button',{name:'카카오톡으로 공유',exact:true}).click();
 await expect(dialog(page)).toHaveCount(0);
 await page.reload();await open(page,'.dialog [data-action="share"]');
 await dialog(page).getByRole('button',{name:'카카오톡으로 공유',exact:true}).click();
 const r=activeConfig.resources.health;
 await expect.poll(()=>page.evaluate(()=>window.__calls.length)).toBe(1);
 expect(await page.evaluate(()=>window.__calls[0].payload.content.imageUrl)).toBe(r.images[r.order[1]].url);
 for(const variant of r.order){
  const route='/share/'+activeId+'/health/'+variant+'/';
  const response=await request.get(route);expect(response.status()).toBe(200);
  const text=await response.text();expect(text).toContain('property="og:image" content="'+r.images[variant].url+'"');
  await page.goto(route);await expect(page.locator('.story-article')).toContainText('건강');
 }
});
