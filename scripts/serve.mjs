import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {ask,connection} from './model.mjs';

const port=Number(process.env.POCKET_PORT||4173);
const hosts=new Set(['localhost:'+port,'127.0.0.1:'+port]);
createServer(async(req,res)=>{
  const json=(status,data)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data))};
  if(!hosts.has(req.headers.host))return json(403,{error:'Local host required.'});
  if(req.url.split('?')[0]==='/api/model'){
    try{
      if(req.method==='GET'){const {model,provider}=connection();return json(200,{model,provider})}
      if(req.method!=='POST')return json(405,{error:'Unsupported method.'});
      if(req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')return json(403,{error:'Use the local review screen.'});
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>18000)return json(413,{error:'Brief too large.'});chunks.push(chunk)}
      const {brief}=JSON.parse(Buffer.concat(chunks));
      return json(200,{content:await ask(brief)});
    }catch(e){return json(422,{error:e.message})}
  }
  if(!['GET','HEAD'].includes(req.method)||!['/','/index.html'].includes(req.url.split('?')[0]))return json(404,{error:'Unknown page.'});
  try{const html=await readFile(new URL('../dist/index.html',import.meta.url));res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:html)}
  catch{json(500,{error:'Run npm ci and npm run build to generate the app.'})}
}).listen(port,'127.0.0.1',()=>console.log('Pocket Semester is ready at http://127.0.0.1:'+port));
