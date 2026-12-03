import {test} from 'node:test';
import assert from 'node:assert/strict';
import {anonymousApiDenials,anonymousBackendPath,exactAnonymousDenial,safePageErrorName} from './anonymous-boundaries.mjs';
test('anonymous denial exceptions require the exact origin, GET, path and intended status',()=>{
 const url=new URL('https://media.modua.co.kr/api/life/admin/members');
 for(const status of [401,403])assert(exactAnonymousDenial(url,'GET',status,anonymousApiDenials));
 for(const [target,method,status,allow]of [
  [url,'POST',403,anonymousApiDenials],[url,'GET',404,anonymousApiDenials],[url,'GET',500,anonymousApiDenials],[url,'GET',401,[]],
  [new URL(url.href+'?memberId=synthetic'),'GET',401,anonymousApiDenials],
  [new URL('https://life.modua.co.kr/api/life/admin/members'),'GET',401,anonymousApiDenials],
  [new URL('https://media.modua.co.kr/api/life/admin/members/unknown'),'GET',401,anonymousApiDenials],
 ])assert.equal(exactAnonymousDenial(target,method,status,allow),false);
});
test('page errors retain only a bounded class name, never raw message or stack',()=>{
 assert.equal(safePageErrorName({name:'TypeError',message:'private text not retained'}),'TypeError');
 assert.equal(safePageErrorName({name:'invalid class with private data'}),'Error');
 assert.equal(safePageErrorName(null),'Error');
});
test('anonymous QA never follows dynamic payment/member identifiers or SNS callbacks',()=>{
 assert(anonymousBackendPath(new URL('https://media.modua.co.kr/api/life/session')));
 for(const path of ['/api/life/attempts/11111111-1111-4111-8111-111111111111','/api/life/admin/members/11111111-1111-4111-8111-111111111111','/auth/gca/callback?code=synthetic','/life/donation/result?state=synthetic','/api/life/session?member=synthetic'])assert.equal(anonymousBackendPath(new URL(path,'https://media.modua.co.kr')),false);
});
