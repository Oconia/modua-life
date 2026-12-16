/** MODUA Shared Sharing Kit v1 — ES modules, no dependencies. */
export function httpsUrl(value) {
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.username || u.password || u.hash) throw new Error('공유 주소는 해시·인증정보 없는 HTTPS여야 합니다.');
  return u.href;
}
const idPattern = /^[a-zA-Z0-9_-]{1,80}$/;
export function resourceOrder(c, resourceId) {
  const r=c.resources[resourceId];
  if(!r)throw new Error('공유 대상 오류');
  return r.order ?? c.order ?? Object.keys(r.images || {});
}
export function validateConfig(c) {
  for (const k of ['serviceId','campaignId']) if (!idPattern.test(c[k] || '')) throw new Error(`설정 오류: ${k}`);
  const origin = new URL(httpsUrl(c.origin));
  if (origin.pathname !== '/' || origin.search) throw new Error('origin은 도메인까지만 지정합니다.');
  const validOrder=o=>Array.isArray(o) && new Set(o).size===o.length && o.every(x=>idPattern.test(x));
  if(c.order!==undefined && !validOrder(c.order))throw new Error('공통 순환 ID 설정 오류');
  if (!c.resources || !Object.keys(c.resources).length) throw new Error('공유 콘텐츠가 필요합니다.');
  for (const [id,r] of Object.entries(c.resources)) {
    if (!idPattern.test(id) || typeof r.title !== 'string' || !r.title.trim() || typeof r.description !== 'string') throw new Error('콘텐츠 설정 오류');
    httpsUrl(r.url);
    if(r.images!==undefined && (!r.images || Array.isArray(r.images) || typeof r.images!=='object'))throw new Error('이미지 목록 설정 오류');
    const order=resourceOrder(c,id);
    if(!validOrder(order))throw new Error('콘텐츠별 순서 설정 오류');
    for (const variant of order) {
      const a = r.images?.[variant];
      if (!a) throw new Error(`이미지 없음: ${id}/${variant}`);
      httpsUrl(a.url);
      if (!Number.isInteger(a.width) || !Number.isInteger(a.height) || a.width<1 || a.height<1) throw new Error('이미지 크기 오류');
    }
    if (new Set(order.map(v=>r.images[v].url)).size !== order.length) throw new Error('순환 이미지 주소가 중복됩니다.');
  }
  return c;
}
// v1.1 scopes independent lists by resource; new campaign/version is a fresh sequence.
export const storageKey = (c,resourceId='home') => `modua:share:v1.1:${c.serviceId}:${c.campaignId}:${resourceId}`;
export function nextVariant(c, raw, resourceId='home') {
  const order=resourceOrder(c,resourceId);
  if(order.length<=1)return order[0] ?? 'text';
  if (raw === null) return order[0];
  let state;
  try { state=JSON.parse(raw); } catch { throw new Error('공유 순서 저장값이 손상되었습니다.'); }
  if (state?.schema !== 1 || !order.includes(state.last)) throw new Error('캠페인/순서 저장값을 확인해 주세요.');
  return order[(order.indexOf(state.last)+1)%order.length];
}
export function variantUrl(c, resourceId, variant) {
  const order=resourceOrder(c,resourceId);
  if (!(order.length ? order.includes(variant) : variant==='text')) throw new Error('공유 대상 오류');
  return `${new URL(c.origin).origin}/share/${c.campaignId}/${resourceId}/${variant}/`;
}
export function makeIntent(c, resourceId, variant, requestId) {
  const r=c.resources[resourceId];
  const order=resourceOrder(c,resourceId);
  if (!r || !(order.length ? order.includes(variant) : variant==='text')) throw new Error('공유 대상 오류');
  return Object.freeze({requestId,resourceId,variant,title:r.title,description:r.description,targetUrl:httpsUrl(r.url),image:r.images?.[variant] ?? null,mode:order.length===0?'text':order.length===1?'fixed':'rotation',shareUrl:variantUrl(c,resourceId,variant)});
}
export function kakaoPayload(intent) {
  if(!intent.image)return {objectType:'text',text:Array.from(`${intent.title}\n${intent.description}`).slice(0,200).join(''),link:{webUrl:intent.targetUrl,mobileWebUrl:intent.targetUrl},buttonTitle:'자세히 보기',installTalk:false};
  return {objectType:'feed', content:{title:intent.title,description:intent.description,imageUrl:intent.image.url,imageWidth:intent.image.width,imageHeight:intent.image.height,link:{webUrl:intent.targetUrl,mobileWebUrl:intent.targetUrl}},buttons:[{title:'자세히 보기',link:{webUrl:intent.targetUrl,mobileWebUrl:intent.targetUrl}}],installTalk:false};
}
export const webPayload = intent => ({title:intent.title,text:intent.description,url:intent.shareUrl});
export function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/** Must run on the server, before sending the HTML. Never put OG tags only in JS. */
export function renderDocument(intent, trustedBodyHtml, extraHead='') {
  const e=escapeHtml;
  const imageTags=intent.image?`<meta property="og:image" content="${e(intent.image.url)}"><meta property="og:image:width" content="${intent.image.width}"><meta property="og:image:height" content="${intent.image.height}"><meta property="og:image:alt" content="${e(intent.image.alt||intent.title)}"><meta name="twitter:image" content="${e(intent.image.url)}">`:'';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(intent.title)}</title><meta name="robots" content="noindex,follow"><link rel="canonical" href="${e(intent.shareUrl)}"><meta property="og:type" content="website"><meta property="og:title" content="${e(intent.title)}"><meta property="og:description" content="${e(intent.description)}"><meta property="og:url" content="${e(intent.shareUrl)}">${imageTags}<meta name="twitter:card" content="${intent.image?'summary_large_image':'summary'}"><meta name="twitter:title" content="${e(intent.title)}"><meta name="twitter:description" content="${e(intent.description)}">${extraHead}</head><body>${trustedBodyHtml}</body></html>`;
}
