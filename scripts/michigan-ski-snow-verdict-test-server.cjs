'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {URL}=require('node:url');
const snowHandler=require('../api/michigan-ski-snow');
const root=path.resolve(__dirname,'../public');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.xml':'application/xml; charset=utf-8'};
function apiResponse(res){
 let status=200,headers={};
 return {
  setHeader(name,value){headers[name]=value;},
  status(code){status=code;return this;},
  json(value){headers['Content-Type']=headers['Content-Type']||'application/json; charset=utf-8';res.writeHead(status,headers);res.end(JSON.stringify(value));},
  end(value){res.writeHead(status,headers);res.end(value);}
 };
}
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1:4180');
 if(url.pathname==='/api/michigan-ski-snow'){
  const request={method:req.method,url:req.url,query:Object.fromEntries(url.searchParams.entries())};
  try{await snowHandler(request,apiResponse(res));}
  catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:String(error.message||error)}));}
  return;
 }
 if(url.pathname==='/api/michigan-ski'){
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify({ok:true,resorts:[]}));
  return;
 }
 let pathname;
 try{pathname=decodeURIComponent(url.pathname);}catch{res.writeHead(400);res.end('Bad path');return;}
 let file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);res.end('Forbidden');return;}
 try{
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('Not found');return;}
  const body=fs.readFileSync(file);
  res.writeHead(200,{'Content-Type':types[path.extname(file).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store'});
  res.end(req.method==='HEAD'?undefined:body);
 }catch(error){res.writeHead(500);res.end(String(error.message||error));}
});
server.listen(4180,'127.0.0.1',()=>process.stdout.write('Michigan ski snow verdict test server listening on 4180\n'));
