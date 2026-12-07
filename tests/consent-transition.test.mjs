import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import {webcrypto,createHash} from 'node:crypto';

const sources=Object.fromEntries(await Promise.all(['life-api','life-operations-api','consumer-operations'].map(async name=>[name,await fs.readFile(new URL('../public/'+name+'.js',import.meta.url),'utf8')])));
const member='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',nonce='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const oldVersion='2026-12-01.2',newVersion='2026-12-03.1';
const consent={version:oldVersion,documents:['eligibility-normal','collection-normal','transfer-normal'],acceptedAt:'2026-12-02T00:00:00.000Z'};
test('initial public policy changes only publication metadata in the reviewed proposal',async()=>{
 const proposal=await fs.readFile(new URL('./fixtures/legal.2026-12-03.1.proposal.js',import.meta.url),'utf8'),published=await fs.readFile(new URL('./fixtures/legal.2026-12-03.1.initial.js',import.meta.url),'utf8');
 assert.equal(createHash('sha256').update(proposal).digest('hex'),'89a813fc656b226b603a5cea27058385880ae4b72bf8fb442d84d574b365a4d6');
 assert.equal(published.replace(/\r\n/g,'\n'),proposal.replace('/* LOCAL PROPOSAL ONLY. Not published; activation date is not set. */','/* Initial public intake policy. Published and effective 2026-12-03 (Asia/Seoul). */').replace('검토본 · 운영 미적용 · 적용일 확정 전','게시일 및 시행일 2026년 12월 3일').replace(/\r\n/g,'\n'));
 const window={};vm.runInNewContext(published,{window});assert.equal(window.ModuaLegal.version,newVersion);
 for(const key of ['terms','privacy','donation','membership','points','transfer','optional','collection-normal','collection-donor','collection-existing','transfer-normal','transfer-donor','transfer-existing','eligibility-normal','eligibility-donor','eligibility-existing']){const html=window.ModuaLegal.html(key);assert.match(html,/게시일 및 시행일 2026년 12월 3일/);assert.doesNotMatch(html,/검토본|운영 미적용|적용일 확정 전/);}
});
test('official contact revision preserves all policy content and historical publication',async()=>{
 const initial=await fs.readFile(new URL('./fixtures/legal.2026-12-03.1.initial.js',import.meta.url),'utf8'),current=await fs.readFile(new URL('./fixtures/legal.2026-12-04.1.contact.js',import.meta.url),'utf8');
 assert.equal(createHash('sha256').update(current).digest('hex'),'7e6058a2f953c4e6230eafcc5952e8b80521ed0c6890f4c23a71fc8bb6b7fe7e');
 assert.equal(createHash('sha256').update(initial).digest('hex'),'aa5e5048b50ccc8a52656e9ff1670348f8446ed6635c547a402b1f138b8ca887');
 const before={},after={};vm.runInNewContext(initial,{window:before});vm.runInNewContext(current,{window:after});
 assert.equal(after.ModuaLegal.version,before.ModuaLegal.version);
 assert.equal(after.ModuaLegal.contactRevision,'2026-12-04.1');
 assert.equal(after.ModuaLegal.documentRevision,'2026-12-03.1+contact.2026-12-04.1');
 const keys=['terms','privacy','donation','membership','points','transfer','optional','collection-normal','collection-donor','collection-existing','transfer-normal','transfer-donor','transfer-existing','eligibility-normal','eligibility-donor','eligibility-existing'];
 for(const key of keys){
  const actual=after.ModuaLegal.html(key),previous=before.ModuaLegal.html(key);
  assert.doesNotMatch(actual,/support@oconia\.co\.kr/);
  assert.match(actual,/문의 이메일 변경일 2026년 12월 4일/);
  assert.equal(actual.replaceAll('life@oconia.co.kr','support@oconia.co.kr').replace('<br><span class="policy-contact-date">문의 이메일 변경일 2026년 12월 4일</span>',''),previous,key);
 }
 assert.equal(after.ModuaLegal.supplement(),before.ModuaLegal.supplement());
});

test('historical consent fixture preserves the exact old document bytes and version',async()=>{
 const historical=await fs.readFile(new URL('./fixtures/legal.2026-12-01.2.legacy.js',import.meta.url),'utf8');assert.equal(createHash('sha256').update(historical).digest('hex'),'b06342b968e52f1b37a99e9f0950597e2edf2dbf117220e19e35ebebae335795');const window={};vm.runInNewContext(historical,{window});assert.equal(window.ModuaLegal.version,oldVersion);assert.match(window.ModuaLegal.html('privacy'),/게시일 2026년 12월 1일/);
});
function apiContext(source,responses){
 const calls=[],window={location:{origin:'https://life.modua.co.kr'},ModuaLifeAPI:{session:async()=>({authorized:true,memberPublicId:member,csrf:'synthetic_csrf_only'})},dispatchEvent:()=>{}};
 const context=vm.createContext({window,location:window.location,URL,URLSearchParams,AbortController,setTimeout,clearTimeout,CustomEvent,fetch:async(url,options)=>{calls.push({url,options});const response=responses.shift();assert(response,'Unexpected synthetic request');return new Response(JSON.stringify(response.body),{status:response.status||200,headers:{'content-type':'application/json'}});}});
 vm.runInContext(sources[source],context);return {window,calls};
}
for(const source of ['life-api','life-operations-api'])for(const nested of [false,true])test(`${source} preserves a known requiredVersion from ${nested?'nested':'top-level'} policy rejection`,async()=>{
 const detail={code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion,message:'새 동의 필요'};
 const client=apiContext(source,[{status:409,body:nested?{error:detail}:detail}]);
 const promise=source==='life-api'?client.window.ModuaLifeAPI.attempt(nonce):client.window.ModuaLifeOperationsAPI.applications();
 await assert.rejects(promise,error=>error.status===409&&error.code==='CONSENT_POLICY_UPDATED'&&error.requiredVersion===newVersion);
 assert.equal(client.calls.length,1);
});
for(const requiredVersion of ['2099-01-01.1','<script>unsafe</script>',null,{},'2026-12-03.1\n'])test(`unrecognized policy metadata is not trusted: ${JSON.stringify(requiredVersion)}`,async()=>{
 for(const source of ['life-api','life-operations-api']){
  const client=apiContext(source,[{status:409,body:{code:'CONSENT_POLICY_UPDATED',requiredVersion}}]);
  const promise=source==='life-api'?client.window.ModuaLifeAPI.attempt(nonce):client.window.ModuaLifeOperationsAPI.applications();
  await assert.rejects(promise,error=>error.code==='CONSENT_POLICY_UPDATED'&&!Object.hasOwn(error,'requiredVersion'));
 }
});
test('policy metadata is not accepted on an unrelated API error',async()=>{
 const client=apiContext('life-operations-api',[{status:409,body:{code:'ACCOUNT_CHANGED',requiredVersion:newVersion}}]);
 await assert.rejects(client.window.ModuaLifeOperationsAPI.applications(),error=>error.code==='ACCOUNT_CHANGED'&&!Object.hasOwn(error,'requiredVersion'));
});
test('policy code on503 is ambiguous and does not expose trusted transition metadata',async()=>{
 for(const source of ['life-api','life-operations-api']){const client=apiContext(source,[{status:503,body:{code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion}}]);const promise=source==='life-api'?client.window.ModuaLifeAPI.attempt(nonce):client.window.ModuaLifeOperationsAPI.applications();await assert.rejects(promise,error=>error.status===503&&!Object.hasOwn(error,'requiredVersion'));}
});

function consumerSetup({storedNonce=null,lookupError=null,storedItem=null,createError=null,consentAllowed=true,policyVersion=oldVersion,operationsAPI=null}={}){
 const storage=new Map(storedNonce?[['modua.life.application',JSON.stringify({memberPublicId:member,nonce:storedNonce})]]:[]),calls=[],reviews=[],layers=[],messages=[];
 const state={session:true,memberPublicId:member,privateEpoch:'epoch',stack:[],drafts:{normal:{name:'합성신청자'}}};
 const window={ModuaLifeOperationsAPI:operationsAPI||{applicationByNonce:async id=>{calls.push({kind:'lookup',id});if(lookupError)throw lookupError;return {item:storedItem||{id:nonce,type:'normal'}};},createApplication:async body=>{calls.push({kind:'create',body:JSON.parse(JSON.stringify(body))});if(createError)throw createError;return {item:{id:nonce,type:'normal'}};}}};
 const context=vm.createContext({window,crypto:webcrypto,sessionStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}});
 vm.runInContext(sources['consumer-operations'],context);
 const instance=window.createModuaConsumerOperations({state,esc:String,icon:()=>'',refreshAuth:async()=>({authorized:true,operationsReady:true}),samePrivateContext:(id,epoch)=>id===state.memberPublicId&&epoch===state.privateEpoch,openLayer:value=>layers.push(value),toast:value=>messages.push(value),consentDocuments:()=>[['ageAgree','eligibility-normal'],['privacyAgree','collection-normal'],['transferAgree','transfer-normal']],policyVersion,selectedTypeLabel:String,canSubmitConsent:()=>consentAllowed,requireConsentReview:(type,data,error)=>reviews.push({type,data,error})});
 const data={name:'합성신청자',phone:'01000000000',units:1,ageAgree:'on',privacyAgree:'on',transferAgree:'on',consentVersion:policyVersion,consentRevision:0},button={disabled:false,isConnected:true};
 return {instance,state,data,button,calls,reviews,layers,messages,storage,api:window.ModuaLifeOperationsAPI};
}
test('already stored nonce is restored before a stale consent guard and never reposted',async()=>{
 const c=consumerSetup({storedNonce:nonce,consentAllowed:false});await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(c=>c.kind),['lookup']);assert.equal(c.layers[0].kind,'applicationResult');assert.equal(c.reviews.length,0);
});
for(const status of [0,401,500,503])test(`ambiguous nonce lookup ${status} cannot issue a create POST`,async()=>{
 const c=consumerSetup({storedNonce:nonce,lookupError:{status,message:'합성 조회 실패'}});await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(c=>c.kind),['lookup']);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,nonce);assert.equal(c.layers.length,0);
});
test('temporary404 with a stale review cannot POST or discard the recovery reference',async()=>{
 const c=consumerSetup({storedNonce:nonce,lookupError:{status:404},consentAllowed:false});await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(c=>c.kind),['lookup']);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,nonce);
});
test('definite policy rejection requests fresh consent without automatic retry',async()=>{
 const error={status:409,code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion};const c=consumerSetup({createError:error});await c.instance.submit('normal',c.data,c.button);
 assert.equal(c.calls.length,1);assert.equal(c.calls[0].kind,'create');assert.equal(c.reviews.length,1);assert.equal(c.reviews[0].error,error);assert.equal(c.storage.has('modua.life.application'),false);assert.equal(c.layers.length,0);
});
test('a reference alone cannot reconstruct original consent evidence after temporary404',async()=>{
 const c=consumerSetup({storedNonce:nonce,lookupError:{status:404}});await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(c=>c.kind),['lookup']);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,nonce);assert.equal(c.layers.length,0);assert.match(c.messages.at(-1),/이전 신청/);assert.equal(c.button.disabled,false);
});
test('fresh consent revision after temporary404 cannot replace the unresolved nonce',async()=>{
 const c=consumerSetup({storedNonce:nonce,lookupError:{status:404}});c.data.consentRevision=1;await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(c=>c.kind),['lookup']);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,nonce);assert.equal(c.layers.length,0);
});
test('policy-like503 from create preserves unresolved reference without requesting new consent',async()=>{
 const c=consumerSetup({createError:{status:503,code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion}});await c.instance.submit('normal',c.data,c.button);
 assert.equal(c.reviews.length,0);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,c.calls[0].body.nonce);
});
test('unexpected policy409 during nonce lookup cannot discard an existing recovery reference',async()=>{
 const c=consumerSetup({storedNonce:nonce,lookupError:{status:409,code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion}});await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(c=>c.kind),['lookup']);assert.equal(c.reviews.length,0);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,nonce);
});
test('new policy after temporary404 cannot replace the unresolved nonce',async()=>{
 const c=consumerSetup({storedNonce:nonce,lookupError:{status:404},policyVersion:newVersion});await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(c=>c.kind),['lookup']);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,nonce);assert.equal(c.layers.length,0);
});
test('same pending request after503 and temporary404 preserves nonce, acceptedAt and all consent evidence',async()=>{
 const c=consumerSetup({lookupError:{status:404},createError:{status:503,code:'STORAGE_UNAVAILABLE'}});
 await c.instance.submit('normal',c.data,c.button);const original=c.calls[0].body;
 await c.instance.submit('normal',c.data,c.button);assert.deepEqual(c.calls.map(call=>call.kind),['create','lookup','create']);
 assert.deepEqual(c.calls[2].body,original);assert.equal(c.reviews.length,0);assert.equal(c.layers.length,0);
 assert.equal(original.expectedMemberPublicId,member);assert.equal(original.consent.version,oldVersion);assert.deepEqual(original.consent.documents,consent.documents);
});
for(const changed of ['name','phone','units','consentRevision'])test(`changed ${changed} cannot replace a pending request after503 and temporary404`,async()=>{
 const c=consumerSetup({lookupError:{status:404},createError:{status:503,code:'STORAGE_UNAVAILABLE'}});
 await c.instance.submit('normal',c.data,c.button);const original=c.calls[0].body;
 c.data[changed]=typeof c.data[changed]==='number'?c.data[changed]+1:c.data[changed]+'1';
 await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(call=>call.kind),['create','lookup']);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,original.nonce);assert.equal(c.layers.length,0);
});
for(const changed of [false,true])test(`lost session reference preserves the in-memory pending request with changed input=${changed}`,async()=>{
 const c=consumerSetup({lookupError:{status:404},createError:{status:503,code:'STORAGE_UNAVAILABLE'}});
 await c.instance.submit('normal',c.data,c.button);const original=c.calls[0].body;c.storage.clear();if(changed)c.data.consentRevision++;
 await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(call=>call.kind),changed?['create','lookup']:['create','lookup','create']);assert.equal(c.calls[1].id,original.nonce);
 if(!changed)assert.deepEqual(c.calls[2].body,original);assert.equal(c.layers.length,0);
});
test('missing lookup capability cannot bypass an unresolved stored request',async()=>{
 const c=consumerSetup({storedNonce:nonce});delete c.api.applicationByNonce;await c.instance.submit('normal',c.data,c.button);
 assert.equal(c.calls.length,0);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,nonce);assert.equal(c.layers.length,0);
});
test('temporary404 followed by a completed original request recovers without another create',async()=>{
 const c=consumerSetup({storedNonce:nonce,lookupError:{status:404},policyVersion:newVersion});c.data.consentRevision=1;
 await c.instance.submit('normal',c.data,c.button);c.api.applicationByNonce=async id=>{c.calls.push({kind:'lookup',id});return {item:{id:nonce,type:'normal'}};};
 await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(call=>call.kind),['lookup','lookup']);assert.equal(c.layers.length,1);assert.equal(c.layers[0].item.id,nonce);assert.equal(c.storage.has('modua.life.application'),false);
});
test('only definite create policy rejection releases the old nonce for an explicit new consent request',async()=>{
 const c=consumerSetup({createError:{status:409,code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion},policyVersion:newVersion});
 await c.instance.submit('normal',c.data,c.button);const first=c.calls[0].body;
 assert.equal(c.calls.length,1);assert.equal(c.storage.has('modua.life.application'),false);
 c.data.consentRevision++;c.api.createApplication=async body=>{c.calls.push({kind:'create',body});return {item:{id:nonce,type:'normal'}};};
 await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(call=>call.kind),['create','create']);assert.notEqual(c.calls[1].body.nonce,first.nonce);assert.equal(c.calls[1].body.consent.version,newVersion);assert.equal(c.layers.length,1);
});
test('policy409 on a retry cannot disprove completion of the original unresolved POST',async()=>{
 const c=consumerSetup({lookupError:{status:404},createError:{status:503,code:'STORAGE_UNAVAILABLE'}});
 await c.instance.submit('normal',c.data,c.button);const original=c.calls[0].body;
 c.api.createApplication=async body=>{c.calls.push({kind:'create',body:JSON.parse(JSON.stringify(body))});throw {status:409,code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion};};
 await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(call=>call.kind),['create','lookup','create']);assert.deepEqual(c.calls[2].body,original);assert.equal(c.storage.has('modua.life.application'),true);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,original.nonce);assert.equal(c.reviews.length,0);
 c.data.consentRevision++;await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(call=>call.kind),['create','lookup','create','lookup']);assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,original.nonce);
 c.api.applicationByNonce=async id=>{c.calls.push({kind:'lookup',id});return {item:{id:nonce,type:'normal'}};};await c.instance.submit('normal',c.data,c.button);
 assert.equal(c.layers.length,1);assert.equal(c.storage.has('modua.life.application'),false);assert.equal(c.calls.filter(call=>call.kind==='create').length,2);
});
test('a changed stored reference cannot reuse another in-memory pending request',async()=>{
 const c=consumerSetup({lookupError:{status:404},createError:{status:503,code:'STORAGE_UNAVAILABLE'}});
 await c.instance.submit('normal',c.data,c.button);const replacement=JSON.stringify({memberPublicId:member,nonce});c.storage.set('modua.life.application',replacement);
 await c.instance.submit('normal',c.data,c.button);
 assert.deepEqual(c.calls.map(call=>call.kind),['create','lookup']);assert.equal(c.calls[1].id,nonce);assert.equal(c.storage.get('modua.life.application'),replacement);
});
test('a delayed prior-account404 cannot create or clear the new account reference',async()=>{
 const c=consumerSetup({storedNonce:nonce});let release,started;const ready=new Promise(resolve=>started=resolve),barrier=new Promise(resolve=>release=resolve);
 c.api.applicationByNonce=async id=>{c.calls.push({kind:'lookup',id});started();await barrier;throw {status:404};};
 const pending=c.instance.submit('normal',c.data,c.button);await ready;c.state.memberPublicId=nonce;c.state.privateEpoch='new-account';c.instance.clear(nonce);
 const replacement=JSON.stringify({memberPublicId:nonce,nonce});c.storage.set('modua.life.application',replacement);release();await pending;
 assert.deepEqual(c.calls.map(call=>call.kind),['lookup']);assert.equal(c.storage.get('modua.life.application'),replacement);assert.equal(c.layers.length,0);assert.equal(c.reviews.length,0);
});
for(const invalidName of ['   ','<합성신청자>'])test(`an unsubmitted local name rejection permits correction without a recovery lookup: ${JSON.stringify(invalidName)}`,async()=>{
 const client=apiContext('life-operations-api',[{body:{item:{id:nonce,type:'normal'}}}]);const c=consumerSetup({operationsAPI:client.window.ModuaLifeOperationsAPI});
 c.data.name=invalidName;await c.instance.submit('normal',c.data,c.button);assert.equal(client.calls.length,0);assert.equal(c.storage.has('modua.life.application'),false);assert.equal(c.button.disabled,false);
 c.data.name='정정한합성신청자';await c.instance.submit('normal',c.data,c.button);
 assert.equal(client.calls.length,1);assert.equal(client.calls[0].options.method,'POST');assert.equal(JSON.parse(client.calls[0].options.body).name,c.data.name);assert.equal(c.layers.length,1);
});
test('an unsubmitted session preflight failure permits the first request after session recovery',async()=>{
 const client=apiContext('life-operations-api',[{body:{item:{id:nonce,type:'normal'}}}]);const c=consumerSetup({operationsAPI:client.window.ModuaLifeOperationsAPI});
 const session=client.window.ModuaLifeAPI.session;client.window.ModuaLifeAPI.session=async()=>{throw Error('합성 세션 조회 실패');};
 await c.instance.submit('normal',c.data,c.button);assert.equal(client.calls.length,0);assert.equal(c.storage.has('modua.life.application'),false);
 client.window.ModuaLifeAPI.session=session;await c.instance.submit('normal',c.data,c.button);assert.equal(client.calls.length,1);assert.equal(client.calls[0].options.method,'POST');assert.equal(c.layers.length,1);
});
test('a server input rejection with forged unsubmitted flags cannot release the request reference',async()=>{
 const client=apiContext('life-operations-api',[{status:400,body:{code:'INVALID_APPLICATION',notSubmitted:true}},{status:404,body:{code:'APPLICATION_NOT_FOUND'}}]);const c=consumerSetup({operationsAPI:client.window.ModuaLifeOperationsAPI});
 await c.instance.submit('normal',c.data,c.button);const stored=c.storage.get('modua.life.application');assert.ok(stored);
 c.data.name='정정한합성신청자';await c.instance.submit('normal',c.data,c.button);assert.deepEqual(client.calls.map(call=>call.options.method),['POST','GET']);assert.equal(c.storage.get('modua.life.application'),stored);assert.equal(c.layers.length,0);
});
test('even a proven unsubmitted retry cannot release the earlier unresolved POST',async()=>{
 const client=apiContext('life-operations-api',[]);let localError;try{await client.window.ModuaLifeOperationsAPI.createApplication({});}catch(error){localError=error;}
 const c=consumerSetup({lookupError:{status:404},createError:{status:503,code:'STORAGE_UNAVAILABLE'}});await c.instance.submit('normal',c.data,c.button);const stored=c.storage.get('modua.life.application');
 c.api.isUnsubmittedApplicationError=client.window.ModuaLifeOperationsAPI.isUnsubmittedApplicationError;c.api.createApplication=async body=>{c.calls.push({kind:'create',body});throw localError;};
 await c.instance.submit('normal',c.data,c.button);assert.deepEqual(c.calls.map(call=>call.kind),['create','lookup','create']);assert.equal(c.storage.get('modua.life.application'),stored);
 c.data.name='정정한합성신청자';await c.instance.submit('normal',c.data,c.button);assert.deepEqual(c.calls.map(call=>call.kind),['create','lookup','create','lookup']);assert.equal(c.storage.get('modua.life.application'),stored);
});
test('concurrent clicks cannot generate another request or nonce',async()=>{
 const c=consumerSetup();let release,started;const ready=new Promise(resolve=>started=resolve),barrier=new Promise(resolve=>release=resolve);
 c.api.createApplication=async body=>{c.calls.push({kind:'create',body});started();await barrier;return {item:{id:nonce}};};
 const first=c.instance.submit('normal',c.data,c.button);await ready;await c.instance.submit('normal',c.data,c.button);assert.equal(c.calls.length,1);release();await first;assert.equal(c.layers.length,1);
});
test('delayed prior-account policy rejection cannot open a form or clear current account reference',async()=>{
 const c=consumerSetup();let release,started;const ready=new Promise(resolve=>started=resolve),barrier=new Promise(resolve=>release=resolve);
 c.api.createApplication=async()=>{started();await barrier;throw {status:409,code:'CONSENT_POLICY_UPDATED',requiredVersion:newVersion};};
 const pending=c.instance.submit('normal',c.data,c.button);await ready;c.state.memberPublicId=nonce;c.state.privateEpoch='new-account';c.instance.clear(nonce);
 const currentReference=JSON.stringify({memberPublicId:nonce,nonce});c.storage.set('modua.life.application',currentReference);release();await pending;
 assert.equal(c.reviews.length,0);assert.equal(c.layers.length,0);assert.equal(c.storage.get('modua.life.application'),currentReference);
});

test('new consultation identity scope has its own version while donor and existing-member documents remain unchanged',async()=>{
 const previous={},current={};
 vm.runInNewContext(await fs.readFile(new URL('./fixtures/legal.2026-12-04.1.contact.js',import.meta.url),'utf8'),{window:previous});
 vm.runInNewContext(await fs.readFile(new URL('../public/legal.js',import.meta.url),'utf8'),{window:current});
 assert.equal(current.ModuaLegal.versionFor('normal'),'2026-12-07.1');
 for(const type of ['donor','existing'])assert.equal(current.ModuaLegal.versionFor(type),'2026-12-03.1');
 for(const key of ['terms','donation','membership','points','transfer','optional','collection-donor','collection-existing','transfer-donor','transfer-existing','eligibility-donor','eligibility-existing'])assert.equal(current.ModuaLegal.html(key),previous.ModuaLegal.html(key),key);
 for(const key of ['privacy','collection-normal','transfer-normal','eligibility-normal']){
  const html=current.ModuaLegal.html(key);assert.match(html,/생년월일/);assert.match(html,/뒤 첫 자리/);assert.match(html,/2026년 12월 7일/);
 }
 assert.equal(current.ModuaLegal.supplement(),previous.ModuaLegal.supplement());
});
for(const changed of ['birthDate','residentRegistrationFirstDigit'])test(`changed ${changed} cannot resubmit an uncertain consultation under a new identity`,async()=>{
 const c=consumerSetup({policyVersion:'2026-12-07.1',lookupError:{status:404},createError:{status:503,code:'STORAGE_UNAVAILABLE'}});
 Object.assign(c.data,{birthDate:'1990-01-15',residentRegistrationFirstDigit:'1'});
 await c.instance.submit('normal',c.data,c.button);const original=c.calls[0].body;
 assert.equal(original.birthDate,'1990-01-15');assert.equal(original.residentRegistrationFirstDigit,'1');
 c.data[changed]=changed==='birthDate'?'1991-01-15':'2';
 await c.instance.submit('normal',c.data,c.button);assert.deepEqual(c.calls.map(call=>call.kind),['create','lookup']);
 assert.equal(JSON.parse(c.storage.get('modua.life.application')).nonce,original.nonce);
 for(const value of ['birthDate','residentRegistrationFirstDigit','1990-01-15'])assert(!c.storage.get('modua.life.application').includes(value));
});