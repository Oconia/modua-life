(() => {
'use strict';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function birthDate(value){
 if(typeof value!=='string')return '';
 const date=/^\d{8}$/.test(value)?value.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'):value;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'1800-01-01'||date>today())return '';
 const parsed=new Date(date+'T00:00:00Z');
 return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===date?date:'';
}
function phone(value){
 if(typeof value!=='string'||value.length>40)return '';
 const compact=value.replace(/[\s()-]/g,'').replace(/^\+82(?:0)?/,'0');
 return /^01[016789]\d{7,8}$/.test(compact)?compact:'';
}
function prefill(source){
 const result={};
 if(!source||typeof source!=='object')return result;
 if(typeof source.name==='string'&&source.name.trim().length<=30&&!/[<>\u0000-\u001f\u007f-\u009f]/.test(source.name)&&!source.name.includes('*'))result.name=source.name.trim();
 const number=phone(source.phone);if(number)result.phone=number;
 const date=birthDate(source.birthDate);if(date)result.birthDate=date;
 return result;
}
function error(data){
 const date=birthDate(data.birthDate);
 if(!date)return '생년월일을 YYYY-MM-DD 형식으로 정확히 입력해 주세요.';
 const now=today(),adultYear=Number(now.slice(0,4))-19;
 if(date>String(adultYear)+now.slice(4))return '만 19세 이상부터 상담을 신청할 수 있습니다.';
 const digit=data.residentRegistrationFirstDigit;
 if(typeof digit!=='string'||!/^\d$/.test(digit))return '주민등록번호 뒤 첫 자리만 한 자리 입력해 주세요.';
 const century=Math.floor(Number(date.slice(0,4))/100);
 if(!({18:'90',19:'1256',20:'3478'}[century]||'').includes(digit))return '생년월일과 주민등록번호 뒤 첫 자리를 다시 확인해 주세요.';
 return '';
}
window.ModuaApplicantProfile=Object.freeze({birthDate,phone,prefill,error,today});
})();
