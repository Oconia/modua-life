import { validateConfig, makeIntent, renderDocument, resourceOrder } from './core.js';
/** Web-standard Request/Response adapter. Call BEFORE SPA fallback/static routing.
 * renderBody receives a public registry entry, must render the SAME destination content.
 * trusted body/head are application HTML, never unsanitized user-provided HTML.
 */
export function createShareHandler(config, renderBody, {extraHead=''}={}) {
  const c=validateConfig(config);
  return async function(request) {
    const url=new URL(request.url);
    if(!url.pathname.startsWith('/share/'))return null;
    const no=()=>new Response('공유 페이지를 찾을 수 없습니다.',{status:404});
    const parts=url.pathname.split('/');
    if(parts.length!==5 || parts[2]!==c.campaignId || url.search)return no();
    const [, , ,resourceId,variant]=parts;
    if(!Object.hasOwn(c.resources,resourceId))return no();
    const order=resourceOrder(c,resourceId);
    if(!(order.length ? order.includes(variant) : variant==='text'))return no();
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    const intent=makeIntent(c,resourceId,variant,'server-render');
    const body=await renderBody({resourceId,resource:c.resources[resourceId],intent});
    if(typeof body!=='string')throw new Error('renderBody must return trusted HTML');
    const html=renderDocument(intent,body,extraHead);
    return new Response(request.method==='HEAD'?null:html,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}});
  };
}
/** Retain immutable previous campaigns when adding/reordering images. */
export function createShareRegistry(configs, renderBody, options={}) {
  const handlers=new Map();
  for(const c of configs){
    if(handlers.has(c.campaignId))throw new Error('캠페인 ID 중복');
    handlers.set(c.campaignId,createShareHandler(c,renderBody,options));
  }
  return async request=>{
    const u=new URL(request.url);
    if(!u.pathname.startsWith('/share/'))return null;
    const handler=handlers.get(u.pathname.split('/')[2]);
    return handler?handler(request):new Response('공유 페이지를 찾을 수 없습니다.',{status:404});
  };
}
