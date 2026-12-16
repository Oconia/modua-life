import { storageKey, nextVariant, makeIntent, resourceOrder } from './core.js';
/** Acquire BEFORE enabling share buttons. No await is needed in the actual click.
 * Browser-origin Web Lock stays held only while the sheet awaits channel choice.
 * Close/pagehide/30s expiry releases it. No lock = fail explicitly, never fake atomicity.
 */
export function acquireRotation(c, resourceId, {locks,storage,timeoutMs=30000,onExpire=()=>{}}={}) {
  const order=resourceOrder(c,resourceId);
  if(order.length<=1){
    const intent=makeIntent(c,resourceId,order[0]??'text',crypto.randomUUID());let active=true,consumed=false;
    return Promise.resolve({intent,release(){active=false;},consume(){if(!active&&!consumed)throw new Error('공유창이 닫혔습니다.');consumed=true;active=false;return intent;}});
  }
  // Access storage only for actual rotation. Fixed/text sharing must not depend on it.
  try{if(locks===undefined)locks=navigator.locks;if(storage===undefined)storage=localStorage;}catch(e){return Promise.reject(e);}
  if (!locks?.request) return Promise.reject(new Error('이 브라우저의 공유 순서 저장을 지원하지 않습니다. 최신 브라우저에서 열어 주세요.'));
  const key=storageKey(c,resourceId);
  return new Promise((resolve,reject)=>{
    let ready=false;
    locks.request(key,{ifAvailable:true},lock=>{
      if (!lock) { reject(new Error('다른 창에서 공유를 준비 중입니다. 잠시 후 다시 열어 주세요.')); return; }
      let finish, timer, active=true;
      const held=new Promise(r=>{finish=r;});
      const release=()=>{if(!active)return;active=false;clearTimeout(timer);finish();};
      try {
        const variant=nextVariant(c,storage.getItem(key),resourceId);
        const intent=makeIntent(c,resourceId,variant,crypto.randomUUID());
        let consumed=false;
        timer=setTimeout(()=>{release();onExpire();},timeoutMs);
        const lease={intent,release,consume(){
          if(consumed)return intent;
          if(!active)throw new Error('공유 준비 시간이 지났습니다. 다시 열어 주세요.');
          const value=JSON.stringify({schema:1,last:variant,updatedAt:new Date().toISOString()});
          storage.setItem(key,value); // If storage is denied/full, no share and no false persistence claim.
          consumed=true;release();return intent;
        }};
        ready=true;resolve(lease);
      } catch(e) {release();reject(e);}
      return held;
    }).catch(e=>{if(!ready)reject(e);});
  });
}
