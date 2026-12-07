import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';

const operations=await fs.readFile(new URL('../public/life-operations-api.js',import.meta.url),'utf8');
const applicant=await fs.readFile(new URL('../public/applicant-profile.js',import.meta.url),'utf8');
const admin=await fs.readFile(new URL('../public/life-admin-api.js',import.meta.url),'utf8');
const id='00000000-0000-4000-8000-000000000001';
const contract=JSON.parse(await fs.readFile(new URL('./fixtures/life-admin-contract.json',import.meta.url),'utf8'));
function setup(responses=[],override){
  const calls=[],events=[];
  const window={location:{origin:'https://life.modua.co.kr'},ModuaLifeAPI:{session:async()=>({authorized:true,memberPublicId:id,csrf:'synthetic_csrf_only'})},dispatchEvent:event=>events.push(event)};
  if(override!==undefined)window.MODUA_LIFE_API_ORIGIN=override;
  const context=vm.createContext({window,location:window.location,URL,URLSearchParams,AbortController,setTimeout,clearTimeout,CustomEvent,fetch:async(url,options)=>{calls.push({url,options});const item=responses.shift()||{};if(item.throw)throw item.throw;return new Response(typeof item.raw==='string'?item.raw:JSON.stringify(item.body||{}),{status:item.status||200,headers:{'content-type':item.contentType||'application/json'}});}});
  vm.runInContext(applicant,context);vm.runInContext(operations,context);vm.runInContext(admin,context);
  return {operations:window.ModuaLifeOperationsAPI,admin:window.ModuaLifeAdminAPI,transport:window.ModuaLifeServiceTransport,calls,events,window};
}

test('소비자 접수는 동의된 필드·회원 세션 CSRF와 기존 nonce만 전송한다',async()=>{
  const client=setup([{body:{item:{id}}}]);
  await client.operations.createApplication({nonce:id,expectedMemberPublicId:id,type:'normal',name:'검증 회원',phone:'010-0000-0000',units:1,consent:{version:'2026-12-01.2',documents:[],acceptedAt:'2026-12-02T00:00:00Z'},amount:999999,administrator:true});
  const request=client.calls[0];assert.equal(request.url,'https://media.modua.co.kr/api/life/applications');assert.equal(request.options.cache,'no-store');assert.equal(request.options.credentials,'include');assert.equal(request.options.referrerPolicy,'no-referrer');
  const body=JSON.parse(request.options.body);assert.equal(body.nonce,id);assert.equal(body.expectedMemberPublicId,id);assert.equal(body.csrf,'synthetic_csrf_only');assert.equal('amount' in body,false);assert.equal('administrator' in body,false);
});

test('입력 중 계정이 바뀌면 이전 계정의 신청을 전송하지 않는다',async()=>{
  const client=setup();
  await assert.rejects(client.operations.createApplication({nonce:id,expectedMemberPublicId:'00000000-0000-4000-8000-000000000002',type:'normal',name:'합성 확인',phone:'01000000000',units:1,consent:{}}),error=>error.code==='ACCOUNT_CHANGED');
  assert.equal(client.calls.length,0);
});

test('입력·세션·계정·CSRF 사전 오류만 실제 POST 미전송 오류로 확인한다',async()=>{
  const valid={nonce:id,expectedMemberPublicId:id,type:'normal',name:'합성 확인',phone:'01000000000',units:1,consent:{}};
  for(const patch of [{name:'   '},{name:'<합성 확인>'},{name:'합성\u0000확인'},{name:'가'.repeat(31)},{phone:'not-a-phone'},{units:4}]){
    const client=setup();await assert.rejects(client.operations.createApplication({...valid,...patch}),error=>error.code==='INVALID_APPLICATION'&&client.operations.isUnsubmittedApplicationError(error));assert.equal(client.calls.length,0);
  }
  for(const session of [{authorized:false},{authorized:true,memberPublicId:'00000000-0000-4000-8000-000000000002',csrf:'synthetic_csrf_only'},{authorized:true,memberPublicId:id,csrf:''},Error('합성 세션 조회 실패')]){
    const client=setup();client.window.ModuaLifeAPI.session=async()=>{if(session instanceof Error)throw session;return session;};
    await assert.rejects(client.operations.createApplication(valid),error=>client.operations.isUnsubmittedApplicationError(error));assert.equal(client.calls.length,0);
  }
});

test('전송 후 서버 코드·위조 미전송 표시·잘못된 응답에는 로컬 미전송 표식을 부여하지 않는다',async()=>{
  const valid={nonce:id,expectedMemberPublicId:id,type:'normal',name:'합성 확인',phone:'01000000000',units:1,consent:{}};
  for(const response of [{status:400,body:{code:'INVALID_APPLICATION',notSubmitted:true}},{status:503,body:{code:'INVALID_APPLICATION',notSubmitted:true}},{body:{unexpected:true}},{throw:Error('합성 전송 결과 미확정')}]){
    const client=setup([response]);await assert.rejects(client.operations.createApplication(valid),error=>!client.operations.isUnsubmittedApplicationError(error));assert.equal(client.calls.length,1);
    assert.equal(client.operations.isUnsubmittedApplicationError({code:'INVALID_APPLICATION',notSubmitted:true}),false);
  }
});

test('미확인 접수는 본인 nonce 조회 경로를 사용하며 자동 생성 POST를 하지 않는다',async()=>{
  const client=setup([{body:{item:{id}}}]);await client.operations.applicationByNonce(id);assert.equal(client.calls.length,1);assert.equal(client.calls[0].options.method,'GET');assert.equal(client.calls[0].url,'https://media.modua.co.kr/api/life/applications/nonce/'+id);
});

test('원천 연결 전 잔액 null을 보존하고 가짜 0 응답은 거부한다',async()=>{
  const client=setup([{body:{enabled:false,balance:null,items:[],reason:'AUTHORITATIVE_SOURCE_NOT_CONNECTED'}},{body:{enabled:false,balance:0,items:[]}}]);
  assert.equal((await client.operations.wallet()).balance,null);await assert.rejects(client.operations.wallet(),error=>error.code==='INVALID_RESPONSE');
});

test('운영 원점을 임의 외부 도메인으로 바꿀 수 없다',async()=>{
  const client=setup([],'https://example.org');await assert.rejects(client.operations.applications(),error=>error.code==='INVALID_API_ORIGIN');assert.equal(client.calls.length,0);
});

test('공백 포함 검색은 인코딩하고 배정 목록은 최소필드 경로로 요청한다',async()=>{
  const client=setup([{body:{items:[],nextCursor:null}},{body:{items:[],nextCursor:null}}]);
  await client.admin.members({q:'검증 회원'});assert.equal(new URL(client.calls[0].url).searchParams.get('q'),'검증 회원');await client.admin.administrators({assignable:'1'});assert.equal(new URL(client.calls[1].url).searchParams.get('assignable'),'1');
});

test('회원·접수 검색어의 별표·연속 마침표·구분 문자는 원문을 보존해 전송한다',async()=>{
  for(const method of ['members','applications'])for(const q of ['검증**','이름..확인','검증 회원','010-0000-0000','a+b@example.invalid','이름&status=withdrawn','#?/%']){
    const client=setup([{body:{items:[],nextCursor:null}}]);
    await client.admin[method]({q,limit:50});
    assert.equal(client.calls.length,1);
    const url=new URL(client.calls[0].url);
    assert.equal(url.pathname,'/api/life/admin/'+method);
    assert.equal(url.searchParams.get('q'),q);
    assert.equal(url.searchParams.get('limit'),'50');
    assert.equal(url.searchParams.has('status'),false);
    assert.equal(url.hash,'');
    assert.equal(client.calls[0].options.method,'GET');
  }
});

test('검색어 인코딩 보완 후에도 외부 URL·경로 이동·제어 문자 요청은 차단한다',async()=>{
  const client=setup();
  for(const path of ['https://example.invalid/api/life/admin/members','//example.invalid/api/life/admin/members','/api/life/../admin/members','/api/life/admin/members#fragment'])await assert.rejects(client.transport.request(path),error=>error.code==='INVALID_REQUEST');
  await assert.rejects(client.admin.members({q:'test\nquery'}),error=>error.code==='INVALID_REQUEST');
  assert.equal(client.calls.length,0);
});

test('초대는 preview 후 동의한 등급과 정책 버전을 명시한 claim만 허용한다',async()=>{
  const token='synthetic-invitation-token-only';const roleId='operations_manager';const client=setup([{body:{item:{id,roleId,policyVersion:1}}},{body:{item:{id,status:'claimed_pending_identity_review'}}}]);
  await client.admin.previewInvitation(token);assert.match(client.calls[0].url,/\/invitations\/preview$/);await assert.rejects(client.admin.claimInvitation(token),error=>error.code==='INVALID_INVITATION');assert.equal(client.calls.length,1);
  await client.admin.claimInvitation({token,roleId,policyVersion:1});assert.equal(JSON.parse(client.calls[1].options.body).roleId,roleId);assert.equal(JSON.parse(client.calls[1].options.body).policyVersion,1);
});

test('권한 거절은 데이터 없는 통지를 보내고 HTML 성공 응답은 데이터로 받지 않는다',async()=>{
  const client=setup([{status:403,body:{error:{code:'ADMIN_REQUIRED'}}},{raw:'<html>로그인</html>',contentType:'text/html'}]);
  await assert.rejects(client.admin.context(),error=>error.status===403);assert.equal(client.events.length,1);assert.equal(client.events[0].type,'modua-life-access-denied');assert.deepEqual(JSON.parse(JSON.stringify(client.events[0].detail)),{status:403});
  await assert.rejects(client.operations.applications(),error=>error.code==='INVALID_RESPONSE');
});

test('관리자 응답은 실제 회원·할당 식별자와 활성 권한 구조를 요구한다',async()=>{
  const client=setup([{body:{configured:true,authorized:true,member:{id:'not-a-member'},administrator:{id,scope:'all',isSuperAdmin:true},capabilities:[],csrf:'synthetic_csrf_only'}}]);await assert.rejects(client.admin.context(),error=>error.code==='INVALID_RESPONSE');
});

const fixtures=contract.fixtures;
for(const [name,method,args]of [
  ['context','context',[]],['members','members',[]],['memberDetail','member',[fixtures.memberDetail.item.id]],['roles','roles',[]],['administrators','administrators',[]],['assignableAdministrators','administrators',[{assignable:'1'}]],['invitations','invitations',[]],['audit','audit',[]],
  ['customRoleCreated','saveRole',[null,{name:fixtures.customRoleCreated.item.name,scope:fixtures.customRoleCreated.item.scope,capabilities:fixtures.customRoleCreated.item.capabilities}]],
  ['administratorCreated','saveAdministrator',[null,{memberId:fixtures.administratorCreated.item.memberId,roleId:fixtures.administratorCreated.item.roleId,scope:fixtures.administratorCreated.item.scope}]],
  ['invitationCreated','createInvitation',[{roleId:fixtures.invitationCreated.item.roleId,scope:fixtures.invitationCreated.item.scope}]],
  ['invitationPreview','previewInvitation',['synthetic-invitation-token-only']],
  ['invitationAccepted','claimInvitation',[{token:'synthetic-invitation-token-only',roleId:fixtures.invitationPreview.item.roleId,policyVersion:fixtures.invitationPreview.item.policyVersion}]],
  ['invitationClaimedPendingReview','claimInvitation',[{token:'synthetic-invitation-token-only',roleId:fixtures.unboundInvitationPreview.item.roleId,policyVersion:fixtures.unboundInvitationPreview.item.policyVersion}]],
])test('실제 메모리 SQLite 서버 생성 DTO 호환: '+name,async()=>{
  assert.equal(contract.synthetic.allProfilesAndIdentifiersAreSynthetic,true);assert.equal(contract.synthetic.usesProductionResources,false);
  const client=setup([{body:fixtures[name]}]);const result=await client.admin[method](...args);assert.deepEqual(JSON.parse(JSON.stringify(result)),fixtures[name]);
});

test('새 상담 동의에서만 검증된 생년월일과 단일 뒤 첫 자리를 전송한다',async()=>{
 const client=setup([{body:{item:{id}}}]);
 const data={nonce:id,expectedMemberPublicId:id,type:'normal',name:'합성 확인',phone:'01000000000',units:1,birthDate:'19900115',residentRegistrationFirstDigit:'1',consent:{version:'2026-12-07.1',documents:[],acceptedAt:'2026-12-07T00:00:00Z'}};
 await client.operations.createApplication(data);const sent=JSON.parse(client.calls[0].options.body);
 assert.equal(sent.birthDate,'1990-01-15');assert.equal(sent.residentRegistrationFirstDigit,'1');
 for(const patch of [{birthDate:'1990-02-30'},{birthDate:'0000-01-15'},{birthDate:'2020-01-15',residentRegistrationFirstDigit:'3'},{residentRegistrationFirstDigit:'1234567'},{residentRegistrationFirstDigit:'3'},{residentRegistrationFirstDigit:1},{consent:{version:'2026-12-03.1'}},{type:'existing'}]){
  const blocked=setup();await assert.rejects(blocked.operations.createApplication({...data,...patch}),error=>error.code==='INVALID_APPLICATION'&&blocked.operations.isUnsubmittedApplicationError(error));assert.equal(blocked.calls.length,0);
 }
});