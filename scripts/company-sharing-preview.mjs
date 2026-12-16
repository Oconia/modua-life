import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const port=Number(process.env.MODUA_LIFE_PREVIEW_PORT||9089);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.pdf':'application/pdf'};
const server=http.createServer(async(req,res)=>{
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'}).end();return;}
 try{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname.startsWith('/api/')){res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({message:'미리보기에서는 신청을 전송하지 않습니다.'}));return;}
  let target=path.resolve(root,'.'+decodeURIComponent(u.pathname));
  if(!target.startsWith(path.resolve(root)+path.sep)&&target!==path.resolve(root)){res.writeHead(403).end();return;}
  if((await fs.stat(target)).isDirectory())target=path.join(target,'index.html');
  const bytes=await fs.readFile(target);
  res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream','Content-Length':bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"connect-src 'self'"});
  res.end(req.method==='HEAD'?undefined:bytes);
 }catch(e){res.writeHead(['ENOENT','ENOTDIR'].includes(e.code)?404:400).end();}
});
server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({service:'modua-life-sharing-preview',bind:'127.0.0.1',port})));
process.on('SIGTERM',()=>server.close());process.on('SIGINT',()=>server.close());
