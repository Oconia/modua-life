import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateConfig,resourceOrder} from '../public/sharing/v11/core.js';
const c=validateConfig(JSON.parse(fs.readFileSync('sharing/campaigns/life-20261215-v11.json','utf8')));
test('every configured Life preview preserves full content and one immutable image',()=>{
 assert.equal(Object.keys(c.resources).length,15);
 for(const [id,r]of Object.entries(c.resources)){
  assert.equal(resourceOrder(c,id).length,1);
  const html=fs.readFileSync('public/share/'+c.campaignId+'/'+id+'/original/index.html','utf8');
  assert.equal((html.match(/property="og:image"/g)||[]).length,1);
  assert.ok(html.includes('content="'+r.images.original.url+'"'));
  assert.ok(html.includes('name="modua:share-resource" content="'+id+'"'));
  assert.ok(html.includes('noindex,follow'));
  assert.ok(html.includes('/sharing/life-sharing.js'));
  assert.ok(html.includes('<main id="main"'));
  assert.ok(id==='home'||html.includes('class="story-body"'));
  assert.ok(r.url==='https://life.modua.co.kr/'||r.url==='https://life.modua.co.kr/stories/'+id+'/');
 }
});
test('public sharing settings cannot contain a REST key, secret or mock SDK',()=>{
 const s=fs.readFileSync('public/sharing/kakao-settings.js','utf8');
 assert.ok(!/sdkReady|testSDK|sendDefault\s*[:(]/.test(s));
 const api=fs.readFileSync('public/life-api.js','utf8');
 assert.ok(api.includes("const DEFAULT_ORIGIN = 'https://media.modua.co.kr'"));
});

test('fresh Kakao SDK creates Share during init, not before it',async()=>{
 const {prepareKakao}=await import('../public/sharing/v11/kakao.js');
 const previous=globalThis.window;let initialized=false,calls=0;
 const sdk={isInitialized:()=>initialized,init(key){assert.equal(key,'11111111111111111111111111111111');calls++;initialized=true;this.Share={sendDefault(){}};}};
 globalThis.window={Kakao:sdk};
 try{assert.equal(await prepareKakao({javascriptKey:'11111111111111111111111111111111'}),sdk);assert.equal(calls,1);assert.equal(typeof sdk.Share.sendDefault,'function');}
 finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});

test('a previously initialized SDK is not silently reused or reinitialized',async()=>{
 const {prepareKakao}=await import('../public/sharing/v11/kakao.js');
 const previous=globalThis.window;let calls=0;
 globalThis.window={Kakao:{isInitialized:()=>true,init(){calls++;},Share:{sendDefault(){}}}};
 try{await assert.rejects(prepareKakao({javascriptKey:'22222222222222222222222222222222'}),/existingSdk/);assert.equal(calls,0);}
 finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});
