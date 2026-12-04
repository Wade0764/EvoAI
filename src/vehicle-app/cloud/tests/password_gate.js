// Create-password gate after the first email-code sign-up, and email-code sign-in for people who already have an account.
const L=require('./lib.js');
const fs=require('fs');
let pass=0,fail=0;
function ok(c,m){if(c){pass++;console.log('  ok   '+m);}else{fail++;console.log('  FAIL '+m);}}
const SHOT='/opt/cursor/artifacts';
fs.mkdirSync(SHOT,{recursive:true});
async function shot(page,sel,file){
  await page.evaluate(function(sel){
    var b=document.getElementById('boot-loading');
    if(b){b.style.display='none';b.style.opacity='0';b.classList.add('evo-fade');}
    var t=document.getElementById('toast-container');if(t)t.style.display='none';
    var el=document.querySelector(sel);
    var sc=document.getElementById('auth-screen');
    if(el&&sc){
      var er=el.getBoundingClientRect(),sr=sc.getBoundingClientRect();
      var next=sc.scrollTop+(er.bottom-sr.bottom)+24;
      if(er.top<sr.top)next=sc.scrollTop+(er.top-sr.top)-24;
      sc.scrollTop=Math.max(0,next);
    }
  },sel);
  await L.sleep(200);
  await page.screenshot({path:file});
}
function goldOrWhite(c){
  var m=String(c||'').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if(!m)return false;
  var r=+m[1],g=+m[2],b=+m[3];
  var white=r>=230&&g>=230&&b>=220;
  var gold=r>=170&&g>=140&&b<=190&&r>=b+25&&g>=b+10;
  return white||gold;
}
const AUDIT=function(){
  function rows(root){
    var out=[],all=root.querySelectorAll('*'),i;
    for(i=0;i<all.length;i++){
      var e=all[i];
      if(![].some.call(e.childNodes,function(t){return t.nodeType===3&&t.textContent.trim();}))continue;
      var cs=getComputedStyle(e);
      if(cs.display==='none'||cs.visibility==='hidden')continue;
      out.push({t:e.textContent.trim().slice(0,42),size:parseFloat(cs.fontSize),color:cs.color});
    }
    return out;
  }
  var gate=document.getElementById('auth-setpw-panel');
  var link=document.getElementById('auth-code-link');
  var lcs=link?getComputedStyle(link):null;
  return {gate:gate?rows(gate):[],link:lcs?{size:parseFloat(lcs.fontSize),color:lcs.color,text:link.textContent.trim()}:null};
};
(async()=>{
await L.launch();
console.log('1) sign-in offers an email code, and a password sign-up is not flagged');
let p=await L.open({w:390,h:844});
await L.sleep(400);
ok(await p.evaluate(()=>!!document.getElementById('auth-code-link')&&/Email me a code instead/.test(document.getElementById('auth-code-link').textContent)),'login shows Email me a code instead');
let look=await p.evaluate(AUDIT);
ok(look.link&&look.link.size>=15&&goldOrWhite(look.link.color),'code link is '+look.link.size+'px '+look.link.color);
await shot(p,'#auth-code-link',SHOT+'/signin-code-390x844.png');
await p.evaluate(()=>{showSignup(true);selectRole('client');document.getElementById('su-name').value='Sam Newbie';document.getElementById('su-email').value='sam.pw@test.com';document.getElementById('su-password').value='password123';signupOwner();});
await L.sleep(400);
let meta=await p.evaluate(()=>{var u=window.__MOCK_STATE__.users.filter(function(x){return x.email==='sam.pw@test.com';})[0];return u&&u.meta;});
ok(meta&&meta.display_name==='Sam Newbie'&&meta.needs_password!==true,'password sign-up does not set needs_password');
await p.close();

console.log('2) code sign-up sets the flag, the gate cannot be skipped, rules hold, then the flag clears');
p=await L.open({w:390,h:844,q:'?invite=K7QM-4XPA'});
await p.evaluate(()=>{
  var S=window.__MOCK_STATE__,CODE='K7QM4XPA';
  S.otp=[];S.updates=[];
  var orig=sb.auth.updateUser;
  sb.auth.updateUser=function(body){S.updates.push(body);return orig(body);};
  sb.auth.signInWithOtp=function(c){S.otp.push(c);return Promise.resolve({data:{},error:null});};
  sb.auth.verifyOtp=function(c){
    if(c.token!=='123456')return Promise.resolve({data:null,error:{message:'Token has expired or is invalid'}});
    var last=S.otp[S.otp.length-1],id='e0000000-0000-4000-a000-000000000088';
    S.tables.profiles.push({id:id,role:'owner',display_name:(last.options.data&&last.options.data.display_name)||'New',email:c.email});
    S.users.push({id:id,email:c.email,confirmed:true,meta:last.options.data,password:''});
    S.session={access_token:'t',user:{id:id,email:c.email,user_metadata:Object.assign({},last.options.data)}};
    return Promise.resolve({data:{user:S.session.user,session:S.session},error:null});
  };
  S.rpcHandlers.redeem_invite=function(a){if(a.p_code===CODE)return {data:{kind:'client_owner'},error:null};return {data:null,error:{message:'invalid_or_expired_invite'}};};
});
await L.sleep(500);
await p.evaluate(()=>{setVal('sl-name','Nina New');setVal('sl-email','nina.pw@test.com');suSendCode();});
await L.sleep(300);
let otp=await p.evaluate(()=>window.__MOCK_STATE__.otp[0]);
ok(otp&&otp.options.shouldCreateUser===true&&otp.options.data.needs_password===true&&otp.options.data.pending_invite==='K7QM4XPA','invite code sign-up flags needs_password only in create metadata');
await p.evaluate(()=>{setVal('sl-otp','123456');suVerify();});
await L.sleep(1600);
let gate=await p.evaluate(()=>{
  var panel=document.getElementById('auth-setpw-panel');
  var shell=document.getElementById('app-shell');
  var txt=panel?panel.innerText:'';
  return {
    shown:panel&&panel.style.display!=='none',
    hidden:shell.classList.contains('hidden'),
    auth:document.getElementById('auth-screen').style.display!=='none',
    close:/close|skip|back|not now/i.test(txt),
    links:panel.querySelectorAll('a,.auth-link,[onclick*="showSignup"],[onclick*="logout"]').length,
    title:/Create your password/.test(txt),
    redeemed:window.__MOCK_STATE__.rpcs.some(function(r){return r.name==='redeem_invite';})
  };
});
ok(gate.shown&&gate.hidden&&gate.auth&&gate.title,'full-screen create-password step before the app');
ok(gate.redeemed,'invite redeem still runs before the password step');
ok(!gate.close&&gate.links===0,'gate has no close, back, or skip control');
await p.evaluate(()=>enterApp());
await L.sleep(100);
ok(await p.evaluate(()=>document.getElementById('app-shell').classList.contains('hidden')&&document.getElementById('auth-setpw-panel').style.display!=='none'),'enterApp cannot leave the gate');
await p.evaluate(()=>showSignup(true));
await L.sleep(50);
ok(await p.evaluate(()=>document.getElementById('auth-setpw-panel').style.display!=='none'&&document.getElementById('auth-signup-panel').style.display==='none'),'sign-up navigation cannot leave the gate');
let paint=await p.evaluate(AUDIT);
ok(paint.gate.length>0&&paint.gate.every(function(r){return r.size>=15&&goldOrWhite(r.color);}),'password text is 15px+ white or gold: '+JSON.stringify(paint.gate));
ok(await p.evaluate(()=>document.getElementById('sp-rule-len').textContent==='At least 8 characters'),'length rule reads At least 8 characters');
await shot(p,'#sp-save',SHOT+'/password-390x844.png');

async function tryPw(a,b){
  await p.evaluate((a,b)=>{setVal('sp-new','');setVal('sp-confirm','');setVal('sp-new',a);setVal('sp-confirm',b);pwGateRules();saveCreatePassword();},a,b);
  await L.sleep(250);
  return p.evaluate(()=>document.getElementById('sp-error').textContent);
}
ok(/letter and a number|8 characters/.test(await tryPw('short','short')),'short password is refused');
ok(/letter and a number/.test(await tryPw('abcdefgh','abcdefgh')),'letters-only password is refused');
ok(/letter and a number/.test(await tryPw('12345678','12345678')),'numbers-only password is refused');
ok(/do not match/.test(await tryPw('password123','password124')),'mismatched passwords are refused');
let held=await p.evaluate(()=>{var S=window.__MOCK_STATE__;var u=(S.users||[]).filter(function(x){return x.email==='nina.pw@test.com';})[0];return {emails:(S.users||[]).map(function(x){return x.email;}),session:S.session&&S.session.user&&S.session.user.email,meta:S.session&&S.session.user&&S.session.user.user_metadata,flag:u&&u.meta&&u.meta.needs_password,pw:u?String(u.password||''):null};});
ok(held.flag===true&&held.pw==='','refused passwords do not clear the flag '+JSON.stringify(held));
await p.evaluate(()=>{setVal('sp-new','password123');setVal('sp-confirm','password123');saveCreatePassword();});
await L.sleep(1600);
let done=await p.evaluate(()=>{
  var u=window.__MOCK_STATE__.users.filter(function(x){return x.email==='nina.pw@test.com';})[0];
  return {inApp:document.getElementById('auth-screen').style.display==='none',flag:u&&u.meta&&u.meta.needs_password,pw:u&&u.password,gate:passwordGate};
});
ok(done.flag===false&&done.pw==='password123'&&done.inApp&&done.gate===false,'saving the password clears needs_password and opens the app '+JSON.stringify(done));
ok(!p.errors.length,'no page errors: '+p.errors.join('|'));
await p.close();

console.log('3) an existing account with no flag goes straight in, by password and by email code');
p=await L.open({w:390,h:844});
await L.login(p,'olivia@test.com');
ok(await p.evaluate(()=>document.getElementById('auth-screen').style.display==='none'&&document.getElementById('auth-setpw-panel').style.display==='none'),'password sign-in with no flag opens the app');
await p.close();
p=await L.open({w:390,h:844});
await p.evaluate(()=>{
  var S=window.__MOCK_STATE__;S.otp=[];
  sb.auth.signInWithOtp=function(c){
    S.otp.push(c);
    var u=S.users.filter(function(x){return x.email===c.email&&x.confirmed;})[0];
    if(!u||(c.options&&c.options.shouldCreateUser===false&&!u))return Promise.resolve({data:null,error:{message:'Signups not allowed for otp'}});
    if(c.options&&c.options.shouldCreateUser===false&&!u)return Promise.resolve({data:null,error:{message:'Signups not allowed for otp'}});
    if(!u)return Promise.resolve({data:null,error:{message:'Signups not allowed for otp'}});
    return Promise.resolve({data:{},error:null});
  };
  sb.auth.verifyOtp=function(c){
    if(c.token!=='123456')return Promise.resolve({data:null,error:{message:'Token has expired or is invalid'}});
    var u=S.users.filter(function(x){return x.email===c.email;})[0];
    S.session={access_token:'t',user:{id:u.id,email:u.email,user_metadata:u.meta||{}}};
    S.emit('SIGNED_IN');
    return Promise.resolve({data:{user:S.session.user,session:S.session},error:null});
  };
});
await p.evaluate(()=>{document.getElementById('auth-email').value='olivia@test.com';showLoginCode();});
await L.sleep(200);
ok(await p.evaluate(()=>document.getElementById('auth-code-panel').style.display!=='none'&&document.getElementById('auth-login-panel').style.display==='none'),'code panel opens from the sign-in screen');
await p.evaluate(()=>loginCodeSend());
await L.sleep(250);
let sent=await p.evaluate(()=>window.__MOCK_STATE__.otp[0]);
ok(sent&&sent.options.shouldCreateUser===false&&!sent.options.data,'returning code sign-in does not create a user and does not send needs_password');
await p.evaluate(()=>{setVal('lc-otp','123456');loginCodeVerify();});
await L.sleep(1600);
ok(await p.evaluate(()=>document.getElementById('auth-screen').style.display==='none'),'existing user email-code sign-in opens the app');
await p.close();

console.log('4) a magic link for a new code account still stops on the password step');
p=await L.open({w:390,h:844});
await p.evaluate(()=>{
  var S=window.__MOCK_STATE__;
  var id='e0000000-0000-4000-a000-000000000089';
  var meta={display_name:'Link User',needs_password:true,pending_invite:'K7QM4XPA'};
  S.tables.profiles.push({id:id,role:'owner',display_name:'Link User',email:'link.pw@test.com'});
  S.users.push({id:id,email:'link.pw@test.com',confirmed:true,meta:meta});
  S.session={access_token:'t',user:{id:id,email:'link.pw@test.com',user_metadata:meta}};
  S.emit('SIGNED_IN');
});
await L.sleep(1600);
ok(await p.evaluate(()=>document.getElementById('auth-setpw-panel').style.display!=='none'&&document.getElementById('app-shell').classList.contains('hidden')),'magic-link arrival with needs_password shows the gate');
await p.evaluate(()=>history.back());
await L.sleep(250);
ok(await p.evaluate(()=>passwordGate&&document.getElementById('auth-setpw-panel').style.display!=='none'&&document.getElementById('app-shell').classList.contains('hidden')),'browser back stays on the password step');
await p.close();

console.log('5) password recovery still uses its own panel and the 8-character rule');
p=await L.open({w:390,h:844});
await p.evaluate(()=>{
  var S=window.__MOCK_STATE__;
  var u=S.users.filter(function(x){return x.email==='olivia@test.com';})[0];
  u.meta={needs_password:true};
  S.session={access_token:'t',user:{id:u.id,email:u.email,user_metadata:{needs_password:true}}};
  S.emit('PASSWORD_RECOVERY');
});
await L.sleep(300);
let rec=await p.evaluate(()=>({
  title:document.getElementById('auth-newpw-panel').innerText,
  shown:document.getElementById('auth-newpw-panel').style.display!=='none',
  gate:document.getElementById('auth-setpw-panel').style.display==='none',
  save:/saveNewPassword\(\)/.test(document.getElementById('auth-newpw-panel').innerHTML)
}));
ok(rec.shown&&rec.gate&&/Choose a new password/.test(rec.title)&&rec.save,'recovery panel is unchanged');
await p.evaluate(()=>{setVal('np-new','abcdefgh');setVal('np-confirm','abcdefgh');saveNewPassword();});
await L.sleep(1600);
ok(await p.evaluate(()=>{
  var u=window.__MOCK_STATE__.users.filter(function(x){return x.email==='olivia@test.com';})[0];
  return document.getElementById('auth-screen').style.display==='none'&&u.password==='abcdefgh'&&u.meta.needs_password===false;
}),'recovery accepts 8 letters and then opens the app');
ok(!p.errors.length,'recovery no page errors: '+p.errors.join('|'));
await p.close();

console.log('6) wide screenshots of the same two screens');
p=await L.open({w:1440,h:900,desktop:true});
await L.sleep(600);
await shot(p,'#auth-code-link',SHOT+'/signin-code-1440x900.png');
await p.close();
p=await L.open({w:1440,h:900,desktop:true,q:'?invite=K7QM-4XPA'});
await p.evaluate(()=>{
  var S=window.__MOCK_STATE__;
  S.otp=[];
  sb.auth.signInWithOtp=function(c){S.otp.push(c);return Promise.resolve({data:{},error:null});};
  sb.auth.verifyOtp=function(c){
    var last=S.otp[S.otp.length-1],id='e0000000-0000-4000-a000-000000000099';
    S.tables.profiles.push({id:id,role:'owner',display_name:'Wide User',email:c.email});
    S.users.push({id:id,email:c.email,confirmed:true,meta:last.options.data});
    S.session={access_token:'t',user:{id:id,email:c.email,user_metadata:Object.assign({},last.options.data)}};
    return Promise.resolve({data:{user:S.session.user,session:S.session},error:null});
  };
});
await L.sleep(500);
await p.evaluate(()=>{setVal('sl-name','Wide User');setVal('sl-email','wide.pw@test.com');suSendCode();});
await L.sleep(250);
await p.evaluate(()=>{setVal('sl-otp','123456');suVerify();});
await L.sleep(1500);
ok(await p.evaluate(()=>document.getElementById('auth-setpw-panel').style.display!=='none'),'wide password step is on screen');
await shot(p,'#auth-setpw-panel',SHOT+'/password-1440x900.png');
await p.close();
await L.close();
console.log('password_gate.js: '+pass+' passed, '+fail+' failed');
process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
