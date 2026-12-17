/* Run against the isolated local preview. Chrome uses an ephemeral test profile. */
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
const preview=new URL(process.argv[2]??'http://127.0.0.1:38419');
if(!['localhost','127.0.0.1'].includes(preview.hostname))throw Error('Local preview required');
const chrome=process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe';
const temp=fs.mkdtempSync(path.resolve('.next/cache','s015-qa-'));
const out=path.resolve('tmp/s015-coordination');
fs.mkdirSync(out,{recursive:true});
const child=spawn(chrome,['--headless=new','--window-size=1500,1050','--remote-debugging-port=0','--no-first-run','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+temp,'about:blank'],{windowsHide:true,stdio:'ignore'});

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,time=120000){const start=Date.now();let last;while(Date.now()-start<time){try{last=await fn();if(last)return last;}catch(e){last=String(e);}await sleep(350);}throw Error('Timed out: '+String(fn).slice(0,180)+' / '+last);}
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
 const stop=setTimeout(()=>child.kill(),300000);

 try {
  await send('Network.enable');await send('Runtime.enable'); await send('Page.enable');
  const address='/site-development?workspace=articulation&review=s015-coordination#architectural-articulation';
  await send('Page.navigate',{url:new URL(address,preview).href});
  const selector="section[aria-label='S015.1 Stair coordination']";
  const get="document.querySelector("+JSON.stringify(selector)+")";
  const ready="("+get+"?.querySelectorAll('img').length===3 && [..."+get+".querySelectorAll('img')].every(i=>i.naturalWidth===3300))";
  await sleep(7000);console.log(await js("[document.readyState,location.href,document.title,document.body.innerText.slice(-440)]"));
  await wait(ready);
  console.log('direct link ready');
  const hit=async name=>js("Array.from(document.querySelectorAll('button')).find(e=>e.innerText.includes("+JSON.stringify(name)+")).click()");
  const nav="document.querySelector('.aa-review-groups')";
  assert.equal(await js(nav+".children.length"),4);
  await hit('Development Archive');
  await wait("!document.querySelector('#aa-archive').hidden");
  assert.equal(await js("document.querySelectorAll('#aa-archive button').length"),12);
  await hit('Development Archive');
  await hit('Sample desk');
  await wait("document.querySelector('[aria-label=\"S015.1 Southern Corner\"] img')?.naturalWidth===3300");
  await js("history.back()");await wait(ready);
  await hit('S015 Southern Corner');
  await wait("document.querySelector('[aria-label=\"S015 Southern Corner\"] img')?.naturalWidth===3300");
  await js("history.back()");await wait(ready);
  await hit('N072 Waterfront Studio');
  await wait("document.querySelector('[aria-label=\"N072 program revision\"] img')?.naturalWidth===3300");
  await js("history.back()");
  await wait(ready);
  console.log('Archive, N072 and back ready');
  await js(get+".querySelector('details').open=true");
  await wait(get+".querySelector('[role=status]')?.textContent.includes('orbit')");
  for(let k of ['Ground floor','Upper gallery','Handoff']){
   await js("[..."+get+".querySelectorAll('button')].find(b=>b.innerText==='"+k+"').click()");
   await wait(get+".querySelector('button[aria-pressed=true]')?.innerText==='"+k+"'");
   await js(get+".querySelector('canvas').scrollIntoView({block:'center'})");
   await sleep(450);
   const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:80});
   fs.writeFileSync(path.join('tmp/s015-coordination',k+'.jpg'),Buffer.from(shot.data,'base64'));
  }
  console.log('Three model controls ready');
  const links=await js("[...new Set([..."+get+".querySelectorAll('a')].map(a=>a.href))]");
  const digests={};
  assert.ok(links.some(h=>h.endsWith('sheets/S015-Boards.pdf')));
  assert.ok(links.some(h=>h.endsWith('sheets/S015-01-Ground-Plan.pdf')));
  for(const link of links){
    const url=new URL(link),key=url.pathname.split('/production-3.2/v1/')[1];
    assert(url.origin===preview.origin&&key&&!key.includes('..'));
    if(process.argv[3]==='initial' && !fs.existsSync(path.join('public/architectural-articulation/production-3.2/v1',key)))continue;
    const response=await fetch(url);assert.equal(response.status,200,key);
    const bytes=Buffer.from(await response.arrayBuffer());
    assert(bytes.equals(fs.readFileSync(path.join('public/architectural-articulation/production-3.2/v1',key))),key);
    digests[key]=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  }
  assert.equal(links.length,16);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'Downloads.json'),JSON.stringify(digests,null,2));
  console.log(Object.keys(digests).length,'matching downloads');
 }catch(e){console.error(await js("document.body.innerText.slice(-900)").catch(()=>''),errors);throw e;}
 finally{clearTimeout(stop);await send('Browser.close').catch(()=>{});ws.close();}
}
run().catch(e=>{console.error(e); child.kill();process.exitCode=1})
