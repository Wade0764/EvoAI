// Desktop layout applies only at 1024px and wider. Under that, the phone DOM is unchanged.
const L=require('./lib.js');
let pass=0,fail=0;
function ok(c,m){if(c){pass++;console.log('  ok   '+m);}else{fail++;console.log('  FAIL '+m);}}
function errs(p){return (p.errors||[]).filter(function(e){return !/favicon|ERR_|Failed to load resource|net::/.test(e);});}
const V1='d0000000-0000-4000-a000-000000000011';
const V2='d0000000-0000-4000-a000-000000000012';
const CHART_PRE=`(function(){var S=window.__MOCK_STATE__;if(!S)return;var rows=S.tables.ai_estimates||(S.tables.ai_estimates=[]);var now=Date.now();var src=[{title:'bringatrailer.com',url:'https://example.com/bat'}];
for(var w=25;w>=0;w--){var mid=Math.round(214000+(25-w)*620);var d=new Date(now-w*7*864e5).toISOString();
rows.push({id:'h1-'+w,vehicle_id:'${V1}',kind:'value',value_low:mid-12000,value_mid:mid,value_high:mid+12000,currency:'USD',confidence:0.72,sources:src,health_score:null,reasons:[],model_version:'m',as_of:d,created_at:d});}
rows.push({id:'h2-0',vehicle_id:'${V2}',kind:'value',value_low:98000,value_mid:104000,value_high:110000,currency:'USD',confidence:0.41,sources:src,health_score:null,reasons:[],model_version:'m',as_of:new Date(now).toISOString(),created_at:new Date(now).toISOString()});
})();`;
function goldish(c){
  var m=String(c||'').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if(!m)return false;
  var r=+m[1],g=+m[2],b=+m[3];
  if(r>=230&&g>=230&&b>=220)return true;
  return r>=170&&g>=140&&b<=200&&r>=b+20;
}
(async()=>{
  await L.launch();

  console.log('1) under 1024 the auth DOM and layout match the phone');
  for(const vp of [{w:390,h:844,tag:'390'},{w:768,h:1024,tag:'768'}]){
    let p=await L.open(vp);
    await L.sleep(300);
    let a=await p.evaluate(function(){
      var sc=document.getElementById('auth-screen');
      var cs=getComputedStyle(sc);
      var card=sc.querySelector('.auth-card');
      var first=card&&card.firstElementChild;
      return {
        brand:!!document.querySelector('.desk-auth-brand'),
        desk:document.documentElement.getAttribute('data-desk'),
        display:cs.display,
        cols:cs.gridTemplateColumns,
        first:first?first.className:'',
        logo:!!(card&&card.querySelector(':scope > .auth-logo'))
      };
    });
    ok(!a.brand&&a.desk!=='1',vp.tag+' no desktop auth brand');
    ok(a.display==='flex'&&(a.cols==='none'||a.cols==='auto'),vp.tag+' auth stays a centered column ('+a.display+' '+a.cols+')');
    ok(/auth-logo/.test(a.first)&&a.logo,vp.tag+' auth card still starts with the logo');
    ok(!errs(p).length,vp.tag+' sign-in no console errors '+(errs(p).join(' | ')));
    await p.evaluate(function(){if(typeof authPanels==='function')authPanels('setpw');});
    await L.sleep(200);
    let g=await p.evaluate(function(){
      return {brand:!!document.querySelector('.desk-auth-brand'),gate:document.getElementById('auth-screen').classList.contains('desk-auth-gate')};
    });
    ok(!g.brand&&!g.gate,vp.tag+' password gate is not the desktop split');
    await p.close();
  }

  console.log('2) phone overview, garage and vehicle keep the carousel and the full-screen page');
  let p=await L.open({w:390,h:844});
  await L.login(p,'olivia@test.com');
  await L.sleep(700);
  let phone=await p.evaluate(function(){
    var whl=document.querySelector('#cp-vehicles .whl');
    var card=document.querySelector('#cp-vehicles .whl-card');
    var cs=card?getComputedStyle(card):null;
    return {
      grid:!!document.querySelector('.desk-grid'),
      head:!!document.querySelector('.desk-veh-sec-head'),
      pos:cs?cs.position:'',
      hint:!!document.querySelector('#cp-vehicles .whl-hint')
    };
  });
  ok(!phone.grid&&!phone.head, '390 overview has no desktop grid');
  ok(phone.pos==='absolute', '390 carousel cards stay absolutely positioned ('+phone.pos+')');
  await p.evaluate(function(){showPage('garage');});
  await L.sleep(400);
  let gar=await p.evaluate(function(){
    var card=document.querySelector('#garage-vehicles .whl-card');
    return {grid:!!document.querySelector('#garage-vehicles .desk-grid'), pos:card?getComputedStyle(card).position:''};
  });
  ok(!gar.grid&&gar.pos==='absolute', '390 garage is still the carousel');
  await p.evaluate(function(id){openVehicleDetail(id);}, V1);
  await L.sleep(600);
  let veh=await p.evaluate(function(){
    var ov=document.getElementById('modal-vehicle-detail');
    var r=ov.getBoundingClientRect();
    return {laid:ov.classList.contains('desk-laid'), grid:!!ov.querySelector('.desk-veh-grid'), left:Math.round(r.left), top:Math.round(r.top)};
  });
  ok(!veh.laid&&!veh.grid&&veh.left<=1, '390 vehicle page still covers the app ('+veh.left+','+veh.top+')');
  ok(!errs(p).length, '390 signed-in no console errors '+(errs(p).join(' | ')));
  await p.close();

  console.log('3) 1440 sign-in and create-password use the split brand panel');
  p=await L.open({w:1440,h:900,desktop:true,dsf:1});
  await L.sleep(300);
  let sign=await p.evaluate(function(){
    var sc=document.getElementById('auth-screen');
    var cs=getComputedStyle(sc);
    var brand=sc.querySelector('.desk-auth-brand');
    var tag=brand&&(brand.querySelector('.evo-tag')||brand.querySelector('.desk-tagline'));
    var card=sc.querySelector('.auth-card');
    var cr=card.getBoundingClientRect(), br=brand?brand.getBoundingClientRect():null;
    var link=document.getElementById('auth-code-link');
    var lc=link?getComputedStyle(link):null;
    return {
      display:cs.display,
      cols:(cs.gridTemplateColumns||'').split(' ').filter(Boolean).length,
      tag:tag?tag.textContent.trim():'',
      sub:brand&&brand.querySelector('.desk-brand-sub')?brand.querySelector('.desk-brand-sub').textContent:'',
      logoHidden:card.querySelector(':scope > .auth-logo')?getComputedStyle(card.querySelector(':scope > .auth-logo')).display:'missing',
      brandLeft:br?br.left:-1,
      cardLeft:cr.left,
      link:lc?{size:parseFloat(lc.fontSize), color:lc.color}:null,
      overflow:document.documentElement.scrollWidth
    };
  });
  ok(sign.display==='grid'&&sign.cols>=2, '1440 auth is a two-column grid');
  ok(sign.tag==='Private Collection Management', '1440 brand tagline');
  ok(/high-end collections/.test(sign.sub), '1440 brand subcopy');
  ok(sign.logoHidden==='none'&&sign.cardLeft>sign.brandLeft+200, '1440 logo lives in the brand panel, form on the right');
  ok(sign.link&&sign.link.size>=15&&goldish(sign.link.color), '1440 code link is '+ (sign.link&&sign.link.size)+'px '+ (sign.link&&sign.link.color));
  ok(sign.overflow<=1441, '1440 sign-in no horizontal overflow ('+sign.overflow+')');
  await p.evaluate(function(){authPanels('setpw');});
  await L.sleep(250);
  let pw=await p.evaluate(function(){
    var sc=document.getElementById('auth-screen');
    var title=document.querySelector('#auth-setpw-panel .pw-screen-title');
    var main=sc.querySelector('.auth-card > .auth-title:not(.pw-screen-title)');
    return {
      gate:sc.classList.contains('desk-auth-gate'),
      title:title?title.textContent.trim():'',
      mainHidden:main?getComputedStyle(main).display:'',
      brand:!!sc.querySelector('.desk-auth-brand'),
      overflow:document.documentElement.scrollWidth
    };
  });
  ok(pw.gate&&pw.brand&&pw.title==='Create your password', '1440 create-password keeps the brand panel');
  ok(pw.mainHidden==='none', '1440 sign-in title is hidden on the password gate');
  ok(pw.overflow<=1441, '1440 password no horizontal overflow');
  ok(!errs(p).length, '1440 auth no console errors '+(errs(p).join(' | ')));
  await p.close();

  console.log('4) 1440 owner overview, garage and vehicle');
  p=await L.open({w:1440,h:900,desktop:true,dsf:1,pre:CHART_PRE});
  await L.login(p,'olivia@test.com');
  await L.sleep(800);
  await p.evaluate(function(){if(window.__deskLayout)window.__deskLayout();});
  await L.sleep(250);
  let ov=await p.evaluate(function(){
    var vch=document.querySelector('#cp-vch .vch');
    var ring=document.querySelector('#cp-vehicles .whl-ring');
    var axis=document.querySelector('#cp-vch .vch-axis');
    var btn=document.querySelector('#cp-vch .vch-ranges button');
    var head=document.querySelector('#cp-ovc-portfolio .desk-veh-sec-head');
    var old=document.querySelector('#cp-veh-sec > .sh.first');
    return {
      desk:vch&&vch.classList.contains('desk-vch'),
      cols:vch?getComputedStyle(vch).gridTemplateColumns.split(' ').filter(Boolean).length:0,
      ring:ring?getComputedStyle(ring).gridTemplateColumns.split(' ').filter(Boolean).length:0,
      axis:axis?getComputedStyle(axis).color:'',
      btnH:btn?btn.getBoundingClientRect().height:0,
      head:head?head.textContent:'',
      oldHidden:old?getComputedStyle(old).display:'',
      max:getComputedStyle(document.getElementById('page-client-portal')).maxWidth,
      overflow:document.documentElement.scrollWidth
    };
  });
  ok(ov.desk&&ov.cols>=2, '1440 collection value and chart share a card ('+ov.cols+' cols)');
  ok(ov.ring>=2, '1440 overview vehicles are a grid ('+ov.ring+' cols)');
  ok(goldish(ov.axis), '1440 chart axis is gold or ivory ('+ov.axis+')');
  ok(ov.btnH>=44, '1440 chart range buttons are at least 44px ('+ov.btnH+')');
  ok(/Vehicles/.test(ov.head)&&ov.oldHidden==='none', '1440 vehicles heading replaces the phone heading');
  ok(ov.max==='none', '1440 overview uses the full pane');
  ok(ov.overflow<=1441, '1440 overview no horizontal overflow ('+ov.overflow+')');
  await p.evaluate(function(){showPage('garage');});
  await L.sleep(400);
  await p.evaluate(function(){if(window.__deskLayout)window.__deskLayout();});
  await L.sleep(150);
  let g2=await p.evaluate(function(){
    var title=document.querySelector('#page-garage .page-title');
    var header=document.querySelector('#page-garage .page-header');
    var ring=document.querySelector('#garage-vehicles .whl-ring');
    var tc=title?getComputedStyle(title):null;
    var hc=header?getComputedStyle(header):null;
    return {
      align:hc?hc.justifyContent:'',
      text:tc?tc.textAlign:'',
      cols:ring?getComputedStyle(ring).gridTemplateColumns.split(' ').filter(Boolean).length:0,
      size:tc?parseFloat(tc.fontSize):0,
      color:tc?tc.color:''
    };
  });
  ok(g2.align==='space-between'&&g2.cols>=2, '1440 garage title row and card grid ('+g2.cols+')');
  ok(g2.size>=15&&goldish(g2.color), '1440 garage title is '+g2.size+'px '+g2.color);
  await p.evaluate(function(id){openVehicleDetail(id);}, V1);
  await L.sleep(700);
  await p.evaluate(function(){if(window.__deskLayout)window.__deskLayout();});
  await L.sleep(200);
  let vd=await p.evaluate(function(){
    var ov=document.getElementById('modal-vehicle-detail');
    var side=document.querySelector('.sidebar').getBoundingClientRect();
    var box=ov.getBoundingClientRect();
    var grid=ov.querySelector('.desk-veh-grid');
    var gc=grid?getComputedStyle(grid):null;
    var key=document.getElementById('vd-key');
    var img=document.getElementById('vd-img-area');
    var kr=key?key.getBoundingClientRect():null;
    var ir=img?img.getBoundingClientRect():null;
    return {
      laid:ov.classList.contains('desk-laid'),
      left:Math.round(box.left),
      sideRight:Math.round(side.right),
      cols:gc?gc.gridTemplateColumns.split(' ').filter(Boolean).length:0,
      keyRight:kr&&ir?kr.left>ir.right-8:false,
      sideW:Math.round(side.width)
    };
  });
  ok(vd.laid&&vd.left>=vd.sideRight-4&&vd.sideW>100, '1440 vehicle page keeps the sidebar ('+vd.left+' vs '+vd.sideRight+')');
  ok(vd.cols>=2&&vd.keyRight, '1440 vehicle details sit in the right column');
  let scrolled=await p.evaluate(function(){
    var modal=document.querySelector('#modal-vehicle-detail .modal');
    var stats=document.getElementById('vd-stats');
    var doc=document.getElementById('vd-doc');
    if(modal&&stats){
      var top=stats.getBoundingClientRect().top-modal.getBoundingClientRect().top+modal.scrollTop-20;
      modal.scrollTop=Math.max(0, top);
    }
    var sr=stats?stats.getBoundingClientRect():null;
    var dr=doc?doc.getBoundingClientRect():null;
    return {stats:!!sr, docRight:sr&&dr?dr.left>sr.right-8:false};
  });
  ok(scrolled.docRight, '1440 scrolled vehicle keeps documents on the right');
  ok(!errs(p).length, '1440 owner no console errors '+(errs(p).join(' | ')));
  await p.close();

  console.log('5) 1440 advisor home is a compact note and a two-column grid');
  p=await L.open({w:1440,h:900,desktop:true,dsf:1});
  await L.login(p,'tom@test.com');
  await L.sleep(800);
  await p.evaluate(function(){if(window.__deskLayout)window.__deskLayout();});
  await L.sleep(200);
  let ad=await p.evaluate(function(){
    var hero=document.querySelector('#dash-hero .hero-grid, #dash-hero .vb, #dash-hero .vch');
    var hr=hero?hero.getBoundingClientRect():null;
    var actions=document.querySelector('#page-dashboard .topline .head-actions');
    var ac=actions?getComputedStyle(actions):null;
    var ring=document.querySelector('#dash-vehicles .whl-ring');
    var note=document.getElementById('dash-hero')?document.getElementById('dash-hero').innerText:'';
    return {
      w:hr?Math.round(hr.width):0,
      row:ac?ac.flexDirection:'',
      cols:ring?getComputedStyle(ring).gridTemplateColumns.split(' ').filter(Boolean).length:0,
      note:/not shared|Collection value|No value|not turned on/i.test(note),
      overflow:document.documentElement.scrollWidth
    };
  });
  ok(ad.note&&ad.w>0&&ad.w<900, '1440 advisor value note is compact ('+ad.w+'px)');
  ok(ad.row==='row'&&ad.cols===2, '1440 advisor actions are a row and cars are 2 columns ('+ad.cols+')');
  ok(ad.overflow<=1441, '1440 advisor no horizontal overflow');
  ok(!errs(p).length, '1440 advisor no console errors '+(errs(p).join(' | ')));
  await p.close();

  console.log('6) 1280 keeps the same desktop structure without overflow');
  p=await L.open({w:1280,h:800,desktop:true,dsf:1});
  await L.sleep(200);
  let s1280=await p.evaluate(function(){
    var sc=document.getElementById('auth-screen');
    return {grid:getComputedStyle(sc).display==='grid', brand:!!sc.querySelector('.desk-auth-brand'), overflow:document.documentElement.scrollWidth};
  });
  ok(s1280.grid&&s1280.brand&&s1280.overflow<=1281, '1280 sign-in split fits ('+s1280.overflow+')');
  await L.login(p,'olivia@test.com');
  await L.sleep(700);
  let o1280=await p.evaluate(function(){
    return {grid:!!document.querySelector('#cp-vehicles .whl.desk-grid'), overflow:document.documentElement.scrollWidth};
  });
  ok(o1280.grid&&o1280.overflow<=1281, '1280 overview grid fits ('+o1280.overflow+')');
  ok(!errs(p).length, '1280 no console errors '+(errs(p).join(' | ')));
  await p.close();

  await L.close();
  console.log('\ndesktop_layout: '+pass+' passed, '+fail+' failed');
  process.exit(fail?1:0);
})().catch(function(e){console.error('CRASH', e); process.exit(1);});
