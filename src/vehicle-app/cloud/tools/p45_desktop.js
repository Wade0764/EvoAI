/* Desktop layout. Structural wraps run only at 1024px and wider. Under that, the DOM stays as shipped. */
(function(){
  var WIDE = 1024;
  var timer = 0;
  var mo = null;
  var lock = 0;
  var redrawTimer = 0;

  function wide(){ return window.innerWidth >= WIDE; }

  function vis(el){
    if(!el) return false;
    var s = el.style && el.style.display;
    if(s === 'none') return false;
    var cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function measure(){
    var side = document.querySelector('.sidebar');
    var left = 196;
    if(side){
      var r = side.getBoundingClientRect();
      if(r.width > 80 && r.left < 40) left = Math.round(r.width);
    }
    document.documentElement.style.setProperty('--desk-side', left + 'px');
  }

  function layoutAuth(){
    var screen = document.getElementById('auth-screen');
    if(!screen) return;
    var card = screen.querySelector('.auth-card');
    if(!card) return;
    if(!screen.classList.contains('desk-auth')){
      screen.classList.add('desk-auth');
      var brand = document.createElement('div');
      brand.className = 'desk-auth-brand';
      var logo = card.querySelector('.auth-logo');
      if(logo){
        brand.appendChild(logo.cloneNode(true));
        var tag = brand.querySelector('.evo-tag');
        if(tag) tag.textContent = 'Private Collection Management';
        else {
          var t = document.createElement('div');
          t.className = 'desk-tagline';
          t.textContent = 'Private Collection Management';
          brand.appendChild(t);
        }
        var sub = document.createElement('p');
        sub.className = 'desk-brand-sub';
        sub.textContent = 'Values, service, documents and reminders for high-end collections.';
        brand.appendChild(sub);
      }
      screen.insertBefore(brand, card);
    }
    var gate = vis(document.getElementById('auth-setpw-panel')) ||
               vis(document.getElementById('auth-code-panel')) ||
               vis(document.getElementById('auth-newpw-panel')) ||
               vis(document.getElementById('auth-forgot-panel')) ||
               vis(document.getElementById('auth-confirm-panel'));
    screen.classList.toggle('desk-auth-gate', !!gate);
  }

  function teardownAuth(){
    var screen = document.getElementById('auth-screen');
    if(!screen) return;
    screen.classList.remove('desk-auth', 'desk-auth-gate');
    var brand = screen.querySelector('.desk-auth-brand');
    if(brand && brand.parentNode) brand.parentNode.removeChild(brand);
  }

  function wrapChart(vch){
    if(!vch || vch.querySelector('.desk-vch-chart')) return false;
    var chart = document.createElement('div');
    chart.className = 'desk-vch-chart';
    var move = [];
    ['vch-plot','vch-axis','vch-ranges','vch-leg'].forEach(function(cls){
      var el = vch.querySelector('.' + cls);
      if(el) move.push(el);
    });
    if(!move.length) return false;
    move[0].parentNode.insertBefore(chart, move[0]);
    move.forEach(function(el){ chart.appendChild(el); });
    vch.classList.add('desk-vch');
    return true;
  }

  function unwrapChart(vch){
    if(!vch) return;
    var chart = vch.querySelector('.desk-vch-chart');
    if(chart){
      while(chart.firstChild) vch.insertBefore(chart.firstChild, chart);
      if(chart.parentNode) chart.parentNode.removeChild(chart);
    }
    vch.classList.remove('desk-vch');
  }

  function moveChips(){
    document.querySelectorAll('.vch-host > .due-chip, #cp-vch > .due-chip, #dash-vch > .due-chip').forEach(function(chip){
      var host = chip.parentElement;
      var ins = host && (host.querySelector('.vch.desk-vch .vch-ins') || host.querySelector('.vch.desk-vch'));
      if(ins) ins.appendChild(chip);
    });
  }

  function restoreChips(){
    document.querySelectorAll('.due-chip').forEach(function(chip){
      var host = chip.closest ? chip.closest('.vch-host') : null;
      if(!host){
        var id = chip.id === 'cp-due-chip' ? 'cp-vch' : (chip.id === 'dash-due-chip' ? 'dash-vch' : '');
        host = id ? document.getElementById(id) : null;
      }
      if(host && chip.parentElement !== host) host.appendChild(chip);
    });
  }

  function redrawCharts(){
    if(typeof vchDraw !== 'function' || !window.VCH || !VCH.st) return;
    Object.keys(VCH.st).forEach(function(k){
      var s = VCH.st[k];
      if(s && s.host && document.body.contains(s.host)){
        try { vchDraw(s); } catch(e){}
      }
    });
  }

  function layoutCharts(){
    var changed = false;
    document.querySelectorAll('.vch').forEach(function(vch){
      if(wrapChart(vch)) changed = true;
    });
    moveChips();
    if(changed){
      clearTimeout(redrawTimer);
      redrawTimer = setTimeout(function(){ requestAnimationFrame(redrawCharts); }, 40);
    }
  }

  function loadCardImages(root){
    root.querySelectorAll('img[data-src]').forEach(function(img){
      var src = img.getAttribute('data-src');
      if(src && img.getAttribute('src') !== src) img.setAttribute('src', src);
      img.classList.add('ld');
    });
  }

  function bindWheel(root){
    if(root.getAttribute('data-desk-bound') === '1') return;
    root.setAttribute('data-desk-bound', '1');
    root.addEventListener('pointerdown', function(e){
      if(!root.classList.contains('desk-grid')) return;
      if(e.target && e.target.closest && e.target.closest('.whl-card')) e.stopPropagation();
    }, true);
    root.addEventListener('click', function(e){
      if(!root.classList.contains('desk-grid')) return;
      var card = e.target && e.target.closest && e.target.closest('.whl-card');
      if(!card) return;
      var id = card.getAttribute('data-id');
      if(id && typeof openVehicleDetail === 'function') openVehicleDetail(id);
    });
  }

  function flattenWheel(root){
    if(!root) return;
    bindWheel(root);
    if(root.classList.contains('desk-grid')){
      loadCardImages(root);
      return;
    }
    root.classList.add('desk-grid');
    var n = root.querySelectorAll('.whl-card').length;
    if(n > 0 && n <= 2) root.classList.add('desk-grid-2');
    else root.classList.remove('desk-grid-2');
    loadCardImages(root);
  }

  function layoutWheels(){
    document.querySelectorAll('.whl').forEach(flattenWheel);
    document.querySelectorAll('#cp-ovc-portfolio').forEach(function(host){
      if(host.querySelector('.desk-veh-sec-head')) return;
      var whl = host.querySelector('.whl.desk-grid');
      if(!whl) return;
      var head = document.createElement('div');
      head.className = 'desk-veh-sec-head';
      var h = document.createElement('h3');
      h.textContent = 'Vehicles';
      head.appendChild(h);
      var existing = document.querySelector('#page-client-portal .head-actions .btn-primary');
      if(existing){
        var add = existing.cloneNode(true);
        add.removeAttribute('onclick');
        add.removeAttribute('id');
        add.addEventListener('click', function(e){ e.preventDefault(); existing.click(); });
        head.appendChild(add);
      }
      host.insertBefore(head, host.firstChild);
    });
  }

  function teardownWheels(){
    document.querySelectorAll('.whl.desk-grid').forEach(function(root){
      root.classList.remove('desk-grid', 'desk-grid-2');
    });
    document.querySelectorAll('.desk-veh-sec-head').forEach(function(el){
      if(el.parentNode) el.parentNode.removeChild(el);
    });
  }

  function layoutVehicle(){
    var ov = document.getElementById('modal-vehicle-detail');
    if(!ov) return;
    var open = ov._open || ov.classList.contains('active');
    if(!open){
      ov.classList.remove('desk-laid');
      return;
    }
    var modal = ov.querySelector('.modal') || ov;
    ov.classList.add('desk-laid');
    if(modal.querySelector('.desk-veh-grid')){
      modal.querySelectorAll('.vch').forEach(wrapChart);
      return;
    }
    var kids = Array.prototype.slice.call(modal.children);
    var back = null;
    var i;
    for(i = 0; i < kids.length; i++){
      if(kids[i].classList && kids[i].classList.contains('backbar')) back = kids[i];
    }
    var leftIds = { 'vd-img-area':1, 'vd-value':1, 'vd-stats':1, 'vd-ai':1, 'vd-banner':1 };
    var grid = document.createElement('div');
    grid.className = 'desk-veh-grid';
    var L = document.createElement('div'); L.className = 'desk-veh-left';
    var R = document.createElement('div'); R.className = 'desk-veh-right';
    kids.forEach(function(el, idx){
      if(el === back) return;
      el.setAttribute('data-desk-slot', String(idx));
      var id = el.id || '';
      var isHead = el.classList && el.classList.contains('vhead');
      if(leftIds[id] || isHead) L.appendChild(el);
      else R.appendChild(el);
    });
    modal.appendChild(grid);
    grid.appendChild(L);
    grid.appendChild(R);
    L.querySelectorAll('.vch').forEach(wrapChart);
    R.querySelectorAll('.vch').forEach(wrapChart);
  }

  function teardownVehicle(){
    var ov = document.getElementById('modal-vehicle-detail');
    if(!ov) return;
    ov.classList.remove('desk-laid');
    var modal = ov.querySelector('.modal') || ov;
    var grid = modal.querySelector('.desk-veh-grid');
    if(!grid) return;
    var items = Array.prototype.slice.call(modal.querySelectorAll('[data-desk-slot]'));
    items.sort(function(a, b){ return (+a.getAttribute('data-desk-slot')) - (+b.getAttribute('data-desk-slot')); });
    items.forEach(function(el){
      el.removeAttribute('data-desk-slot');
      modal.insertBefore(el, grid);
    });
    if(grid.parentNode) grid.parentNode.removeChild(grid);
  }

  function teardownCharts(){
    document.querySelectorAll('.vch').forEach(unwrapChart);
    restoreChips();
  }

  function layout(){
    if(lock) return;
    lock = 1;
    if(mo) mo.disconnect();
    try {
      if(!wide()){
        teardownAuth();
        teardownWheels();
        teardownVehicle();
        teardownCharts();
        document.documentElement.removeAttribute('data-desk');
        return;
      }
      measure();
      document.documentElement.setAttribute('data-desk', '1');
      layoutAuth();
      layoutCharts();
      layoutWheels();
      layoutVehicle();
    } finally {
      lock = 0;
      if(mo && document.body) mo.observe(document.body, {childList:true, subtree:true});
    }
  }

  function schedule(){
    if(timer) return;
    timer = setTimeout(function(){ timer = 0; layout(); }, 40);
  }

  function wrap(fn){
    if(typeof fn !== 'function' || fn.__desk) return fn;
    var wrapped = function(){
      var r = fn.apply(this, arguments);
      schedule();
      return r;
    };
    wrapped.__desk = 1;
    return wrapped;
  }

  window.__deskLayout = layout;
  window.__deskWrap = wrap;
  window.addEventListener('resize', schedule);
  if(document.body){
    mo = new MutationObserver(function(){ if(!lock) schedule(); });
    mo.observe(document.body, {childList:true, subtree:true});
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', layout);
  else layout();
})();
if(window.__deskWrap){
  if(typeof showPage === 'function') showPage = window.__deskWrap(showPage);
  if(typeof renderOverview === 'function') renderOverview = window.__deskWrap(renderOverview);
  if(typeof renderDashboard === 'function') renderDashboard = window.__deskWrap(renderDashboard);
  if(typeof renderGarage === 'function') renderGarage = window.__deskWrap(renderGarage);
  if(typeof renderClientPortal === 'function') renderClientPortal = window.__deskWrap(renderClientPortal);
  if(typeof openVehicleDetail === 'function') openVehicleDetail = window.__deskWrap(openVehicleDetail);
  if(typeof openModal === 'function') openModal = window.__deskWrap(openModal);
  if(typeof closeModal === 'function') closeModal = window.__deskWrap(closeModal);
  if(typeof authPanels === 'function') authPanels = window.__deskWrap(authPanels);
}
