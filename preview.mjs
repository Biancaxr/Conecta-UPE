import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve('dist');
const port=Number(process.env.PORT||4173);
http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end('Não encontrado');return;}res.setHeader('Content-Type',({'html':'text/html; charset=utf-8','css':'text/css','js':'text/javascript','png':'image/png','svg':'image/svg+xml'})[path.extname(file).slice(1)]||'application/octet-stream');res.end(data);});}).listen(port,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${port}`));
