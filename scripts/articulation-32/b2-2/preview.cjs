/* Run against the isolated local preview. Chrome uses an ephemeral test profile. */
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
const preview=new URL(process.argv[2]??'http://127.0.0.1:38419');
if(!['localhost','127.0.0.1'].includes(preview.hostname))throw Error('Local preview required');
const chrome=process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe';
const temp=fs.mkdtempSync(path.resolve('.next/cache','n072-qa-'));
const out=path.resolve('public/architectural-articulation/production-3.2/v1/b2-2/evidence');
fs.mkdirSync(out,{recursive:true});
const child=spawn(chrome,['--headless=new','--window-size=1500,1050','--remote-debugging-port=0','--no-first-run','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+temp,'about:blank'],{windowsHide:true,stdio:'ignore'});

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,time=125000){const start=Date.now();let last;while(Date.now()-start<time){try{last=await fn();if(last)return last;}catch(e){last=String(e);}await sleep(350);}throw Error('Timed out: '+String(fn).slice(0,180)+' / '+last);}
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
 const stop=setTimeout(()=>child.kill(),180000);

 try {
  await send('Network.enable');await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate',{url:new URL('/site-development?workspace=articulation&review=b2-2#architectural-articulation',preview).href});
  await wait("document.querySelectorAll('[data-b22-review] img').length===3 && [...document.querySelectorAll('[data-b22-review] img')].every(e=>e.naturalWidth===3300)");
  console.log('Loaded 3 boards');await js("document.querySelector('[data-b22-review] details').open=true");
  for(const id of ['L','K','Bank','L']){
    if(id!=='L'||await js("document.querySelector('[data-b22-review] [role=status]')?.textContent.startsWith('Camera Bank')"))
      await js("document.querySelectorAll('[data-b22-review] details button')["+['L','K','Bank'].indexOf(id)+"].click()");
    await wait("document.querySelector('[data-b22-review] [role=status]')?.textContent.startsWith('Camera "+id+" ')");
    const capture=await js("document.querySelector('[data-b22-review] canvas').toDataURL()");
    const pic=Buffer.from(capture.split(',')[1],'base64');
    assert(pic.length>25000);console.log(id,pic.length);
    if(id==='L')fs.writeFileSync(path.join(out,'Viewport.png'),pic);
  }
  const links=await js("[...document.querySelectorAll('[data-b22-review] a')].map(a=>a.href)");
  const digests={};
  for(const link of links){
    const url=new URL(link), key=url.pathname.split('/b2-2/')[1];
    assert(url.origin===preview.origin&&key&&!key.includes('..'));
    const response=await fetch(url);assert.equal(response.status,200,key);
    const bytes=Buffer.from(await response.arrayBuffer());
    assert(bytes.equals(fs.readFileSync(path.join(out,'..',key))),key);
    digests[key]=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  }
  assert.equal(links.length,20);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'Downloads.json'),JSON.stringify(digests,null,2));
  console.log(links.length,'matching downloads, all boards and three camera views loaded.');
 }catch(e){console.error(await js("document.body.innerText.slice(-900)").catch(()=>''),errors);throw e;}
 finally{clearTimeout(stop);await send('Browser.close').catch(()=>{});ws.close();}
}
run().catch(e=>{console.error(e); child.kill();process.exitCode=1})
