// ================================================================
// 🚨 [신고 · 차단] ContentReport.js  (2026-12-22 사용자 지시)
// - 구글 플레이 정책: 동료끼리 글을 나누는 앱은 앱 안에서 글·사람·AI 답변을 신고할 수 있어야 한다.
// - 신고는 DB 의 yeongjong_reports 에 쌓이고 관리자에게만 보인다. 관리자는 한마디 지우기 / 글쓰기 막기 / 확인 완료를 한다.
// - 글쓰기 막기: 사용자 기록의 noWrite. 오늘의 한마디와 함께 보는 메모(노선·교대)를 못 쓴다. 개인 메모는 그대로 쓸 수 있다.
// - '내 화면에서 숨기기'는 앱(js/script_report.js)이 하고, 여기서는 다루지 않는다.
// ================================================================
var REPORT_KEY = 'yeongjong_reports';
var REPORT_REMOVED_KEY = 'yeongjong_removed_msgs';   // 관리자가 지운 한마디. 다른 폰에 남은 옛 목록이 다시 저장돼도 되살아나지 않게 한다
var REPORT_KINDS = { msg: '오늘의 한마디', memo: '함께 보는 메모', ai: '음성 비서 답변' };
var REPORT_REASONS = ['욕설 · 비방', '개인정보가 들어 있음', '틀리거나 위험한 내용'];
var REPORT_MAX_PER_10MIN = 10;

function reportReadList_(key) {
  try { var a = JSON.parse(String(loadKeyFromServer(key) || '[]')); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function reportLocked_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// "내용 [홍길동 기사]" → 홍길동
function reportAuthor_(msg) {
  var m = String(msg || '').match(/\[([^\[\]]+)\]\s*$/);
  return m ? m[1].replace(/\s*(기사|\(가족\))$/, '').trim() : '';
}

// 노선·교대 메모에는 글쓴이가 없어서, 이력에서 마지막으로 고친 사람을 찾는다
function reportMemoWriter_(category, targetKey) {
  try {
    var rows = getOrCreateBoardSheet().getDataRange().getDisplayValues();
    for (var i = rows.length - 1; i >= 1; i--) {
      if (String(rows[i][1]).toUpperCase() === category + '_LOG' && String(rows[i][2]).split('|')[1] === targetKey) return String(rows[i][3] || '');
    }
  } catch (e) { }
  return '';
}

function reportAdd_(viewer, p) {
  var kind = String(p.kind || '');
  var content = String(p.content || '').trim().slice(0, 1500);
  if (!REPORT_KINDS[kind] || !content) return { success: false, message: '신고할 글을 골라 주세요.' };
  var cache = CacheService.getScriptCache(), ck = 'report_' + viewer.name, cnt = Number(cache.get(ck) || 0);
  if (cnt >= REPORT_MAX_PER_10MIN) return { success: false, message: '신고를 너무 많이 보냈습니다. 10분 뒤에 다시 해 주세요.' };
  cache.put(ck, String(cnt + 1), 600);
  var cat = String(p.category || '').toUpperCase(), target = String(p.targetKey || '').slice(0, 40), author = '';
  if (kind === 'msg') author = reportAuthor_(content);
  if (kind === 'memo' && (cat === 'ROUTE' || cat === 'SHIFT')) author = reportMemoWriter_(cat, target);
  var item = {
    id: 'r' + Date.now() + Math.floor(Math.random() * 1000), at: Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
    by: viewer.name, kind: kind, content: content, author: author,
    where: kind === 'memo' ? (cat === 'SHIFT' ? '교대' : '노선') + ' 메모 ' + (target === 'HOLIDAY' ? '휴일' : target) : '',
    reason: REPORT_REASONS.indexOf(p.reason) >= 0 ? p.reason : REPORT_REASONS[0], done: false
  };
  reportLocked_(function () {
    var list = reportReadList_(REPORT_KEY);
    list.unshift(item);
    while (list.length > 1 && JSON.stringify(list).length > AUTH_MAX_VALUE_CHARS - 200) list.pop();
    saveToServer(REPORT_KEY, JSON.stringify(list));
  });
  try { pushNotifyAdmin_('새 신고', REPORT_KINDS[kind] + ' 신고가 들어왔습니다. 설정의 [신고 · 차단]에서 확인해 주세요.'); } catch (e) { }
  return { success: true, id: item.id };
}

function reportAdminList_(viewer) {
  if (!authIsAdmin_(viewer)) return { success: false, message: '관리자만 할 수 있습니다.' };
  return {
    success: true, reports: reportReadList_(REPORT_KEY),
    muted: authReadUsers_().filter(function (u) { return u && u.noWrite; }).map(function (u) { return u.name; })
  };
}

function reportAdminDone_(viewer, id) {
  if (!authIsAdmin_(viewer)) return { success: false, message: '관리자만 할 수 있습니다.' };
  return reportLocked_(function () {
    var list = reportReadList_(REPORT_KEY);
    list.forEach(function (x) { if (x.id === String(id)) x.done = true; });
    saveToServer(REPORT_KEY, JSON.stringify(list));
    return { success: true };
  });
}

// 신고된 한마디 지우기 (함께 보는 메모는 여러 사람 글이 섞여 있어 화면에서 직접 고친다)
function reportAdminRemove_(viewer, id) {
  if (!authIsAdmin_(viewer)) return { success: false, message: '관리자만 할 수 있습니다.' };
  return reportLocked_(function () {
    var list = reportReadList_(REPORT_KEY);
    var hit = list.filter(function (x) { return x.id === String(id) && x.kind === 'msg'; })[0];
    if (!hit) return { success: false, message: '지울 글을 찾지 못했습니다.' };
    var removed = reportReadList_(REPORT_REMOVED_KEY);
    if (removed.indexOf(hit.content) < 0) removed.unshift(hit.content);
    saveToServer(REPORT_REMOVED_KEY, JSON.stringify(removed.slice(0, 30)));
    saveToServer('latest_colleague_msg', reportCleanMsgs_(loadKeyFromServer('latest_colleague_msg')));
    hit.done = true; hit.removed = true;
    saveToServer(REPORT_KEY, JSON.stringify(list));
    return { success: true };
  });
}

function reportAdminMute_(viewer, name, on) {
  if (!authIsAdmin_(viewer)) return { success: false, message: '관리자만 할 수 있습니다.' };
  name = String(name || '').trim();
  if (!name || name === AUTH_ADMIN_NAME) return { success: false, message: '관리자의 글쓰기는 막을 수 없습니다.' };
  return authUpdateUsers_(function (list) {
    var u = list.find(function (x) { return x && x.name === name; });
    if (!u) return { success: false, message: '사용자를 찾지 못했습니다.' };
    if (String(on) === '1') u.noWrite = true; else delete u.noWrite;
    return { success: true, save: true };
  });
}

// 관리자가 지운 한마디를 뺀 목록(JSON 글자). 신고에는 1500자까지만 담기므로 같은 길이로 견준다
function reportCleanMsgs_(value) {
  try {
    var arr = JSON.parse(String(value || '[]'));
    if (!Array.isArray(arr)) return value;
    var removed = reportReadList_(REPORT_REMOVED_KEY);
    return JSON.stringify(arr.filter(function (m) { return removed.indexOf(String(m).trim().slice(0, 1500)) < 0; }));
  } catch (e) { return value; }
}

// 함께 보는 글을 저장하는 요청 확인. 여기서 끝낼 답이 있으면 돌려주고, 아니면 null
function reportWriteGate_(p, viewer) {
  var action = String(p.action || ''), key = String(p.key || '');
  var isMsg = action === 'save_to_server' && key === 'latest_colleague_msg';
  var shared = isMsg || (action === 'save_to_server' && key.indexOf('yeongjong_shared_routememo_') === 0) ||
    ((action === 'save_board_memo' || action === 'save_board_item') && /^(ROUTE|SHIFT)(_LOG)?$/i.test(String(p.category || '').trim()));
  if (shared && viewer.noWrite && !authIsAdmin_(viewer)) return { success: false, error: 'muted', message: '관리자가 글쓰기를 막아 두었습니다. 관리자에게 문의해 주세요.' };
  if (!isMsg) return null;
  if (!authCanWrite_(viewer, key, p.value)) return { success: false, error: 'forbidden' };
  reportLocked_(function () { saveToServer(key, reportCleanMsgs_(p.value)); });
  return { success: true };
}

// 신고 관련 요청 처리 (Auth.js 의 authHandle_ 에서 부른다). 해당 없으면 null
function reportHandle_(p, viewer) {
  if (!viewer) return null;
  switch (String(p.action || '')) {
    case 'report_content': return reportAdd_(viewer, p);
    case 'admin_list_reports': return reportAdminList_(viewer);
    case 'admin_report_done': return reportAdminDone_(viewer, p.id);
    case 'admin_report_remove': return reportAdminRemove_(viewer, p.id);
    case 'admin_mute_user': return reportAdminMute_(viewer, p.name, p.on);
    default: return reportWriteGate_(p, viewer);
  }
}
