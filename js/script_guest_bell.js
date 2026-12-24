// ================================================================
// 🔔 [손님 하차벨 연결] script_guest_bell.js  (2026-12-24 사용자 지시, 서버: GuestBell.js)
// - 유재필과 myqr.html 에서 QR을 등록한 기사(서버가 yb_guest_on 으로 알려 줌)의 폰에서만, 라이브 모드가 열려 있을 때만 움직인다. 다른 기사 앱에서는 아무 일도 하지 않는다.
// - 지금 정류장 '순번'(lastPassedStopIndex)만 서버에 보내고, 손님이 등록한 하차 정류장을 받아 온다. 좌표는 보내지 않는다.
// - 손님이 누른 순간에는 아무 알림도 없다. 내릴 정류장이 '바로 다음'이 되면 기존 하차벨(script_stop_bell.js)을 기사가 누른 것처럼 켠다.
//   앞 정류장 때문에 벨이 켜져 있으면 저절로 꺼지는 순간 다시 켠다.
// ================================================================
(function () {
  var OWNER = '유재필', EVERY_MS = 4000, NEAR_M = 80;
  var armed = null, trip = '', full = true, busy = 0, last = 0;
  function $(id) { return document.getElementById(id); }
  function txt(id) { var e = $(id); return e ? e.innerText.trim() : ''; }
  // 손님 하차벨을 쓰는 기사인가 (손님의견 버튼도 함께 씀). 앱을 열 때 서버 자료와 함께 받아 둔다
  // 스토어 앱(안드로이드 웹뷰, YJBusApp)에서는 보류(재필씨 2026-12-24): 플레이 '데이터 보안' 답변을 고친 뒤 이 줄을 지운다
  window.ybGuestOn = function () {
    if (/YJBusApp/.test(navigator.userAgent)) return false;
    var d = String(window.currentDriver || ''), on = '';
    try { on = localStorage.getItem('yb_guest_on') || ''; } catch (e) { }
    return !!d && (d === OWNER || d === on);
  };
  function allowed() {
    if (typeof isFamilyUser !== 'undefined' && isFamilyUser) return false;
    if (window.ybTestDrive && window.ybTestDrive.isOn() && !window.__gbTest) return false;   // 가상 운행은 보내지 않는다
    return window.ybGuestOn();
  }
  function liveOpen() { var m = $('liveModal'); return !!(m && m.classList.contains('active') && m.style.display !== 'none'); }
  function index() { var i = window.lastPassedStopIndex; return typeof i === 'number' && i >= 0 ? i : null; }
  function press() { var g = $('yb3Gauge'); if (g) g.click(); }
  // 기존 하차벨은 켠 순간 60m 안의 정류장을 '지금 정류장'으로 보고 그다음 정류장에서 울린다 → 너무 가까우면 켜지 않는다(엉뚱한 안내 방지)
  function tooNear(i) {
    var g = window.lastGpsPosition, s = (window.standardMasterCache || [])[i];
    return !g || !s || calculateGpsDistanceMeters(g.lat, g.lon, +s.lat, +s.lng) <= NEAR_M;
  }
  function apply(pend) {
    var idx = index(), bell = window.YbStopBell;
    if (idx === null || !bell || !liveOpen()) return;
    if (armed !== null && idx >= armed) armed = null;
    if (armed !== null && pend.indexOf(armed) < 0) { if (bell.isOn()) press(); armed = null; }   // 손님이 모두 취소함
    if (armed === null && pend.indexOf(idx + 1) >= 0 && !bell.isOn() && !tooNear(idx + 1)) { armed = idx + 1; press(); }
  }
  function sync() {
    var rows = window.standardMasterCache || [], i, idx = index();
    if (!rows.length) return;
    // 회차 구분: currentTripRoundNumber 는 '1'과 '1순번 1회차'로 번갈아 바뀌므로 쓰지 않고 첫·끝 정류장 표준시각으로 한다
    var route = (txt('resRoute').match(/\d+(-\d+)?/) || [''])[0], t = [route, rows[0].stdTime, rows[rows.length - 1].stdTime, rows.length].join('/');
    if (t !== trip) { trip = t; armed = null; full = true; }
    var end = rows.length - 1;                                     // 이번 방면의 끝 = 다음 거점(회차 지점)
    for (i = (idx === null ? 0 : idx) + 1; i < rows.length; i++) if (rows[i].anchor) { end = i; break; }
    var body = { action: 'guest_sync', trip: t, idx: idx, end: end, route: route, bus: txt('resBusNo').replace(/\D/g, '') };
    if (full) body.stops = rows.map(function (r) { return r.name || r[5] || ''; });
    var mine = busy = Date.now();
    fetch(window.GAS_WEB_APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (busy === mine) busy = 0;
        if (!r || !r.success || t !== trip) return;
        full = !!r.need;
        if (!r.need) apply(r.pend || []);
      }).catch(function () { if (busy === mine) busy = 0; });
  }
  setInterval(function () {
    if (!allowed() || !liveOpen()) return;
    var now = Date.now();
    if (now - last < EVERY_MS && now >= last || busy && now - busy < 15000 && now >= busy) return;
    last = now;
    try { sync(); } catch (e) { console.warn('[손님 하차벨]', e); }
  }, 1000);
})();
