// Local read-only comparison of generated files. No application or study-store writes.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.join(__dirname,'views');
http.createServer((req,res)=>{
 const file=req.url==='/'?'index.html':req.url.slice(1);
 if(!/^(index\.html|measures\.json|(mixed|cascade|folded)(-(Northern|Southern)-(axon|plan|letters|cut))?\.png)$/.test(file)){
  res.writeHead(404).end();return;
 }
 const type=file.endsWith('png')?'image/png':file.endsWith('json')?'application/json':'text/html; charset=utf-8';
 res.writeHead(200,{'content-type':type,'cache-control':'no-store'});
 fs.createReadStream(path.join(root,file)).on('error',()=>res.end()).pipe(res);
}).listen(39519,'127.0.0.1',()=>console.log('Review ready at http://127.0.0.1:39519/'));
