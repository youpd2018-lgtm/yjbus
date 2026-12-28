// ================================================================
// 🔔 [손님 하차벨] GuestBell.js  (2026-12-24 사용자 지시, 쓰는 기사: 유재필 + myqr.html 에서 등록한 기사)
// - 버스 안 QR로 연 손님 화면 ↔ 기사 라이브 모드(js/script_guest_bell.js)를 잇는다.
// - 기사 앱은 지금 정류장 '순번'만 보낸다(좌표는 보내지 않는다). 손님은 로그인 없이 guest_open / guest_view / guest_act 만 쓸 수 있다.
// - 운행 상태·하차 등록은 캐시에만 두고(시트에 안 남김), 별점은 시트 '손님별점'에 손님 1명당 한 줄,
//   날짜·기사·노선별 QR 이용자 수와 별점은 시트 '손님하루기록'에 하루 한 줄, 한마디는 시트 '손님한마디'에 남긴다.
// - 라이브 모드가 꺼져 있어도 앱이 화면에 켜져 있으면(근무일, 쉬는 시간 포함) 등록을 받는다(2026-12-28, main). 위치를 모르므로 손님 화면에 현재 정류장은 안 나온다.
// - 이용 번호(sid)는 QR을 찍은 때부터 2시간. 라이브 모드 신호가 3분 끊기면 '운행 중이 아닙니다'.
// ================================================================
var GB_OWNER = '유재필', GB_MAX = 10;        // 유재필은 등록 없이 늘 쓴다. 다른 기사는 myqr.html 에서 등록(모두 10명까지, 서버 동시 실행 30개 한도 때문)
var GB_SESSION_SEC = 7200, GB_GRACE_MS = 180000, GB_KEEP_SEC = 21600;
var GB_RATE_SHEET = '손님별점', GB_RATE_HEAD = ['날짜', '시각', '기사', '노선', '방면', '차량', '최종 별점', '누른 횟수', '누른 순서', '이용번호'];
var GB_MSG_SHEET = '손님한마디', GB_MSG_HEAD = ['날짜', '시각', '기사', '노선', '차량', '내용'];
var GB_DAY_SHEET = '손님하루기록', GB_DAY_HEAD = ['날짜', '기사', '노선', 'QR 이용자 수', '별점 준 손님 수', '평균 별점'];

var GB_INFO_SHEET = '손님기사정보', GB_INFO_HEAD = ['기사', '자격증번호', '취득일', '사진', '등록일시'];

function gbList_() { try { var a = JSON.parse(PropertiesService.getScriptProperties().getProperty('GB_LIST') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function gbDrivers_() { return [GB_OWNER].concat(gbList_().filter(function (n) { return n !== GB_OWNER; })); }
function gbGet_(k) { try { return JSON.parse(CacheService.getScriptCache().get(k) || 'null'); } catch (e) { return null; } }
function gbPut_(k, v, sec) { CacheService.getScriptCache().put(k, JSON.stringify(v), sec); }
function gbLocked_(fn) { var l = LockService.getScriptLock(); l.waitLock(8000); try { return fn(); } finally { l.releaseLock(); } }
function gbRunning_(st) { return !!st && Date.now() - st.seen <= GB_GRACE_MS; }
// 손님이 고를 수 있는 정류장의 바로 앞 번호. 라이브 모드 = 지금 정류장, 메인 화면(위치 모름) = -1(노선의 모든 정류장, 사용자 지시)
function gbAt_(st) { return st.main ? -1 : st.idx; }
// 아직 유효한 하차 등록인가. r.m = 메인 화면일 때 한 등록(방면을 모르므로 정류장 이름만 뜻이 있다)
function gbAlive_(r, st) { return r.t === st.trip && (st.main && !!r.m || st.idx === null || r.i > st.idx); }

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
    return p.action === 'guest_act' ? gbAct_(sid, s, st, p)
      : p.info ? { ok: true, view: gbView_(sid, s, st), info: gbInfo_(s.d) } : { ok: true, view: gbView_(sid, s, st) };
  } catch (e) { return { ok: false, why: 'fail' }; }
}

function gbOpen_(q) {
  if (q.length < 20) return { ok: false, view: { mode: 'off' } };
  var props = PropertiesService.getScriptProperties();
  var d = gbDrivers_().filter(function (n) { return props.getProperty('GB_TOKEN_' + n) === q; })[0];
  var st = d ? gbGet_('gb_st_' + d) : null;
  if (!gbRunning_(st)) return { ok: false, view: { mode: 'off' } };
  var n = Number(gbGet_('gb_open_' + d) || 0);
  if (n >= 100) return { ok: false, why: 'fail' };           // 10분에 100명까지
  gbPut_('gb_open_' + d, n + 1, 600);
  var sid = Utilities.getUuid().replace(/-/g, ''), s = { d: d, at: Date.now(), r: [], m: 0 };
  gbPut_('gb_s_' + sid, s, GB_SESSION_SEC);
  try { gbLocked_(function () { gbDay_(gbNow_()[0], d, st.route, true); }); } catch (e) { }
  return { ok: true, sid: sid, view: gbView_(sid, s, st), info: gbInfo_(d) };
}

function gbView_(sid, s, st) {
  var r = (gbGet_('gb_rq_' + s.d) || {})[sid], live = !!r && r.t === st.trip, at = gbAt_(st), has = at !== null;
  return {
    mode: 'ride', route: st.route, dir: st.dir, bus: st.bus, stops: st.stops, end: st.end, idx: at, trip: st.trip, main: !!st.main,
    req: live && gbAlive_(r, st) ? r.i : null, say: live && has && !st.main && at === r.i ? 'arrive' : '', rate: s.r.length ? s.r[s.r.length - 1] : 0
  };
}

function gbSaveSession_(sid, s) { gbPut_('gb_s_' + sid, s, Math.max(1, Math.round(GB_SESSION_SEC - (Date.now() - s.at) / 1000))); }

function gbAct_(sid, s, st, p) {
  var no = function (why) { return { ok: false, why: why, view: gbView_(sid, s, st) }; };
  if (p.act === 'stop' || p.act === 'cancel') {
    var i = p.stop, at = gbAt_(st);
    if (p.act === 'stop' && !(typeof i === 'number' && i % 1 === 0 && at !== null && i > at && i <= st.end && p.trip === st.trip)) return no('passed');
    gbLocked_(function () {
      var all = gbGet_('gb_rq_' + s.d) || {}, keep = {};
      Object.keys(all).forEach(function (k) { if (all[k].t === st.trip && k !== sid) keep[k] = all[k]; });
      if (p.act === 'stop') keep[sid] = st.main ? { i: i, t: st.trip, m: 1 } : { i: i, t: st.trip };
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

// 하루 기록: 시트 '손님하루기록'에 날짜·기사·노선마다 한 줄. QR 이용자 수와 별점(준 손님 수·평균) (잠금 안에서만 부른다)
function gbDay_(date, d, route, open, rate) {
  var sh = gbSheet_(GB_DAY_SHEET, GB_DAY_HEAD), last = sh.getLastRow(), from = Math.max(2, last - 299), i;
  if (last >= 2) {
    var v = sh.getRange(from, 1, last - from + 1, 6).getDisplayValues();
    for (i = v.length - 1; i >= 0; i--) if (v[i][0] === date && v[i][1] === d && v[i][2] === route) {
      if (open) sh.getRange(from + i, 4, 1, 1).setValues([[Number(v[i][3]) + 1]]);
      if (rate) sh.getRange(from + i, 5, 1, 2).setValues([rate]);
      return;
    }
  }
  var r = last + 1;
  sh.getRange(r, 1, 1, 3).setNumberFormat('@');
  sh.getRange(r, 1, 1, 6).setValues([[date, d, route, open ? 1 : 0].concat(rate || [0, ''])]);
}
// 손님의견 화면(본인 것만): rates = {날짜: [1점 명수..5점 명수]}, use = {날짜: QR 이용자 수}, msgs = 최신순 [날짜, 시각, 노선, 내용] 200개까지
function gbReport_(d) {
  var ss = SpreadsheetApp.openById(SHEET_ID), rates = {}, use = {}, msgs = [];
  var rows = function (name, w) { var sh = ss.getSheetByName(name), last = sh ? sh.getLastRow() : 0; return last < 2 ? [] : sh.getRange(2, 1, last - 1, w).getDisplayValues(); };
  rows(GB_RATE_SHEET, 7).forEach(function (r) {
    var n = Number(r[6]);
    if (r[2] === d && n >= 1 && n <= 5) { if (!rates[r[0]]) rates[r[0]] = [0, 0, 0, 0, 0]; rates[r[0]][n - 1]++; }
  });
  rows(GB_DAY_SHEET, 4).forEach(function (r) { if (r[1] === d) use[r[0]] = (use[r[0]] || 0) + Number(r[3]); });
  rows(GB_MSG_SHEET, 6).forEach(function (r) { if (r[2] === d) msgs.push([r[0], r[1], r[3], r[5].trim()]); });
  return { success: true, rates: rates, use: use, msgs: msgs.reverse().slice(0, 200) };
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
    for (var i = ids.length - 1; i >= 0; i--) if (ids[i][0] === sid) {
      sh.getRange(from + i, 7, 1, 3).setValues([v]);
      var o = sh.getRange(from + i, 1, 1, 4).getDisplayValues()[0];
      return gbDayRate_(sh, o[0], s.d, o[3]);
    }
  }
  var now = gbNow_();
  gbAppend_(GB_RATE_SHEET, GB_RATE_HEAD, [now[0], now[1], s.d, st.route, st.dir, st.bus].concat(v, [sid]));
  gbDayRate_(sh, now[0], s.d, st.route);
}
function gbDayRate_(sh, date, d, route) {
  try {
    var last = sh.getLastRow(), from = Math.max(2, last - 999), n = 0, sum = 0;
    sh.getRange(from, 1, last - from + 1, 7).getDisplayValues().forEach(function (r) { if (r[0] === date && r[2] === d && r[3] === route) { n++; sum += Number(r[6]); } });
    gbDay_(date, d, route, false, [n, Math.round(sum / n * 100) / 100]);
  } catch (e) { }
}

// ---------- 기사 정보(손님 화면 맨 위 카드): 시트 '손님기사정보'에 기사 한 명당 한 줄 ----------
function gbInfoRow_(sh, d) {
  var last = sh.getLastRow(), i;
  if (last >= 2) { var v = sh.getRange(2, 1, last - 1, 1).getDisplayValues(); for (i = 0; i < v.length; i++) if (v[i][0] === d) return i + 2; }
  return 0;
}
// 유재필은 등록한 줄이 없으면 이름만 준다(사진·번호는 bus.html 안에 있음)
function gbInfo_(d) {
  var c = gbGet_('gb_p_' + d);
  if (c) return c;
  var sh = gbSheet_(GB_INFO_SHEET, GB_INFO_HEAD), r = gbInfoRow_(sh, d), o = { name: d };
  if (r) { var v = sh.getRange(r, 1, 1, 4).getDisplayValues()[0]; o.no = v[1]; o.date = v[2]; o.photo = v[3]; }
  gbPut_('gb_p_' + d, o, GB_KEEP_SEC);
  return o;
}
function gbToken_(d) {      // 개인 QR 번호: 공개 저장소에 적지 않고 서버에서 만들어 보관
  var props = PropertiesService.getScriptProperties(), k = 'GB_TOKEN_' + d, t = props.getProperty(k);
  if (!t) { t = Utilities.getUuid().replace(/-/g, ''); props.setProperty(k, t); }
  return t;
}
function gbSaveInfo_(d, p) {
  var no = String(p.no || '').trim(), date = String(p.date || ''), photo = String(p.photo || '');
  if (!/^\d{8,12}$/.test(no)) return { success: false, message: '자격증번호를 숫자로만 넣어 주세요.' };
  if (!/^(19|20)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)) return { success: false, message: '자격취득일을 골라 주세요.' };
  if (photo.length > 45000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/]{500,}={0,2}$/.test(photo)) return { success: false, message: '사진을 다시 골라 주세요.' };
  return gbLocked_(function () {
    var list = gbList_();
    if (d !== GB_OWNER && list.indexOf(d) < 0) {
      if (gbDrivers_().length >= GB_MAX) return { success: false, message: '지금은 등록할 수 있는 인원이 찼습니다. 유재필 기사에게 알려 주세요.' };
      list.push(d);
    }
    var sh = gbSheet_(GB_INFO_SHEET, GB_INFO_HEAD), row = [d, no, date, photo, gbNow_().join(' ')], r = gbInfoRow_(sh, d);
    if (r) sh.getRange(r, 1, 1, 5).setValues([row]); else gbAppend_(GB_INFO_SHEET, GB_INFO_HEAD, row);
    PropertiesService.getScriptProperties().setProperty('GB_LIST', JSON.stringify(list));
    CacheService.getScriptCache().remove('gb_p_' + d);
    return { success: true, token: gbToken_(d) };
  });
}
// 그만 쓰기·탈퇴: 사진과 번호를 지우고 QR을 닫는다. QR 번호는 남겨서 다시 등록하면 인쇄해 둔 QR을 그대로 쓴다(탈퇴면 번호도 지움)
function gbForget_(d, token) {
  var props = PropertiesService.getScriptProperties(), c = CacheService.getScriptCache(), sh = gbSheet_(GB_INFO_SHEET, GB_INFO_HEAD), r = gbInfoRow_(sh, d);
  props.setProperty('GB_LIST', JSON.stringify(gbList_().filter(function (n) { return n !== d; })));
  if (r) sh.getRange(r, 1, 1, 5).setValues([['', '', '', '', '']]);
  if (token) props.deleteProperty('GB_TOKEN_' + d);
  ['gb_p_', 'gb_st_', 'gb_rq_'].forEach(function (k) { c.remove(k + d); });
}

// ---------- 기사(로그인함) ----------
function guestBellDriver_(viewer, p) {
  if (!p || ['guest_sync', 'guest_token', 'guest_report', 'guest_profile', 'guest_save', 'guest_off'].indexOf(p.action) < 0) return null;
  if (!viewer || viewer.userType === 'family' || authIsDemo_(viewer)) return { success: false, error: 'forbidden', message: '기사님만 쓸 수 있습니다.' };
  var d = viewer.name, on = gbDrivers_().indexOf(d) >= 0;
  // myqr.html: 로그인한 기사 누구나 본인 것만 등록·확인·그만 쓰기
  if (p.action === 'guest_profile') return on ? { success: true, on: true, info: gbInfo_(d), token: gbToken_(d) } : { success: true, on: false, info: { name: d } };
  if (p.action === 'guest_save') return gbSaveInfo_(d, p);
  if (p.action === 'guest_off') {
    if (d === GB_OWNER) return { success: false, message: '관리자 QR은 끌 수 없습니다.' };
    gbLocked_(function () { gbForget_(d, false); });
    return { success: true };
  }
  if (!on) return { success: false, error: 'forbidden' };
  if (p.action === 'guest_report') return gbReport_(d);
  if (p.action === 'guest_token') return { success: true, token: gbToken_(d) };
  var st = gbGet_('gb_st_' + d), trip = String(p.trip || '').slice(0, 80), idx = typeof p.idx === 'number' ? p.idx : null, main = !!p.main;
  if (!trip) return { success: false, error: 'no trip' };
  // 다른 폰·창에서 라이브 모드를 쓰는 중이면 메인 화면 신호는 무시한다
  if (main && st && st.liveAt && Date.now() - st.liveAt < 20000) return { success: true, pend: [] };
  if (!st || st.trip !== trip) {
    if (!Array.isArray(p.stops) || !p.stops.length || p.stops.length > 300) return { success: true, need: true, pend: [] };
    st = { trip: trip, idx: null, stops: p.stops.map(function (x) { return String(x).slice(0, 60); }) };
  }
  st.route = String(p.route || '').slice(0, 20); st.bus = String(p.bus || '').slice(0, 10);
  if (idx !== null && idx >= 0 && idx < st.stops.length) st.idx = idx;
  var end = Number(p.end); st.end = end > 0 && end < st.stops.length ? end : st.stops.length - 1;
  st.dir = main ? '' : st.stops[st.end]; st.seen = Date.now(); st.main = main;
  if (!main) st.liveAt = st.seen;
  gbPut_('gb_st_' + d, st, GB_KEEP_SEC);
  var rq = gbGet_('gb_rq_' + d) || {}, pend = [];
  if (!main && st.idx !== null && Object.keys(rq).some(function (k) { return rq[k].m; })) rq = gbToLive_(d, st);
  Object.keys(rq).forEach(function (k) { var r = rq[k]; if (gbAlive_(r, st) && pend.indexOf(r.i) < 0) pend.push(r.i); });
  return { success: true, pend: pend };
}
// 라이브 모드를 켜면 메인 화면 때 받은 등록을 이번 방면에서 이름이 같은 앞쪽 정류장으로 맞춘다(없으면 지운다)
function gbToLive_(d, st) {
  return gbLocked_(function () {
    var all = gbGet_('gb_rq_' + d) || {}, keep = {};
    Object.keys(all).forEach(function (k) {
      var r = all[k], j;
      if (!r.m) { keep[k] = r; return; }
      if (r.t !== st.trip) return;
      for (j = st.idx + 1; j <= st.end; j++) if (st.stops[j] === st.stops[r.i]) { keep[k] = { i: j, t: r.t }; return; }
    });
    gbPut_('gb_rq_' + d, keep, GB_KEEP_SEC);
    return keep;
  });
}
