/* Phone-app helper for a plain web page (ui/offline-pwa-shell-template). No dependencies, no build step.
   Registers the service worker and shows four small messages at the bottom of the screen:
   offline, new version ready (Reload / Later), install this app (Install / Not now), and on iPhone how to add to the Home Screen.
   Settings: set window.PWA_CONFIG before this script loads (all optional).
   1.10.0: the install messages show only on a phone-sized or touch screen (installOn), the bar docks above a bar fixed to the
   bottom of the page (tab bar, feedback button, [data-pwa-dock]), and it never covers the page's main action: when it would,
   it moves into the page at the top instead of floating over it.
   1.10.1: placed again when the page changes (a tab bar or button drawn after the message showed).
   1.11.0: exposeApi (off by default) offers window.PWA = { state, install, platform, place } so a page can draw its own Install
   control (a Settings section, a menu item); the event 'pwa:change' fires on window when state() may have changed. */
(function () {
  'use strict';
  var D = {
    sw: 'sw.js', scope: './', appName: 'this app', dismissDays: 14, iosDelayMs: 4000, updateEveryMs: 3600000,
    installOn: 'phone', phoneQuery: '(max-width: 820px), (pointer: coarse)', dockAbove: '', autoDock: true, avoid: '', exposeApi: false,
    colors: { bg: '#0A1822', ink: '#E6F4F8', line: '#1FA3B8', accent: '#4FD8EC', warn: '#F2B441' },
    texts: {
      offline: 'Offline. Showing what was saved on this device.',
      update: 'A new version is ready.', reload: 'Reload', later: 'Later',
      install: 'Install {app} on this phone to open it full screen.', installBtn: 'Install', notNow: 'Not now',
      ios: 'To install {app}: tap Share, then Add to Home Screen.', gotIt: 'Got it',
      installing: '{app} is installing. Look for it on your home screen or in your apps.',
      installHint: 'Not installed yet. To install: open the browser menu, then choose Install app (on iPhone: Share, then Add to Home Screen).'
    }
  };
  var C = window.PWA_CONFIG || {};
  var cfg = { sw: C.sw || D.sw, scope: C.scope || D.scope, appName: C.appName || D.appName, dismissDays: C.dismissDays || D.dismissDays, iosDelayMs: C.iosDelayMs == null ? D.iosDelayMs : C.iosDelayMs, updateEveryMs: C.updateEveryMs || D.updateEveryMs, installParam: C.installParam == null ? 'install' : C.installParam,
    installOn: C.installOn === 'any' ? 'any' : D.installOn, phoneQuery: C.phoneQuery || D.phoneQuery, dockAbove: C.dockAbove || D.dockAbove,
    autoDock: C.autoDock === false ? false : D.autoDock, avoid: C.avoid || D.avoid, exposeApi: C.exposeApi === true,
    colors: Object.assign({}, D.colors, C.colors), texts: Object.assign({}, D.texts, C.texts) };
  function t(k) { return String(cfg.texts[k]).replace('{app}', cfg.appName); }
  function noop() {}

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: the message just comes back next visit */ } }
  function dismissed(name) { var at = Number(get('pwa.dismissed.' + name)); return !!at && Date.now() - at < cfg.dismissDays * 86400000; }
  function dismiss(name) { set('pwa.dismissed.' + name, String(Date.now())); }
  // 1.10.0: a phone or tablet (narrow, or a touch screen). Desktop gets no install message unless installOn is 'any' or ?install=1.
  function phoneLike() {
    if (cfg.installOn === 'any') return true;
    try { return !!(window.matchMedia && matchMedia(cfg.phoneQuery).matches); } catch (e) { return false; }
  }
  function standalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }

  // Install deep link (1.7.0): a page opened with ?install=1 shows the install message straight away (not after a dismissal, no iPhone delay).
  // The parameter is read once and removed from the address. Set installParam to '' to turn this off.
  var forced = false;
  try {
    if (cfg.installParam) {
      var up = new URLSearchParams(location.search), uv = up.get(cfg.installParam);
      if (uv !== null) {
        forced = uv !== '0' && uv !== 'false';
        up.delete(cfg.installParam);
        var q = up.toString();
        history.replaceState(history.state, '', location.pathname + (q ? '?' + q : '') + location.hash);
      }
    }
  } catch (e) { /* no address access: behave as without the link */ }
  if (forced && standalone()) forced = false;

  var bar = null;
  function ensureBar() {
    if (bar && bar.isConnected) return bar;
    bar = document.createElement('div');
    bar.id = 'pwa-bar';
    var s = bar.style;
    floatBar(bar);
    s.display = 'flex'; s.flexDirection = 'column'; s.alignItems = 'center'; s.gap = '8px'; s.zIndex = '2147483000'; s.pointerEvents = 'none';
    (document.body || document.documentElement).appendChild(bar);
    // The reserved space follows the bar when it grows or shrinks (a message wraps on a narrow phone, a font loads, a message is dismissed).
    if (typeof ResizeObserver === 'function') new ResizeObserver(function () { reserve(); }).observe(bar);
    var again = null;
    window.addEventListener('resize', function () { clearTimeout(again); again = setTimeout(place, 150); });
    // 1.10.1: an app draws its tab bar or main button after this script runs (React, sign-in, a new screen), so the bar is
    // placed again when the page changes. Changes inside the bar, or the bar itself moving, do not count.
    if (typeof MutationObserver === 'function' && document.body) {
      new MutationObserver(function (list) {
        var outside = list.some(function (m) {
          if (inBar(m.target) || m.target === bar) return false;
          var nodes = Array.prototype.slice.call(m.addedNodes || []).concat(Array.prototype.slice.call(m.removedNodes || []));
          return !nodes.length || nodes.some(function (n) { return n !== bar && !inBar(n); });
        });
        if (outside) { clearTimeout(again); again = setTimeout(place, 100); }
      }).observe(document.body, { childList: true, subtree: true });
    }
    return bar;
  }
  // Floating at the bottom of the screen, above anything fixed there (--pwa-dock is measured by place()).
  function floatBar(b) {
    var s = b.style;
    s.position = 'fixed'; s.left = '12px'; s.right = '12px'; s.top = ''; s.margin = '';
    s.bottom = 'calc(var(--pwa-bottom, 12px) + var(--pwa-dock, 0px) + env(safe-area-inset-bottom, 0px))';
    if (b.setAttribute) b.setAttribute('data-pwa-mode', 'float');
  }
  // In the page at the top, taking its own space, so it covers nothing (used when floating would cover the main action).
  function inlineBar(b) {
    var s = b.style;
    s.position = 'relative'; s.left = ''; s.right = ''; s.bottom = ''; s.top = ''; s.margin = '12px auto'; s.maxWidth = '440px';
    var body = document.body;
    if (body && body.insertBefore && body.firstChild !== b) body.insertBefore(b, body.firstChild);
    if (b.setAttribute) b.setAttribute('data-pwa-mode', 'inline');
  }
  function rectOf(el) { try { return el.getBoundingClientRect ? el.getBoundingClientRect() : null; } catch (e) { return null; } }
  function styleOf(el) { try { return window.getComputedStyle ? getComputedStyle(el) : null; } catch (e) { return null; } }
  function inBar(el) { return !!(bar && bar.contains && bar.contains(el)); }
  function list(sel) { try { return sel && document.querySelectorAll ? Array.prototype.slice.call(document.querySelectorAll(sel)) : []; } catch (e) { return []; } }
  // How far up the bar must sit to clear bars fixed (or stuck) to the bottom of the screen: tab bars, feedback buttons, cookie bars.
  function dockHeight() {
    var vh = window.innerHeight || 0; if (!vh) return 0;
    var found = list('[data-pwa-dock]' + (cfg.dockAbove ? ',' + cfg.dockAbove : ''));
    if (cfg.autoDock && document.body && document.body.getElementsByTagName) {
      var all = document.body.getElementsByTagName('*');
      for (var i = 0; i < all.length && i < 4000; i++) {
        var cs = styleOf(all[i]);
        if (cs && (cs.position === 'fixed' || cs.position === 'sticky')) found.push(all[i]);
      }
    }
    var h = 0;
    found.forEach(function (el) {
      if (el === bar || inBar(el)) return;
      var cs = styleOf(el); if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return;
      var r = rectOf(el); if (!r || !r.width || !r.height) return;
      if (r.bottom >= vh - 40 && r.top > vh / 2) h = Math.max(h, Math.ceil(vh - r.top)); // at (or within 40 px of) the bottom
    });
    return h;
  }
  // The page's main action: [data-pwa-main-action], the avoid setting, submit buttons, and any large button or link on the first
  // screen (at least 120 x 36 px, the size of a call to action). Small links in a long list do not count: they scroll out from under.
  function mainActions() {
    var vh = window.innerHeight || 0;
    var named = list('[data-pwa-main-action]' + (cfg.avoid ? ',' + cfg.avoid : ''));
    var auto = list('button, a[href], input[type=submit], input[type=button], [role=button]').filter(function (el) {
      var r = rectOf(el); if (!r) return false;
      var big = r.width >= 120 && r.height >= 36;
      var submit = (el.type === 'submit' && el.tagName !== 'A');
      return (big || submit) && r.top < vh;
    });
    return named.concat(auto).filter(function (el) { return !inBar(el); });
  }
  function overlaps(a, b) { return a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }
  // Where the bar goes: docked above fixed bottom bars, and into the page at the top if it would still cover the main action.
  function place() {
    if (!bar || !bar.isConnected) return;
    if (!bar.children.length) { floatBar(bar); reserve(); return; }
    if (bar.getAttribute && bar.getAttribute('data-pwa-mode') === 'inline') { reserve(); return; } // stays put until emptied
    if (bar.style.setProperty) bar.style.setProperty('--pwa-dock', dockHeight() + 'px');
    reserve();
    var br = rectOf(bar);
    if (br && br.height && mainActions().some(function (el) {
      var r = rectOf(el), cs = styleOf(el);
      return r && r.width && r.height && !(cs && (cs.visibility === 'hidden' || cs.display === 'none')) && overlaps(br, r);
    })) { inlineBar(bar); reserve(); }
  }
  function button(label, onClick, primary) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    var s = b.style;
    s.font = 'inherit'; s.fontSize = '14px'; s.fontWeight = '600'; s.cursor = 'pointer'; s.padding = '8px 14px'; s.minHeight = '40px'; s.borderRadius = '8px';
    s.border = '1px solid ' + cfg.colors.line; s.background = primary ? cfg.colors.accent : 'transparent'; s.color = primary ? cfg.colors.bg : cfg.colors.ink;
    b.addEventListener('click', onClick);
    return b;
  }
  // Keep the page from hiding behind the bar: reserve the bar's height at the bottom of the page while it has messages.
  function reserve() {
    if (!document.body) return;
    var floating = !(bar && bar.getAttribute && bar.getAttribute('data-pwa-mode') === 'inline');
    var h = floating && bar && bar.isConnected && bar.children.length ? bar.offsetHeight : 0;
    document.body.style.paddingBottom = h ? 'calc(' + (h + 12) + 'px + var(--pwa-bottom, 0px) + var(--pwa-dock, 0px))' : '';
    if (h && document.body.style.setProperty && bar.style.getPropertyValue) document.body.style.setProperty('--pwa-dock', bar.style.getPropertyValue('--pwa-dock') || '0px');
  }
  function remove(id) { var el = document.getElementById('pwa-' + id); if (el) el.remove(); if (bar && !bar.children.length) floatBar(bar); reserve(); }
  function card(id, text, buttons, tone) {
    remove(id);
    var el = document.createElement('div');
    el.id = 'pwa-' + id;
    el.setAttribute('role', id === 'install' || id === 'ios' ? 'group' : 'status');
    el.setAttribute('aria-label', text);
    var s = el.style;
    s.pointerEvents = 'auto'; s.boxSizing = 'border-box'; s.maxWidth = '420px'; s.width = '100%'; s.padding = '10px 12px'; s.borderRadius = '12px';
    s.background = cfg.colors.bg; s.color = cfg.colors.ink; s.border = '1px solid ' + (tone === 'warn' ? cfg.colors.warn : cfg.colors.line);
    s.boxShadow = '0 6px 24px rgba(0,0,0,.45)'; s.fontSize = '14px'; s.lineHeight = '1.35'; s.display = 'flex'; s.flexWrap = 'wrap'; s.alignItems = 'center'; s.gap = '8px 12px';
    var p = document.createElement('span'); p.textContent = text; p.style.flex = '1 1 180px'; el.appendChild(p);
    (buttons || []).forEach(function (b) { el.appendChild(button(b[0], b[1], b[2])); });
    ensureBar().appendChild(el);
    place();
    return el;
  }

  // offline
  function syncOnline() { if (navigator.onLine === false) card('offline', t('offline'), [], 'warn'); else remove('offline'); }
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  function start() { syncOnline(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  // install (Android and desktop Chrome)
  var deferred = null;
  // 1.11.0: tell the page that the install state may have changed (only when the page asked for the API).
  function changed() { if (!cfg.exposeApi) return; try { window.dispatchEvent(new Event('pwa:change')); } catch (e) { /* very old browser */ } }
  // The one install routine: the message's Install button and window.PWA.install() both use it. Resolves 'accepted',
  // 'dismissed' (the prompt was refused or failed: the manual steps show) or 'manual' (no prompt is waiting).
  function runInstall() {
    var d = deferred;
    if (!d) return Promise.resolve('manual');
    deferred = null; remove('install'); changed();
    return new Promise(function (resolve) {
      function hint() { card('install-hint', t('installHint'), [[t('gotIt'), function () { remove('install-hint'); }, true]]); resolve('dismissed'); }
      try { d.prompt(); } catch (e) { hint(); return; }
      if (!d.userChoice) { resolve('dismissed'); return; }
      d.userChoice.then(function (c) {
        if (c && c.outcome === 'accepted') { card('install-done', t('installing'), []); setTimeout(function () { remove('install-done'); }, 8000); resolve('accepted'); } else hint();
      }, hint);
    });
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e; changed();
    if (standalone() || (!forced && (dismissed('install') || !phoneLike()))) return; // desktop: no install bar (1.10.0)
    card('install', t('install'), [
      [t('installBtn'), function () { runInstall(); }, true],
      [t('notNow'), function () { dismiss('install'); remove('install'); }]
    ]);
  });
  window.addEventListener('appinstalled', function () { deferred = null; remove('install'); remove('ios'); changed(); });

  // 1.11.0: the page's own Install control (from The Gradual Path's Settings). Off unless PWA_CONFIG.exposeApi is true.
  function platform() {
    var u = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && (navigator.maxTouchPoints || 0) > 1)) return 'ios';
    if (/Android/.test(u)) return 'android';
    if (/Macintosh/.test(u) && /Safari/.test(u) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(u)) return 'mac-safari';
    if (/Chrome|Chromium|Edg|OPR/.test(u) && !/Mobile/.test(u)) return 'desktop-chromium';
    return 'desktop-other';
  }
  function framedPage() { try { return window.self !== window.top; } catch (e) { return true; } }
  // 'installed' (own window), 'unavailable' (framed, not secure, or no service worker), 'ready' (a prompt is waiting) or 'manual'.
  function apiState() {
    if (standalone()) return 'installed';
    var hasSw = false; try { hasSw = !!navigator.serviceWorker; } catch (e) { hasSw = false; }
    if (framedPage() || window.isSecureContext === false || !hasSw) return 'unavailable';
    return deferred ? 'ready' : 'manual';
  }
  // Where the page runs, because some places lose what the page saved when they close: 'installed', 'framed' (inside another
  // page), 'in-app' (a browser built into another app, such as a link opened from a chat or social app) or 'browser'.
  function where() {
    if (standalone()) return 'installed';
    if (framedPage()) return 'framed';
    var u = navigator.userAgent || '';
    if (/; wv\)|FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|\bLine\/|Telegram|GSA\/|Snapchat|MicroMessenger|Twitter|Pinterest|TikTok|musical_ly/.test(u)) return 'in-app';
    if (/iPhone|iPad|iPod/.test(u) && !/Safari\//.test(u)) return 'in-app';
    return 'browser';
  }
  if (cfg.exposeApi) {
    window.PWA = { state: apiState, install: runInstall, platform: platform, place: where };
    try {
      var mq = window.matchMedia && matchMedia('(display-mode: standalone)');
      if (mq) { if (mq.addEventListener) mq.addEventListener('change', changed); else if (mq.addListener) mq.addListener(changed); }
    } catch (e) { /* no media query support */ }
  }

  // install (iPhone and iPad Safari have no install prompt)
  var ua = navigator.userAgent || '';
  var iosSafari = /iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  if (iosSafari && !standalone() && (forced || (!dismissed('ios') && cfg.iosDelayMs >= 0 && phoneLike()))) {
    setTimeout(function () {
      if (standalone()) return;
      card('ios', t('ios'), [[t('gotIt'), function () { dismiss('ios'); remove('ios'); }, true]]);
    }, forced ? 0 : cfg.iosDelayMs);
  }

  // service worker and updates
  var sw = null;
  try { sw = navigator.serviceWorker; } catch (e) { sw = null; } // reading it throws in a sandboxed iframe (email preview)
  var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (sw && secure) {
    var hadController = !!sw.controller;
    var reloading = false;
    sw.addEventListener('controllerchange', function () { if (!hadController || reloading) return; reloading = true; location.reload(); });
    var offer = function (worker) {
      card('update', t('update'), [
        [t('reload'), function () { remove('update'); worker.postMessage('skipWaiting'); }, true],
        [t('later'), function () { remove('update'); }]
      ]);
    };
    var watch = function (reg) {
      if (reg.waiting && sw.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing; if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && sw.controller) offer(w); });
      });
    };
    var register = function () {
      sw.register(cfg.sw, { scope: cfg.scope }).then(function (reg) {
        watch(reg);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(noop); });
        setInterval(function () { reg.update().catch(noop); }, cfg.updateEveryMs);
      }).catch(noop);
    };
    if (document.readyState === 'complete') register(); else window.addEventListener('load', register);
  }
})();
