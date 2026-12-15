(() => {
'use strict';
let sheet,opened=false,handlingHistory=false;
const current=Promise.all([import('./v11/share-sheet.js'),import('./config.js')]).then(([{createShareSheet},{config}])=>{
 sheet=createShareSheet(config,{kakao:window.ModuaLifeShareKakao||{},onEvent(event){
  if(event.type==='sdk_unavailable')console.warn('Modua Life sharing SDK unavailable:',event.reason);
  if(event.type==='sheet_opened'){opened=true;history.pushState({...history.state,moduaShare:true},'',location.href);}
  if(event.type==='sheet_closed'){
   opened=false;
   if(history.state?.moduaShare){handlingHistory=true;history.back();}
  }
 }});return sheet;
});
current.catch(()=>{});
window.ModuaLifeSharing=Object.freeze({
 open(id,trigger){current.then(value=>value.open(id,trigger)).catch(()=>window.dispatchEvent(new CustomEvent('modua:share-error')));},
 get isOpen(){return opened;},
 get handlingHistory(){return handlingHistory;},
 close(){sheet?.close();}
});
window.addEventListener('popstate',()=>{
 if(opened||handlingHistory){handlingHistory=true;sheet?.close();setTimeout(()=>{handlingHistory=false;},0);}
});
})();
