export const KAKAO_SDK_URL='https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js';
const loads=new Map();
/** Start at page mount, not during the Kakao button click. Never bundle a secret. */
export function prepareKakao({javascriptKey,existingSdk,integrity,nonce}={}) {
  if(existingSdk){
    if(!existingSdk.isInitialized?.() || !existingSdk.Share?.sendDefault) return Promise.reject(new Error('기존 카카오 SDK 초기화를 확인해 주세요.'));
    return Promise.resolve(existingSdk); // Existing app/login owner explicitly supplies the instance.
  }
  if(!/^[a-f0-9]{32}$/i.test(javascriptKey||''))return Promise.reject(new Error('카카오 JavaScript 키 설정이 필요합니다.'));
  if(loads.has(javascriptKey))return loads.get(javascriptKey);
  const p=(async()=>{
    if(!window.Kakao){
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src=KAKAO_SDK_URL;script.async=true;
        if(integrity){script.integrity=integrity;script.crossOrigin='anonymous';}
        if(nonce)script.nonce=nonce;
        const timer=setTimeout(()=>{script.remove();reject(new Error('카카오 연결 시간이 초과되었습니다.'));},10000);
        script.onload=()=>{clearTimeout(timer);resolve();};
        script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('카카오 연결을 확인해 주세요.'));};
        document.head.append(script);
      });
    }
    const sdk=window.Kakao;
    if(typeof sdk?.init!=='function'||typeof sdk?.isInitialized!=='function')throw new Error('카카오 공유 SDK를 사용할 수 없습니다.');
    if(sdk.isInitialized())throw new Error('기존 SDK가 초기화되어 있습니다. existingSdk로 명시적으로 연결해 주세요.');
    sdk.init(javascriptKey);
    if(typeof sdk.Share?.sendDefault!=='function')throw new Error('카카오 공유 SDK 초기화를 확인해 주세요.');
    return sdk;
  })();
  loads.set(javascriptKey,p);p.catch(()=>loads.delete(javascriptKey));return p;
}
