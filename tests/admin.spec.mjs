import { test, expect } from '@playwright/test';

const makeId=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const ids={actor:makeId(9),member:makeId(1),administrator:makeId(2),role:'operations_manager',invitation:makeId(5)};
const permissions=['members:read','members:contact','members:write','members:export','applications:read','applications:write','applications:assign','memberships:read','memberships:write','points:read','points:adjust','sync:read','sync:retry','sync:configure','administrators:read','administrators:manage','roles:manage','invitations:manage','audit:read'];
const timestamp='2026-12-02T09:00:00Z';
const role={id:ids.role,name:'검증 운영 등급',scope:'assigned',capabilities:['members:read','applications:read','applications:write'],isSuperAdmin:false,isSystem:false,status:'active',version:1};
const applications=Array.from({length:18},(_,index)=>({id:makeId(100+index),memberId:ids.member,type:'normal',status:'received',version:1,assignedAdminId:null,createdAt:timestamp,updatedAt:timestamp,contact:{name:`검증 신청 ${index+1}`,phone:'010-****-0000'},contactMasked:true,units:1,consent:{version:'2026-12-01.2',documents:['eligibility-normal','collection-normal','transfer-normal'],acceptedAt:timestamp}}));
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
    if(path==='/api/life/session')return reply({configured:true,authorized:state.loggedIn,csrf:'synthetic_csrf_only',memberPublicId:state.loggedIn?ids.actor:null,regularReady:true,billingDaySupported:false});
    if(path==='/api/life/logout')return reply({authorized:false});
    if(path==='/api/life/admin/invitations/preview')return reply({item:{id:ids.invitation,roleId:ids.role,roleName:role.name,scope:'assigned',policyVersion:1,expiresAt:'2026-12-03T09:00:00Z',status:'issued',intendedForCurrentMember:false}});
    if(path==='/api/life/admin/invitations/claim'){state.claim=request.postDataJSON();return reply({item:{id:ids.invitation,status:'claimed_pending_identity_review'}});}
    if(path==='/api/life/admin/invitations'&&request.method()==='POST'){state.inviteBody=request.postDataJSON();state.inviteCount=(state.inviteCount||0)+1;return reply({item:{id:ids.invitation,status:'issued'},token:'synthetic-invitation-token-only'});}
    if(path==='/api/life/admin/roles'&&request.method()==='POST'){state.savedRole=request.postDataJSON();return reply({item:{...role,...state.savedRole,id:'role_00000000000040008000000000000003'}});}
    if(path==='/api/life/admin/context'){state.contextCalls++;return state.denied?reply({error:{code:'ADMIN_REQUIRED'}},403):reply({configured:true,authorized:true,member:{id:ids.actor,displayName:'검증 관리자'},administrator:{id:ids.administrator,roleId:'super_admin',roleName:'검증 총괄',isSuperAdmin:true,scope:'all',version:1},capabilities:permissions,policyVersion:1,csrf:'synthetic_csrf_only'});}
    if(path==='/api/life/admin/dashboard')return reply({counts:{received:18,reviewing:2,needs_information:1,awaiting_partner:1,totalMembers:1},recentApplications:applications.slice(0,3),central:{enabled:false,reason:'CENTRAL_CONTRACT_NOT_CONNECTED'},points:{enabled:false,reason:'AUTHORITATIVE_SOURCE_NOT_CONNECTED',balance:null}});
    if(path==='/api/life/admin/applications'){state.query={q:url.searchParams.get('q'),status:url.searchParams.get('status')};state.memberFilter=url.searchParams.get('memberId');return reply({items:applications,nextCursor:null});}
    if(path.endsWith('/transition')){state.transition=request.postDataJSON();state.transitionCount=(state.transitionCount||0)+1;return state.uncertain?reply({error:{code:'UPSTREAM_RESPONSE_UNKNOWN'}},503):reply({item:{...applications[0],status:state.transition.status,version:2}});}
    if(/^\/api\/life\/admin\/applications\/[a-f0-9-]{36}\/contact$/.test(path)){state.contactBody=request.postDataJSON();return reply({applicationId:path.split('/').at(-2),version:1,contact:{name:'검증 신청자 원문',phone:'010-0000-0000'},notes:[{eventId:makeId(900),note:'합성 업무 메모'}]});}
    if(/^\/api\/life\/admin\/applications\/[a-f0-9-]{36}$/.test(path)){let item=applications.find(item=>item.id===path.split('/').at(-1))||applications[0];if(state.contactState)item={...item,contact:null,contactState:state.contactState};return reply({item,events:[],membership:null});}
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
  await expect(page.getByRole('heading',{name:'신청 내용',exact:true})).toBeVisible();state.denied=true;
  await page.getByRole('button',{name:'최신 상태 확인',exact:true}).click();await expect(page.getByRole('heading',{name:'관리자 권한이 필요합니다.'})).toBeVisible();
  await expect(page.getByText('검증 신청 1',{exact:true})).toHaveCount(0);await page.goBack();await expect(page.getByRole('heading',{name:'관리자 권한이 필요합니다.'})).toBeVisible();
  await expect(page.getByText('010-****-0000',{exact:true})).toHaveCount(0);
});

test('불명확한 저장 결과를 성공으로 표시하지 않고 같은 화면의 재전송을 막는다',async({page})=>{
  const state=await mock(page,{uncertain:true});await page.goto('/admin/');await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();
  const form=page.locator('#transition-form');await form.getByLabel('처리 상태',{exact:true}).selectOption('reviewing');await page.getByRole('button',{name:'처리 내용 저장',exact:true}).click();
  await expect(form.getByRole('alert')).toContainText('서버 응답을 확인하지 못했습니다.');await expect(page.getByRole('button',{name:'처리 내용 저장',exact:true})).toBeDisabled();expect(state.transitionCount).toBe(1);
  expect(state.transition).toMatchObject({expectedVersion:1,status:'reviewing',csrf:'synthetic_csrf_only'});expect(state.transition.nonce).toMatch(/^[a-f0-9-]{36}$/);await expect(page.getByText('담당 배정을 저장했습니다.',{exact:true})).toHaveCount(0);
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
  await expect(page.getByRole('heading',{name:'포인트 원장'})).toBeVisible();await expect(page.getByText('납부·사용·취소를 확인할 원천이 아직 연결되지 않았습니다.',{exact:false})).toBeVisible();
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
  await expect(page.getByText('검증 신청자 원문',{exact:true})).toHaveCount(0);const form=page.locator('#application-contact-form');await form.getByLabel('연락처 조회 사유').fill('접수 상담 연락처 확인');await form.getByRole('button',{name:'신청자 연락처 확인'}).click();
  await expect(page.getByText('검증 신청자 원문',{exact:true})).toBeVisible();expect(state.contactBody).toMatchObject({reason:'접수 상담 연락처 확인',csrf:'synthetic_csrf_only'});
  await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.locator('[data-open="application"]').first().click();await expect(page.getByText('검증 신청자 원문',{exact:true})).toHaveCount(0);await expectNoOverflow(page);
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
  const state=await mock(page);await page.goto('/admin/');await nav(page,'members').click();await page.locator('[data-open="member"]').first().click();await expect(page.locator('[data-open="application"]')).toHaveCount(5);await page.getByRole('button',{name:'회원 접수 전체 보기'}).click();await expect(page.getByRole('heading',{name:'신청 접수',exact:true})).toBeVisible();await expect.poll(()=>state.memberFilter).toBe(ids.member);
});

test('종결·탈퇴 영향 확인에서 취소하면 요청하지 않고 후원·계약과 구분한다',async({page})=>{
  const state=await mock(page);await page.goto('/admin/');await nav(page,'applications').click();await page.locator('[data-open="application"]').first().click();await page.locator('#transition-form').getByLabel('처리 상태',{exact:true}).selectOption('closed');let prompt='';page.once('dialog',dialog=>{prompt=dialog.message();return dialog.dismiss();});await page.getByRole('button',{name:'처리 내용 저장',exact:true}).click();expect(state.transitionCount||0).toBe(0);expect(prompt).toContain('연락처와 업무 메모 조회가 제한');expect(prompt).toContain('개인정보 삭제와 정기후원 결제·상조 계약 종료는 별도');
  await nav(page,'members').click();await page.locator('[data-open="member"]').first().click();const form=page.locator('#member-state-form');await form.getByLabel('회원 상태',{exact:true}).selectOption('withdrawn');await form.getByLabel('변경 사유').fill('합성 탈퇴 상태 검증');page.once('dialog',dialog=>{prompt=dialog.message();return dialog.dismiss();});await form.getByRole('button',{name:'회원 상태 변경'}).click();expect(state.memberChange).toBeUndefined();expect(prompt).toContain('회원의 원문 연락처를 조회할 수 없습니다');expect(prompt).toContain('개인정보 삭제와 정기후원 결제·상조 계약 종료는 별도');
  page.once('dialog',dialog=>dialog.accept());await form.getByRole('button',{name:'회원 상태 변경'}).click();await expect(page.getByText('탈퇴한 회원의 원문 연락처는 조회할 수 없습니다.',{exact:true})).toBeVisible();await expect(page.locator('#contact-form,#grant-admin-form')).toHaveCount(0);
});
