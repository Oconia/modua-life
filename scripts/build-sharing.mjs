import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {validateConfig,makeIntent,resourceOrder,escapeHtml} from '../public/sharing/v11/core.js';
const root=path.resolve('public'),source=path.resolve('sharing/campaigns');
const check=process.argv.includes('--check');
const configs=fs.readdirSync(source).filter(f=>f.endsWith('.json')).sort().map(file=>validateConfig(JSON.parse(fs.readFileSync(path.join(source,file),'utf8'))));
assert.ok(configs.length,'At least one campaign is required');
assert.equal(new Set(configs.map(c=>c.campaignId)).size,configs.length,'Unique campaigns required');
const active=JSON.parse(fs.readFileSync('sharing/active.json','utf8')).campaignId;
const current=configs.find(c=>c.campaignId===active);assert.ok(current,'Active campaign must exist');
function generate(file,html){
 const target=path.join(root,file),bytes=html.replace(/\r\n/g,'\n');
 if(check)assert.equal(fs.readFileSync(target,'utf8').replace(/\r\n/g,'\n'),bytes,'Stale sharing output: '+file);
 else{fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);}
}
generate('sharing/config.js','/* Generated from immutable sharing/campaigns configuration. */\nexport const config='+JSON.stringify(current,null,2)+';\n');
let pages=0;
for(const c of configs){
 assert.equal(c.origin,'https://life.modua.co.kr','Life origin');
 for(const [id,resource]of Object.entries(c.resources)){
  const url=new URL(resource.url);assert.equal(url.origin,c.origin);
  assert.ok(url.pathname==='/'||/^\/stories\/[a-z0-9-]+\/$/.test(url.pathname),'Public story only');
  assert.equal(url.search,'');assert.equal(url.hash,'');
  const input=path.join(root,url.pathname,'index.html');
  const original=fs.readFileSync(input,'utf8');
  for(const variant of resourceOrder(c,id).length?resourceOrder(c,id):['text']){
   const intent=makeIntent(c,id,variant,'prerender');
   let result=original;
   for(const pattern of [/<meta\s+property="og:[^"]+"[^>]*>\s*/g,/<meta\s+name="twitter:[^"]+"[^>]*>\s*/g,/<meta\s+name="robots"[^>]*>\s*/g,/<link\s+rel="canonical"[^>]*>\s*/g,/<script id="site-structured-data"[^>]*>[\s\S]*?<\/script>\s*/g])result=result.replace(pattern,'');
   const e=escapeHtml;
   const tags=['<meta name="robots" content="noindex,follow">','<meta name="modua:share-resource" content="'+id+'">','<meta property="og:type" content="website">','<meta property="og:site_name" content="모두아 상조">','<meta property="og:title" content="'+e(intent.title)+'">','<meta property="og:description" content="'+e(intent.description)+'">','<meta property="og:url" content="'+e(intent.shareUrl)+'">','<link rel="canonical" href="'+e(intent.shareUrl)+'">','<meta name="twitter:card" content="'+(intent.image?'summary_large_image':'summary')+'">'];
   if(intent.image){
    const image=new URL(intent.image.url);assert.equal(image.origin,c.origin);assert.equal(image.search,'');assert.equal(image.hash,'');
    assert.ok(fs.existsSync(path.join(root,image.pathname)),'Public image must exist');
    if(c.previewSchema===2)tags.push('<meta property="og:image:alt" content="'+e(intent.image.alt||intent.title)+'">');
    tags.push('<meta property="og:image" content="'+e(intent.image.url)+'">','<meta property="og:image:width" content="'+intent.image.width+'">','<meta property="og:image:height" content="'+intent.image.height+'">','<meta name="twitter:image" content="'+e(intent.image.url)+'">');
   }
   result=result.replace('</head>',tags.join('\n')+'\n</head>');
   assert.equal((result.match(/property="og:image"/g)||[]).length,intent.image?1:0);
   generate('share/'+c.campaignId+'/'+id+'/'+variant+'/index.html',result);pages++;
  }
 }
}
console.log(JSON.stringify({sharingCampaigns:configs.length,sharingPages:pages,active,mode:check?'check':'generate'}));
