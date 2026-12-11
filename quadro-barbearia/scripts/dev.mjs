import '../build.mjs';
import http from 'node:http';
import {connect} from './local-db.mjs';
import worker from '../dist/server/index.js';
const {DB}=connect('quadro.local.sqlite');
const arg=(flag,fallback)=>process.argv.includes(flag)?process.argv[process.argv.indexOf(flag)+1]:fallback;
const port=Number(arg('--port',process.env.PORT||3000));
http.createServer(async(incoming,out)=>{
  try{
    const chunks=[];for await(const chunk of incoming)chunks.push(chunk);
    const body=Buffer.concat(chunks),headers=new Headers();
    for(const [k,v] of Object.entries(incoming.headers))if(v!=null&&!k.startsWith('oai-')&&k!=='cf-connecting-ip')headers.set(k,String(v));
    const req=new Request('http://'+incoming.headers.host+incoming.url,{headers,method:incoming.method,body:body.length?body:undefined});
    const res=await worker.fetch(req,{DB});
    out.writeHead(res.status,Object.fromEntries(res.headers));out.end(Buffer.from(await res.arrayBuffer()));
  }catch{out.writeHead(500);out.end('Erro local.')}
}).listen(port,arg('--host','127.0.0.1'));
