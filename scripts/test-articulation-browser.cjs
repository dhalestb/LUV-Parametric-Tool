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
   if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;errors.push([d.exception?.description??d.text,d.url,d.lineNumber,d.columnNumber].join(' '));}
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
   await send('Runtime.enable');await send('Network.enable');await send('Debugger.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1500,height:1050,deviceScaleFactor:1,mobile:false});
   await send('Page.navigate',{url:new URL('/site-development?workspace=articulation',preview).href});
   await wait("!!document.querySelector('.aa #saved-cluster-forms button')");
   await click('Restore approved Miami clusters');
   await wait("document.querySelector('.aa-head')?.innerText.includes('2 saved aggregations') && !!document.querySelector('.aa-view canvas')");
   await wait("document.querySelector('.aa-selection select')?.options.length===110");console.log('Loaded 110 fields from two exact revisions');
   await click('Program Distribution');await shot('program-distribution','.aa-head');
   const siteSnapshot=await js("Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('site-development')||k.includes('site-selection')))");
   await js("[...document.querySelectorAll('.aa-tools label')].find(l=>l.textContent==='Site model').querySelector('input').click()");
   await wait("performance.getEntriesByType('resource').some(r=>r.name.includes('miami-waterfront.glb')&&r.responseEnd>0)");
   await click('Structure & Envelope');await shot('site-context','.aa-tools');console.log(await js("[...document.querySelectorAll('.aa-details p')].filter(p=>p.textContent.includes('active ')).map(p=>p.textContent).join('\\n')"));
   assert.deepEqual(await js("Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('site-development')||k.includes('site-selection')))"),siteSnapshot);
   await js("[...document.querySelectorAll('.aa-tools label')].find(l=>l.textContent==='Site model').querySelector('input').click()");
   await click('Client Suitability');assert.equal(await js("document.querySelector('.aa-details tbody')?.rows.length"),5);
   await select('Evaluation scale','Hybrid cluster');await js("document.querySelector('.aa-filters fieldset input').click()");
   assert.equal(await js("document.querySelectorAll('.aa-filters fieldset input:checked').length"),4);
   await click('Client & Descriptor Profiles');assert.equal(await js("document.querySelectorAll('.aa-bar meter').length"),5);
   await select('Typology category','Workspace');
   assert.equal(await js("document.querySelectorAll('.aa-details table caption').length>0&&[...document.querySelectorAll('label')].find(l=>l.firstChild?.textContent==='Source typology').querySelector('select').options.length"),5);
   await select('3D display','Inherited height regions');
   await wait("document.querySelectorAll('.aa-comparison svg').length===4");
   await click('Show plan');await click('Show axonometric');
   await js("document.querySelector('.aa-library').open=true");await click('Save investigation');
   const studyId=await js("JSON.parse(localStorage.getItem('architectural-articulation/production-1/investigations/v1'))[0].id");
   await select('Evaluation scale','Whole development');await click('Corner, Edge & Internal Clusters');
   const count=await js("document.querySelectorAll('.aa-details tbody tr').length");assert.ok(count>=3&&count<=9);
   await shot('candidates','.aa-tools');
   await js("document.querySelector('.aa-details .aa-link').click()");await wait("document.querySelector('.aa-cut figcaption')?.innerText.includes('triangle segments')");
   const lines=await js("document.querySelector('.aa-cut figcaption').innerText");assert.ok(/· [1-9]\d* intersected/.test(lines),lines);
   await click('Reverse view');await click('Save section alternative');await wait("document.querySelector('.aa')?.innerText.includes('Section alternative saved')");
   const key='architectural-articulation/production-1/sections/v1',first=await js("JSON.parse(localStorage.getItem('"+key+"'))[0]");
   await click('Save section alternative');assert.equal(await js("JSON.parse(localStorage.getItem('"+key+"')).length"),2);
   await shot('world-section','.aa-cut');
   console.log('Saved two actual section alternatives; checking reload');
   await send('Page.reload');await wait("document.querySelector('.aa-selection select')?.options.length===110");
   await js("document.querySelector('.aa-library').open=true");await select('Reopen investigation',studyId);
   assert.equal(await js("document.querySelectorAll('.aa-filters fieldset input:checked').length"),4);
   await wait("document.querySelectorAll('.aa-comparison svg').length===4");
   assert.equal(await js("document.querySelector('.aa-tools select').value"),'Inherited height regions');
   await select('Saved section alternatives',first.id);await wait("document.querySelector('.aa-cut h4')?.innerText.includes("+JSON.stringify(first.candidate)+")");
   assert.equal(await js("document.querySelector('.aa-cut button[aria-pressed=true]')?.innerText"),'Reverse view');
   await click('Site Development');await wait("!!document.querySelector('#site-viewport')");await wait("[...document.querySelectorAll('summary')].filter(e=>e.textContent==='Saved polygon constraints').length>=2");
   await js("[...document.querySelectorAll('label')].find(l=>l.textContent.trim()==='Original saved height regions').querySelector('input').click()");
   await wait("[...document.querySelectorAll('label')].find(l=>l.textContent.trim()==='Original saved height regions')?.querySelector('input')?.checked===true");
   await click('Architectural Articulation');await wait("document.querySelector('.aa-selection select')?.options.length===110");
   const options=await js("[...document.querySelector('.aa-tools select').options].map(o=>o.value)");
   for(const m of options){await select('3D display',m);assert.equal(await js("document.querySelector('.aa-tools select').value"),m);}
   await select('3D display','Development potential');await wait("document.querySelector('.aa')?.innerText.includes('Architectural hypothesis.')");
   await js("document.querySelector('.aa #saved-cluster-forms input[type=checkbox]').click()");
   await wait("document.querySelector('.aa-head')?.innerText.includes('1 saved aggregation')");

   await send('Page.navigate',{url:new URL('/site-development?workspace=articulation&review=heights#architectural-articulation',preview).href});
   await wait("document.querySelector('.aa-tools select')?.value==='Inherited height regions'&&!!document.querySelector('.aa-comparison svg')");
   const report=await js("fetch('/architectural-articulation/production-1a.html').then(r=>r.text())");assert.ok(report.includes('91.9 ft')&&report.includes('N/A'));
   assert.deepEqual(errors,[]);console.log('PASS five-sector evaluation, hybrid controls, candidates, world cut, independent persistence, reload, comparison and visibility;',lines);
 }catch(e){console.error(await js("JSON.stringify({url:location.href,title:document.title,html:document.documentElement.outerHTML.slice(0,420),tail:document.body.innerText.slice(-1600)})").catch(()=>''),errors);throw e;}
 finally{await send('Browser.close').catch(()=>{});ws.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 if(child.exitCode===null){await Promise.race([exited,sleep(2500)]);if(child.exitCode===null)child.kill();}
 await Promise.race([exited,sleep(2000)]);
 const dir=path.resolve(temp);
 if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('articulation-qa-'))fs.rmSync(dir,{recursive:true,force:true,maxRetries:4,retryDelay:250});
});
