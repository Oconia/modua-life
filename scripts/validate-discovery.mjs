import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const read=p=>fs.readFileSync(root+p,'utf8');
const keys=fs.readdirSync(root+'stories').filter(k=>fs.existsSync(root+'stories/'+k+'/index.html'));
const home=read('index.html'),sitemap=read('sitemap.xml'),robots=read('robots.txt');
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.equal(urls.length,keys.length+1);assert.equal(new Set(urls).size,urls.length);
assert.ok(!/(?:admin|account|auth|donation|guide|api)/.test(urls.map(u=>new URL(u).pathname).join(' ')));
assert.ok(robots.includes('Sitemap: https://life.modua.co.kr/sitemap.xml'));
assert.ok(!/^Disallow:\s*\/\s*$/m.test(robots));
for(const key of keys){const html=read('stories/'+key+'/index.html');assert.ok(html.includes('class="dialog-body story-article"'),'Missing real story article:'+key);assert.ok(/<h1 class="dialog-title">[^<]+<\/h1>/.test(html));assert.ok(html.includes('source-note'));assert.ok(!/<button[^>]*data-action="detail"/.test(html.slice(html.indexOf('class="dialog-body story-article"'))),'Non-JS story detail links must be anchors:'+key);assert.ok(home.includes('href="/stories/'+key+'/"'),'Public route must have crawlable home link:'+key);const json=html.match(/<script id="site-structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/);assert.ok(json);const data=JSON.parse(json[1]);const page=data['@graph'].find(x=>x['@type']==='WebPage');assert.equal(page.url,'https://life.modua.co.kr/stories/'+key+'/');assert.ok(data['@graph'].some(x=>x['@type']==='BreadcrumbList'));assert.ok(!/AggregateRating|Review|MedicalEntity|dateModified|Person/.test(json[1]));assert.ok(!/memberPublicId|csrf|attemptId|access_token|client_secret/.test(json[1]));}
assert.equal((home.match(/<details class="faq-item">/g)||[]).length,12);
assert.ok(home.includes('SONO 450,')||home.includes('SONO 450'));
assert.match(read('guide/index.html'),/content="noindex, follow"/);
assert.ok(!read('catalog.js').includes('신청일로부터 3영업일'));
console.log(JSON.stringify({publicDocuments:keys.length+1,preRenderedStories:keys.length,visibleFaq:12,structuredData:'valid and page-matched',crawlableStoryLinks:'all',privateDataInSchema:false,sitemap:'public only',guide:'noindex retained'}));
