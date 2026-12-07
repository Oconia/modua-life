import { test, expect } from '@playwright/test';

const makeId=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const ids={actor:makeId(9),member:makeId(1),administrator:makeId(2),role:'operations_manager',invitation:makeId(5)};
const permissions=['members:read','members:contact','members:write','members:export','applications:read','applications:write','applications:assign','memberships:read','memberships:write','points:read','points:adjust','sync:read','sync:retry','sync:configure','administrators:read','administrators:manage','roles:manage','invitations:manage','audit:read'];
const timestamp='2026-12-02T09:00:00Z';
const role={id:ids.role,name:'검증 운영 등급',scope:'assigned',capabilities:['members:read','applications:read','applications:write'],isSuperAdmin:false,isSystem:false,status:'active',version:1};
const applications=Array.from({length:18},(_,index)=>({id:makeId(100+index),memberId:ids.member,type:'normal',status:'received',version:1,assignedAdminId:null,createdAt:timestamp,updatedAt:timestamp,contact:{name:`검증 신청 ${index+1}`,phone:'010-****-0000'},contactMasked:true,contactState:'available',contactExpiresAt:Date.UTC(2099,0,1),units:1,consent:{version:'2026-12-01.2',documents:['eligibility-normal','collection-normal','transfer-normal'],acceptedAt:timestamp}}));
async function mock(page,options={}) {
  const state={loggedIn:options.loggedIn!==false,denied:options.denied===true,requests:[],query:null,uncertain:false,contextCalls:0,...options};
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&['4173','4183'].includes(url.port)){state.localOrigin=url.origin;return route.continue();}
    if(url.origin!=='https://media.modua.co.kr')return route.abort();
    state.requests.push({path:url.pathname,method:request.method()});
    const headers={'access-control-allow-origin':state.localOrigin||'http://127.0.0.1:4173','access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'Content-Type','cache-control':'no-store'};
    const reply=(payload,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(payload)});
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const path=url.pathname;
    if(path==='/api/life/session')return reply({configured:true,authorized:state.loggedIn,csrf:'synthetic_csrf_only',memberPublicId:state.loggedIn?(state.actorId||ids.actor):null,regularReady:true,billingDaySupported:false});
    if(path==='/api/life/logout')return reply({authorized:false});
    if(path==='/api/life/admin/invitations/preview')return reply({item:{id:ids.invitation,roleId:ids.role,roleName:role.name,scope:'assigned',policyVersion:1,expiresAt:'2026-12-03T09:00:00Z',status:'issued',intendedForCurrentMember:false}});
    if(path==='/api/life/admin/invitations/claim'){state.claim=request.postDataJSON();return reply({item:{id:ids.invitation,status:'claimed_pending_identity_review'}});}
    if(path==='/api/life/admin/invitations'&&request.method()==='POST'){state.inviteBody=request.postDataJSON();state.inviteCount=(state.inviteCount||0)+1;return reply({item:{id:ids.invitation,status:'issued'},token:'synthetic-invitation-token-only'});}
    if(path==='/api/life/admin/roles'&&request.method()==='POST'){state.savedRole=request.postDataJSON();return reply({item:{...role,...state.savedRole,id:'role_00000000000040008000000000000003'}});}
    if(path==='/api/life/admin/context'){state.contextCalls++;return state.denied?reply({error:{code:'ADMIN_REQUIRED'}},403):reply({configured:true,authorized:true,member:{id:state.actorId||ids.actor,displayName:'검증 관리자'},administrator:{id:state.administratorId||ids.administrator,roleId:'super_admin',roleName:'검증 총괄',isSuperAdmin:true,scope:state.scope||'all',version:state.administratorVersion||1},capabilities:state.capabilities||permissions,policyVersion:1,csrf:'synthetic_csrf_only'});}
    if(path==='/api/life/admin/dashboard')return reply({counts:{received:18,reviewing:2,needs_information:1,awaiting_partner:1,totalMembers:1},recentApplications:applications.slice(0,3),central:{enabled:false,reason:'CENTRAL_CONTRACT_NOT_CONNECTED'},points:{enabled:false,reason:'AUTHORITATIVE_SOURCE_NOT_CONNECTED',balance:null}});
    if(path==='/api/life/admin/applications'){state.query={q:url.searchParams.get('q'),status:url.searchParams.get('status')};state.memberFilter=url.searchParams.get('memberId');return reply({items:applications,nextCursor:null});}
    if(path.endsWith('/transition')){const transition=request.postDataJSON();state.transition=transition;state.transitionCount=(state.transitionCount||0)+1;if(state.holdTransition)await new Promise(resolve=>{state.releaseTransition=()=>{state.holdTransition=false;resolve();};});if(state.uncertain)return reply({error:{code:'UPSTREAM_RESPONSE_UNKNOWN'}},503);if(state.transitionFailure)return reply({error:{code:state.transitionFailure===410?'CONTACT_PAYLOAD_REMOVED':'APPLICATION_VERSION_CONFLICT'}},state.transitionFailure);const id=path.split('/').at(-2),prior={...(applications.find(item=>item.id===id)||applications[0]),...state.applicationChanges?.[id]},item={...prior,status:transition.status,version:transition.expectedVersion+1},noteOnly=prior.status===transition.status&&Boolean(transition.note?.trim());state.applicationChanges={...state.applicationChanges,[id]:item};state.applicationEvents={...state.applicationEvents,[id]:[...(state.applicationEvents?.[id]||[]),{id:makeId(950+state.transitionCount),type:noteOnly?'note':'transition',fromStatus:noteOnly?null:prior.status,toStatus:noteOnly?null:item.status,noteAvailable:Boolean(transition.note),createdAt:timestamp}]};return reply(state.invalidTransitionResponse?{unexpected:true}:{item});}
    if(/^\/api\/life\/admin\/applications\/[a-f0-9-]{36}\/contact$/.test(path)){state.contactBody=request.postDataJSON();return reply({applicationId:path.split('/').at(-2),version:1,contact:{name:'검증 신청자 원문',phone:'010-0000-0000',birthDate:'1990-01-15',residentRegistrationFirstDigit:'1'},notes:[{eventId:makeId(900),note:'합성 업무 메모'}]});}
    if(/^\/api\/life\/admin\/applications\/[a-f0-9-]{36}$/.test(path)){if(state.applicationError)return reply({error:{code:'APPLICATION_NOT_FOUND'}},state.applicationError);const id=path.split('/').at(-1);let item={...(applications.find(item=>item.id===id)||applications[0]),...state.applicationChanges?.[id]};if(state.contactState)item={...item,contact:null,contactState:state.contactState};return reply({item,events:state.applicationEvents?.[id]||[],membership:null});}
    if(path==='/api/life/admin/members')return reply({items:[{id:ids.member,displayName:state.maliciousName||'검증 회원',status:'active',createdAt:timestamp,phoneMasked:'010-****-0000'}],nextCursor:null});
    if(path==='/api/life/admin/members/'+ids.member&&request.method()==='PATCH'){state.memberChange=request.postDataJSON();state.memberStatus=state.memberChange.status;return reply({item:{id:ids.member,status:state.memberStatus,version:2}});}
    if(path==='/api/life/admin/members/'+ids.member)return reply({item:{id:ids.member,displayName:'검증 회원',status:state.memberStatus||'active',version:state.memberStatus?2:1,createdAt:timestamp},consents:[]});
    if(path==='/api/life/admin/members/'+ids.member+'/contact')return reply({contact:{name:'검증 회원',phone:'010-0000-0000'}});
    if(path==='/api/life/admin/administrators')return reply({items:[{id:ids.administrator,displayName:'검증 관리자',roleId:ids.role,roleName:role.name,status:'active',scope:'all',version:1}],nextCursor:null});
    if(path==='/api/life/admin/roles')return reply({items:[role],nextCursor:null});
    if(path==='/api/life/admin/invitations')return reply({items:[],nextCursor:null});
    if(path==='/api/life/admin/audit')return reply({items:[],nextCursor:null});
    if(path==='/api/life/admin/integrations/central')return reply({enabled:false,reason:'CENTRAL_CONTRACT_NOT_CONNECTED'});
    if(path==='/api/life/admin/points')return reply({enabled:false,reason:'AUTHORITATIVE_SOURCE_NOT_CONNECTED',balance:null,items:[]});
    return reply({error:{code:'MOCK_ROUTE_NOT_DEFINED'}},404);
  });
  return state;
}
const nav=(page,kind)=>page.locator(`[data-nav="${kind}"]:visible`).first();
async function expectNoOverflow(page){expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}
async function cycleAdminVisibility(page){await page.evaluate(()=>{for(const value of ['hidden','visible']){Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>value});document.dispatchEvent(new Event('visibilitychange'));}});}
async function returnToAdminTab(page,state){const calls=state.contextCalls;await cycleAdminVisibility(page);await expect.poll(()=>state.contextCalls).toBeGreaterThan(calls);await expect(page.getByText('현재 상태를 확인하고 있습니다.',{exact:true})).toHaveCount(0);}
async function openFirstApplication(page){await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();await expect(page.locator('#transition-form')).toBeVisible();}

test('익명·일반회원은 사적 목록 없이 로그인·권한 화면만 표시한다',async({page})=>{
  const state=await mock(page,{loggedIn:false});await page.goto('/admin/');
  await expect(page.getByRole('heading',{name:'로그인하고 계속하세요.'})).toBeVisible();
  expect(state.contextCalls).toBe(0);await expect(page.locator('[name="robots"]')).toHaveAttribute('content',/noindex/);
  state.loggedIn=true;state.denied=true;await page.reload();
  await expect(page.getByRole('heading',{name:'관리자 권한이 필요합니다.'})).toBeVisible();
  await expect(page.getByText('검증 신청 1',{exact:true})).toHaveCount(0);await expectNoOverflow(page);
});

test('접수 검색·필터·스크롤을 상세 복귀에서 유지하고 현재 권한으로 다시 조회한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'applications').click();
  await page.getByRole('textbox',{name:'회원 검색'}).fill('검증 회원');await page.getByLabel('처리 상태',{exact:true}).selectOption('received');await page.getByRole('button',{name:'검색',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'회원 검색'})).toHaveValue('검증 회원');expect(state.query).toEqual({q:'검증 회원',status:'received'});
  const item=page.locator('[data-open="application"]').nth(15);await item.scrollIntoViewIfNeeded();const scroll=await page.evaluate(()=>scrollY);await item.click();
  await expect(page.getByRole('heading',{name:'신청 내용',exact:true})).toBeVisible();await page.getByRole('button',{name:'목록으로',exact:true}).click();
  await expect(page.getByRole('heading',{name:'신청 접수',exact:true})).toBeVisible();await expect(page.getByRole('textbox',{name:'회원 검색'})).toHaveValue('검증 회원');
  await expect(page.getByLabel('처리 상태',{exact:true})).toHaveValue('received');await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(Math.max(0,scroll-100));
  expect(state.contextCalls).toBeGreaterThan(3);await expectNoOverflow(page);
});

test('권한 회수 응답 후 현재 화면과 뒤로가기에서 사적 정보가 복원되지 않는다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();
  await expect(page.getByRole('heading',{name:'신청 내용',exact:true})).toBeVisible();await page.locator('#transition-form [name="note"]').fill('권한 회수 시 폐기할 합성 메모');state.denied=true;
  await page.getByRole('button',{name:'최신 상태 확인',exact:true}).click();await expect(page.getByRole('heading',{name:'관리자 권한이 필요합니다.'})).toBeVisible();
  await expect(page.getByText('검증 신청 1',{exact:true})).toHaveCount(0);await page.goBack();await expect(page.getByRole('heading',{name:'관리자 권한이 필요합니다.'})).toBeVisible();
  await expect(page.getByText('010-****-0000',{exact:true})).toHaveCount(0);
  state.denied=false;await page.getByRole('button',{name:'권한 다시 확인',exact:true}).click();await openFirstApplication(page);await expect(page.locator('#transition-form [name="note"]')).toHaveValue('');
});

test('불명확한 저장 결과를 성공으로 표시하지 않고 같은 화면의 재전송을 막는다',async({page})=>{
  const state=await mock(page,{uncertain:true});await page.goto('/admin/');await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();
  const form=page.locator('#transition-form');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');await form.locator('[name="note"]').fill('저장 여부를 확인할 합성 업무 메모');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();
  await expect(form.getByRole('alert')).toContainText('서버 응답을 확인하지 못했습니다.');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();expect(state.transitionCount).toBe(1);
  await expect(form.locator('[name="note"]')).toHaveValue('저장 여부를 확인할 합성 업무 메모');
  expect(state.transition).toMatchObject({expectedVersion:1,status:'reviewing',csrf:'synthetic_csrf_only'});expect(state.transition.nonce).toMatch(/^[a-f0-9-]{36}$/);await expect(page.getByText('담당 배정을 저장했습니다.',{exact:true})).toHaveCount(0);
  await returnToAdminTab(page,state);await expect(form.locator('[name="note"]')).toHaveValue('저장 여부를 확인할 합성 업무 메모');await expect(form.getByRole('alert')).toContainText('서버 응답을 확인하지 못했습니다.');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();await form.evaluate(element=>element.requestSubmit());expect(state.transitionCount).toBe(1);
});

test('상태를 유지한 메모 단독 저장은 현재 버전과 일회 요청값으로 한 번 저장한다',async({page},testInfo)=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();
  const form=page.locator('#transition-form'),note=form.locator('[name="note"]');
  await note.fill('  재단 담당자의 GCA 확인에 관한 합성 메모  ');
  await expect(form.locator('button[type="submit"]')).toHaveText('메모 저장');await expect(page.locator('button[form="transition-form"]')).toHaveText('메모 저장');await expect(form.locator('button[type="submit"]')).toBeEnabled();await expect(page.locator('button[form="transition-form"]')).toBeEnabled();
  await expectNoOverflow(page);await page.screenshot({path:testInfo.outputPath('admin-note-only-ready.png'),fullPage:true});await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();
  await expect(form.locator('[name="expectedVersion"]')).toHaveValue('2');await expect(note).toHaveValue('');await expect(form.getByLabel('처리 상태',{exact:true})).toHaveValue('received');
  expect(state.transitionCount).toBe(1);expect(state.transition).toMatchObject({expectedVersion:1,status:'received',note:'재단 담당자의 GCA 확인에 관한 합성 메모',csrf:'synthetic_csrf_only'});expect(state.transition.nonce).toMatch(/^[a-f0-9-]{36}$/);
  expect(state.applicationChanges[applications[0].id]).toMatchObject({status:'received',version:2,assignedAdminId:null,contactExpiresAt:applications[0].contactExpiresAt});expect(state.applicationEvents[applications[0].id]).toHaveLength(1);expect(state.applicationEvents[applications[0].id][0]).toMatchObject({type:'note',fromStatus:null,toStatus:null,noteAvailable:true});await expect(page.locator('.timeline')).toContainText('업무 메모 저장');await expect(page.locator('.timeline')).not.toContainText('→');
  await returnToAdminTab(page,state);await expect(note).toHaveValue('');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();await form.evaluate(element=>element.requestSubmit());expect(state.transitionCount).toBe(1);
  expect(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length}))).toEqual({local:0,session:0});await expectNoOverflow(page);
});

test('실제 상태 변경에는 입력한 메모와 현재 버전 및 일회 요청값을 함께 보낸다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();
  const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('  상담 DB 전달 전 내용 확인  ');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');
  await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();
  await expect.poll(()=>state.transitionCount).toBe(1);expect(state.transition).toMatchObject({expectedVersion:1,status:'reviewing',note:'상담 DB 전달 전 내용 확인',csrf:'synthetic_csrf_only'});expect(state.transition.nonce).toMatch(/^[a-f0-9-]{36}$/);
  await expect(form.locator('[name="note"]')).toHaveValue('');await returnToAdminTab(page,state);await expect(form.locator('[name="note"]')).toHaveValue('');expect(state.transitionCount).toBe(1);
});

test('빈 메모와 공백만 있는 메모는 같은 상태로 전송하지 않는다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');
  for(const note of ['', ' \n\t ']){await form.locator('[name="note"]').fill(note);await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();await form.evaluate(element=>element.requestSubmit());expect(state.transitionCount||0).toBe(0);}
});

for(const status of ['reviewing','needs_information','awaiting_partner'])test(`${status} 접수의 메모 단독 저장은 상태와 담당 및 접근기한을 보존한다`,async({page})=>{
  const state=await mock(page,{applicationChanges:{[applications[0].id]:{status,version:4,assignedAdminId:ids.administrator}}});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');
  await form.locator('[name="note"]').fill('현재 처리 단계에서 추가한 합성 업무 메모');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect(form.locator('[name="expectedVersion"]')).toHaveValue('5');expect(state.transition).toMatchObject({expectedVersion:4,status,note:'현재 처리 단계에서 추가한 합성 업무 메모'});expect(state.applicationChanges[applications[0].id]).toMatchObject({status,assignedAdminId:ids.administrator,contactExpiresAt:applications[0].contactExpiresAt});expect(state.transitionCount).toBe(1);
});

test('버전 변경 뒤 복원된 메모는 명시적으로 편집한 다음 현재 상태와 최신 버전으로 저장한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('이전 상태에서 작성한 합성 메모');
  state.applicationChanges={[applications[0].id]:{status:'reviewing',version:2}};await returnToAdminTab(page,state);await expect(form.locator('[name="note"]')).toHaveValue('이전 상태에서 작성한 합성 메모');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();await form.evaluate(element=>element.requestSubmit());expect(state.transitionCount||0).toBe(0);
  await form.locator('[name="note"]').fill('현재 검토 상태를 확인한 뒤 정리한 합성 메모');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeEnabled();await returnToAdminTab(page,state);await expect(form.locator('[name="note"]')).toHaveValue('현재 검토 상태를 확인한 뒤 정리한 합성 메모');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect(form.locator('[name="expectedVersion"]')).toHaveValue('3');expect(state.transition).toMatchObject({expectedVersion:2,status:'reviewing',note:'현재 검토 상태를 확인한 뒤 정리한 합성 메모'});expect(state.transitionCount).toBe(1);
});

for(const [label,options]of [['503',{uncertain:true}],['408',{transitionFailure:408}],['잘못된 성공 응답',{invalidTransitionResponse:true}]])test(`메모 단독 저장의 ${label} 뒤에는 초안을 보존하고 재전송하지 않는다`,async({page})=>{
  const state=await mock(page,options);await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('저장 결과를 확인할 합성 메모');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect(form.getByRole('alert')).toContainText('서버 응답을 확인하지 못했습니다.');const request=JSON.stringify(state.transition);
  await expect(form.locator('[name="note"]')).toHaveValue('저장 결과를 확인할 합성 메모');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();await form.evaluate(element=>element.requestSubmit());await returnToAdminTab(page,state);await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();await expect(form.locator('[name="note"]')).toHaveValue('저장 결과를 확인할 합성 메모');await form.evaluate(element=>element.requestSubmit());expect(state.transitionCount).toBe(1);expect(JSON.stringify(state.transition)).toBe(request);expect(state.transition.status).toBe('received');
});

test('메모 단독 저장 중 중복 제출과 탭 복귀는 같은 요청을 다시 보내지 않는다',async({page})=>{
  const state=await mock(page,{holdTransition:true});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('한 번만 기록할 합성 메모');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>typeof state.releaseTransition).toBe('function');const nonce=state.transition.nonce;
  const calls=state.contextCalls;try{await form.evaluate(element=>{element.requestSubmit();element.requestSubmit();});await cycleAdminVisibility(page);expect(state.contextCalls).toBe(calls);await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();await expect(form.locator('[name="note"]')).toHaveValue('한 번만 기록할 합성 메모');await form.evaluate(element=>element.requestSubmit());expect(state.transitionCount).toBe(1);}finally{state.releaseTransition();}
  await expect(form.locator('[name="expectedVersion"]')).toHaveValue('2');await expect.poll(()=>state.contextCalls).toBeGreaterThan(calls);await expect(form.locator('[name="note"]')).toHaveValue('');await expect(form.getByLabel('처리 상태',{exact:true})).toHaveValue('received');expect(state.transitionCount).toBe(1);expect(state.transition.nonce).toBe(nonce);expect(state.applicationEvents[applications[0].id]).toHaveLength(1);
});

for(const [label,change]of [['종결',{status:'closed',contactState:'closed'}],['철회',{status:'withdrawn',contactState:'closed'}],['만료',{contactState:'expired',contactExpiresAt:Date.UTC(2000,0,1)}],['원문 제거',{contactState:'destroyed'}],['배정 범위 밖',{assignedAdminId:makeId(88)}]])test(`${label} 접수는 메모 단독 저장을 허용하지 않는다`,async({page})=>{
  const state=await mock(page,{...(label==='배정 범위 밖'?{scope:'assigned'}:{}),applicationChanges:{[applications[0].id]:change}});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await expect(form.locator('[name="note"]')).toBeDisabled();await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();await form.evaluate(element=>{element.elements.note.value='비허용 메모를 직접 제출한 합성 검사';element.requestSubmit();});expect(state.transitionCount||0).toBe(0);await expect(form.locator('[name="note"]')).toHaveValue('');await expect(form.locator('[name="note"]')).toBeDisabled();
});

test('메모 단독 저장이 권한 회수로 거절되면 초안을 지우고 관리자 화면을 닫는다',async({page})=>{
  const state=await mock(page,{transitionFailure:403});await page.goto('/admin/');await openFirstApplication(page);await page.locator('#transition-form [name="note"]').fill('권한 회수 전의 합성 메모');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect(page.getByRole('heading',{name:'관리자 권한이 필요합니다.'})).toBeVisible();expect(state.transitionCount).toBe(1);state.transitionFailure=0;await page.getByRole('button',{name:'권한 다시 확인',exact:true}).click();await openFirstApplication(page);await expect(page.locator('#transition-form [name="note"]')).toHaveValue('');
});

test('탭 복귀는 새 권한과 같은 접수 버전을 확인한 뒤 메모와 선택 상태만 복원한다',async({page},testInfo)=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');
  await form.locator('[name="note"]').fill('탭을 이동해도 남아야 하는 합성 메모');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');
  const contactForm=page.locator('#application-contact-form');await contactForm.getByLabel('연락처 조회 사유').fill('합성 메모와 별도 원문 확인');await contactForm.getByRole('button',{name:'신청자 연락처 확인'}).click();await expect(page.getByText('검증 신청자 원문',{exact:true})).toBeVisible();
  await returnToAdminTab(page,state);await expect(form.locator('[name="note"]')).toHaveValue('탭을 이동해도 남아야 하는 합성 메모');await expect(form.getByLabel('처리 상태',{exact:true})).toHaveValue('reviewing');await expect(form.locator('[name="expectedVersion"]')).toHaveValue('1');await expect(page.getByText('검증 신청자 원문',{exact:true})).toHaveCount(0);expect(state.transitionCount||0).toBe(0);
  expect(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length}))).toEqual({local:0,session:0});await expectNoOverflow(page);await page.screenshot({path:testInfo.outputPath('admin-draft-preserved.png'),fullPage:true});
});

test('서로 다른 신청의 초안을 분리하고 뒤로 복귀한 신청에만 복원한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const note=page.locator('#transition-form [name="note"]');await note.fill('첫 번째 접수 합성 메모');
  await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.locator('[data-open="application"]').nth(1).click();await expect(note).toHaveValue('');await note.fill('두 번째 접수 합성 메모');await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.locator('[data-open="application"]').first().click();await expect(note).toHaveValue('첫 번째 접수 합성 메모');
  await returnToAdminTab(page,state);await expect(note).toHaveValue('첫 번째 접수 합성 메모');expect(state.transitionCount||0).toBe(0);
});

test('다른 작업으로 버전이 바뀌면 메모만 복원하고 명시한 새 변경에 최신 버전을 사용한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('최신 상태 확인 후 이어 쓸 합성 메모');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');
  state.applicationChanges={[applications[0].id]:{status:'needs_information',version:2}};await returnToAdminTab(page,state);await expect(form.locator('[name="note"]')).toHaveValue('최신 상태 확인 후 이어 쓸 합성 메모');await expect(form.getByLabel('처리 상태',{exact:true})).toHaveValue('needs_information');await expect(form.locator('[name="expectedVersion"]')).toHaveValue('2');await expect(form.locator('[data-transition-draft-notice]')).toContainText('메모만 복원했습니다.');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();expect(state.transitionCount||0).toBe(0);
  await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');await returnToAdminTab(page,state);await expect(form.getByLabel('처리 상태',{exact:true})).toHaveValue('reviewing');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>state.transitionCount).toBe(1);expect(state.transition).toMatchObject({expectedVersion:2,status:'reviewing',note:'최신 상태 확인 후 이어 쓸 합성 메모'});
});

for(const [label,change]of [['로그인 계정',{actorId:makeId(70)}],['관리자 할당',{administratorId:makeId(71)}],['관리자 권한 버전',{administratorVersion:2}],['쓰기 권한',{capabilities:permissions.filter(permission=>permission!=='applications:write')}],['담당 범위',{scope:'assigned'}]])test(`${label} 변경 후에는 이전 메모 초안을 복원하지 않는다`,async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const note=page.locator('#transition-form [name="note"]');await note.fill('권한 변경 전에만 접근 가능한 합성 메모');Object.assign(state,change);await returnToAdminTab(page,state);if(change.capabilities)await expect(note).toHaveCount(0);else await expect(note).toHaveValue('');
  for(const key of Object.keys(change))delete state[key];await returnToAdminTab(page,state);await expect(note).toHaveValue('');expect(state.transitionCount||0).toBe(0);
});

test('종결·철회·접근 제한·기간 만료·원문 파기·신청 회원 변경 후 초안을 폐기한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const note=page.locator('#transition-form [name="note"]');
  for(const change of [{status:'closed'},{status:'withdrawn'},{contactState:'restricted'},{contactState:'expired'},{contactState:'destroyed'},{contactExpiresAt:'2000-01-01T00:00:00Z'},{memberId:makeId(72)}]){
    await note.fill('접근 범위가 바뀌면 폐기할 합성 메모');state.applicationChanges={[applications[0].id]:change};await returnToAdminTab(page,state);await expect(note).toHaveValue('');state.applicationChanges={};await returnToAdminTab(page,state);await expect(note).toHaveValue('');
  }
  expect(state.transitionCount||0).toBe(0);
});

test('숫자형 접근기한 만료는 메모를 폐기하되 메모 없는 업무 종결을 막지 않는다',async({page},testInfo)=>{
  await page.clock.install({time:new Date('2026-12-03T00:00:00Z')});const state=await mock(page,{applicationChanges:{[applications[0].id]:{status:'reviewing',contactExpiresAt:Date.UTC(2026,11,3,0,1)}}});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('기한 만료 전에 작성한 합성 메모');await form.getByLabel('처리 상태',{exact:true}).selectOption('awaiting_partner');await page.clock.fastForward(61000);await expect(form.locator('[name="note"]')).toHaveValue('');await expect(form.locator('[name="note"]')).toBeDisabled();await expect(form.getByLabel('처리 상태',{exact:true})).toBeEnabled();await expect(form.getByLabel('처리 상태',{exact:true})).toHaveValue('reviewing');expect(state.transitionCount||0).toBe(0);
  await form.getByLabel('처리 상태',{exact:true}).selectOption('closed');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeEnabled();await expectNoOverflow(page);await page.screenshot({path:testInfo.outputPath('admin-note-expired-status-available.png'),fullPage:true});page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>state.transitionCount).toBe(1);expect(state.transition).toMatchObject({expectedVersion:1,status:'closed',note:''});
});

for(const [label,expiry]of [['숫자 밀리초',Date.UTC(2099,0,1)],['ISO UTC','2099-01-01T00:00:00Z'],['ISO 시간대','2099-01-01T09:00:00+09:00']])test(`${label} 접근기한에서 메모 복원과 상태 변경을 허용한다`,async({page})=>{
  const state=await mock(page,{applicationChanges:{[applications[0].id]:{contactExpiresAt:expiry}}});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('기한 형식 호환 검사용 합성 메모');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');await returnToAdminTab(page,state);await expect(form.locator('[name="note"]')).toHaveValue('기한 형식 호환 검사용 합성 메모');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeEnabled();await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>state.transitionCount).toBe(1);expect(state.transition).toMatchObject({status:'reviewing',note:'기한 형식 호환 검사용 합성 메모',expectedVersion:1});
});

test('잘못되거나 누락된 접근기한으로 메모를 복원하거나 전송하지 않는다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form'),note=form.locator('[name="note"]');
  for(const expiry of [undefined,null,true,{},[],0,-1,4070908800000.5,Number.MAX_SAFE_INTEGER,'4070908800000','','not-a-date','2099-02-30T00:00:00Z','2099-01-01']){
    await note.fill('기한 검증 전까지만 보관할 합성 메모');state.applicationChanges={[applications[0].id]:{contactExpiresAt:expiry}};await returnToAdminTab(page,state);await expect(note).toHaveValue('');await expect(note).toBeDisabled();await expect(form.getByLabel('처리 상태',{exact:true})).toBeEnabled();state.applicationChanges={};await returnToAdminTab(page,state);await expect(note).toHaveValue('');
  }
  expect(state.transitionCount||0).toBe(0);
});

for(const status of ['closed','withdrawn'])test(`접근기한이 지난 열린 접수도 메모 없이 ${status} 처리할 수 있다`,async({page})=>{
  const state=await mock(page,{applicationChanges:{[applications[0].id]:{status:'reviewing',contactState:'expired',contactExpiresAt:Date.UTC(2000,0,1)}}});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await expect(form.locator('[name="note"]')).toBeDisabled();await form.getByLabel('처리 상태',{exact:true}).selectOption(status);page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>state.transitionCount).toBe(1);expect(state.transition).toMatchObject({status,note:'',expectedVersion:1});
});

test('저장 대기 중 같은 접수로 복귀해도 늦은 성공 뒤에는 잠금을 풀고 최신 상태를 확인한다',async({page})=>{
  const state=await mock(page,{holdTransition:true});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('지연 저장 합성 메모');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>typeof state.releaseTransition).toBe('function');const nonce=state.transition.nonce;
  await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();await expect(form.locator('[name="note"]')).toHaveValue('지연 저장 합성 메모');await expect(page.getByRole('button',{name:/^(처리 내용|메모) 저장$/})).toBeDisabled();state.releaseTransition();await expect(form.locator('[name="expectedVersion"]')).toHaveValue('2');await expect(form.locator('[name="note"]')).toHaveValue('');await expect(form.getByLabel('처리 상태',{exact:true})).toBeEnabled();expect(state.transitionCount).toBe(1);
  await returnToAdminTab(page,state);await expect(form.locator('[name="note"]')).toHaveValue('');await form.getByLabel('처리 상태',{exact:true}).selectOption('needs_information');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>state.transitionCount).toBe(2);expect(state.transition).toMatchObject({expectedVersion:2,status:'needs_information',note:''});expect(state.transition.nonce).not.toBe(nonce);
});

test('늦은 저장 성공은 다른 접수에 새로 작성한 메모를 덮어쓰지 않는다',async({page})=>{
  const state=await mock(page,{holdTransition:true});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('첫 접수 지연 저장 메모');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>typeof state.releaseTransition).toBe('function');await nav(page,'applications').click();await page.locator('[data-open="application"]').nth(1).click();await form.locator('[name="note"]').fill('다른 접수에 새로 작성한 메모');const calls=state.contextCalls,response=page.waitForResponse(response=>response.url().endsWith('/transition'));state.releaseTransition();await response;await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await expect(form.locator('[name="note"]')).toHaveValue('다른 접수에 새로 작성한 메모');expect(state.contextCalls).toBe(calls);expect(state.transitionCount).toBe(1);
});

test('늦은 저장 성공은 변경된 로그인 계정의 새 초안을 지우거나 재조회하지 않는다',async({page})=>{
  const state=await mock(page,{holdTransition:true});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('이전 계정의 지연 저장 메모');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>typeof state.releaseTransition).toBe('function');await nav(page,'applications').click();state.actorId=makeId(73);await page.locator('[data-open="application"]').first().click();await expect(form.locator('[name="note"]')).toHaveValue('');await form.locator('[name="note"]').fill('변경된 계정의 합성 메모');const calls=state.contextCalls,response=page.waitForResponse(response=>response.url().endsWith('/transition'));state.releaseTransition();await response;await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await expect(form.locator('[name="note"]')).toHaveValue('변경된 계정의 합성 메모');expect(state.contextCalls).toBe(calls);expect(state.transitionCount).toBe(1);
});

test('저장 대기 중 메모 접근기한이 끝나면 확정 거절 응답 뒤에도 메모 입력을 다시 열지 않는다',async({page})=>{
  await page.clock.install({time:new Date('2026-12-03T00:00:00Z')});const state=await mock(page,{holdTransition:true,transitionFailure:409,applicationChanges:{[applications[0].id]:{status:'reviewing',contactExpiresAt:Date.UTC(2026,11,3,0,0,5)}}});await page.goto('/admin/');await openFirstApplication(page);const form=page.locator('#transition-form');await form.locator('[name="note"]').fill('대기 중 만료될 합성 메모');await form.getByLabel('처리 상태',{exact:true}).selectOption('awaiting_partner');await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();await expect.poll(()=>typeof state.releaseTransition).toBe('function');await page.clock.fastForward(5100);await expect(form.locator('[name="note"]')).toHaveValue('');state.releaseTransition();await expect(form.getByRole('alert')).toContainText('최신 상태를 확인해 주세요.');await expect(form.locator('[name="note"]')).toBeDisabled();await expect(form.getByLabel('처리 상태',{exact:true})).toBeEnabled();expect(state.transitionCount).toBe(1);
});

test('로그아웃과 페이지 재진입 뒤에는 메모 초안을 복원하지 않는다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const note=page.locator('#transition-form [name="note"]');await note.fill('로그아웃 전에만 유지할 합성 메모');await nav(page,'menu').click();await page.locator('[data-action="logout"]:visible').first().click();await expect(page.getByRole('heading',{name:'로그인하고 계속하세요.'})).toBeVisible();
  await page.reload();await openFirstApplication(page);await expect(note).toHaveValue('');await note.fill('페이지를 떠나면 지울 합성 메모');await page.reload();await openFirstApplication(page);await expect(note).toHaveValue('');expect(state.transitionCount||0).toBe(0);
});

test('현재 신청 조회가 범위 밖으로 바뀐 뒤에는 초안을 다시 복원하지 않는다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await openFirstApplication(page);const note=page.locator('#transition-form [name="note"]');await note.fill('조회 범위를 벗어나면 폐기할 합성 메모');state.applicationError=404;await returnToAdminTab(page,state);await expect(page.getByRole('heading',{name:'상태를 확인하지 못했습니다.'})).toBeVisible();state.applicationError=0;await page.getByRole('button',{name:'다시 확인',exact:true}).click();await expect(note).toHaveValue('');expect(state.transitionCount||0).toBe(0);
});

test('초대 링크는 등급·범위 확인 후 명시 수락하고 승인 전에는 관리자가 되지 않는다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/#invite=synthetic-invitation-token-only');
  await expect(page.getByRole('heading',{name:'관리자 초대',exact:true})).toBeVisible();await expect(page.getByText(role.name,{exact:true})).toBeVisible();await expect(page.getByText('담당 업무만',{exact:true})).toBeVisible();
  expect(state.requests.filter(request=>request.path.endsWith('/claim'))).toHaveLength(0);expect(new URL(page.url()).hash).toBe('');
  expect(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length}))).toEqual({local:0,session:0});
  await page.getByRole('button',{name:'이 등급과 범위로 수락'}).click();await expect(page.getByRole('heading',{name:'총괄 관리자의 확인을 기다립니다.'})).toBeVisible();
  expect(state.claim).toMatchObject({roleId:ids.role,policyVersion:1});expect(state.contextCalls).toBe(0);await expect(page.locator('.mobile-nav')).toHaveCount(0);await expectNoOverflow(page);
});

test('업무 등급 편집에서 총괄 전용 권한을 일반 등급으로 만들 수 없다',async({page})=>{
  await mock(page);await page.goto('/admin/');await nav(page,'menu').click();await nav(page,'roles').click();await page.getByRole('button',{name:'등급 추가'}).click();
  await expect(page.getByRole('heading',{name:'업무 등급 추가'})).toBeVisible();
  for(const permission of ['roles:manage','invitations:manage','administrators:manage','sync:configure'])await expect(page.locator(`input[value="${permission}"]`)).toBeDisabled();
  await expect(page.getByLabel('등급 이름')).toBeVisible();await expectNoOverflow(page);
});

test('원천 미연결 포인트는 실제 잔액과 지급 완료로 표현하지 않는다',async({page})=>{
  await mock(page);await page.goto('/admin/');await nav(page,'menu').click();await nav(page,'points').click();
  await expect(page.getByRole('heading',{name:'포인트 원장'})).toBeVisible();await expect(page.getByText('납부·사용·취소 원천 미연결',{exact:false})).toBeVisible();
  await expect(page.getByText('0P',{exact:true})).toHaveCount(0);await expectNoOverflow(page);
});

test('회원 문자열을 HTML로 실행하지 않으며 주요 관리자 화면은 화면 폭에 맞는다',async({page},testInfo)=>{
  await mock(page,{maliciousName:'<img src=x onerror=alert(1)>'});await page.goto('/admin/');await expect(page.getByRole('heading',{name:'운영 홈',exact:true})).toBeVisible();await expectNoOverflow(page);
  await page.screenshot({path:testInfo.outputPath('admin-home.png'),fullPage:true});await nav(page,'members').click();
  await expect(page.locator('.record-title')).toContainText('<img src=x onerror=alert(1)>');await expect(page.locator('img[src="x"]')).toHaveCount(0);await page.locator('[data-open="member"]').first().click();
  await expect(page.getByRole('heading',{name:'회원 정보',exact:true})).toBeVisible();await expectNoOverflow(page);await page.screenshot({path:testInfo.outputPath('admin-member.png'),fullPage:true});
});

test('신청자 원문은 사유를 입력한 별도 조회 후만 보이며 뒤로 복귀에 보관하지 않는다',async({page},testInfo)=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();
  await expect(page.getByText('검증 신청자 원문',{exact:true})).toHaveCount(0);await expect(page.getByText('1990-01-15',{exact:true})).toHaveCount(0);const form=page.locator('#application-contact-form');await form.getByLabel('연락처 조회 사유').fill('접수 상담 연락처 확인');await form.getByRole('button',{name:'신청자 연락처 확인'}).click();
  await expect(page.getByText('검증 신청자 원문',{exact:true})).toBeVisible();await expect(page.getByText('1990-01-15',{exact:true})).toBeVisible();await expect(page.locator('#application-contact-result')).toContainText('주민등록번호 뒤 첫 자리');expect(await page.evaluate(()=>JSON.stringify({history:history.state,session:{...sessionStorage},local:{...localStorage}}))).not.toContain('1990-01-15');expect(state.contactBody).toMatchObject({reason:'접수 상담 연락처 확인',csrf:'synthetic_csrf_only'});
  await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.locator('[data-open="application"]').first().click();await expect(page.getByText('검증 신청자 원문',{exact:true})).toHaveCount(0);await expect(page.getByText('1990-01-15',{exact:true})).toHaveCount(0);await expectNoOverflow(page);
  await page.screenshot({path:testInfo.outputPath('admin-application.png'),fullPage:true});
});

test('업무 등급 저장은 선택한 일반 업무 권한만 전달한다',async({page},testInfo)=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'menu').click();await nav(page,'roles').click();await page.getByRole('button',{name:'등급 추가'}).click();
  await page.getByLabel('등급 이름').fill('상담 업무 등급');await page.getByLabel('회원 조회',{exact:true}).check();await expectNoOverflow(page);await page.screenshot({path:testInfo.outputPath('admin-role.png'),fullPage:true});await page.getByRole('button',{name:'등급 저장',exact:true}).click();
  await expect(page.getByRole('heading',{name:'업무 등급',exact:true})).toBeVisible();expect(state.savedRole).toMatchObject({name:'상담 업무 등급',scope:'assigned',capabilities:['members:read']});
});

test('발급한 초대 링크는 현재 화면에서만 확인하고 다른 메뉴로 이동하면 제거한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'menu').click();await nav(page,'invitations').click();await page.getByRole('button',{name:'초대 만들기'}).click();
  await page.getByLabel('관리자 업무 등급').selectOption(ids.role);await page.getByRole('button',{name:'초대 링크 발급'}).click();await expect(page.locator('#one-time-invite')).toHaveValue(/\/admin\/#invite=/);
  expect(state.inviteCount).toBe(1);expect(state.inviteBody).toMatchObject({roleId:ids.role,scope:'assigned'});expect(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length}))).toEqual({local:0,session:0});await nav(page,'menu').click();await expect(page.locator('#one-time-invite')).toHaveCount(0);
});

test('회원 상태 변경은 별도 확인과 현재 버전을 사용한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'members').click();await page.locator('[data-open="member"]').first().click();const form=page.locator('#member-state-form');await form.getByLabel('회원 상태',{exact:true}).selectOption('suspended');await form.getByLabel('변경 사유').fill('합성 상태 변경 검증');page.once('dialog',dialog=>dialog.accept());await form.getByRole('button',{name:'회원 상태 변경'}).click();await expect.poll(()=>state.memberChange?.status).toBe('suspended');expect(state.memberChange).toMatchObject({expectedVersion:1,csrf:'synthetic_csrf_only'});
});

test('접수 조회 제한·기간 만료·실제 파기를 구분하고 원문 조회를 차단한다',async({page})=>{
  const state=await mock(page,{contactState:'restricted'});
  await page.goto('/admin/');
  await nav(page,'applications').click();
  await page.locator('[data-open="application"]').first().click();
  const contactForm=page.locator('#application-contact-form');
  await expect(page.getByText('종결되거나 철회된 접수의 연락처와 업무 메모는 조회할 수 없습니다.',{exact:false})).toBeVisible();
  await expect(contactForm).toHaveCount(0);
  state.contactState='expired';
  await page.getByRole('button',{name:'최신 상태 확인',exact:true}).click();
  await expect(page.getByText('조회 가능 기간이 끝나 연락처와 업무 메모를 확인할 수 없습니다.',{exact:false})).toBeVisible();
  await expect(contactForm).toHaveCount(0);
  state.contactState='destroyed';
  await page.getByRole('button',{name:'최신 상태 확인',exact:true}).click();
  await expect(page.getByText('연락처와 업무 메모가 파기됐습니다.',{exact:false})).toBeVisible();
  await expect(contactForm).toHaveCount(0);
});

test('회원 상세는 최근 접수를 요약하고 전체 목록에 같은 회원 범위를 유지한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'members').click();await page.locator('[data-open="member"]').first().click();await expect(page.locator('[data-open="application"]')).toHaveCount(5);await page.getByRole('button',{name:'신청별 동의 기록',exact:true}).click();await expect(page.getByRole('heading',{name:'신청 접수',exact:true})).toBeVisible();await expect.poll(()=>state.memberFilter).toBe(ids.member);await page.goBack();await expect(page.getByRole('heading',{name:'회원 정보',exact:true})).toBeVisible();await page.getByRole('button',{name:'회원 접수 전체 보기'}).click();await expect(page.getByRole('heading',{name:'신청 접수',exact:true})).toBeVisible();await expect.poll(()=>state.memberFilter).toBe(ids.member);
});

test('종결·탈퇴 영향 확인에서 취소하면 요청하지 않고 후원·계약과 구분한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();await page.locator('#transition-form').getByLabel('처리 상태',{exact:true}).selectOption('closed');let prompt='';page.once('dialog',dialog=>{prompt=dialog.message();return dialog.dismiss();});await page.getByRole('button',{name:/^(처리 내용|메모) 저장$/}).click();expect(state.transitionCount||0).toBe(0);expect(prompt).toContain('연락처와 업무 메모 조회가 제한');expect(prompt).toContain('개인정보 삭제와 정기후원 결제·상조 계약 종료는 별도');
  await nav(page,'members').click();await page.locator('[data-open="member"]').first().click();const form=page.locator('#member-state-form');await form.getByLabel('회원 상태',{exact:true}).selectOption('withdrawn');await form.getByLabel('변경 사유').fill('합성 탈퇴 상태 검증');page.once('dialog',dialog=>{prompt=dialog.message();return dialog.dismiss();});await form.getByRole('button',{name:'회원 상태 변경'}).click();expect(state.memberChange).toBeUndefined();expect(prompt).toContain('회원의 원문 연락처를 조회할 수 없습니다');expect(prompt).toContain('개인정보 삭제와 정기후원 결제·상조 계약 종료는 별도');
  page.once('dialog',dialog=>dialog.accept());await form.getByRole('button',{name:'회원 상태 변경'}).click();await expect(page.getByText('탈퇴한 회원의 원문 연락처는 조회할 수 없습니다.',{exact:true})).toBeVisible();await expect(page.locator('#contact-form,#grant-admin-form')).toHaveCount(0);
});
