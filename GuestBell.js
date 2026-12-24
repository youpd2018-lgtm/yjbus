// ================================================================
// 🔔 [손님 하차벨] GuestBell.js  (2026-12-24 사용자 지시, 시험 중: GB_DRIVERS 에 적힌 기사만)
// - 버스 안 QR로 연 손님 화면 ↔ 기사 라이브 모드(js/script_guest_bell.js)를 잇는다.
// - 기사 앱은 지금 정류장 '순번'만 보낸다(좌표는 보내지 않는다). 손님은 로그인 없이 guest_open / guest_view / guest_act 만 쓸 수 있다.
// - 운행 상태·하차 등록은 캐시에만 두고(시트에 안 남김), 별점은 시트 '손님별점'에 손님 1명당 한 줄, 한마디는 시트 '손님한마디'에 남긴다.
// - 이용 번호(sid)는 QR을 찍은 때부터 2시간. 라이브 모드 신호가 3분 끊기면 '운행 중이 아닙니다'.
// ================================================================
var GB_DRIVERS = ['유재필'];
var GB_SESSION_SEC = 7200, GB_GRACE_MS = 180000, GB_KEEP_SEC = 21600;
var GB_RATE_SHEET = '손님별점', GB_RATE_HEAD = ['날짜', '시각', '기사', '노선', '방면', '차량', '최종 별점', '누른 횟수', '누른 순서', '이용번호'];
var GB_MSG_SHEET = '손님한마디', GB_MSG_HEAD = ['날짜', '시각', '기사', '노선', '차량', '내용'];

function gbGet_(k) { try { return JSON.parse(CacheService.getScriptCache().get(k) || 'null'); } catch (e) { return null; } }
function gbPut_(k, v, sec) { CacheService.getScriptCache().put(k, JSON.stringify(v), sec); }
function gbLocked_(fn) { var l = LockService.getScriptLock(); l.waitLock(8000); try { return fn(); } finally { l.releaseLock(); } }
function gbRunning_(st) { return !!st && Date.now() - st.seen <= GB_GRACE_MS; }

// ---------- 손님(로그인 없음) ----------
function guestBellPublic_(p) {
  if (!p || ['guest_open', 'guest_view', 'guest_act'].indexOf(p.action) < 0) return null;
  try {
    if (p.action === 'guest_open') return gbOpen_(String(p.q || ''));
    var sid = String(p.sid || '');
    var s = /^[0-9a-f]{32}$/.test(sid) ? gbGet_('gb_s_' + sid) : null;
    if (!s || Date.now() - s.at > GB_SESSION_SEC * 1000) return { ok: false, view: { mode: 'end' } };
    var st = gbGet_('gb_st_' + s.d);
    if (!gbRunning_(st)) return { ok: false, view: { mode: 'off' } };
    return p.action === 'guest_act' ? gbAct_(sid, s, st, p) : { ok: true, view: gbView_(sid, s, st) };
  } catch (e) { return { ok: false, why: 'fail' }; }
}

function gbOpen_(q) {
  if (q.length < 20) return { ok: false, view: { mode: 'off' } };
  var props = PropertiesService.getScriptProperties();
  var d = GB_DRIVERS.filter(function (n) { return props.getProperty('GB_TOKEN_' + n) === q; })[0];
  var st = d ? gbGet_('gb_st_' + d) : null;
  if (!gbRunning_(st)) return { ok: false, view: { mode: 'off' } };
  var n = Number(gbGet_('gb_open_' + d) || 0);
  if (n >= 100) return { ok: false, why: 'fail' };           // 10분에 100명까지
  gbPut_('gb_open_' + d, n + 1, 600);
  var sid = Utilities.getUuid().replace(/-/g, ''), s = { d: d, at: Date.now(), r: [], m: 0 };
  gbPut_('gb_s_' + sid, s, GB_SESSION_SEC);
  return { ok: true, sid: sid, view: gbView_(sid, s, st) };
}

function gbView_(sid, s, st) {
  var r = (gbGet_('gb_rq_' + s.d) || {})[sid], live = !!r && r.t === st.trip, has = st.idx !== null;
  return {
    mode: 'ride', route: st.route, dir: st.dir, bus: st.bus, stops: st.stops, end: st.end, idx: st.idx, trip: st.trip,
    req: live && !(has && st.idx >= r.i) ? r.i : null, say: live && has && st.idx === r.i ? 'arrive' : '', rate: s.r.length ? s.r[s.r.length - 1] : 0
  };
}

function gbSaveSession_(sid, s) { gbPut_('gb_s_' + sid, s, Math.max(1, Math.round(GB_SESSION_SEC - (Date.now() - s.at) / 1000))); }

function gbAct_(sid, s, st, p) {
  var no = function (why) { return { ok: false, why: why, view: gbView_(sid, s, st) }; };
  if (p.act === 'stop' || p.act === 'cancel') {
    var i = p.stop;
    if (p.act === 'stop' && !(typeof i === 'number' && i % 1 === 0 && st.idx !== null && i > st.idx && i <= st.end && p.trip === st.trip)) return no('passed');
    gbLocked_(function () {
      var all = gbGet_('gb_rq_' + s.d) || {}, keep = {};
      Object.keys(all).forEach(function (k) { if (all[k].t === st.trip && k !== sid) keep[k] = all[k]; });
      if (p.act === 'stop') keep[sid] = { i: i, t: st.trip };
      gbPut_('gb_rq_' + s.d, keep, GB_KEEP_SEC);
    });
  } else if (p.act === 'rate') {
    var n = p.n;
    if ([1, 2, 3, 4, 5].indexOf(n) < 0) return no('bad');
    var done = gbLocked_(function () {
      s = gbGet_('gb_s_' + sid) || s;
      if (s.r.length >= 50) return false;
      s.r.push(n); gbRateRow_(sid, s, st); gbSaveSession_(sid, s); return true;
    });
    if (!done) return no('limit');
  } else if (p.act === 'msg') {
    var t = String(p.text || '').trim().slice(0, 100);
    if (!t) return no('bad');
    var sent = gbLocked_(function () {
      s = gbGet_('gb_s_' + sid) || s;
      if (s.m >= 3) return false;
      var now = gbNow_();
      gbAppend_(GB_MSG_SHEET, GB_MSG_HEAD, [now[0], now[1], s.d, st.route, st.bus, inqSafe_(t)]);
      s.m++; gbSaveSession_(sid, s); return true;
    });
    if (!sent) return no('limit');
  } else return no('bad');
  return { ok: true, view: gbView_(sid, s, st) };
}

function gbNow_() { return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm').split(' '); }
function gbSheet_(name, head) {
  var ss = SpreadsheetApp.openById(SHEET_ID), sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, head.length).setValues([head]); sh.setFrozenRows(1); }
  return sh;
}
function gbAppend_(name, head, row) {
  var sh = gbSheet_(name, head), r = sh.getLastRow() + 1;
  sh.getRange(r, 1, 1, 6).setNumberFormat('@');
  sh.getRange(r, 1, 1, row.length).setValues([row]);
}
// 손님 1명 = 한 줄. 바꿔 누르면 같은 줄의 최종 별점·누른 횟수·누른 순서만 고친다
function gbRateRow_(sid, s, st) {
  var sh = gbSheet_(GB_RATE_SHEET, GB_RATE_HEAD), last = sh.getLastRow(), from = Math.max(2, last - 499), v = [s.r[s.r.length - 1], s.r.length, s.r.join('→')];
  if (last >= 2) {
    var ids = sh.getRange(from, 10, last - from + 1, 1).getDisplayValues();
    for (var i = ids.length - 1; i >= 0; i--) if (ids[i][0] === sid) { sh.getRange(from + i, 7, 1, 3).setValues([v]); return; }
  }
  var now = gbNow_();
  gbAppend_(GB_RATE_SHEET, GB_RATE_HEAD, [now[0], now[1], s.d, st.route, st.dir, st.bus].concat(v, [sid]));
}

// ---------- 기사(로그인함, GB_DRIVERS 만) ----------
function guestBellDriver_(viewer, p) {
  if (!p || (p.action !== 'guest_sync' && p.action !== 'guest_token')) return null;
  if (!viewer || viewer.userType === 'family' || GB_DRIVERS.indexOf(viewer.name) < 0) return { success: false, error: 'forbidden' };
  var d = viewer.name;
  if (p.action === 'guest_token') {      // 개인 QR 번호: 공개 저장소에 적지 않고 서버에서 만들어 보관
    var props = PropertiesService.getScriptProperties(), k = 'GB_TOKEN_' + d, t = props.getProperty(k);
    if (!t) { t = Utilities.getUuid().replace(/-/g, ''); props.setProperty(k, t); }
    return { success: true, token: t };
  }
  var st = gbGet_('gb_st_' + d), trip = String(p.trip || '').slice(0, 80), idx = typeof p.idx === 'number' ? p.idx : null;
  if (!trip) return { success: false, error: 'no trip' };
  if (!st || st.trip !== trip) {
    if (!Array.isArray(p.stops) || !p.stops.length || p.stops.length > 300) return { success: true, need: true, pend: [] };
    st = { trip: trip, idx: null, stops: p.stops.map(function (x) { return String(x).slice(0, 60); }) };
  }
  st.route = String(p.route || '').slice(0, 20); st.bus = String(p.bus || '').slice(0, 10);
  if (idx !== null && idx >= 0 && idx < st.stops.length) st.idx = idx;
  var end = Number(p.end); st.end = end > 0 && end < st.stops.length ? end : st.stops.length - 1;
  st.dir = st.stops[st.end]; st.seen = Date.now();
  gbPut_('gb_st_' + d, st, GB_KEEP_SEC);
  var rq = gbGet_('gb_rq_' + d) || {}, pend = [];
  Object.keys(rq).forEach(function (k) { var r = rq[k]; if (r.t === trip && (st.idx === null || r.i > st.idx) && pend.indexOf(r.i) < 0) pend.push(r.i); });
  return { success: true, pend: pend };
}
