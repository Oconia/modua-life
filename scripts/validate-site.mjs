import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const root = path.resolve('public');
const origin = 'https://life.modua.co.kr';
const files = fs.readdirSync(root, { recursive:true }).filter(name => fs.statSync(path.join(root,name)).isFile());
function localFile(url, from) {
  if (!url || url.startsWith('#') || /^(?:mailto|tel|data|javascript):/.test(url)) return;
  const resolved = new URL(url, origin + '/' + from.replaceAll(path.sep,'/'));
  if (resolved.origin !== origin) return;
  let target = path.join(root, decodeURIComponent(resolved.pathname));
  if (resolved.pathname.endsWith('/')) target = path.join(target, 'index.html');
  assert.ok(target.startsWith(root + path.sep), 'Reference must remain inside public: ' + url);
  assert.ok(fs.existsSync(target) && fs.statSync(target).isFile(), `${from}: missing local reference ${url}`);
}
let checkedReferences=0;
const pages=files.filter(name=>name.endsWith('.html'));
for (const name of pages) {
  const text=fs.readFileSync(path.join(root,name),'utf8');
  for(const match of text.matchAll(/\b(?:src|href)="([^"]+)"/g)) {localFile(match[1],name);checkedReferences++;}
  for(const match of text.matchAll(/\bsrcset="([^"]+)"/g)) for(const part of match[1].split(',')){localFile(part.trim().split(/\s+/)[0],name);checkedReferences++;}
  for(const match of text.matchAll(/<meta[^>]*property="og:image"[^>]*content="([^"]+)"/g)) localFile(match[1],name);
}
for (const name of files.filter(name=>name.endsWith('.js'))) {
  const result=spawnSync(process.execPath,['--check',path.join(root,name)],{encoding:'utf8'});
  assert.equal(result.status,0,`${name}: JavaScript syntax failure ${result.stderr}`);
}
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const shareMatch=app.match(/const shareTitle\s*=\s*({[\s\S]*?});/);
assert.ok(shareMatch,'Static shared-story titles must be present');
const shareTitles=vm.runInNewContext('('+shareMatch[1]+')');
const context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'hero-stories.js'),'utf8'),context);
const shareKeys=[...new Set([...Object.keys(shareTitles),...context.window.HeroStories.map(s=>s.key)])];
for(const key of shareKeys) {
  const name=`stories/${key}/index.html`;
  const file=path.join(root,name);assert.ok(fs.existsSync(file),'Shared story route missing: '+key);
  const html=fs.readFileSync(file,'utf8');
  assert.ok(html.includes(`rel="canonical" href="${origin}/stories/${key}/"`),'Canonical must match shared route: '+key);
}
const main=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.equal([...main.matchAll(/<article[^>]*class="[^"]*hero-slide/g)].length,8,'Eight hero stories must remain');
assert.equal(fs.readFileSync(path.join(root,'CNAME'),'utf8').trim(),'life.modua.co.kr');
assert.ok(fs.existsSync(path.join(root,'.nojekyll')));
console.log(JSON.stringify({pages:pages.length,sharedRoutes:shareKeys.length,checkedReferences,javascript:'passed',heroStories:8}));
