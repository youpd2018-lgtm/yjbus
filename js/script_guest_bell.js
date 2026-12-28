// ================================================================
// 🔔 [손님 하차벨 연결] script_guest_bell.js  (2026-12-24 사용자 지시, 서버: GuestBell.js)
// - 유재필과 myqr.html 에서 QR을 등록한 기사(서버가 yb_guest_on 으로 알려 줌)의 폰에서만, 라이브 모드가 열려 있을 때만 움직인다. 다른 기사 앱에서는 아무 일도 하지 않는다.
// - 지금 정류장 '순번'(lastPassedStopIndex)만 서버에 보내고, 손님이 등록한 하차 정류장을 받아 온다. 좌표는 보내지 않는다.
// - 손님이 누른 순간에는 아무 알림도 없다. 내릴 정류장이 '바로 다음'이 되면 기존 하차벨(script_stop_bell.js)을 기사가 누른 것처럼 켠다.
//   앞 정류장 때문에 벨이 켜져 있으면 저절로 꺼지는 순간 다시 켠다.
// - 등록한 정류장이 '다음 정류장'이 되면 라이브 모드 신호등 아래에 '하차 →'가 나오고 다음 정류장 이름이 빨개진다(2026-12-28 사용자 지시).
// - 라이브 모드가 꺼져 있으면 메인 화면에 '하차 등록 ○○' 박스를 띄우고 띵동 소리를 낸다(2026-12-28 사용자 지시). 근무일에 휴대폰에서 앱이 켜져 보이는 동안(쉬는 시간 포함, 2026-12-28 사용자 지시),
//   GPS는 켜지 않는다. 위치를 모르므로 손님은 노선의 모든 정류장에서 고르고, 기사에게는 정류장 이름만 알린다.
// ================================================================
(function () {
  var OWNER = '유재필', EVERY_MS = 4000, MAIN_MS = 6000, NEAR_M = 80;
  var armed = null, trip = '', full = true, busy = 0, last = 0, okd = [], shown = [], got = [], calc = { key: '', rows: null };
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
  // 다음 정류장에 내릴 손님이 있으면 신호등 아래 '하차 →' 와 다음 정류장 이름을 빨갛게(css/live2.css .yb3-guest)
  function showNext(pend) {
    var idx = index(), el = document.querySelector('#yb3 .yb3-stops');
    if (el) el.classList.toggle('yb3-guest', idx !== null && pend.indexOf(idx + 1) >= 0);
  }
  // ---------- 메인 화면(라이브 모드 꺼짐) ----------
  // 지금 회차 번호(1부터). 쉬는 날이거나 근무가 끝났으면 0. 앱의 회차 번호는 도착 시각이 되자마자 다음으로 넘어가므로 쓰지 않고 시간표로 직접 고른다
  //   종점에 늦어도 도착 시각 뒤 30분(다음 회차 출발이 먼저면 그때)까지는 앞 회차, 마지막 회차는 1시간까지 (사용자 지시: 20분 넘게 늦을 수 있음)
  function tripNow(day) {
    var sd = JSON.parse(localStorage.getItem(getDriverKey('sched_' + day)) || 'null');
    if (!sd || !/\d/.test(sd.route || '') || /휴무|미등록/.test((sd.workType || '') + (sd.time || ''))) return 0;
    var list = customGetItem(sd.route, sd.seq) || [], yi = -1, trips = [], prev = 0, now = Date.now(), i, c;
    for (i = 0; i < list.length && yi < 0; i++) for (c = 1; c <= 5; c++) if (list[i]['c' + c] === 'yellow') { yi = i; break; }
    var from = sd.time === '오후' ? (yi >= 0 ? yi + 1 : Math.min(3, list.length - 1)) : 0, to = sd.time === '오전' ? (yi >= 0 ? yi : Math.min(2, list.length - 1)) : list.length - 1;
    for (i = from; i <= to; i++) {
      var ts = [];
      for (c = 1; c <= 5; c++) {
        var d = list[i]['time' + c] ? parseTimeToDate(list[i]['time' + c], day) : null;
        if (!d) continue;
        var ms = d.getTime();
        if (prev && ms < prev - 7200000) ms += 86400000;      // 자정 넘김
        ts.push(prev = ms);
      }
      if (ts.length) trips.push({ n: i + 1, a: ts[0], b: ts[ts.length - 1] });
    }
    for (i = 0; i < trips.length; i++) {
      var next = trips[i + 1];
      if (now < (next ? Math.min(trips[i].b + 1800000, next.a) : trips[i].b + 3600000)) return trips[i].n;
    }
    return 0;
  }
  function mainRows() {      // 지금 회차의 정류장(쉬는 시간에는 다음 회차)
    var day = $('searchDate'), now = window.ybWorkNow ? window.ybWorkNow() : new Date();
    if (!day || typeof getFormattedDate !== 'function' || day.value !== getFormattedDate(now)) return null;
    if (!window.StdCalc || typeof getTodayDutyInfo !== 'function') return null;
    var n = tripNow(day.value), d, was = window.currentTripRoundNumber;
    if (!n) return null;
    window.currentTripRoundNumber = n + '회차';
    try { d = getTodayDutyInfo(); } finally { window.currentTripRoundNumber = was; }
    if (!d || !d.tripTimes) return null;
    var key = [d.routeShort, d.baseRoute, JSON.stringify(d.tripTimes)].join('|');
    if (key !== calc.key) {
      var mine = calc = { key: key, rows: null };
      window.StdCalc.computeTripRows(d.routeShort, d.baseRoute, d.tripTimes).then(function (r) { mine.rows = r; if (!r) mine.key = ''; }).catch(function () { mine.key = ''; });
    }
    return calc.rows && calc.rows.length ? calc.rows : null;
  }
  function box(name) {       // 정류장 이름 하나. 비우면 감춘다
    var el = $('ybGuestBox');
    if (!name) { if (el) el.hidden = true; return; }
    if (!el) {
      var st = document.createElement('style');
      st.textContent = '#ybGuestBox{position:fixed;left:50%;transform:translateX(-50%);z-index:9000;width:min(94vw,420px);box-sizing:border-box;padding:22px 16px 16px;border-radius:20px;background:#7F1D1D;border:2px solid #FCA5A5;box-shadow:0 14px 40px rgba(0,0,0,.6);color:#fff;text-align:center}' +
        '#ybGuestBox[hidden]{display:none}#ybGuestBox p{margin:0;font-size:20px;font-weight:800;color:#FECACA}#ybGuestBox b{display:block;margin-top:6px;font-size:34px;line-height:1.2;font-weight:900;word-break:keep-all;overflow-wrap:anywhere}' +
        '#ybGuestBox div{display:flex;gap:8px;margin-top:18px}#ybGuestBox button{flex:1;height:54px;border:0;border-radius:13px;font-size:17px;font-weight:900;background:#fff;color:#7F1D1D}#ybGuestBox button+button{background:rgba(255,255,255,.18);color:#fff}';
      document.head.appendChild(st);
      el = document.createElement('section'); el.id = 'ybGuestBox'; el.setAttribute('role', 'alert');
      el.innerHTML = '<p>하차 등록</p><b></b><div><button type="button">라이브 모드 켜기</button><button type="button">확인</button></div>';
      var b = el.querySelectorAll('button');
      b[0].onclick = function () { el.hidden = true; if (typeof openLiveModal === 'function') openLiveModal(); };
      b[1].onclick = function () { okd = okd.concat(shown); el.hidden = true; };
      document.body.appendChild(el);
    }
    el.querySelector('b').textContent = name;
    el.hidden = false;
    // 자리: 노선 번호 바로 아래 칸을 덮는다(사용자 지시). 노선 번호가 안 보이는 메뉴에서는 화면 가운데
    var q = $('yb4Route'), c = q ? q.getBoundingClientRect() : null, mid = Math.max(10, (innerHeight - el.offsetHeight) / 2);
    el.style.top = Math.round(c && c.height && c.bottom > 40 && c.bottom + el.offsetHeight < innerHeight - 10 ? c.bottom : mid) + 'px';
  }
  function applyMain(pend, rows) {
    if (liveOpen()) return;
    okd = okd.filter(function (i) { return pend.indexOf(i) >= 0; });      // 취소했다가 다시 누르면 다시 보인다
    var now = pend.filter(function (i) { return okd.indexOf(i) < 0 && rows[i]; });
    var fresh = now.filter(function (i) { return shown.indexOf(i) < 0; });
    shown = shown.filter(function (i) { return now.indexOf(i) >= 0; }).concat(fresh);      // 맨 뒤 = 가장 새 등록(서버도 새 등록을 맨 뒤에 준다)
    box(shown.length ? rows[shown[shown.length - 1]].name : '');                             // 가장 새 등록 하나만 보인다(사용자 지시)
    if (fresh.length) { try { if (window.sfxPlay) window.sfxPlay('bellpop'); if (navigator.vibrate) navigator.vibrate(200); } catch (e) { } }      // 띵동만, 음성 없음
  }
  function sync(rows, main) {
    var i, idx = main ? null : index();
    // 회차 구분: currentTripRoundNumber 는 '1'과 '1순번 1회차'로 번갈아 바뀌므로 쓰지 않고 첫·끝 정류장 표준시각으로 한다
    var route = (txt('resRoute').match(/\d+(-\d+)?/) || [''])[0], t = [route, rows[0].stdTime, rows[rows.length - 1].stdTime, rows.length].join('/');
    if (t !== trip) { trip = t; armed = null; full = true; okd = []; shown = []; box(''); got = []; showNext(got); }
    var end = rows.length - 1;                                     // 이번 방면의 끝 = 다음 거점(회차 지점). 메인 화면은 방면을 따지지 않고 끝까지
    if (!main) for (i = (idx === null ? 0 : idx) + 1; i < rows.length; i++) if (rows[i].anchor) { end = i; break; }
    var body = { action: 'guest_sync', trip: t, idx: idx, end: end, route: route, bus: txt('resBusNo').replace(/\D/g, '') };
    if (main) body.main = 1;
    if (full) body.stops = rows.map(function (r) { return r.name || r[5] || ''; });
    var mine = busy = Date.now();
    fetch(window.GAS_WEB_APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (busy === mine) busy = 0;
        if (!r || !r.success || t !== trip) return;
        full = !!r.need;
        if (r.need) return;
        if (main) applyMain(r.pend || [], rows); else if (liveOpen()) { got = r.pend || []; apply(got); showNext(got); }
      }).catch(function () { if (busy === mine) busy = 0; });
  }
  setInterval(function () {
    var on = liveOpen(), now = Date.now();
    if (on && shown.length) { shown = []; okd = []; box(''); }
    showNext(on ? got : []);           // 정류장을 지나는 순간 바로 꺼지도록 1초마다 다시 본다
    if (!on) got = [];
    if (!allowed()) return;
    // 메인 화면은 휴대폰에서 보고 있을 때만 (PC에 켜 둔 앱이 대신 받지 않게)
    if (!on && (document.hidden || !window.__gbTest && !(window.matchMedia && matchMedia('(pointer: coarse)').matches))) return;
    if (now - last < (on ? EVERY_MS : MAIN_MS) && now >= last || busy && now - busy < 15000 && now >= busy) return;
    last = now;
    try {
      var rows = on ? window.standardMasterCache || [] : mainRows();
      if (rows && rows.length) sync(rows, !on); else if (!on && shown.length) { shown = []; box(''); }
    } catch (e) { console.warn('[손님 하차벨]', e); }
  }, 1000);
})();
