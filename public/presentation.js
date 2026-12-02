(() => {
'use strict';
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const shapes={back:'<path d="m15 5-7 7 7 7"/>',home:'<path d="m3 10 9-7 9 7v11H3Z"/><path d="M9 21v-8h6v8"/>',close:'<path d="m5 5 14 14M19 5 5 19"/>',share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/>'};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+shapes[name]+'</svg>';
function detailLinks(html){return html.replace(/<button([^>]*data-action="detail"[^>]*)>([\s\S]*?)<\/button>/g,(original,attributes,body)=>{const key=attributes.match(/data-story="([^"]+)"/)?.[1];if(!/^[a-z0-9-]{1,80}$/.test(key||''))return original;return '<a'+attributes.replace(/\s+type="button"/g,'')+' href="/stories/'+key+'/">'+body+'</a>';});}
function story(key){
 const s=window.Catalog.story(key);let body=s.body;
 if(key==='normal')body+='<div class="story-full-catalog">'+[['funeral','장례 서비스 전체'],['health','헬스케어 전체'],['life','전환·생활 혜택'],['cards','제휴카드'],['terms','납입·환급 조건']].map(([tab,title])=>'<details class="faq-item"><summary>'+title+'</summary><div class="faq-answer">'+window.Catalog.html(tab)+'</div></details>').join('')+'</div>';
 body=detailLinks(body);
 const sources='<aside class="source-note" aria-label="안내 기준과 문의"><p>상품·혜택 기준은 <a href="/guide/">SONO 450 상품 안내서</a>와 해당 서비스 이용조건을 확인해 주세요.</p><p>운영·문의 <a href="/#footer-oconia">주식회사 오코니아</a> · <a href="tel:16610068">가입 문의 1661-0068</a></p></aside>';
 return {label:key==='normal'?'SONO 450':s.kicker,class:'full-mobile',html:(s.asset?'<div class="dialog-hero"><img src="'+esc(s.asset)+'" alt="'+esc(s.title)+'" fetchpriority="high"></div>':'')+'<article class="dialog-body story-article"><nav class="story-breadcrumb" aria-label="현재 위치"><a href="/">모두아 상조</a><span aria-hidden="true"> / </span><span>'+esc(s.kicker)+'</span></nav><p class="dialog-kicker">'+esc(s.kicker)+'</p><h1 class="dialog-title">'+esc(s.title)+'</h1><div class="story-body">'+body+'</div>'+sources+'</article><div class="dialog-bottom"><button class="btn btn-dark" data-action="'+(s.actionType==='points'?'wallet':'apply')+'" data-type="'+esc(s.actionType)+'">'+esc(s.actionLabel)+'</button></div>'};
}
function overlay(view,top){return '<div class="overlay-backdrop" data-overlay-backdrop><section class="dialog '+(view.class||'')+'" role="dialog" aria-modal="true" aria-label="'+esc(view.label)+'" tabindex="-1"><div class="dialog-top"><button class="icon-btn" data-action="close" aria-label="뒤로가기">'+icon('back')+'</button><strong>'+esc(view.label)+'</strong><div class="dialog-top-actions">'+(top.kind==='story'?'<button class="icon-btn" data-action="share" data-story="'+esc(top.key)+'" aria-label="콘텐츠 공유">'+icon('share')+'</button>':'')+'<button class="icon-btn" data-action="home" aria-label="모두아 홈">'+icon('home')+'</button><button class="icon-btn" data-action="close" aria-label="닫기">'+icon('close')+'</button></div></div>'+view.html+'</section></div>';}
function faq(){return window.Catalog.faq.map(item=>'<details class="faq-item"><summary>'+esc(item.q)+'</summary><div class="faq-answer">'+esc(item.a)+'</div></details>').join('');}
window.ModuaPresentation=Object.freeze({story,overlay,faq,detailLinks});
})();
