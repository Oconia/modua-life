import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../public/applicant-profile.js',import.meta.url),'utf8');
const window={};vm.runInNewContext(source,{window});const profile=window.ModuaApplicantProfile;
test('SNS hints preserve only real complete dates and Korean mobile numbers, never infer a resident digit',()=>{
 assert.equal(profile.birthDate('19900228'),'1990-02-28');
 assert.equal(profile.birthDate('2000-02-29'),'2000-02-29');
 for(const value of ['1990-02-29','1900-02-29','0000-01-15','1990','01-15','2099-01-15',null,19900115])assert.equal(profile.birthDate(value),'');
 for(const number of ['+82 10-0000-0000','+82 (0)10-0000-0000','010-0000-0000','01000000000'])assert.equal(profile.phone(number),'01000000000');
 for(const number of ['+1 202 555 0101','not-a-number','010-****-0000'])assert.equal(profile.phone(number),'');
 const hint=profile.prefill({nickname:'별명',gender:'male',birthyear:'1990',birthday:'0115',residentRegistrationFirstDigit:'1'});
 assert.deepEqual(JSON.parse(JSON.stringify(hint)),{});
 assert.equal(profile.prefill({name:'가***'}).name,undefined);
});
test('application validates the calendar, adult age, one-digit length and birth century',()=>{
 const valid={birthDate:'1990-01-15',residentRegistrationFirstDigit:'1'};
 assert.equal(profile.error(valid),'');
 for(const digit of ['1','2','5','6'])assert.equal(profile.error({...valid,residentRegistrationFirstDigit:digit}),'');
 for(const digit of ['3','4','7','8'])assert.equal(profile.error({birthDate:'2000-02-29',residentRegistrationFirstDigit:digit}),'');
 for(const patch of [{birthDate:'1990-02-30'},{birthDate:'2020-01-15',residentRegistrationFirstDigit:'3'},{residentRegistrationFirstDigit:'1234567'},{residentRegistrationFirstDigit:''},{residentRegistrationFirstDigit:1},{residentRegistrationFirstDigit:'3'}])assert.notEqual(profile.error({...valid,...patch}),'');
 const today=profile.today(),adultYear=Number(today.slice(0,4))-19,birthday=String(adultYear)+today.slice(4);
 assert.equal(profile.error({birthDate:birthday,residentRegistrationFirstDigit:adultYear>=2000?'3':'1'}),'');
});