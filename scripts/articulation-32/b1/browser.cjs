/* Run against the isolated local preview. Chrome uses an ephemeral test profile. */
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
const preview=new URL(process.argv[2]??'http://127.0.0.1:38419');
if(!['localhost','127.0.0.1'].includes(preview.hostname))throw Error('Local preview required');
const chrome=process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'articulation-qa-'));
const out=process.argv.includes('--screenshots')?path.join(__dirname,'../docs/architectural-articulation'):temp;
fs.mkdirSync(out,{recursive:true});
const child=spawn(chrome,['--headless=new','--window-size=1500,1050','--remote-debugging-port=0','--no-first-run','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+temp,'about:blank'],{windowsHide:true,stdio:'ignore'});
const exited=new Promise(resolve=>child.once('exit',resolve));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,time=75000){const start=Date.now();let last;while(Date.now()-start<time){try{last=await fn();if(last)return last;}catch(e){last=String(e);}await sleep(350);}throw Error('Timed out: '+String(fn).slice(0,180)+' / '+last);}
async function run(){
 const port=await until(()=>fs.readFileSync(path.join(temp,'DevToolsActivePort'),'utf8').split('\n')[0],20000);
 const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
 let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const cb=pending.get(m.id);pending.delete(m.id);if(cb)m.error?cb.reject(Error(m.error.message)):cb.resolve(m.result);}
   if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;const detail=[d.exception?.description??d.text,d.url,d.lineNumber,d.columnNumber].join(' ');errors.push(detail);console.error('Browser exception',detail.slice(0,500));}
   if(m.method==='Debugger.scriptFailedToParse')console.error('Script parse failed',m.params.url,m.params.startLine,m.params.endLine);
   if(m.method==='Network.loadingFailed'&&!m.params.canceled)console.error('Request failed',m.params.type,m.params.errorText);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const js=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const wait=expression=>until(()=>js(expression));
 const click=name=>js("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==="+JSON.stringify(name)+").click()");
 const select=(label,value)=>js("(()=>{const e=[...document.querySelectorAll('.aa label')].find(l=>l.firstChild?.textContent.trim()==="+JSON.stringify(label)+").querySelector('select');e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('change',{bubbles:true}));})()");
 async function shot(name,target){await js('document.querySelector('+JSON.stringify(target)+').scrollIntoView({block:"start"})');await sleep(950);
   const r=await send('Page.captureScreenshot',{format:'png',fromSurface:true});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));}
 try{
   await send('Runtime.enable');await send('Network.enable');if(!process.argv.includes('--refinement')&&!process.argv.includes('--campus'))await send('Debugger.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1500,height:1050,deviceScaleFactor:1,mobile:false});
   await send('Page.addScriptToEvaluateOnNewDocument',{source:'performance.setResourceTimingBufferSize(3000)'});
   await send('Page.navigate',{url:new URL('/site-development?workspace=articulation&review=b1#architectural-articulation',preview).href});
   const scope='document.querySelector("[data-source-development]")';
   await until(()=>js(scope+'?.querySelector("[role=status]")?.textContent==="Models ready"'),150000);
   const report=await js('({name:'+scope+'.querySelector("h3").textContent,links:[...'+scope+'.querySelectorAll("a")].map(a=>a.href),views:[...'+scope+'.querySelectorAll("option")].map(a=>a.textContent),size:'+scope+'.querySelector("canvas").height})');
   console.log(report.name,report.size,report.links.slice(0,3));assert(report.size>250);
   console.log(await js("performance.getEntriesByType('resource').filter(v=>v.name.includes('.glb')).map(v=>[v.name,v.decodedBodySize])"));
   console.log(await js(scope+" .querySelector('select').outerHTML"));
   await shot('b1','[data-source-development] canvas');
   console.log(temp);
   for(const label of ['Northern','Southern','Both']){await select('Building',label);await sleep(700);}
   for (const link of new Set(report.links)){if(new URL(link).origin!==preview.origin)continue;const r=await fetch(link,{method:'HEAD'});assert.ok(r.ok,link)}
   assert(report.links.some(x=>x.endsWith('packet.zip')));
   assert(await js("performance.getEntriesByType('resource').some(v=>v.name.endsWith('/b1/Landscape.glb')&&v.decodedBodySize>400000)"));
   const downloads=await js("Promise.all([...document.querySelectorAll('[aria-label=\"Circulation study\"] a[download]')].filter(a=>a.href.includes('/b1/')).map(async a=>{let r=await fetch(a.href);if(!r.ok)throw Error(a.href);return (await r.arrayBuffer()).byteLength}))");
   assert(downloads.length===11&&downloads.every(n=>n>0));
   assert.deepEqual(errors,[]);
   console.log(downloads);
   console.log('Checked',report.links.length,errors)
 }catch(e){console.error(await js("JSON.stringify({url:location.href,title:document.title,html:document.documentElement.outerHTML.slice(0,420),tail:document.body.innerText.slice(-1600)})").catch(()=>''),errors);throw e;}
 finally{await send('Browser.close').catch(()=>{});ws.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1})
