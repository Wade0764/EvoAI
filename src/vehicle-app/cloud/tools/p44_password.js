// First email-code sign-up must create a password before the app opens.
// needs_password is set only in the invite OTP metadata, which Supabase applies when the account is created.
// Returning sign-ins (password, or "Email me a code instead") do not set the flag.
var passwordGate=false,pwWelcome=null,pwHeld=false;
var LC={email:'',sentAt:0};
function userNeedsPassword(user){
  var m=user&&user.user_metadata;
  return !!(m&&m.needs_password===true);
}
function pwHold(){
  try{if(!history.state||!history.state.evoPw)history.pushState({evoPw:1},'');pwHeld=true;}catch(e){}
}
function showPasswordGate(){
  passwordGate=true;
  showLoading(false);
  var sh=document.getElementById('app-shell');if(sh)sh.classList.add('hidden');
  showEl('auth-screen',true,'flex');
  var a2=document.getElementById('a2hs-card');if(a2)a2.style.display='none';
  authPanels('setpw');
  pwHold();
  var n=document.getElementById('sp-new');if(n&&document.activeElement&&document.activeElement.tagName==='BODY')n.focus();
}
authPanels=function(which){
  if(passwordGate&&!recoveryMode&&which!=='setpw')which='setpw';
  var ids=['auth-login-panel','auth-signup-panel','auth-confirm-panel','auth-retry-panel','auth-newpw-panel','auth-forgot-panel','auth-setpw-panel','auth-code-panel'],i;
  for(i=0;i<ids.length;i++)showEl(ids[i],ids[i]==='auth-'+which+'-panel');
  var rs=document.querySelector('.role-select');if(rs)rs.style.display=(which==='login'||which==='signup')?'':'none';
};
var _pwEnterApp=enterApp;
enterApp=function(){
  if(passwordGate){showPasswordGate();return;}
  return _pwEnterApp();
};
bootWithUser=async function(user){
  if(booting||!user)return;
  var must=userNeedsPassword(user);
  if(must)passwordGate=true;
  booting=true;
  session={account:{id:user.id,email:user.email||'',name:'',role:'owner'},role:'client',viewAs:null};
  showLoading(true,'Loading your collection');
  try{
    await loadAll();
  }catch(e){
    booting=false;session=null;passwordGate=false;
    if(String(e&&e.message)==='noprofile')showRetry('Your profile is not ready yet. Please wait a moment and try again.');
    else showRetry(netMsg(e));
    return;
  }
  setAccountFromProfile(user);
  var pend=user.user_metadata&&user.user_metadata.pending_invite;
  var urlCode=pendingInviteCode(),codes=[];
  if(pend)codes.push(codeKey(pend));
  if(urlCode&&codes.indexOf(urlCode)<0)codes.push(urlCode);
  if(codes.length){
    var applied=0,lastErr=null,lastRes=null,ci;
    for(ci=0;ci<codes.length;ci++){
      try{
        var rr=await sb.rpc('redeem_invite',{p_code:codes[ci]});if(rr.error)throw rr.error;
        applied++;lastRes=rr.data;
      }catch(e){lastErr=e;}
    }
    if(applied)showToast(inviteDoneText(lastRes)||'Your invite code was applied.','success');
    else if(lastErr)showToast(inviteErrorText(lastErr),'error');
    clearPendingInvite();
    if(pend){try{await sb.auth.updateUser({data:{pending_invite:null}});}catch(e2){}}
    try{await loadAll();setAccountFromProfile(user);}catch(e3){}
  }
  try{
    var nClaimed=await autoClaim();
    if(nClaimed){await loadAll();setAccountFromProfile(user);showToast('Vehicles your tech already added for you are now in your collection.','success');}
  }catch(e4){}
  booting=false;
  showLoading(false);
  if(must){showPasswordGate();return;}
  passwordGate=false;
  viewAsRestore(session.account);
  _pwEnterApp();
};
var _pwLand=suLandingHTML;
suLandingHTML=function(k){
  return _pwLand(k).replace('No password needed.','After the code, you will create a password.');
};
suSendCode=async function(again){
  if(noBackend()){suSay('The cloud connection is not set up in this build.',true);return;}
  var k=suNorm(val('sl-code')),email=again?SU.email:normEmail(val('sl-email')),name=(val('sl-name')||'').trim();
  if(!suValid(k)){suSay('Check the invite code. It has 8 letters and numbers, like ABCD-EFGH.',true);return;}
  if(!validEmail(email)){suSay('Enter a valid email address.',true);return;}
  var wait=60000-(Date.now()-SU.sentAt);
  if(SU.sentAt&&wait>0){suSay('Please wait '+Math.ceil(wait/1000)+' seconds before sending another code.',true);return;}
  try{localStorage.setItem(INVITE_KEY,k);}catch(e){}
  var b=document.getElementById('sl-send');if(b)b.disabled=true;
  suSay('Sending...');
  try{
    var data={pending_invite:k,needs_password:true};if(name)data.display_name=name.slice(0,80);
    var r=await sb.auth.signInWithOtp({email:email,options:{shouldCreateUser:true,emailRedirectTo:suLink(k),data:data}});
    if(b)b.disabled=false;
    if(r.error){suSay(suOtpMsg(r.error),true);return;}
    SU.email=email;SU.sentAt=Date.now();SU.step='code';
    showEl('sl-step-email',false);showEl('sl-step-code',true);
    elText('sl-sent-to','We emailed a 6-digit code to '+email+'. It expires in 1 hour.');
    suSay('');var o=document.getElementById('sl-otp');if(o)o.focus();
  }catch(e){if(b)b.disabled=false;suSay(suOtpMsg(e),true);}
};
suSuccess=function(d){
  if(!SU.justJoined)return;
  if(passwordGate){pwWelcome=d;return;}
  SU.justJoined=false;
  var t=inviteDoneText(d)||'Your account is ready.';
  try{sheetOpen({title:'Welcome to EvoAI',html:'<p>'+esc(t)+'</p><p class="doc-meta">Next time, sign in with your email and password, or ask for an email code.</p>',buttons:[{label:'Get started',cls:'btn-primary',fn:sheetClose}]});}catch(e){}
};
saveNewPassword=function(){
  var a=val('np-new'),b=val('np-confirm');
  elText('np-error','');
  if(a.length<8){elText('np-error','Password must be at least 8 characters.');return;}
  if(a!==b){elText('np-error','Passwords do not match.');return;}
  sb.auth.updateUser({password:a,data:{needs_password:false}}).then(function(r){
    if(r.error){elText('np-error',authMsg(r.error));return;}
    recoveryMode=false;passwordGate=false;setVal('np-new','');setVal('np-confirm','');
    showToast('Password updated','success');
    var u=r.data&&r.data.user;
    if(u){
      u.user_metadata=Object.assign({},u.user_metadata||{},{needs_password:false});
      bootWithUser(u);
    }
  }).catch(function(e){elText('np-error',authMsg(e));});
};
function pwScore(p){
  p=String(p||'');
  return {len:p.length>=8,letter:/[A-Za-z]/.test(p),number:/[0-9]/.test(p)};
}
function pwGateRules(){
  var s=pwScore(val('sp-new'));
  var map={len:'sp-rule-len',letter:'sp-rule-letter',number:'sp-rule-num'},k,el;
  for(k in map){el=document.getElementById(map[k]);if(el)el.setAttribute('data-ok',s[k]?'1':'0');}
}
function pwToggle(inputId,btnId){
  var el=document.getElementById(inputId),b=document.getElementById(btnId);
  if(!el)return;
  var show=el.type==='password';
  el.type=show?'text':'password';
  if(b)b.textContent=show?'Hide':'Show';
}
function saveCreatePassword(){
  var a=val('sp-new'),b=val('sp-confirm');
  elText('sp-error','');
  pwGateRules();
  var s=pwScore(a);
  if(!s.len||!s.letter||!s.number){elText('sp-error','Use at least 8 characters, with a letter and a number.');return;}
  if(a!==b){elText('sp-error','Passwords do not match.');return;}
  if(!sb){elText('sp-error','The cloud connection is not set up in this build.');return;}
  var btn=document.getElementById('sp-save');if(btn)btn.disabled=true;
  sb.auth.updateUser({password:a,data:{needs_password:false}}).then(function(r){
    if(btn)btn.disabled=false;
    if(r.error){elText('sp-error',authMsg(r.error));return;}
    passwordGate=false;
    setVal('sp-new','');setVal('sp-confirm','');
    var u=r.data&&r.data.user;
    if(!u)return;
    u.user_metadata=Object.assign({},u.user_metadata||{},{needs_password:false});
    var welcome=pwWelcome;pwWelcome=null;
    Promise.resolve(bootWithUser(u)).then(function(){
      if(welcome){SU.justJoined=true;suSuccess(welcome);}
    });
  }).catch(function(e){if(btn)btn.disabled=false;elText('sp-error',authMsg(e));});
}
function showLoginCode(){
  if(passwordGate)return;
  setVal('lc-email',normEmail(val('auth-email')));
  elText('lc-error','');
  showEl('lc-step-email',true);
  showEl('lc-step-code',false);
  authPanels('code');
}
function loginCodeBack(){
  if(passwordGate)return;
  elText('lc-error','');
  authPanels('login');
}
async function loginCodeSend(){
  elText('lc-error','');
  if(!sb){elText('lc-error','The cloud connection is not set up in this build.');return;}
  var email=normEmail(val('lc-email')||LC.email);
  if(!validEmail(email)){elText('lc-error','Enter the email on your account.');return;}
  var wait=60000-(Date.now()-LC.sentAt);
  if(LC.sentAt&&wait>0){elText('lc-error','Please wait '+Math.ceil(wait/1000)+' seconds before sending another code.');return;}
  var b=document.getElementById('lc-send');if(b)b.disabled=true;
  try{
    var r=await sb.auth.signInWithOtp({email:email,options:{shouldCreateUser:false,emailRedirectTo:redirectUrl()}});
    if(b)b.disabled=false;
    if(r.error){
      var m=String(r.error.message||'');
      if(/not found|signups not allowed|user not found|otp_disabled/i.test(m))elText('lc-error','No account uses that email yet. Create an account, or open the invite link you were sent.');
      else elText('lc-error',suOtpMsg(r.error));
      return;
    }
    LC.email=email;LC.sentAt=Date.now();
    showEl('lc-step-email',false);showEl('lc-step-code',true);
    elText('lc-sent','We emailed a 6-digit code to '+email+'. It expires in 1 hour.');
    var o=document.getElementById('lc-otp');if(o)o.focus();
  }catch(e){if(b)b.disabled=false;elText('lc-error',authMsg(e));}
}
async function loginCodeVerify(){
  var t=String(val('lc-otp')||'').replace(/\D/g,'');
  if(t.length!==6){elText('lc-error','Enter the 6 digits from the email.');return;}
  var b=document.getElementById('lc-verify');if(b)b.disabled=true;
  try{
    var r=await sb.auth.verifyOtp({email:LC.email,token:t,type:'email'});
    if(b)b.disabled=false;
    if(r.error){elText('lc-error',suOtpMsg(r.error));return;}
    var u=r.data&&(r.data.user||(r.data.session&&r.data.session.user));
    if(u)await bootWithUser(u);
  }catch(e){if(b)b.disabled=false;elText('lc-error',authMsg(e));}
}
window.addEventListener('popstate',function(){
  if(!passwordGate)return;
  pwHeld=false;
  showPasswordGate();
});
