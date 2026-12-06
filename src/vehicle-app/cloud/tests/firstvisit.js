// A returning browser has the v41 service worker, which serves app.css/app.js
// cache-first. index.html is network-first. One reload of the versioned shell
// must show the desktop layout. A fresh load and the phone view stay aligned
// with v42.
const {chromium}=require('/workspace/vehicle-app/node_modules/playwright-core');
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),{execSync}=require('child_process');
const REPO=path.resolve(__dirname,'../../../..');
const V43=path.join(REPO,'cloud');
const TESTS=__dirname;
const SHOT='/opt/cursor/artifacts/firstvisit';
const CHROME='/usr/bin/google-chrome';
const V41='36dadab';
const V42='c9d9e0f';
let pass=0,fail=0;
function ok(c,m){if(c){pass++;console.log('  ok   '+m);}else{fail++;console.log('  FAIL '+m);}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const cols=fs.readFileSync(path.join(TESTS,'schema_cols.json'),'utf8');
const mock=fs.readFileSync(path.join(TESTS,'mock_sb.js'),'utf8');
const seed=fs.readFileSync(path.join(TESTS,'seed.js'),'utf8');
function extract(rev,dest){
  fs.rmSync(dest,{recursive:true,force:true});
  fs.mkdirSync(dest,{recursive:true});
  execSync('git archive '+rev+' cloud | tar -x -C '+dest,{cwd:REPO,stdio:'inherit'});
  return path.join(dest,'cloud');
}
function overlay(src,dest){
  for(const name of fs.readdirSync(src)){
    const from=path.join(src,name),to=path.join(dest,name);
    if(fs.statSync(from).isDirectory()){fs.mkdirSync(to,{recursive:true});overlay(from,to);}
    else fs.copyFileSync(from,to);
  }
}
function serve(dir,port){
  // index.html is revalidated, matching the live worker (navigate is network-first).
  // css/js stay cacheable so the old service worker's cache-first hit is what matters.
  const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.woff':'font/woff','.ico':'image/x-icon','.json':'application/json'};
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    let rel=decodeURIComponent(url.pathname);
    if(rel==='/')rel='/index.html';
    const file=path.join(dir,rel);
    if(!file.startsWith(dir)){res.writeHead(403);res.end();return;}
    fs.readFile(file,(err,buf)=>{
      if(err){res.writeHead(404);res.end('missing');return;}
      const ext=path.extname(file);
      const html=ext==='.html'||rel==='/index.html';
      res.writeHead(200,{
        'Content-Type':types[ext]||'application/octet-stream',
        'Cache-Control':html?'no-cache, must-revalidate':'public, max-age=31536000',
        'Content-Length':buf.length
      });
      res.end(buf);
    });
  });
  server.listen(port,'127.0.0.1');
  return server;
}
async function up(port){
  for(let i=0;i<50;i++){
    try{const r=await fetch('http://127.0.0.1:'+port+'/index.html');await r.arrayBuffer();if(r.ok)return;}catch(e){}
    await sleep(100);
  }
  throw new Error('server not up on '+port);
}
function track(page){
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text());});
  page.on('dialog',d=>d.accept());
  return errors;
}
function realErr(errors){
  return errors.filter(e=>!/favicon|ERR_|Failed to load resource|net::/.test(e));
}
async function arm(context){
  await context.addInitScript(()=>{try{localStorage.setItem('pwa_hint_dismissed','1')}catch(e){}window.__VQ_OFF__=1;});
  await context.addInitScript('window.__SCHEMA_COLS__='+cols+';');
  await context.addInitScript(mock);
  await context.addInitScript(seed);
}
function fp(){
  var sc=document.getElementById('auth-screen');
  if(!sc)return {missing:true,title:document.title,html:(document.documentElement.outerHTML||'').slice(0,180),w:innerWidth};
  var cs=getComputedStyle(sc);
  var card=sc.querySelector('.auth-card');
  var brand=document.querySelector('.desk-auth-brand');
  var logo=card&&card.querySelector('.auth-logo');
  var sheet=[].some.call(document.styleSheets,function(s){
    try{return [].some.call(s.cssRules,function(r){return r.cssText&&r.cssText.indexOf('desk-auth')>=0;});}catch(e){return false;}
  });
  var link=document.querySelector('link[rel=stylesheet]');
  return {
    desk:document.documentElement.getAttribute('data-desk'),
    display:cs.display,
    cols:cs.gridTemplateColumns,
    brand:!!brand,
    tag:brand&&brand.querySelector('.evo-tag')?brand.querySelector('.evo-tag').textContent.trim():'',
    logoDisplay:logo?getComputedStyle(logo).display:'',
    first:card&&card.firstElementChild?card.firstElementChild.className:'',
    href:link?link.getAttribute('href'):'',
    sheet:sheet,
    w:innerWidth
  };
}
async function settle(page){
  await page.waitForFunction(()=>!window.__EVO_INTRO||window.__EVO_INTRO.done,{timeout:8000}).catch(()=>{});
  await sleep(250);
}
async function shot(page,name){
  await page.evaluate(()=>{var b=document.getElementById('boot-loading');if(b)b.style.display='none';});
  await sleep(150);
  fs.mkdirSync(SHOT,{recursive:true});
  await page.screenshot({path:path.join(SHOT,name)});
  console.log('  shot '+name);
}
const launchOpts={executablePath:CHROME,headless:true,args:['--no-sandbox','--disable-gpu']};
(async()=>{
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'evo-fv-'));
  const v41dir=extract(V41,path.join(work,'v41'));
  const v42dir=extract(V42,path.join(work,'v42'));
    const live=serve(v41dir,8781);
    const base=serve(v42dir,8782);
  try{
    await up(8781);await up(8782);
    const url='http://127.0.0.1:8781/index.html';
    const udd=fs.mkdtempSync(path.join(os.tmpdir(),'evo-fv-profile-'));
    const context=await chromium.launchPersistentContext(udd,Object.assign({},launchOpts,{
      viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'allow'
    }));
    await arm(context);
    const page=context.pages()[0]||await context.newPage();
    const errors=track(page);
    console.log('1) v41 service worker caches the unversioned shell');
    await page.goto(url,{waitUntil:'load',timeout:45000});
    await page.waitForFunction(async()=>{
      var reg=await navigator.serviceWorker.getRegistration();
      if(!reg||!reg.active)return false;
      var keys=await caches.keys();
      var name=keys.filter(function(k){return k.indexOf('v41')>=0;})[0];
      if(!name)return false;
      var list=await (await caches.open(name)).keys();
      var urls=list.map(function(r){return r.url;});
      return urls.some(function(u){return /\/app\.css(?:\?|$)/.test(u);})&&urls.some(function(u){return /\/app\.js(?:\?|$)/.test(u);});
    },{timeout:20000});
    if(!await page.evaluate(()=>!!navigator.serviceWorker.controller)){
      await page.reload({waitUntil:'load'});
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:15000});
    }
    await settle(page);
    const primed=await page.evaluate(fp);
    ok(primed&&primed.desk!=='1'&&!primed.brand&&primed.display==='flex','v41 at 1440 is still the phone column ('+(primed&&primed.display)+')');
    ok(primed&&primed.href==='app.css','v41 HTML still asks for unversioned app.css');
    const controlled=await page.evaluate(()=>navigator.serviceWorker.controller&&navigator.serviceWorker.controller.scriptURL);
    ok(/sw\.js$/.test(controlled||''),'v41 service worker is controlling ('+controlled+')');

    console.log('2) swap to the new build and reload once');
    overlay(V43,v41dir);
    errors.length=0;
    const seen=[];
    page.on('request',r=>{if(/app\.(css|js)|vendor\.js/.test(r.url()))seen.push(r.url());});
    await page.reload({waitUntil:'load',timeout:45000});
    await settle(page);
    const once=await page.evaluate(fp);
    ok(once&&once.desk==='1'&&once.brand,'first reload shows the desktop brand panel');
    ok(once&&once.display==='grid'&&String(once.cols).split(' ').filter(Boolean).length>=2,'first reload auth is a two-column grid');
    ok(once&&once.tag==='Private Collection Management','first reload brand tagline');
    ok(once&&once.logoDisplay==='none','first reload hides the form logo');
    ok(once&&once.href==='app.css?v=43','first reload HTML requests app.css?v=43 ('+(once&&once.href)+')');
    ok(once&&once.sheet,'applied stylesheet contains the desktop rules');
    ok(seen.some(u=>/app\.css\?v=43/.test(u))&&seen.some(u=>/app\.js\?v=43/.test(u))&&seen.some(u=>/vendor\.js\?v=43/.test(u)),'reload fetched versioned css, app and vendor');
    ok(!realErr(errors).length,'first reload no console errors '+(realErr(errors).join(' | ')));
    await shot(page,'first-reload-1440x900.png');
    await context.close();

    console.log('3) a fresh load matches v42, and the phone view does too');
    const browser=await chromium.launch(launchOpts);
    async function finger(port,w,h){
      const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,serviceWorkers:'allow'});
      await arm(ctx);
      const p=await ctx.newPage();
      const errs=track(p);
      await p.goto('http://127.0.0.1:'+port+'/index.html',{waitUntil:'load',timeout:45000});
      await settle(p);
      if(w>=1024)await p.waitForFunction(()=>document.documentElement.getAttribute('data-desk')==='1',undefined,{timeout:8000});
      const got=await p.evaluate(fp);
      if(w>=1024&&h>=900)await shot(p,port===8781?'fresh-1440x900.png':'v42-1440x900.png');
      if(w<1024)await shot(p,port===8781?'phone-390x844.png':'v42-phone-390x844.png');
      const bad=realErr(errs);
      await ctx.close();
      return {fp:got,errs:bad};
    }
    const fresh=await finger(8781,1440,900);
    const old=await finger(8782,1440,900);
    function layout(fp){if(!fp)return null;var o=Object.assign({},fp);delete o.href;return o;}
    ok(fresh.fp&&fresh.fp.desk==='1'&&fresh.fp.brand&&fresh.fp.href==='app.css?v=43','fresh 1440 load is the desktop shell');
    ok(JSON.stringify(layout(fresh.fp))===JSON.stringify(layout(old.fp)),'fresh 1440 layout matches v42');
    ok(!fresh.errs.length,'fresh 1440 no console errors '+(fresh.errs.join(' | ')));
    const phone=await finger(8781,390,844);
    const phone42=await finger(8782,390,844);
    ok(phone.fp&&phone.fp.desk!=='1'&&!phone.fp.brand&&phone.fp.display==='flex','390 stays the phone column');
    ok(phone.fp&&/auth-logo/.test(phone.fp.first),'390 card still starts with the logo');
    ok(JSON.stringify(layout(phone.fp))===JSON.stringify(layout(phone42.fp)),'390 layout matches v42 '+JSON.stringify(layout(phone.fp))+' vs '+JSON.stringify(layout(phone42.fp)));
    ok(!phone.errs.length,'390 no console errors '+(phone.errs.join(' | ')));
    await browser.close();
  }finally{
    live.close();base.close();
  }
  console.log('\nfirstvisit: '+pass+' passed, '+fail+' failed');
  process.exit(fail?1:0);
})().catch(e=>{console.error('CRASH',e);process.exit(1);});
