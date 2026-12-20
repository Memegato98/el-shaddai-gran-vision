#include "el-shaddai-lan-server.hpp"
#include "el-shaddai-qr.hpp"

#include <obs-module.h>
#include <QBuffer>
#include <QCryptographicHash>
#include <QDir>
#include <QFile>
#include <QHostAddress>
#include <QJsonDocument>
#include <QNetworkInterface>
#include <QProcess>
#include <QSslCertificate>
#include <QSslKey>
#include <QSslSocket>
#include <QStandardPaths>
#include <QUrl>
#include <QUrlQuery>

namespace {

QByteArray buildOverlayHtml() {
  return R"HTML(<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>El Shaddai Overlay</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100vw; height: 100vh; overflow: hidden;
    background: transparent;
    font-family: 'Segoe UI', system-ui, sans-serif;
    color: #FFFFFF;
  }
  #lyric-box {
    position: absolute;
    left: 4vw; right: 4vw; bottom: 4vh;
    display: flex; flex-direction: column;
    align-items: center; justify-content: flex-end;
    text-align: center;
    padding: 2vh 3vw;
    border-radius: 14px;
    border: 1px solid rgba(212,175,55,0.48);
    border-bottom: 4px solid #00E5FF;
    box-shadow: 0 12px 36px rgba(0,0,0,0.75);
    transform: translateY(24px);
    opacity: 0;
    transition: opacity 0.25s ease, transform 0.25s ease;
  }
  #lyric-box.pos-bottom { left: 4vw; right: 4vw; bottom: 4vh; top: auto; justify-content: flex-end; }
  #lyric-box.pos-center { left: 6vw; right: 6vw; top: 50%; bottom: auto; transform: translateY(-50%); justify-content: center; }
  #lyric-box.pos-top { left: 4vw; right: 4vw; top: 4vh; bottom: auto; justify-content: flex-start; }
  #lyric-box.visible { opacity: 1; }
  #lyric-box.pos-bottom.visible, #lyric-box.pos-top.visible { transform: translateY(0); }
  #lyric-box.has-bg { background: linear-gradient(135deg, rgba(11,19,43,0.92), rgba(19,34,74,0.90)); }
  #timer-box {
    position: absolute; top: 3.5vh; right: 3.5vw;
    padding: 1.1vh 1.8vw; border-radius: 12px;
    background: rgba(11,19,43,0.90); border: 1px solid rgba(0,229,255,0.65);
    display: none; text-align: center; box-shadow: 0 8px 24px rgba(0,0,0,0.6);
  }
  #timer-box.tpos-top-left { top: 3.5vh; left: 3.5vw; right: auto; bottom: auto; transform: none; }
  #timer-box.tpos-top-center { top: 3.5vh; left: 50%; right: auto; bottom: auto; transform: translateX(-50%); }
  #timer-box.tpos-top-right { top: 3.5vh; right: 3.5vw; left: auto; bottom: auto; transform: none; }
  #timer-box.tpos-bottom-left { bottom: 4vh; left: 3.5vw; top: auto; right: auto; transform: none; }
  #timer-box.tpos-center { top: 50%; left: 50%; right: auto; bottom: auto; transform: translate(-50%, -50%); }
  #timer-box.tpos-bottom-right { bottom: 4vh; right: 3.5vw; top: auto; left: auto; transform: none; }
  #timer-box.visible { display: block; }
  #timer-box.ended { border-color: #EF4444; background: rgba(127,29,29,0.92); }
  #timer-lbl { font-size: clamp(12px, 1.1vw, 18px); color: #D4AF37; font-weight: 700; text-transform: uppercase; }
  #timer-val { font-size: clamp(24px, 3vw, 48px); color: #FFFFFF; font-weight: 800; font-variant-numeric: tabular-nums; }
  #ticker-bar {
    position: absolute; left: 0; right: 0; bottom: 0; height: 42px;
    background: linear-gradient(90deg, rgba(11,19,43,0.96), rgba(19,34,74,0.96));
    border-top: 2px solid #D4AF37;
    display: none; align-items: center; overflow: hidden; white-space: nowrap;
  }
  #ticker-bar.visible { display: flex; }
  #ticker-track {
    display: inline-block; padding-left: 100%; font-size: 20px; font-weight: 700; color: #FFFFFF;
    animation: ticker-scroll 22s linear infinite;
  }
  @keyframes ticker-scroll { 0% { transform: translateX(0); } 100% { transform: translateX(-100%); } }
  #pqr-box {
    position: absolute; top: 3.5vh; left: 3.5vw;
    display: none; flex-direction: column; align-items: center; gap: 6px;
    padding: 12px; border-radius: 14px;
    background: rgba(11,19,43,0.94); border: 2px solid #D4AF37;
    box-shadow: 0 12px 32px rgba(0,0,0,0.7);
  }
  #pqr-box.visible { display: flex; }
  #pqr-box img { width: 150px; height: 150px; border-radius: 8px; background: #fff; padding: 4px; }
  #pqr-box span { font-size: 12px; font-weight: 800; color: #00E5FF; letter-spacing: 0.05em; text-transform: uppercase; }
  #lyric-ref {
    display: inline-block; margin-bottom: 1vh;
    padding: 0.45vh 1.6vw; border-radius: 999px;
    background: rgba(212,175,55,0.18); border: 1px solid rgba(212,175,55,0.65);
    color: #D4AF37; font-weight: 700; font-size: clamp(14px, 1.45vw, 23px);
  }
  #lyric-text {
    font-weight: 700; line-height: 1.28;
    text-shadow: 0 3px 14px rgba(0,0,0,0.95);
    max-width: 86vw; white-space: pre-wrap;
  }
  #lt-box {
    position: absolute; left: 4vw; bottom: 5vh;
    background: linear-gradient(135deg, rgba(11,19,43,0.95), rgba(19,34,74,0.95));
    border-left: 6px solid #00E5FF;
    border-radius: 10px; padding: 1.6vh 2.2vw;
    box-shadow: 0 12px 32px rgba(0,0,0,0.6);
    opacity: 0;
    transition: all 0.32s cubic-bezier(0.22, 1, 0.36, 1);
  }
  #lt-box.lt-anim-slide-up { transform: translateY(32px); }
  #lt-box.lt-anim-slide-left { transform: translateX(-56px); }
  #lt-box.lt-anim-zoom { transform: scale(0.84); }
  #lt-box.lt-anim-fade { transform: none; }
  #lt-box.visible { transform: none; opacity: 1; }
  #lt-box.lt-cyan { border-left-color: #00E5FF; }
  #lt-box.lt-cyan #lt-sub { color: #00E5FF; }
  #lt-box.lt-gold { border-left-color: #D4AF37; background: linear-gradient(135deg, rgba(24,18,6,0.95), rgba(54,40,12,0.94)); }
  #lt-box.lt-gold #lt-sub { color: #D4AF37; }
  #lt-box.lt-red { border-left-color: #EF4444; background: linear-gradient(135deg, rgba(45,10,14,0.95), rgba(90,18,24,0.94)); }
  #lt-box.lt-red #lt-sub { color: #FCA5A5; }
  #lt-box.lt-emerald { border-left-color: #10B981; background: linear-gradient(135deg, rgba(6,34,26,0.95), rgba(14,68,52,0.94)); }
  #lt-box.lt-emerald #lt-sub { color: #6EE7B7; }
  #lt-box.lt-white { border-left-color: #FFFFFF; background: linear-gradient(135deg, rgba(20,24,33,0.95), rgba(38,44,58,0.94)); }
  #lt-box.lt-white #lt-sub { color: #E2E8F0; }
  #lt-title { font-size: clamp(20px, 2.2vw, 34px); font-weight: 800; color: #FFFFFF; }
  #lt-sub { font-size: clamp(14px, 1.4vw, 22px); font-weight: 600; color: #00E5FF; margin-top: 4px; }
</style>
</head>
<body>
  <div id="lyric-box" class="pos-bottom">
    <div id="lyric-ref"></div>
    <div id="lyric-text"></div>
  </div>
  <div id="timer-box">
    <div id="timer-lbl"></div>
    <div id="timer-val">00:00</div>
  </div>
  <div id="lt-box">
    <div id="lt-title"></div>
    <div id="lt-sub"></div>
  </div>
  <div id="ticker-bar"><div id="ticker-track"></div></div>
  <div id="pqr-box"><img id="pqr-img" alt="QR" /><span>Envía tu Petición</span></div>
<script>
  function renderState(s) {
    const lb = document.getElementById('lyric-box');
    const lref = document.getElementById('lyric-ref');
    const ltxt = document.getElementById('lyric-text');
    const st = s.style || {};
    const pos = st.position || 'bottom';
    const scale = Number(st.fontScale || 1.0);
    const op = Number(st.bgOpacity !== undefined ? st.bgOpacity : 0.92);
    const accent = st.accentColor || '#00E5FF';
    const lines = s.lines || [];
    if ((s.kind === 'verse' || s.kind === 'hymn') && lines.length > 0) {
      const joined = lines.join('\n');
      const len = joined.length;
      const basePx = len > 260 ? 22 : len > 140 ? 28 : 34;
      ltxt.style.fontSize = Math.round(basePx * scale) + 'px';
      ltxt.textContent = joined;
      lref.textContent = s.reference || s.title || '';
      lref.style.display = lref.textContent ? 'inline-block' : 'none';
      lb.style.background = `linear-gradient(135deg, rgba(11,19,43,${op}), rgba(19,34,74,${op}))`;
      lb.style.borderBottomColor = accent;
      lb.className = `pos-${pos} visible has-bg`;
    } else {
      lb.className = `pos-${pos}`;
    }
    const tbox = document.getElementById('timer-box');
    if (s.timer && s.timer.active && s.timer.showOnOverlay) {
      const tScale = Number(s.timer.scale || 1.0);
      const tlbl = document.getElementById('timer-lbl');
      const tval = document.getElementById('timer-val');
      tlbl.textContent = s.timer.ended ? 'TIEMPO AGOTADO' : (s.timer.label || 'Tiempo');
      tval.textContent = s.timer.formatted || '00:00';
      tlbl.style.fontSize = Math.round(15 * tScale) + 'px';
      tval.style.fontSize = Math.round(38 * tScale) + 'px';
      tbox.className = 'visible tpos-' + (s.timer.position || 'top-right') + (s.timer.ended ? ' ended' : '');
    } else {
      tbox.className = '';
    }
    const tk = document.getElementById('ticker-bar');
    const tkTrack = document.getElementById('ticker-track');
    if (s.ticker && s.ticker.active && s.ticker.text) {
      if (tkTrack.textContent !== s.ticker.text) tkTrack.textContent = s.ticker.text;
      tk.className = 'visible';
    } else {
      tk.className = '';
    }
    const pqr = document.getElementById('pqr-box');
    const pqrImg = document.getElementById('pqr-img');
    if (s.prayerQr && s.prayerQr.active && s.prayerQr.url) {
      const qrSrc = '/qr-peticiones.png?url=' + encodeURIComponent(s.prayerQr.url);
      if (pqrImg.getAttribute('data-u') !== qrSrc) {
        pqrImg.setAttribute('data-u', qrSrc);
        pqrImg.src = qrSrc;
      }
      pqr.className = 'visible';
    } else {
      pqr.className = '';
    }
    const lt = document.getElementById('lt-box');
    if (s.lowerThird && s.lowerThird.title) {
      document.getElementById('lt-title').textContent = s.lowerThird.title;
      document.getElementById('lt-sub').textContent = s.lowerThird.subtitle || '';
      const c = s.lowerThird.color || 'cyan';
      const a = s.lowerThird.animation || 'slide-up';
      lt.className = `lt-${c} lt-anim-${a} visible`;
    } else {
      const c = (s.lowerThird && s.lowerThird.color) || 'cyan';
      const a = (s.lowerThird && s.lowerThird.animation) || 'slide-up';
      lt.className = `lt-${c} lt-anim-${a}`;
    }
  }
  function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(proto + '//' + location.host);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'payload') renderState(msg.payload || {});
    };
    ws.onclose = () => setTimeout(connect, 1500);
  }
  connect();
</script>
</body>
</html>)HTML";
}

QByteArray buildProjectorHtml() {
  return R"HTML(<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>El Shaddai — Proyector en Red</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 100vw; height: 100vh; overflow: hidden;
    background: radial-gradient(circle at 50% 45%, #13224A, #0B132B 72%);
    font-family: 'Segoe UI', system-ui, sans-serif; color: #fff;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; padding: 6vh 7vw;
  }
  #ref {
    display: inline-block; margin-bottom: 2.5vh; padding: 8px 24px;
    border-radius: 999px; border: 1px solid rgba(212,175,55,0.6);
    background: rgba(212,175,55,0.14); color: #D4AF37; font-weight: 700;
    font-size: clamp(18px, 2.2vw, 34px);
  }
  #txt { font-weight: 700; line-height: 1.32; max-width: 88vw; white-space: pre-wrap; }
  #sub { margin-top: 1.5vh; color: #00E5FF; font-size: clamp(16px, 2vw, 28px); }
</style>
</head>
<body>
  <div id="ref">EL SHADDAI GRAN VISIÓN</div>
  <div id="txt" style="font-size: clamp(32px, 4vw, 60px);">Bienvenidos a la Casa del Señor</div>
  <div id="sub"></div>
  <div id="ptimer" style="position:fixed;top:24px;right:32px;padding:10px 20px;border-radius:12px;background:rgba(11,19,43,0.88);border:1px solid #00E5FF;display:none;font-weight:800;font-size:clamp(22px,2.8vw,44px);font-variant-numeric:tabular-nums;"></div>
  <div id="pticker" style="position:fixed;left:0;right:0;bottom:0;height:44px;background:rgba(11,19,43,0.95);border-top:2px solid #D4AF37;display:none;align-items:center;overflow:hidden;white-space:nowrap;"><div id="pticker-txt" style="display:inline-block;padding-left:100%;font-size:22px;font-weight:700;animation:ptk 22s linear infinite;"></div></div>
  <div id="ppqr" style="position:fixed;top:24px;left:28px;display:none;flex-direction:column;align-items:center;gap:6px;padding:12px;border-radius:14px;background:rgba(11,19,43,0.94);border:2px solid #D4AF37;"><img id="ppqr-img" style="width:165px;height:165px;border-radius:8px;background:#fff;padding:4px;" /><span style="font-size:13px;font-weight:800;color:#00E5FF;">ENVÍA TU PETICIÓN</span></div>
  <style>@keyframes ptk{0%{transform:translateX(0)}100%{transform:translateX(-100%)}}</style>
<script>
  function renderState(s) {
    const ref = document.getElementById('ref');
    const txt = document.getElementById('txt');
    const sub = document.getElementById('sub');
    const bgMap = {
      midnight: 'radial-gradient(circle at 50% 45%, #13224A, #0B132B 72%)',
      gold: 'radial-gradient(circle at 50% 45%, #3B2F13, #0F0B04 75%)',
      black: '#000000',
      royal: 'linear-gradient(135deg, #091540, #1B3B82)'
    };
    document.body.style.background = bgMap[s.projectorBg || 'midnight'] || bgMap.midnight;
    const pt = document.getElementById('ptimer');
    if (s.timer && s.timer.active) {
      const tScale = Number(s.timer.scale || 1.0);
      pt.style.display = 'block';
      pt.style.fontSize = Math.round(36 * tScale) + 'px';
      pt.style.borderColor = s.timer.ended ? '#EF4444' : '#00E5FF';
      pt.textContent = (s.timer.ended ? 'TIEMPO: ' : (s.timer.label ? s.timer.label + ': ' : '')) + (s.timer.formatted || '00:00');
    } else {
      pt.style.display = 'none';
    }
    const ptk = document.getElementById('pticker');
    const ptkTxt = document.getElementById('pticker-txt');
    if (s.ticker && s.ticker.active && s.ticker.text) {
      if (ptkTxt.textContent !== s.ticker.text) ptkTxt.textContent = s.ticker.text;
      ptk.style.display = 'flex';
    } else {
      ptk.style.display = 'none';
    }
    const ppqr = document.getElementById('ppqr');
    const ppqrImg = document.getElementById('ppqr-img');
    if (s.prayerQr && s.prayerQr.active && s.prayerQr.url) {
      const qrSrc = '/qr-peticiones.png?url=' + encodeURIComponent(s.prayerQr.url);
      if (ppqrImg.getAttribute('data-u') !== qrSrc) {
        ppqrImg.setAttribute('data-u', qrSrc);
        ppqrImg.src = qrSrc;
      }
      ppqr.style.display = 'flex';
    } else {
      ppqr.style.display = 'none';
    }
    const lines = s.lines || [];
    if ((s.kind === 'verse' || s.kind === 'hymn') && lines.length > 0) {
      const joined = lines.join('\n');
      const len = joined.length;
      txt.style.fontSize = len > 260 ? 'clamp(22px, 2.6vw, 40px)' : len > 140 ? 'clamp(28px, 3.3vw, 52px)' : 'clamp(34px, 4.2vw, 66px)';
      ref.textContent = s.reference || s.title || 'El Shaddai';
      txt.textContent = joined;
      sub.textContent = '';
    } else if (s.kind === 'blank') {
      ref.textContent = '';
      txt.textContent = '';
      sub.textContent = '';
    } else {
      ref.textContent = 'EL SHADDAI GRAN VISIÓN';
      txt.style.fontSize = 'clamp(32px, 4vw, 60px)';
      txt.textContent = s.title || 'Bienvenidos a la Casa del Señor';
      sub.textContent = s.subtitle || '';
    }
  }
  function connect() {
    const ws = new WebSocket('ws://' + location.host);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'payload') renderState(msg.payload || {});
    };
    ws.onclose = () => setTimeout(connect, 1500);
  }
  connect();
</script>
</body>
</html>)HTML";
}

QByteArray buildPrayerRequestsHtml() {
  return R"HTML(<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>El Shaddai — Peticiones y Bienvenidas</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0B132B; color: #fff; font-family: system-ui, sans-serif; padding: 20px; max-width: 520px; margin: 0 auto; }
  h1 { font-size: 18px; color: #D4AF37; margin-bottom: 6px; }
  p { font-size: 13px; color: #94A3B8; margin-bottom: 16px; }
  input, textarea { width: 100%; padding: 12px; border-radius: 10px; border: 1px solid #334155; background: #13224A; color: #fff; font-size: 15px; margin-bottom: 12px; }
  button { width: 100%; padding: 14px; border-radius: 12px; border: none; background: #00A3FF; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; }
  #ok { margin-top: 12px; color: #00E5FF; font-weight: 600; text-align: center; }
</style>
</head>
<body>
  <h1>EL SHADDAI — PETICIONES Y VISITAS</h1>
  <p>Envía un nombre de bienvenida o motivo de oración al operador en cabina.</p>
  <input id="name" type="text" placeholder="Nombre o Título (ej. Bienvenida Familia Pérez)" />
  <textarea id="msg" rows="3" placeholder="Motivo de oración o subtítulo..."></textarea>
  <button onclick="sendReq()">Enviar a Cabina</button>
  <div id="ok"></div>
<script>
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(proto + '//' + location.host);
  function sendReq() {
    const name = document.getElementById('name').value.trim();
    const message = document.getElementById('msg').value.trim();
    if (!name) return;
    if (ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'prayer-request', name, message }));
      document.getElementById('name').value = '';
      document.getElementById('msg').value = '';
      document.getElementById('ok').textContent = '¡Enviado a cabina!';
      setTimeout(() => { document.getElementById('ok').textContent = ''; }, 3000);
    }
  }
</script>
</body>
</html>)HTML";
}

QByteArray buildRemoteHtml() {
  return R"HTML(<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<title>El Shaddai — Control Remoto Total</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0B132B; color: #fff; font-family: system-ui, sans-serif; padding: 14px; max-width: 780px; margin: 0 auto; }
  h1 { font-size: 16px; color: #D4AF37; margin-bottom: 4px; }
  .sub { font-size: 12px; color: #94A3B8; margin-bottom: 12px; display:flex; justify-content:space-between; align-items:center; }
  .timer-pill { background: #13224A; border: 1px solid #00E5FF; color: #00E5FF; padding: 4px 10px; border-radius: 999px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-bottom: 14px; }
  button { border: 1px solid #334155; background: #13224A; color: #fff; border-radius: 10px; padding: 12px 10px; font-weight: 700; font-size: 13px; cursor: pointer; }
  button.primary { background: #00A3FF; border-color: #00E5FF; }
  button.danger { background: #991B1B; border-color: #EF4444; }
  button.gold { background: rgba(212,175,55,0.18); border-color: #D4AF37; color: #D4AF37; }
  input { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid #334155; background: #13224A; color: #fff; font-size: 14px; margin-bottom: 8px; }
  .list { display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; margin-bottom: 14px; }
  .item { text-align: left; padding: 10px; border-radius: 8px; background: rgba(19,34,74,0.8); border: 1px solid #334155; font-size: 13px; font-weight: 500; }
  .sec { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #00E5FF; margin: 10px 0 6px; }
</style>
</head>
<body>
  <h1>EL SHADDAI — CONTROL REMOTO TOTAL</h1>
  <div class="sub"><span id="status">Conectando...</span><span id="rtimer" class="timer-pill">00:00</span></div>
  <div class="sec">Acciones Rápidas y Orden de Culto</div>
  <div class="grid">
    <button class="primary" onclick="sendCmd({action:'transition'})">Transicionar al Aire</button>
    <button class="danger" onclick="sendCmd({action:'clear-screen'})">Limpiar Pantalla</button>
    <button class="gold" onclick="sendCmd({action:'rundown-prev'})">← Orden Anterior</button>
    <button class="gold" onclick="sendCmd({action:'rundown-next'})">Orden Siguiente →</button>
    <button onclick="sendCmd({action:'toggle-stream'})">Stream On/Off</button>
    <button onclick="sendCmd({action:'toggle-record'})">Grabar On/Off</button>
  </div>
  <div class="sec">Escenas OBS</div>
  <div id="scenes" class="grid"></div>
  <div class="sec">Biblias (Buscar y Proyectar)</div>
  <input id="bq" type="text" placeholder="Buscar cita o texto (ej. Juan 3:16)..." oninput="sendCmd({action:'search-verses',query:this.value})" />
  <div id="bresults" class="list"></div>
  <div class="sec">Himnario (Buscar y Proyectar)</div>
  <input id="hq" type="text" placeholder="Buscar himno por número o título..." oninput="sendCmd({action:'search-hymns',query:this.value})" />
  <div id="hresults" class="list"></div>
<script>
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(proto + '//' + location.host);
  ws.onopen = () => { document.getElementById('status').textContent = 'Conectado a OBS Studio'; };
  ws.onclose = () => { document.getElementById('status').textContent = 'Desconectado'; };
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'payload' && msg.payload && msg.payload.timer) {
      document.getElementById('rtimer').textContent = msg.payload.timer.formatted || '00:00';
    } else if (msg.type === 'scenes' && Array.isArray(msg.scenes)) {
      const el = document.getElementById('scenes'); el.innerHTML = '';
      msg.scenes.forEach(name => {
        const b = document.createElement('button'); b.textContent = name;
        b.onclick = () => sendCmd({ action: 'set-scene', sceneName: name });
        el.appendChild(b);
      });
    } else if (msg.type === 'search-results' && msg.kind === 'verses') {
      const el = document.getElementById('bresults'); el.innerHTML = '';
      (msg.items || []).forEach(v => {
        const b = document.createElement('button'); b.className = 'item';
        b.textContent = v.ref + ' — ' + v.text;
        b.onclick = () => sendCmd({ action: 'project-verse', id: v.id });
        el.appendChild(b);
      });
    } else if (msg.type === 'search-results' && msg.kind === 'hymns') {
      const el = document.getElementById('hresults'); el.innerHTML = '';
      (msg.items || []).forEach(h => {
        (h.slides || []).forEach((sl, sIdx) => {
          const b = document.createElement('button'); b.className = 'item';
          b.textContent = h.title + ' • ' + sl.label + ': ' + (sl.lines || []).join(' / ');
          b.onclick = () => sendCmd({ action: 'project-hymn', hymnIndex: h.hymnIndex, slideIndex: sIdx });
          el.appendChild(b);
        });
      });
    }
  };
  function sendCmd(cmd) {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'remote-command', command: cmd }));
  }
</script>
</body>
</html>)HTML";
}

} // namespace

ElShaddaiLanServer::ElShaddaiLanServer(QObject *parent) : QObject(parent) {}

ElShaddaiLanServer::~ElShaddaiLanServer() {
  stop();
}

void ElShaddaiTlsServer::incomingConnection(qintptr socketDescriptor) {
  auto *ssl = new QSslSocket(this);
  if (!ssl->setSocketDescriptor(socketDescriptor)) {
    delete ssl;
    return;
  }
  ssl->setSslConfiguration(sslConfig_);
  ssl->startServerEncryption();
  addPendingConnection(ssl);
}

static bool buildSelfSignedSslConfig(QSslConfiguration &outCfg) {
  if (!QSslSocket::supportsSsl()) {
    blog(LOG_WARNING, "[el-shaddai-studio] Qt TLS/SSL no disponible");
    return false;
  }

  const QString cfgDir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QDir().mkpath(cfgDir);
  const QString pfxPath = cfgDir + "/el-shaddai-cam.pfx";
  QByteArray pfxBytes;

  QFile existingFile(pfxPath);
  if (existingFile.open(QIODevice::ReadOnly)) {
    pfxBytes = existingFile.readAll();
  }

#ifdef _WIN32
  if (pfxBytes.isEmpty()) {
    QString escapedPath = pfxPath;
    escapedPath.replace("'", "''");
    const QString psCmd = QString(
      "$c = New-SelfSignedCertificate -DnsName 'ElShaddaiGranVision','127.0.0.1' "
      "-CertStoreLocation 'Cert:\\CurrentUser\\My' -NotAfter (Get-Date).AddYears(5); "
      "$p = ConvertTo-SecureString -String 'elshaddai' -Force -AsPlainText; "
      "Export-PfxCertificate -Cert $c -FilePath '%1' -Password $p | Out-Null; "
      "Remove-Item $c.PSPath -Force")
      .arg(escapedPath);
    QProcess::execute("powershell.exe", {"-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psCmd});
    QFile genFile(pfxPath);
    if (genFile.open(QIODevice::ReadOnly)) {
      pfxBytes = genFile.readAll();
    }
  }
#endif

  if (pfxBytes.isEmpty()) return false;

  QBuffer buf(&pfxBytes);
  buf.open(QIODevice::ReadOnly);
  QSslKey key;
  QSslCertificate cert;
  QList<QSslCertificate> ca;
  if (!QSslCertificate::importPkcs12(&buf, &key, &cert, &ca, QByteArray("elshaddai"))) {
    blog(LOG_WARNING, "[el-shaddai-studio] No se pudo importar el certificado PKCS12");
    return false;
  }

  outCfg = QSslConfiguration::defaultConfiguration();
  outCfg.setLocalCertificate(cert);
  outCfg.setPrivateKey(key);
  outCfg.setPeerVerifyMode(QSslSocket::VerifyNone);
  return true;
}

bool ElShaddaiLanServer::start(quint16 port) {
  stop();
  port_ = port;
  tlsPort_ = static_cast<quint16>(port + 1);
  server_ = new QTcpServer(this);
  connect(server_, &QTcpServer::newConnection, this, &ElShaddaiLanServer::onNewConnection);
  const bool httpOk = server_->listen(QHostAddress::AnyIPv4, port_);

  QSslConfiguration sslCfg;
  if (buildSelfSignedSslConfig(sslCfg)) {
    tlsServer_ = new ElShaddaiTlsServer(sslCfg, this);
    connect(tlsServer_, &QTcpServer::newConnection, this, &ElShaddaiLanServer::onNewConnection);
    if (tlsServer_->listen(QHostAddress::AnyIPv4, tlsPort_)) {
      blog(LOG_INFO, "[el-shaddai-studio] Servidor HTTPS/WSS activo en puerto %u", tlsPort_);
    } else {
      blog(LOG_WARNING, "[el-shaddai-studio] No se pudo abrir puerto HTTPS %u", tlsPort_);
    }
  }
  return httpOk;
}

void ElShaddaiLanServer::stop() {
  for (QTcpSocket *sock : wsClients_) {
    sock->disconnectFromHost();
    sock->deleteLater();
  }
  wsClients_.clear();
  rxBuffers_.clear();
  if (tlsServer_) {
    tlsServer_->close();
    tlsServer_->deleteLater();
    tlsServer_ = nullptr;
  }
  if (server_) {
    server_->close();
    server_->deleteLater();
    server_ = nullptr;
  }
}

QString ElShaddaiLanServer::lanIpAddress() const {
  const QStringList ips = lanIpAddresses();
  return ips.isEmpty() ? QString("127.0.0.1") : ips.first();
}

QStringList ElShaddaiLanServer::lanIpAddresses() const {
  QStringList preferred;
  QStringList others;
  for (const QNetworkInterface &iface : QNetworkInterface::allInterfaces()) {
    if (!(iface.flags() & QNetworkInterface::IsUp) ||
        (iface.flags() & QNetworkInterface::IsLoopBack)) {
      continue;
    }
    const QString name = iface.humanReadableName().toLower();
    if (name.contains("vethernet") || name.contains("wsl") || name.contains("vmware") ||
        name.contains("virtual") || name.contains("tailscale") || name.contains("docker")) {
      continue;
    }
    for (const QNetworkAddressEntry &entry : iface.addressEntries()) {
      const QHostAddress ip = entry.ip();
      if (ip.protocol() == QAbstractSocket::IPv4Protocol && !ip.isLoopback()) {
        const QString s = ip.toString();
        if (s.startsWith("192.168.")) preferred.append(s);
        else others.append(s);
      }
    }
  }
  QStringList result = preferred + others;
  if (result.isEmpty()) result.append("127.0.0.1");
  return result;
}

void ElShaddaiLanServer::setRemoteCommandHandler(std::function<void(QTcpSocket *, const QJsonObject &)> handler) {
  commandHandler_ = std::move(handler);
}

void ElShaddaiLanServer::sendToClient(QTcpSocket *sock, const QJsonObject &obj) {
  if (!sock || !wsClients_.contains(sock) || sock->state() != QAbstractSocket::ConnectedState) return;
  sendWebSocketText(sock, QString::fromUtf8(QJsonDocument(obj).toJson(QJsonDocument::Compact)));
}

void ElShaddaiLanServer::broadcastTally(const QStringList &programSources,
                                         const QStringList &previewSources) {
  for (const auto &cam : mobileCams_) {
    if (!cam.socket || cam.socket->state() != QAbstractSocket::ConnectedState) continue;
    const QString expectedSrc = QString("Cámara QR - %1").arg(cam.name);
    QString tally = "off";
    if (programSources.contains(expectedSrc)) {
      tally = "program";
    } else if (previewSources.contains(expectedSrc)) {
      tally = "preview";
    }
    QJsonObject msg;
    msg["type"] = "tally-update";
    msg["tally"] = tally;
    sendWebSocketText(cam.socket, QString::fromUtf8(QJsonDocument(msg).toJson(QJsonDocument::Compact)));
  }
}

void ElShaddaiLanServer::broadcastPayload(const QJsonObject &payload) {
  latestPayload_ = payload;
  QJsonObject msg;
  msg["type"] = "payload";
  msg["payload"] = payload;
  broadcastWs(msg);
}

void ElShaddaiLanServer::broadcastScenes(const QJsonArray &scenes) {
  latestScenes_ = scenes;
  QJsonObject msg;
  msg["type"] = "scenes";
  msg["scenes"] = scenes;
  broadcastWs(msg);
}

void ElShaddaiLanServer::broadcastWs(const QJsonObject &obj) {
  const QString text = QString::fromUtf8(QJsonDocument(obj).toJson(QJsonDocument::Compact));
  for (QTcpSocket *sock : wsClients_) {
    if (sock->state() == QAbstractSocket::ConnectedState) {
      sendWebSocketText(sock, text);
    }
  }
}

void ElShaddaiLanServer::onNewConnection() {
  auto *srv = qobject_cast<QTcpServer *>(sender());
  if (!srv) return;
  while (srv->hasPendingConnections()) {
    QTcpSocket *sock = srv->nextPendingConnection();
    connect(sock, &QTcpSocket::readyRead, this, &ElShaddaiLanServer::onSocketReadyRead);
    connect(sock, &QTcpSocket::disconnected, this, &ElShaddaiLanServer::onSocketDisconnected);
  }
}

void ElShaddaiLanServer::onSocketDisconnected() {
  auto *sock = qobject_cast<QTcpSocket *>(sender());
  if (!sock) return;
  wsClients_.removeAll(sock);
  rxBuffers_.remove(sock);
  bool camRemoved = false;
  for (int i = mobileCams_.size() - 1; i >= 0; --i) {
    if (mobileCams_[i].socket == sock) {
      mobileCams_.removeAt(i);
      camRemoved = true;
    }
  }
  if (camRemoved) {
    emit mobileCamsChanged();
  }
  sock->deleteLater();
}

void ElShaddaiLanServer::onSocketReadyRead() {
  auto *sock = qobject_cast<QTcpSocket *>(sender());
  if (!sock) return;
  if (wsClients_.contains(sock)) {
    rxBuffers_[sock].append(sock->readAll());
    handleWebSocketFrames(sock);
    return;
  }

  rxBuffers_[sock].append(sock->readAll());
  const QByteArray &buf = rxBuffers_[sock];
  const int hdrEnd = buf.indexOf("\r\n\r\n");
  if (hdrEnd < 0) return;

  const QByteArray req = buf.left(hdrEnd + 4);
  rxBuffers_[sock].remove(0, hdrEnd + 4);
  handleHttpRequest(sock, req);
}

void ElShaddaiLanServer::handleHttpRequest(QTcpSocket *sock, const QByteArray &req) {
  const QString reqStr = QString::fromUtf8(req);
  if (reqStr.contains("Upgrade: websocket", Qt::CaseInsensitive)) {
    QString key;
    for (const QString &line : reqStr.split("\r\n")) {
      if (line.startsWith("Sec-WebSocket-Key:", Qt::CaseInsensitive)) {
        key = line.section(':', 1).trimmed();
        break;
      }
    }
    const QByteArray accept =
      QCryptographicHash::hash((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").toUtf8(),
                               QCryptographicHash::Sha1)
        .toBase64();
    QByteArray resp =
      "HTTP/1.1 101 Switching Protocols\r\n"
      "Upgrade: websocket\r\n"
      "Connection: Upgrade\r\n"
      "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
    sock->write(resp);
    wsClients_.append(sock);

    QJsonObject pMsg;
    pMsg["type"] = "payload";
    pMsg["payload"] = latestPayload_;
    sendWebSocketText(sock, QString::fromUtf8(QJsonDocument(pMsg).toJson(QJsonDocument::Compact)));

    QJsonObject sMsg;
    sMsg["type"] = "scenes";
    sMsg["scenes"] = latestScenes_;
    sendWebSocketText(sock, QString::fromUtf8(QJsonDocument(sMsg).toJson(QJsonDocument::Compact)));
    return;
  }

  const QString firstLine = reqStr.section("\r\n", 0, 0);
  const QString rawPath = firstLine.section(' ', 1, 1);
  const QString path = QUrl(rawPath).path();

  QByteArray body;
  QByteArray contentType = "text/html; charset=utf-8";
  if (path.startsWith("/overlay")) {
    body = buildOverlayHtml();
  } else if (path.startsWith("/projector")) {
    body = buildProjectorHtml();
  } else if (path.startsWith("/remote")) {
    body = buildRemoteHtml();
  } else if (path.startsWith("/peticiones")) {
    body = buildPrayerRequestsHtml();
  } else if (path == "/qr-peticiones.png") {
    const QUrlQuery q(QUrl(rawPath).query());
    const QString targetUrl = q.queryItemValue("url", QUrl::FullyDecoded);
    const QPixmap pm = elshaddai_qr::generateQrPixmap(
      targetUrl.isEmpty() ? QString("https://saul-brobot.duckdns.org/peticiones") : targetUrl, 240);
    QByteArray pngBytes;
    QBuffer buf(&pngBytes);
    buf.open(QIODevice::WriteOnly);
    pm.save(&buf, "PNG");
    contentType = "image/png";
    body = pngBytes;
  } else if (path == "/cam-viewer") {
    body = R"HTML(<!doctype html>
<html lang="es">
<head><meta charset="utf-8" /><title>Cámara QR Viewer</title>
<style>html,body{margin:0;padding:0;width:100vw;height:100vh;overflow:hidden;background:#000;}video{width:100%;height:100%;object-fit:contain;}</style>
</head>
<body>
<video id="v" autoplay playsinline></video>
<script>
const camId = new URLSearchParams(location.search).get('id') || '';
const v = document.getElementById('v');
let pc = null, ws = null;
function connect() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(proto + '//' + location.host);
  ws.onopen = () => {
    if (camId) ws.send(JSON.stringify({ type: 'request-offer', camId }));
  };
  ws.onmessage = async (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.camId && camId && msg.camId !== camId) return;
    if (msg.type === 'offer' && msg.offer) {
      if (pc) pc.close();
      pc = new RTCPeerConnection({ iceServers: [] });
      pc.ontrack = (e) => {
        if (e.receiver && 'playoutDelayHint' in e.receiver) {
          e.receiver.playoutDelayHint = 0.05;
        }
        if (e.streams && e.streams[0]) v.srcObject = e.streams[0];
      };
      pc.onicecandidate = (e) => {
        if (e.candidate && ws.readyState === 1) {
          ws.send(JSON.stringify({ type: 'ice-candidate', camId, candidate: e.candidate }));
        }
      };
      await pc.setRemoteDescription(new RTCSessionDescription(msg.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      ws.send(JSON.stringify({ type: 'answer', camId, answer }));
    } else if (msg.type === 'ice-candidate' && pc && msg.candidate) {
      try { await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch {}
    }
  };
  ws.onclose = () => setTimeout(connect, 2000);
}
connect();
</script>
</body></html>)HTML";
  } else if (path == "/cam" || path == "/cam/" || path.startsWith("/assets/") || path == "/manifest.webmanifest") {
    QString rel = (path == "/cam" || path == "/cam/") ? QString("mobile-cam/index.html") : (QString("mobile-cam") + path);
    rel.replace("..", "");
    char *modPath = obs_module_file(rel.toUtf8().constData());
    if (modPath) {
      QFile f(QString::fromUtf8(modPath));
      bfree(modPath);
      if (f.open(QIODevice::ReadOnly)) {
        body = f.readAll();
        if (rel.endsWith(".js")) contentType = "application/javascript; charset=utf-8";
        else if (rel.endsWith(".css")) contentType = "text/css; charset=utf-8";
        else if (rel.endsWith(".webmanifest")) contentType = "application/manifest+json; charset=utf-8";
        else if (rel.endsWith(".svg")) contentType = "image/svg+xml";
        else if (rel.endsWith(".png")) contentType = "image/png";
      }
    }
    if (body.isEmpty()) {
      body = "<html><body style='background:#0B132B;color:#fff;font-family:sans-serif;padding:24px'><h2>El Shaddai Cámara QR</h2><p>Archivo no encontrado.</p></body></html>";
    }
  } else if (path.startsWith("/state.json")) {
    contentType = "application/json; charset=utf-8";
    body = QJsonDocument(latestPayload_).toJson(QJsonDocument::Compact);
  } else {
    body = buildProjectorHtml();
  }

  QByteArray httpResp =
    "HTTP/1.1 200 OK\r\n"
    "Content-Type: " + contentType + "\r\n"
    "Content-Length: " + QByteArray::number(body.size()) + "\r\n"
    "Connection: close\r\n\r\n" + body;
  sock->write(httpResp);
  sock->disconnectFromHost();
}

void ElShaddaiLanServer::handleWebSocketFrames(QTcpSocket *sock) {
  QByteArray &buf = rxBuffers_[sock];
  while (buf.size() >= 2) {
    const quint8 b0 = static_cast<quint8>(buf[0]);
    const quint8 b1 = static_cast<quint8>(buf[1]);
    const quint8 opcode = b0 & 0x0F;
    const bool masked = (b1 & 0x80) != 0;
    quint64 len = b1 & 0x7F;
    int pos = 2;

    if (len == 126) {
      if (buf.size() < 4) return;
      len = (static_cast<quint8>(buf[2]) << 8) | static_cast<quint8>(buf[3]);
      pos = 4;
    } else if (len == 127) {
      if (buf.size() < 10) return;
      return;
    }

    const int maskLen = masked ? 4 : 0;
    if (buf.size() < pos + maskLen + static_cast<int>(len)) return;

    QByteArray payload = buf.mid(pos + maskLen, static_cast<int>(len));
    if (masked) {
      const QByteArray mask = buf.mid(pos, 4);
      for (int i = 0; i < payload.size(); ++i) {
        payload[i] = payload[i] ^ mask[i % 4];
      }
    }
    buf.remove(0, pos + maskLen + static_cast<int>(len));

    if (opcode == 0x8) {
      sock->disconnectFromHost();
      return;
    }
    if (opcode == 0x1) {
      const QJsonDocument doc = QJsonDocument::fromJson(payload);
      if (doc.isObject()) {
        const QJsonObject obj = doc.object();
        const QString msgType = obj.value("type").toString();
        if (msgType == "remote-command" && commandHandler_) {
          commandHandler_(sock, obj.value("command").toObject());
        } else if (msgType == "register-cam") {
          const QString camId = obj.value("camId").toString();
          const QString camName = obj.value("name").toString("Cámara Móvil");
          if (!camId.isEmpty()) {
            bool updated = false;
            for (auto &c : mobileCams_) {
              if (c.camId == camId || c.socket == sock) {
                c.camId = camId;
                c.name = camName;
                c.socket = sock;
                updated = true;
                break;
              }
            }
            if (!updated) {
              mobileCams_.append({camId, camName, sock});
            }
            emit mobileCamsChanged();
            emit mobileCamConnected(camId, camName);
          }
        } else if (msgType == "prayer-request") {
          const QString pName = obj.value("name").toString().trimmed();
          const QString pMsg = obj.value("message").toString().trimmed();
          if (!pName.isEmpty()) {
            emit prayerRequestReceived(pName, pMsg);
          }
        } else if (msgType == "request-offer" || msgType == "offer" ||
                   msgType == "answer" || msgType == "ice-candidate") {
          const QString raw = QString::fromUtf8(payload);
          for (QTcpSocket *client : wsClients_) {
            if (client && client != sock && client->state() == QAbstractSocket::ConnectedState) {
              sendWebSocketText(client, raw);
            }
          }
        }
      }
    }
  }
}

void ElShaddaiLanServer::sendWebSocketText(QTcpSocket *sock, const QString &text) {
  const QByteArray utf8 = text.toUtf8();
  QByteArray frame;
  frame.append(static_cast<char>(0x81));
  if (utf8.size() < 126) {
    frame.append(static_cast<char>(utf8.size()));
  } else if (utf8.size() <= 65535) {
    frame.append(static_cast<char>(126));
    frame.append(static_cast<char>((utf8.size() >> 8) & 0xFF));
    frame.append(static_cast<char>(utf8.size() & 0xFF));
  } else {
    return;
  }
  frame.append(utf8);
  sock->write(frame);
}
