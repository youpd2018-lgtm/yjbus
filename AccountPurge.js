// ================================================================
// 🧹 [탈퇴한 사용자 자료 삭제] AccountPurge.js  (2026-12-22 사용자 지시: 탈퇴 후 30일 안에 모두 삭제)
// - 탈퇴(본인)·삭제(관리자)하고 PURGE_AFTER_DAYS일이 지나면 그 사람의 메모·고친 근무·알림 토큰·운행/사용 기록·탈퇴 기록을 지운다.
// - 트리거 없이 동작: 누군가 앱을 쓸 때 6시간에 한 번 확인한다. 그래서 30일보다 여유 있게 25일로 둔다.
// - 그사이 같은 이름으로 다시 가입했으면 자료는 두고 탈퇴 기록만 지운다.
// - 줄을 없애지 않고 내용만 비운다(다른 저장과 겹쳐도 엉뚱한 줄에 쓰이지 않게).
// ================================================================
var PURGE_AFTER_DAYS = 25;
var PURGE_START_MS = Date.parse('2026-12-22T00:00:00+09:00');   // 이 기능 전에 탈퇴한 사람은 이날부터 센다

function purgeDue_(entry, nowMs) {
  var t = Date.parse(String((entry && entry.deletedAt) || '').replace(' ', 'T') + '+09:00');
  if (isNaN(t) || t < PURGE_START_MS) t = PURGE_START_MS;
  return nowMs - t >= PURGE_AFTER_DAYS * 86400000;
}

// 로그인 확인이 끝난 요청에서 부른다. 실패해도 앱 동작을 막지 않는다
function purgeMaybe_() {
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get('purge_checked')) return;
    cache.put('purge_checked', '1', 21600);
    purgeRun_(Date.now());
  } catch (e) { Logger.log('❌ purgeMaybe_ 오류: ' + e); }
}

function purgeRun_(nowMs) {
  var keys = [AUTH_DELETED_KEY, AUTH_DELETED_ADMIN_KEY];
  var read = function (k) { try { var a = JSON.parse(String(loadKeyFromServer(k) || '[]')); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  var isDue = function (x) { return purgeDue_(x, nowMs); };
  if (!keys.some(function (k) { return read(k).some(isDue); })) return [];
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) { CacheService.getScriptCache().remove('purge_checked'); return []; }
  try {
    var users = authReadUsers_();
    if (!users.length) return [];   // 사용자 목록을 못 읽었으면 아무것도 지우지 않는다
    var logs = keys.map(read), due = {}, waiting = {}, gone = [];
    logs.forEach(function (list) { list.forEach(function (x) { if (x && x.name) (isDue(x) ? due : waiting)[x.name] = true; }); });
    Object.keys(due).forEach(function (n) {
      if (waiting[n] || n === AUTH_ADMIN_NAME || users.some(function (u) { return u && u.name === n; })) return;
      gone.push(n);
    });
    if (gone.length) purgeData_(gone);
    keys.forEach(function (k, i) {
      var left = logs[i].filter(function (x) { return !isDue(x); });
      if (left.length !== logs[i].length) saveToServer(k, JSON.stringify(left));
    });
    return gone;
  } finally { lock.releaseLock(); }
}

// 한 시트에서 조건에 맞는 줄의 내용만 비운다
function purgeRows_(sheet, test) {
  if (!sheet) return;
  var vals = sheet.getDataRange().getDisplayValues();
  for (var i = 0; i < vals.length; i++) {
    if (test(vals[i], i)) sheet.getRange(i + 1, 1, 1, vals[i].length).clearContent();
  }
}

function purgeData_(names) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var has = {};
  names.forEach(function (n) { has[n] = true; });
  // 앱 저장 자료(메모·고친 근무)와 알림 토큰
  purgeRows_(ss.getSheetByName('DB'), function (r) {
    var k = String(r[0] || '');
    return names.some(function (n) { return k.indexOf('jpil_user_' + n + '_') === 0 || k.indexOf('fcm_' + n + '_') === 0; });
  });
  names.forEach(function (n) { gbForget_(n, true); });   // 손님 하차벨 QR·사진·자격증번호 (GuestBell.js)
  // 이름 칸이 있는 기록 시트: [시트 이름, 이름 칸(0부터)]
  [['운행상태', 1], ['정류장습관', 1], ['운행습관', 1], ['사용기록', 1], ['색선택', 2], ['문의', 2], ['손님별점', 2], ['손님한마디', 2], ['손님하루기록', 1]].forEach(function (s) {
    purgeRows_(ss.getSheetByName(s[0]), function (r, i) { return i > 0 && has[String(r[s[1]] || '').trim()] === true; });
  });
  // 함께 쓰는 메모는 내용은 두고 글쓴이 이름만 지운다(이력 줄은 '시각|대상|이름' 꼴의 키에도 이름이 있다)
  var board = ss.getSheetByName('BOARD_DB');
  if (board) board.getDataRange().getDisplayValues().forEach(function (r, i) {
    if (i < 1) return;
    // 개인 메모와 그 이력은 내용까지 지운다
    if (names.some(function (n) { return String(r[2] || '').indexOf('jpil_user_' + n + '_') >= 0; })) { board.getRange(i + 1, 1, 1, r.length).clearContent(); return; }
    if (has[String(r[3] || '').trim()]) board.getRange(i + 1, 4).setValue('');
    var k = String(r[2] || '').split('|');
    if (k.length === 3 && has[k[2].trim()]) board.getRange(i + 1, 3).setValue(k[0] + '|' + k[1] + '|');
  });
  // 오늘의 한마디("내용 [이름 기사]" 꼴)와 관리자가 지운 한마디: 그 사람이 쓴 것만 뺀다
  ['latest_colleague_msg', REPORT_REMOVED_KEY].forEach(function (k) {
    var msgs = reportReadList_(k), left = msgs.filter(function (m) { return !has[reportAuthor_(m)]; });
    if (left.length !== msgs.length) saveToServer(k, JSON.stringify(left));
  });
  // 신고 기록: 그 사람 글에 대한 신고는 지우고, 그 사람이 보낸 신고는 이름만 지운다
  var reps = reportReadList_(REPORT_KEY);
  if (reps.some(function (x) { return has[x.by] || has[x.author]; })) {
    saveToServer(REPORT_KEY, JSON.stringify(reps.filter(function (x) { return !has[x.author]; }).map(function (x) { if (has[x.by]) x.by = '탈퇴한 사용자'; return x; })));
  }
}
