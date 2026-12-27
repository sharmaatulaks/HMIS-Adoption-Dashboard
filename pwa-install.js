(function () {
  const APP_NAME  = "ABDM HMIS Onboarding Dashboard";
  const APP_SHORT = "ABDM HMIS";
  const APP_SUB   = "Ayushman Bharat Digital Mission • DNH & DD";
  const THEME     = "#0f3c6e";
  const FALLBACK_URL = "https://sharmaatulaks.github.io/HMIS-Adoption-Dashboard/";
  const IS_STANDALONE = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  const IS_IOS    = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const IS_MOBILE = IS_IOS || /Android|Mobile/i.test(navigator.userAgent || '');
  const DISMISS_KEY = 'pwa_pill_dismissed_' + APP_SHORT;
  let deferredPrompt = null;

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
  }

  function getShareUrl() {
    if (location.protocol === 'https:' || location.protocol === 'http:') {
      return location.origin + location.pathname;
    }
    return FALLBACK_URL || location.href;
  }

  function ensureQrLib(cb) {
    if (typeof window.qrcode === 'function') { cb(); return; }
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
    s.onload = cb;
    s.onerror = cb;
    document.head.appendChild(s);
  }

  function ensureStyles() {
    if (document.getElementById('pwaSharedStyles')) return;
    var style = document.createElement('style');
    style.id = 'pwaSharedStyles';
    style.textContent =
      '#pwaInstallPill{position:fixed;right:14px;bottom:14px;z-index:9998;display:inline-flex;align-items:center;gap:4px;background:' + THEME + ';color:#fff;border:0;border-radius:999px;padding:6px 7px 6px 8px;font:700 12.5px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 8px 22px rgba(15,23,42,.28)}' +
      '#pwaInstallPill .pwa-act{background:none;border:0;color:#fff;font:inherit;display:inline-flex;align-items:center;gap:5px;cursor:pointer;padding:4px 8px;border-radius:999px;transition:background .15s}' +
      '#pwaInstallPill .pwa-act:hover{background:rgba(255,255,255,.16)}' +
      '#pwaInstallPill .pwa-sep{width:1px;height:16px;background:rgba(255,255,255,.28)}' +
      '#pwaInstallPill .pwa-x{background:rgba(255,255,255,.2);border:0;color:#fff;width:22px;height:22px;border-radius:50%;font-size:14px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;margin-left:2px}' +
      '#pwaQrPrintOnly{display:none}' +
      '@media print{body.pwa-printing-qr > *:not(#pwaQrPrintOnly){display:none!important}body.pwa-printing-qr #pwaQrPrintOnly{display:block!important;padding:28px;text-align:center}#pwaInstallPill,#pwaTipBg,#pwaQrBg{display:none!important}}';
    document.head.appendChild(style);
  }

  function showPill() {
    if (sessionStorage.getItem(DISMISS_KEY) === '1' || document.getElementById('pwaInstallPill')) return;
    ensureStyles();
    var showInstall = !IS_STANDALONE && (IS_MOBILE || Boolean(deferredPrompt));
    var pill = document.createElement('div');
    pill.id = 'pwaInstallPill';
    pill.innerHTML =
      (showInstall
        ? '<button type="button" class="pwa-act" id="pwaGoBtn" title="Save ' + APP_SHORT + ' to Home Screen">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M12 18h.01"/></svg>' +
            '<span>Install App</span>' +
          '</button><span class="pwa-sep"></span>'
        : '') +
      '<button type="button" class="pwa-act" id="pwaQrBtn" title="Share / Print QR Code for ' + APP_SHORT + '">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM17 17h4v4h-4zM14 20h1M20 14h1"/></svg>' +
        '<span>QR</span>' +
      '</button>' +
      '<button type="button" class="pwa-x" id="pwaDismissBtn" aria-label="Hide">&times;</button>';
    document.body.appendChild(pill);

    document.getElementById('pwaDismissBtn').onclick = function () {
      sessionStorage.setItem(DISMISS_KEY, '1');
      pill.remove();
    };
    var go = document.getElementById('pwaGoBtn');
    if (go) go.onclick = openInstall;
    document.getElementById('pwaQrBtn').onclick = openQrModal;
  }

  function refreshPill() {
    var old = document.getElementById('pwaInstallPill');
    if (old) old.remove();
    showPill();
  }

  function openInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (c) {
        if (c && c.outcome === 'accepted') {
          var p = document.getElementById('pwaInstallPill');
          if (p) p.remove();
        }
        deferredPrompt = null;
      }).catch(function () {});
      return;
    }
    var old = document.getElementById('pwaTipBg');
    if (old) old.remove();
    var bg = document.createElement('div');
    bg.id = 'pwaTipBg';
    bg.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    var steps = IS_IOS
      ? '<ol style="margin:0 0 0 18px;padding:0;line-height:1.6;"><li>Tap <strong>Share</strong> (square with ↑ arrow) in Safari.</li><li>Tap <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong> — <strong>' + APP_SHORT + '</strong> appears on your home screen!</li></ol>'
      : '<ol style="margin:0 0 0 18px;padding:0;line-height:1.6;"><li>Tap Chrome menu (<strong>⋮</strong>) at the top-right.</li><li>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li><li>Tap <strong>Install / Add</strong> — <strong>' + APP_SHORT + '</strong> opens full-screen like an app!</li></ol>';
    bg.innerHTML =
      '<div style="background:#fff;border-radius:16px;max-width:360px;width:100%;padding:20px;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1e293b;box-shadow:0 20px 44px rgba(0,0,0,.28);">' +
        '<div style="text-align:center;margin-bottom:12px;"><img src="./icons/icon-192.png" alt="' + APP_SHORT + '" style="width:62px;height:62px;border-radius:14px;border:1px solid #cbd5e1;"><div style="font-weight:800;font-size:16px;color:' + THEME + ';margin-top:6px;">Install ' + APP_SHORT + '</div></div>' +
        '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:13px;">' + steps + '</div>' +
        '<div style="text-align:right;margin-top:12px;"><button type="button" id="pwaCloseTip" style="background:' + THEME + ';color:#fff;border:0;border-radius:9px;padding:8px 16px;font-weight:700;cursor:pointer;">Got It</button></div>' +
      '</div>';
    document.body.appendChild(bg);
    bg.onclick = function (e) { if (e.target === bg) bg.remove(); };
    document.getElementById('pwaCloseTip').onclick = function () { bg.remove(); };
  }

  function openQrModal() {
    ensureStyles();
    var shareUrl = getShareUrl();
    var old = document.getElementById('pwaQrBg');
    if (old) old.remove();
    var bg = document.createElement('div');
    bg.id = 'pwaQrBg';
    bg.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px;';
    bg.innerHTML =
      '<div style="background:#fff;border-radius:18px;max-width:390px;width:100%;padding:22px;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1e293b;box-shadow:0 22px 48px rgba(0,0,0,.3);text-align:center;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">' +
          '<span style="font-weight:800;font-size:15px;color:' + THEME + ';">Share App QR Code</span>' +
          '<button type="button" id="pwaQrClose" style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;width:28px;height:28px;cursor:pointer;font-weight:700;color:#334155;">&times;</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin:8px 0 4px;">' +
          '<img src="./icons/icon-192.png" alt="' + APP_SHORT + '" style="width:40px;height:40px;border-radius:10px;border:1px solid #cbd5e1;">' +
          '<div style="text-align:left;"><div style="font-weight:800;font-size:15px;color:#0f172a;">' + APP_NAME + '</div><div style="font-size:11.5px;color:#64748b;">' + APP_SUB + '</div></div>' +
        '</div>' +
        '<div id="pwaQrBox" style="width:220px;height:220px;margin:14px auto;padding:10px;border:2px solid #cbd5e1;border-radius:14px;background:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;color:#64748b;">Generating QR...</div>' +
        '<div style="font-size:11.5px;color:#475569;word-break:break-all;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:6px 8px;">' + shareUrl + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px;">' +
          '<button type="button" id="pwaQrCopy" style="background:#eff6ff;color:' + THEME + ';border:1px solid #bfdbfe;border-radius:9px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">Copy Link</button>' +
          '<button type="button" id="pwaQrPrint" style="background:' + THEME + ';color:#fff;border:0;border-radius:9px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">Print Poster</button>' +
          '<button type="button" id="pwaQrDl" style="background:#059669;color:#fff;border:0;border-radius:9px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">Download PNG</button>' +
        '</div>' +
        '<div id="pwaQrMsg" style="font-size:12px;font-weight:700;color:#059669;min-height:18px;margin-top:6px;"></div>' +
      '</div>';
    document.body.appendChild(bg);
    bg.onclick = function (e) { if (e.target === bg) bg.remove(); };
    document.getElementById('pwaQrClose').onclick = function () { bg.remove(); };

    var qrObj = null;
    var qrSvgStr = '';
    var logoImg = new Image();
    var logoReady = false;
    logoImg.onload = function () { logoReady = true; };
    logoImg.onerror = function () { logoReady = true; };
    logoImg.src = './icons/icon-192.png';

    ensureQrLib(function () {
      var box = document.getElementById('pwaQrBox');
      if (!box) return;
      if (typeof window.qrcode === 'function') {
        qrObj = window.qrcode(0, 'M');
        qrObj.addData(shareUrl);
        qrObj.make();
        qrSvgStr = qrObj.createSvgTag({ scalable: true, margin: 2 });
        box.innerHTML = qrSvgStr;
        var sv = box.querySelector('svg');
        if (sv) { sv.style.width = '100%'; sv.style.height = '100%'; }
      } else {
        box.textContent = 'Connect to internet to render QR code.';
      }
    });

    document.getElementById('pwaQrCopy').onclick = function () {
      var msg = document.getElementById('pwaQrMsg');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl).then(function () { if (msg) msg.textContent = 'Link copied!'; }).catch(function () {});
      } else {
        var t = document.createElement('textarea'); t.value = shareUrl; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
        if (msg) msg.textContent = 'Link copied!';
      }
    };

    document.getElementById('pwaQrPrint').onclick = function () {
      if (!qrSvgStr) return;
      var holder = document.getElementById('pwaQrPrintOnly');
      if (!holder) {
        holder = document.createElement('div');
        holder.id = 'pwaQrPrintOnly';
        document.body.appendChild(holder);
      }
      holder.innerHTML =
        '<div style="max-width:480px;margin:30px auto;border:4px solid ' + THEME + ';border-radius:22px;padding:34px 28px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">' +
          '<img src="./icons/icon-192.png" alt="' + APP_SHORT + '" style="width:74px;height:74px;border-radius:16px;border:1px solid #cbd5e1;margin-bottom:10px;">' +
          '<h1 style="margin:0;font-size:24px;color:' + THEME + ';">' + APP_NAME + '</h1>' +
          '<div style="font-size:13.5px;font-weight:700;color:#475569;margin-top:4px;">' + APP_SUB + '</div>' +
          '<div style="width:270px;height:270px;margin:22px auto;padding:12px;border:2px solid #cbd5e1;border-radius:16px;background:#fff;">' + qrSvgStr + '</div>' +
          '<div style="font-size:18px;font-weight:800;color:' + THEME + ';">Scan to Open &amp; Save to Phone</div>' +
          '<div style="font-size:11.5px;color:#64748b;margin-top:8px;word-break:break-all;">' + shareUrl + '</div>' +
        '</div>';
      var prSvg = holder.querySelector('svg');
      if (prSvg) { prSvg.style.width = '100%'; prSvg.style.height = '100%'; }
      document.body.classList.add('pwa-printing-qr');
      window.print();
      setTimeout(function () { document.body.classList.remove('pwa-printing-qr'); }, 500);
    };

    function drawRoundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    function renderAndDownloadQrPng() {
      var msg = document.getElementById('pwaQrMsg');
      try {
        var W = 720, H = 940;
        var c = document.createElement('canvas');
        c.width = W; c.height = H;
        var ctx = c.getContext('2d');
        var fontStack = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

        // White background + rounded outer border (matching Print Poster / PDF)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);
        drawRoundRect(ctx, 20, 20, W - 40, H - 40, 32);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = THEME;
        ctx.lineWidth = 6;
        ctx.stroke();

        // Top app logo (rounded square with subtle border, matching PDF)
        var logoSize = 110;
        var logoX = (W - logoSize) / 2;
        var logoY = 66;
        if (logoImg.complete && logoImg.naturalWidth > 0) {
          ctx.save();
          drawRoundRect(ctx, logoX, logoY, logoSize, logoSize, 24);
          ctx.clip();
          ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
          ctx.restore();
          drawRoundRect(ctx, logoX, logoY, logoSize, logoSize, 24);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Title & subtitle
        ctx.textAlign = 'center';
        ctx.fillStyle = THEME;
        ctx.font = '800 34px ' + fontStack;
        ctx.fillText(APP_NAME, W / 2, 224, 620);

        ctx.fillStyle = '#475569';
        ctx.font = '700 20px ' + fontStack;
        ctx.fillText(APP_SUB, W / 2, 260, 620);

        // Rounded QR container box
        var boxSize = 404;
        var boxX = (W - boxSize) / 2;
        var boxY = 296;
        drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 24);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Draw QR modules directly on canvas (crisp integer cells, no SVG XML bug)
        var count = qrObj.getModuleCount();
        var margin = 2;
        var total = count + margin * 2;
        var qrArea = 368;
        var cell = Math.floor(qrArea / total);
        var drawSize = cell * total;
        var offsetX = boxX + Math.floor((boxSize - drawSize) / 2);
        var offsetY = boxY + Math.floor((boxSize - drawSize) / 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(offsetX, offsetY, drawSize, drawSize);
        ctx.fillStyle = '#000000';
        for (var r = 0; r < count; r++) {
          for (var col = 0; col < count; col++) {
            if (qrObj.isDark(r, col)) {
              ctx.fillRect(offsetX + (col + margin) * cell, offsetY + (r + margin) * cell, cell, cell);
            }
          }
        }

        // Bottom CTA (matches PDF poster wording)
        ctx.fillStyle = THEME;
        ctx.font = '800 27px ' + fontStack;
        ctx.fillText('Scan to Open & Save to Phone', W / 2, 764, 620);

        // Full URL (wrap cleanly onto 2 lines if needed)
        ctx.fillStyle = '#64748b';
        ctx.font = '17px ' + fontStack;
        if (ctx.measureText(shareUrl).width <= 600) {
          ctx.fillText(shareUrl, W / 2, 810, 600);
        } else {
          var splitAt = shareUrl.lastIndexOf('/', Math.ceil(shareUrl.length / 2));
          if (splitAt < 10) splitAt = Math.ceil(shareUrl.length / 2);
          var line1 = shareUrl.slice(0, splitAt + 1);
          var line2 = shareUrl.slice(splitAt + 1);
          ctx.fillText(line1, W / 2, 804, 600);
          ctx.fillText(line2, W / 2, 830, 600);
        }

        var fileName = APP_SHORT.replace(/[^a-zA-Z0-9]+/g, '_') + '_QR.png';
        var a = document.createElement('a');
        a.download = fileName;
        a.href = c.toDataURL('image/png');
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (msg) { msg.style.color = '#059669'; msg.textContent = 'QR PNG downloaded!'; }
      } catch (err) {
        if (msg) { msg.style.color = '#dc2626'; msg.textContent = 'Could not generate PNG: ' + (err && err.message ? err.message : 'unknown error'); }
      }
    }

    document.getElementById('pwaQrDl').onclick = function () {
      var msg = document.getElementById('pwaQrMsg');
      if (!qrObj) {
        if (msg) { msg.style.color = '#dc2626'; msg.textContent = 'QR code is not ready yet. Please wait a moment.'; }
        return;
      }
      if (logoReady || logoImg.complete) {
        renderAndDownloadQrPng();
      } else {
        var done = false;
        var finish = function () {
          if (done) return;
          done = true;
          renderAndDownloadQrPng();
        };
        logoImg.addEventListener('load', finish, { once: true });
        logoImg.addEventListener('error', finish, { once: true });
        setTimeout(finish, 1000);
      }
    };
  }

  window.openAppQrModal = openQrModal;

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    refreshPill();
  });
  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    refreshPill();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showPill);
  else showPill();
})();
