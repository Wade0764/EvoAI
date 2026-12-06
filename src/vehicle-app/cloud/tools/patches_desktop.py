# Desktop layout at 1024px and wider. Phone and tablet CSS is untouched.
# Runs inside build_cloud.py with html_head, js, errs, T.
css_extra=open(T+'p45_desktop.css',encoding='utf-8').read()
js_extra=open(T+'p45_desktop.js',encoding='utf-8').read()
for blob,name in ((css_extra,'css'),(js_extra,'js')):
    bad=[c for c in blob if ord(c)>127]
    if bad:errs.append('p45 '+name+' non-ascii')
if '@media (min-width: 1024px)' not in css_extra:errs.append('p45 css missing desktop media')
if 'innerWidth >= 1024' not in js_extra and 'innerWidth >= WIDE' not in js_extra:errs.append('p45 js missing width guard')
st=html_head.find('<style>')
en=html_head.find('</style>',st if st>=0 else 0)
if st<0 or en<0:errs.append('style block missing for desktop css')
else:html_head=html_head[:en]+'\n'+css_extra+html_head[en:]
js=js.rstrip()+'\n'+js_extra+'\n'
