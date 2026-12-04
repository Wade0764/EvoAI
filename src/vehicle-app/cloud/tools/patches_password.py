# Password gate after the first email-code sign-up, and "Email me a code instead" on sign-in.
# Runs inside build_cloud.py with html_head, js, errs, T.
css_extra=open(T+'p44_password.css',encoding='utf-8').read()
js_extra=open(T+'p44_password.js',encoding='utf-8').read()
for blob,name in ((css_extra,'css'),(js_extra,'js')):
    bad=[c for c in blob if ord(c)>127]
    if bad:errs.append('p44 '+name+' non-ascii')

link='''<div class="auth-note"><button type="button" class="auth-link pw-code-link" id="auth-code-link" onclick="showLoginCode()">Email me a code instead</button></div>'''
btn='''<button class="btn btn-primary w-full" id="auth-login-btn" onclick="login()">Sign in</button>'''
if btn not in html_head:errs.append('login button missing')
else:html_head=html_head.replace(btn,btn+'\n      '+link,1)

panels='''<div id="auth-setpw-panel" style="display:none;">
      <div class="auth-title pw-screen-title">Create your password</div>
      <p class="pw-lead">This keeps your collection private. Next time you can sign in with it, or ask for an email code.</p>
      <div class="input-group"><label for="sp-new">Password</label><div class="pw-row"><input type="password" id="sp-new" autocomplete="new-password" oninput="pwGateRules()"><button type="button" class="pw-toggle" id="sp-new-toggle" onclick="pwToggle('sp-new','sp-new-toggle')">Show</button></div></div>
      <ul class="pw-rules" id="sp-rules"><li id="sp-rule-len" data-ok="0">At least 8 characters</li><li id="sp-rule-letter" data-ok="0">At least one letter</li><li id="sp-rule-num" data-ok="0">At least one number</li></ul>
      <div class="input-group"><label for="sp-confirm">Confirm password</label><div class="pw-row"><input type="password" id="sp-confirm" autocomplete="new-password" onkeydown="if(event.key==='Enter')saveCreatePassword()"><button type="button" class="pw-toggle" id="sp-confirm-toggle" onclick="pwToggle('sp-confirm','sp-confirm-toggle')">Show</button></div></div>
      <div class="auth-error" id="sp-error"></div>
      <button class="btn btn-primary w-full" id="sp-save" type="button" onclick="saveCreatePassword()">Save password</button>
    </div>
    <div id="auth-code-panel" style="display:none;">
      <div class="auth-title pw-screen-title">Email me a code</div>
      <p class="pw-lead">For an account you already have. We email a 6-digit code.</p>
      <div id="lc-step-email"><div class="input-group"><label for="lc-email">Email</label><input type="email" id="lc-email" maxlength="120" autocapitalize="none" inputmode="email" autocomplete="username" placeholder="you@email.com"></div>
      <button class="btn btn-primary w-full" id="lc-send" type="button" onclick="loginCodeSend()">Email me a sign-in code</button></div>
      <div id="lc-step-code" style="display:none;"><p class="pw-lead" id="lc-sent"></p>
      <div class="input-group"><label for="lc-otp">6-digit code</label><input type="text" id="lc-otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456"></div>
      <button class="btn btn-primary w-full" id="lc-verify" type="button" onclick="loginCodeVerify()">Sign in</button>
      <div class="auth-note"><button type="button" class="auth-link pw-code-link" onclick="loginCodeSend()">Send again</button></div></div>
      <div class="auth-error" id="lc-error"></div>
      <div class="auth-note"><button type="button" class="auth-link pw-code-link" onclick="loginCodeBack()">Back to password sign-in</button></div>
    </div>
    '''
anchor='<div id="auth-retry-panel"'
if anchor not in html_head:errs.append('retry panel missing')
else:html_head=html_head.replace(anchor,panels+anchor,1)

st=html_head.find('<style>')
en=html_head.find('</style>',st if st>=0 else 0)
if st<0 or en<0:errs.append('style block missing for password css')
else:html_head=html_head[:en]+'\n'+css_extra+html_head[en:]
js=js.rstrip()+'\n'+js_extra+'\n'
