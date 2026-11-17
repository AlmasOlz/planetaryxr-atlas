import http from 'node:http';
import https from 'node:https';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.pdf':'application/pdf','.pat':'text/plain; charset=utf-8','.dat':'application/octet-stream','.md':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8'};
export async function handler(req,res){
 const headers={'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','Permissions-Policy':'camera=(self), microphone=(), xr-spatial-tracking=(self)','Referrer-Policy':'strict-origin-when-cross-origin'};
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,headers);res.end('Method not allowed');return;}
 try{
  const url=new URL(req.url,'http://localhost'),decoded=decodeURIComponent(url.pathname),parts=decoded.split(/[\\/]+/);
  if(parts.some(x=>x.startsWith('.')||['backups','tmp','node_modules','scripts'].includes(x))){res.writeHead(403,headers);res.end('Forbidden');return;}
  const relative=decoded==='/'?'index.html':decoded.replace(/^\//,''),filename=path.resolve(ROOT,relative),boundary=path.relative(ROOT,filename);
  if(boundary.startsWith('..')||path.isAbsolute(boundary)||!types[path.extname(filename).toLowerCase()]){res.writeHead(403,headers);res.end('Forbidden');return;}
  const info=await stat(filename);if(!info.isFile())throw new Error('Not a file');
  headers['Content-Type']=types[path.extname(filename).toLowerCase()];headers['Content-Length']=String(info.size);res.writeHead(200,headers);
  res.end(req.method==='HEAD'?undefined:await readFile(filename));
 }catch(e){res.writeHead(e instanceof URIError?400:404,{'Content-Type':'text/plain; charset=utf-8',...headers});res.end('Ресурс табылмады. Адресті және жоба файлдарын тексер.');}
}
export function makeServer(options){return options?https.createServer(options,handler):http.createServer(handler);}
if(typeof process!=='undefined'&&process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const args=process.argv.slice(2),arg=(name,fallback)=>{const at=args.indexOf(name);return at<0?fallback:args[at+1];};
 const secure=args.includes('--https'),port=Number(arg('--port',secure?'3443':'3000')),host=arg('--host','127.0.0.1');
 let tls;
 if(secure){try{tls={key:await readFile(process.env.XR_TLS_KEY||path.join(ROOT,'.cert','localhost-key.pem')),cert:await readFile(process.env.XR_TLS_CERT||path.join(ROOT,'.cert','localhost.pem'))};}catch{console.error('HTTPS сертификаты жоқ. README-дегі mkcert нұсқаулығын орында немесе XR_TLS_KEY / XR_TLS_CERT көрсет.');process.exit(1);}}
 const server=makeServer(tls);server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Порт ${port} бос емес. --port арқылы басқа портты таңда.`:e.message);process.exitCode=1;});
 server.listen(port,host,()=>{console.log(`PlanetaryXR — Interactive Sky Laboratory\nLocal: ${secure?'https':'http'}://localhost:${port}\nHost: ${host}\nТоқтату: Ctrl+C`);});
}
