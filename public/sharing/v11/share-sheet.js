import {validateConfig,kakaoPayload,webPayload} from './core.js';
import {acquireRotation} from './rotation.js';
import {prepareKakao} from './kakao.js';

const shareIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M5 12v9h14v-9"/></svg>';
const talkIcon='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.7 1.8 5.1 4.5 6.5L5.4 21l4.4-2.5c.7.1 1.5.2 2.2.2 5.5 0 10-3.5 10-7.9S17.5 3 12 3Z"/></svg>';
export function createShareSheet(config, options={}) {
  const c=validateConfig(structuredClone(config));
  if(!globalThis.document || !HTMLDialogElement.prototype.showModal)throw new Error('이 환경은 dialog 어댑터가 필요합니다.');
  const host=document.createElement('modua-share-sheet');
  const root=host.attachShadow({mode:'open'});
  const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./share-sheet.css',import.meta.url).href;
  const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','share-title');
  dialog.innerHTML=`<div class="handle" aria-hidden="true"></div><header><h2 id="share-title">공유하기</h2><button type="button" class="close" aria-label="공유창 닫기">×</button></header><div class="actions"><button type="button" class="kakao">${talkIcon}<span>카카오톡으로 공유</span></button><button type="button" class="other">${shareIcon}<span>다른 앱으로 공유</span></button></div><p class="status" role="status" aria-live="polite" hidden></p><button type="button" class="retry" hidden>다시 준비</button><input class="manual" aria-label="공유 주소" readonly hidden>`;
  root.append(css,dialog);document.body.append(host);
  const q=s=>dialog.querySelector(s), kakao=q('.kakao'),other=q('.other'),status=q('.status'),retry=q('.retry'),manual=q('.manual');
  let sdk=null,sdkError=null,lease=null,intent=null,resourceId=null,busy=false,generation=0,destroyed=false,opener=null,scrollSnapshot=null,nativeUnavailable=false;
  function lockScroll(){
    const body=document.body;const keys=['position','top','left','width','overflow'];
    scrollSnapshot={x:window.scrollX,y:window.scrollY,styles:keys.map(k=>[k,body.style[k]])};
    body.style.position='fixed';body.style.top=`-${scrollSnapshot.y}px`;body.style.left=`-${scrollSnapshot.x}px`;body.style.width='100%';body.style.overflow='hidden';
  }
  function unlockScroll(){if(!scrollSnapshot)return;const snapshot=scrollSnapshot;scrollSnapshot=null;for(const[k,v]of snapshot.styles)document.body.style[k]=v;window.scrollTo(snapshot.x,snapshot.y);}
  const report=(type,detail={})=>{try{options.onEvent?.({type,serviceId:c.serviceId,...detail});}catch{ /* telemetry must never break sharing */ }};
  const say=text=>{status.textContent=text;status.hidden=!text;};
  const isMobile=()=> options.mode==='mobile' || (options.mode!=='desktop' && (navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1)));
  const canNative=()=>!nativeUnavailable && isMobile() && (options.nativeShare || typeof navigator.share==='function');
  const refresh=()=>{
    kakao.disabled=busy || !lease || !sdk;
    other.disabled=busy || !lease;
    other.querySelector('span').textContent=canNative()?'다른 앱으로 공유':'링크 복사';
    dialog.setAttribute('aria-busy',String(busy));
  };
  const sdkTask=(options.sdkReady || prepareKakao(options.kakao)).then(x=>{sdk=x;sdkError=null;if(dialog.open)refresh();},e=>{sdkError=e;report('sdk_unavailable',{reason:String(e?.message||'SDK_UNAVAILABLE')});if(dialog.open){say('카카오톡 연결을 사용할 수 없습니다. 다른 공유 방법을 선택해 주세요.');refresh();}});
  function closed(){
    if(!scrollSnapshot&&!resourceId&&!lease)return;
    generation++;lease?.release();lease=null;busy=false;resourceId=null;intent=null;unlockScroll();
    if(opener?.isConnected)opener.focus({preventScroll:true});
    report('sheet_closed');
  }
  function close(){if(dialog.open)dialog.close();closed();}
  async function prepare(){
    const turn=++generation;
    lease?.release();lease=null;intent=null;retry.hidden=true;manual.hidden=true;say('');refresh();
    try{
      const acquired=await (options.acquireRotation || acquireRotation)(c,resourceId,{...options.rotation,onExpire(){
        if(generation!==turn || !dialog.open)return;
        lease=null;refresh();say('공유 준비 시간이 지났습니다. 다시 준비해 주세요.');retry.hidden=false;
      }});
      if(generation!==turn || !dialog.open){acquired.release();return;}
      lease=acquired;
      if(sdkError)say('카카오톡 연결을 사용할 수 없습니다. 다른 공유 방법을 선택해 주세요.');
      refresh();
    }catch(e){if(generation!==turn||!dialog.open)return;say(e.message);retry.hidden=false;report('prepare_failed');refresh();}
  }
  function open(id,trigger=document.activeElement){
    if(destroyed)throw new Error('이미 해제된 공유 모듈입니다.');
    if(dialog.open)return;
    if(!Object.hasOwn(c.resources,id))throw new Error('등록되지 않은 공개 콘텐츠입니다.');
    opener=trigger;resourceId=id;busy=false;lockScroll();try{dialog.showModal();}catch(e){unlockScroll();throw e;}refresh();q('.close').focus();prepare();
    report('sheet_opened'); // Opening/closing does NOT consume a slot.
  }
  function act(channel){
    if(busy||!lease)return;
    if(channel==='kakao'&&!sdk)return;
    // Validate capabilities before consuming. Everything below calls the platform
    // directly in THIS click stack, without await, SDK download, or fetch.
    const preview=lease.intent;
    const payload=webPayload(preview);
    const native=channel==='other'&&canNative();
    let supported=true;
    if(native && !options.nativeShare && navigator.canShare){try{supported=navigator.canShare(payload);}catch{supported=false;}}
    if(!supported){
      say('이 앱에서는 기본 공유를 사용할 수 없습니다. 주소를 복사해 주세요.');
      nativeUnavailable=true;refresh();return;
    }
    let result;
    try{
      const firstAttempt=!intent;
      intent=lease.consume();const selected=intent;const actionGeneration=generation;busy=true;refresh();say('');
      const stillCurrent=()=>dialog.open && generation===actionGeneration;
      const onFailure=e=>{if(stillCurrent())failed(e);};
      if(firstAttempt)report(selected.mode==='rotation'?'intent_consumed':'fixed_share_prepared',{channel,variant:selected.variant,mode:selected.mode,requestId:selected.requestId});
      if(channel==='kakao'){
        result=sdk.Share.sendDefault(kakaoPayload(intent));
        // Official JS sendDefault may return void. A request is NOT proof of delivery.
        Promise.resolve(result).then(()=>{report('kakao_requested',{variant:selected.variant});if(stillCurrent())close();},onFailure);
      }else if(native){
        result=options.nativeShare?options.nativeShare(payload):navigator.share(payload);
        Promise.resolve(result).then(()=>{report('handoff_completed',{variant:selected.variant});if(stillCurrent())close();},onFailure);
      }else if(navigator.clipboard?.writeText){
        result=navigator.clipboard.writeText(intent.shareUrl);
        Promise.resolve(result).then(()=>{report('link_copied',{variant:selected.variant});if(!stillCurrent())return;busy=false;refresh();say('링크를 복사했습니다.');},()=>{if(!stillCurrent())return;busy=false;refresh();manual.value=selected.shareUrl;manual.hidden=false;manual.focus();manual.select();say('아래 주소를 길게 눌러 복사해 주세요.');});
      }else{
        busy=false;refresh();manual.value=intent.shareUrl;manual.hidden=false;manual.focus();manual.select();say('아래 주소를 길게 눌러 복사해 주세요.');
      }
    }catch(e){failed(e);}
  }
  function failed(e){
    if(!dialog.open)return;
    busy=false;refresh();report(e?.name==='AbortError'?'cancelled_or_no_target':'share_error',{variant:intent?.variant});
    say(e?.name==='AbortError'?'공유가 취소되었거나 사용할 앱이 없습니다.':'공유를 열지 못했습니다. 다시 누르거나 다른 방법을 선택해 주세요.');
    // Same open sheet retries reuse consumed lease/URL. Closing starts a new intent.
  }
  kakao.addEventListener('click',()=>act('kakao'));other.addEventListener('click',()=>act('other'));
  q('.close').addEventListener('click',close);retry.addEventListener('click',prepare);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
  const pagehide=()=>close();window.addEventListener('pagehide',pagehide);
  return {open,close,ready:sdkTask,destroy(){close();destroyed=true;window.removeEventListener('pagehide',pagehide);host.remove();}};
}
