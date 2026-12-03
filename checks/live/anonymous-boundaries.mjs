export const anonymousApiPaths=Object.freeze([
 '/api/life/admin/context','/api/life/admin/dashboard','/api/life/admin/members',
 '/api/life/admin/invitations','/api/life/admin/roles','/api/life/admin/administrators',
 '/api/life/admin/applications','/api/life/admin/points','/api/life/admin/integrations/central',
 '/api/life/admin/audit','/api/life/member','/api/life/applications','/api/life/points',
]);
export const anonymousApiDenials=Object.freeze(anonymousApiPaths.flatMap(path=>[401,403].map(status=>Object.freeze({path,status}))));
export function anonymousBackendPath(url) {
 return url.origin!=='https://media.modua.co.kr'||(!url.search&&!url.hash&&['/api/life/session',...anonymousApiPaths].includes(url.pathname));
}
export function exactAnonymousDenial(url,method,status,expected=[]) {
 if(url.origin!=='https://media.modua.co.kr'||url.search||url.hash||method!=='GET')return false;
 return expected.some(item=>anonymousApiPaths.includes(item.path)&&item.path===url.pathname&&item.status===status&&[401,403].includes(item.status));
}
export function safePageErrorName(error) {
 return typeof error?.name==='string'&&/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(error.name)?error.name:'Error';
}
