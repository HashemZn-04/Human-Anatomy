// Launch a fresh local server and headless Chromium. Run from any directory with Node 22+.
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeLayer, toGLB } from '../js/atlas-format.js';
import { tmpdir } from 'node:os';
import { resolve, join, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const root=fileURLToPath(new URL('..',import.meta.url));
// Each part needs only a fresh page, so a full run starts them side by side. Two at a time keeps
// frame timing honest on a laptop GPU. --bench always runs alone.
const PARTS={studio:'studio-check',ui:'ui-check',camera:'camera-check',guidance:'guidance-check',brain:'brain-check',views:'views',topics:'topics-check',routes:'routes-check'};
if(!process.argv[2]){
  const queue=['views','routes','camera','ui','topics','brain','studio','guidance'], failed=[];
  const lane=async()=>{
    for(let name;(name=queue.shift());){
      const start=Date.now(), child=spawn(process.execPath,[fileURLToPath(import.meta.url),'--'+name],{windowsHide:true});
      let log='';
      for(const out of [child.stdout,child.stderr])out.on('data',b=>{log+=b;});
      const code=await new Promise(r=>child.on('close',r));
      if(code)failed.push(name);
      console.log(`\n== ${name}: ${code?'FAILED':'passed'} in ${Math.round((Date.now()-start)/1000)} s\n${log.trim()}`);
    }
  };
  await Promise.all([lane(),lane()]);
  if(failed.length)console.error('\nFailed: '+failed.join(', '));
  process.exit(failed.length?1:0);
}
const bench=process.argv[2]==='--bench';
const part=PARTS[process.argv[2].slice(2)]&&process.argv[2].slice(2);
const query=bench||part?'':process.argv[2];
// Compare an earlier release as it was: its own code, data, models and vendor files.
const baseline = new Map();
if (bench && process.argv[3] && process.argv[3]!=='--profile') {
  const ref = process.argv[3];
  if (!/^[0-9a-f]{7,40}$/i.test(ref)) throw Error('Use a commit hash for the comparison');
  for (const file of execFileSync('git',['ls-tree','-r','--name-only',ref,'index.html','css','js','data','models','vendor'],{cwd:root,windowsHide:true}).toString().trim().split('\n')) {
    baseline.set(join(root,file), execFileSync('git',['show',ref+':'+file],{cwd:root,windowsHide:true,maxBuffer:2**28}));
  }
}
const shots=join(root,'tools','previews');
mkdirSync(shots,{recursive:true});
// Layers served since the last call. A page cannot list what its worker downloads.
let served=0;
const layers=()=>{const n=served;served=0;return n;};
const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname.endsWith('.glb.gz'))served++;
  if(pathname==='/sample.glb'){
    res.writeHead(200,{'Content-Type':'model/gltf-binary'});
    return res.end(toGLB(decodeLayer(gunzipSync(readFileSync(join(root,'models','skin.glb.gz'))))));
  }
  const path=resolve(root,'.'+pathname);
  if(!path.startsWith(root)||path.endsWith(sep)||!(baseline.has(path)||existsSync(path))){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2'})[extname(path)]||'application/octet-stream');
  if (baseline.has(path)) return res.end(baseline.get(path));
  createReadStream(path).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const dir=mkdtempSync(join(tmpdir(),'anatomy-check-'));
const exe=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const chrome=spawn(exe,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--remote-debugging-pipe','--user-data-dir='+dir,'--window-size=1280,900','about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe'],windowsHide:true});
let serial=0, pending=new Map(),buf='',sessionId,transferred=0;
const errors=[];
chrome.stderr.on('data',b=>{if(/FATAL|denied|error/i.test(String(b)))console.log(String(b).slice(0,300))});
chrome.on('exit',code=>{for(const [,p] of pending)p.reject(Error('Chrome exited with '+code));});
chrome.stdio[4].on('data',chunk=>{
  buf+=chunk.toString();
  for(let i;(i=buf.indexOf('\0'))!==-1;){
    const msg=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);
    const cb=pending.get(msg.id);
    if(cb){pending.delete(msg.id);if(msg.error)cb.reject(Error(msg.error.message));else cb.resolve(msg.result);}
    if(msg.method==='Runtime.exceptionThrown'){errors.push(msg.params.exceptionDetails.exception?.description); console.log(errors.at(-1));}
    if(msg.method==='Runtime.consoleAPICalled'&&['info','error','warning'].includes(msg.params.type)){
      const detail=msg.params.args.map(a=>a.value||a.description).join(' ').slice(0,600);
      console.log(detail);
      if(msg.params.type==='error')errors.push(detail);
    }
    // The layers load in a worker, which has its own network and console.
    if(msg.method==='Target.attachedToTarget'&&msg.params.targetInfo.type==='worker')
      for(const method of ['Network.enable','Runtime.enable','Runtime.runIfWaitingForDebugger'])send(method,{},msg.params.sessionId).catch(()=>{});
    if(msg.method==='Network.loadingFinished')transferred+=msg.params.encodedDataLength;
    if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400)console.log('HTTP',msg.params.response.url);
  }
});
function send(method,params={},sid=sessionId){
  return new Promise((resolve,reject)=>{
    const id=++serial;pending.set(id,{resolve,reject});
    chrome.stdio[3].write(JSON.stringify({method,params,sessionId:sid,id})+'\0');
  });
}
const evaluate=async expression=>{
  const {result,exceptionDetails}=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(exceptionDetails)throw Error(exceptionDetails.exception?.description);
  return result.value;
};
async function shot(name){
  await delay(650);
  const pic=await send('Page.captureScreenshot',{format:'png'});
  writeFileSync(join(shots,query?'custom.png':name+'.png'),Buffer.from(pic.data,'base64'));
}
const timer=setTimeout(()=>chrome.kill(),180000);
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
  await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
  await send('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:true});
  if(bench)await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    Object.defineProperty(window, 'anatomy', {
      configurable: true,
      set(app) {
        Object.defineProperty(window, 'anatomy', { value: app });
        window.readyMs = Math.round(performance.now());
        requestAnimationFrame(() => requestAnimationFrame(() => {
          window.drawnMs = Math.round(performance.now());
        }));
      }
    });
  `});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/index.html?'+query});
  const start=Date.now();
  while(!await evaluate('!!window.anatomy')){
    if(errors.length||Date.now()-start>30000)throw Error('Boot failed: '+await evaluate('document.body.innerText.slice(-350)'));
    await delay(250);
  }
  console.log('boot ms',Date.now()-start,await evaluate('anatomy.meshes.length'));
  if(bench){ // What a visitor's page holds, before the checks below add to it.
    while(!await evaluate('!!window.drawnMs'))await delay(100);
    await delay(800);
    await send('HeapProfiler.collectGarbage');
    const {usedSize,backingStorageSize}=await send('Runtime.getHeapUsage');
    const mb=n=>+(n/1e6).toFixed(1);
    console.log('Page',{transferredMB:mb(transferred),jsHeapMB:mb(usedSize),arrayBufferMB:mb(backingStorageSize??NaN)});
  }
  const fails=await evaluate('anatomy.selfTest().fails');
  if(fails.length)throw Error(fails.join(', '));
  if(bench){
    const profile = process.argv.includes('--profile');
    if (profile) {
      await send('Profiler.enable');
      await send('Profiler.setSamplingInterval',{interval:150});
      await send('Profiler.start');
    }
    console.log('Benchmark',await evaluate(`(async () => {
      const a = window.anatomy, nextFrame = () => new Promise(requestAnimationFrame);
      const measure = (n, fn) => {
        const start = performance.now();
        for(let i=0; i<n; i++) fn(i);
        return +((performance.now()-start)/n).toFixed(2);
      };
      // Reading a pixel back waits for the GPU, so a timing includes shader compilation and drawing.
      const gl = a.renderer.getContext(), pixel = new Uint8Array(4);
      const drawn = () => gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const untilDrawn = async change => {
        const count = a.frame.count, start = performance.now();
        change();
        while (a.frame.count===count) await nextFrame();
        drawn();
        return Math.round(performance.now()-start);
      };
      const draw = () => { a.renderer.render(a.scene,a.camera); drawn(); };
      draw();
      const frameMs = measure(30, draw);
      const cut = on => () => { Object.assign(a.clip,{on,scope:'body',pos:.5}); a.updateClip(); };
      const fade = opacity => () => { a.LAYERS[2].opacity=opacity; a.refresh(); };
      const toFrameMs = {cutOn:await untilDrawn(cut(true)), cutOff:await untilDrawn(cut(false)),
        fadeBelow100:await untilDrawn(fade(.6)), fadeTo100:await untilDrawn(fade(1))};
      const before = a.frame.count;
      for (let i=0; i<12; i++) {
        a.canvas.dispatchEvent(new PointerEvent('pointermove', {clientX:innerWidth-64-i,clientY:100}));
        await nextFrame();
      }
      const backgroundFrames = a.frame.count-before;
      const lookup200Ms = measure(1, () => { for (let i=0; i<200; i++) a.meshesOf({id:'biceps_brachii',side:'R'}); });
      const indexed = a.meshes.filter(m => m.geometry.boundsTree).length;
      const times = Array.from({length:5}, () => measure(1, () => {a.goTo('biceps_brachii','R'); a.finishTween()}));
      const selectMs = +(times.reduce((n,t) => n+t, 0)/times.length).toFixed(2);
      const clipMs = measure(20, i => {
        Object.assign(a.clip,{on:true,scope:'body',pos:.4+i/100}); a.updateClip();
      });
      return {readyMs, drawnMs, frameMs, toFrameMs, backgroundFrames, lookup200Ms, indexed, times, selectMs, clipMs};
    })()`));
    if (profile) {
      const {profile:{nodes}}=await send('Profiler.stop');
      const counts={};
      for(const {callFrame:f,hitCount} of nodes) {
        const key=(f.functionName || '(anonymous)')+' '+f.url.split('/').pop()+':'+(f.lineNumber+1);
        counts[key]=(counts[key]||0)+hitCount;
      }
      console.table(Object.fromEntries(Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,16)));
    }
  }else{
    if(query||part==='views')await shot('front');
    if(part)await (await import('./'+PARTS[part]+'.mjs')).default(evaluate,shot,send,delay,layers);
  }
  if(errors.length)throw Error(errors.join(', '));
}finally{
  clearTimeout(timer);
  if(chrome.exitCode===null){const gone=new Promise(done=>chrome.once('exit',done));chrome.kill();await gone;}
  server.close();
  // Windows can hold the browser's files for a few seconds after it has gone.
  for(let i=0;;i++){
    await delay(300);
    try{rmSync(dir,{recursive:true,force:true});break;}
    catch(error){if(i>=30){console.log('Could not remove '+dir+': '+error.message);break;}}
  }
}
