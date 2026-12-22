// ================================================================
// 💬 [문의 · 오류 제보] Inquiry.js  (2026-12-23 사용자 지시, 가족 사용자도 사용)
// - 사용자가 보낸 글과 관리자(유재필) 답장을 시트 '문의'에 한 줄씩 쌓는다. 문의 하나 = '묶음' 번호가 같은 글들.
// - 본인은 자기 문의만, 관리자는 모든 문의를 본다. 이름은 요청 값이 아니라 로그인한 사람의 이름을 쓴다.
// - 새 문의는 관리자에게, 답장은 문의한 기사에게 푸시. 가족은 푸시가 없어 앱의 빨간 점으로만 안다.
// - 상태(문의마다): 마지막 글이 사용자 글이면 '새 글', 관리자 글이면 '답변함', 관리자가 [해결]을 누르면 '해결'(다시 쓰면 '새 글').
// ================================================================
var INQ_SHEET = '문의';
var INQ_HEAD = ['번호', '시각', '이름', '구분', '보낸 사람', '종류', '내용', '해결', '읽음', '폰 정보', '묶음'];
var INQ_KINDS = ['오류', '건의', '하고 싶은 말'];
var INQ_MAX_PER_10MIN = 10;
var INQ_MAX_LIST = 600;   // 관리자 화면에 보내는 최근 글 수

function inqSheet_(create) {
  var ss = SpreadsheetApp.openById(SHEET_ID), sh = ss.getSheetByName(INQ_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(INQ_SHEET);
    sh.getRange(1, 1, 1, INQ_HEAD.length).setValues([INQ_HEAD]);
    sh.setFrozenRows(1);
  }
  return sh;
}

// 시트가 수식으로 알아듣지 않게 앞에 빈칸을 둔다(읽을 때 다시 뗀다)
function inqSafe_(s) { s = String(s || ''); return /^[=+\-@']/.test(s) ? ' ' + s : s; }

// 글마다 root(그 글이 속한 문의의 번호)를 채워 돌려준다.
// '묶음' 칸이 빈 옛 글: 사용자 글은 저마다 새 문의, 관리자 글은 그 사람의 바로 앞 문의에 붙인다
function inqRead_() {
  var sh = inqSheet_(false);
  if (!sh) return [];
  var last = {};
  return sh.getDataRange().getDisplayValues().map(function (r, i) {
    return { row: i + 1, id: r[0], at: r[1], name: r[2], type: r[3], from: r[4], kind: r[5], text: String(r[6] || '').trim(), done: r[7] === 'Y', seen: r[8] === 'Y', info: String(r[9] || '').trim(), root: String(r[10] || '') };
  }).filter(function (m) { return m.row > 1 && m.id; }).map(function (m) {
    var k = m.type + '|' + m.name;
    if (!m.root) m.root = (m.from === '관리자' && last[k]) || m.id;
    if (m.root === m.id) last[k] = m.id;
    return m;
  });
}
function inqMine_(m, viewer) { return m.name === viewer.name && m.type === (viewer.userType === 'family' ? '가족' : '기사'); }
function inqOut_(m) { return { id: m.id, root: m.root, at: m.at, admin: m.from === '관리자', kind: m.kind, text: m.text, done: m.done, seen: m.seen }; }

// 잠금을 잡은 상태에서 부른다. root 가 없으면 새 문의
function inqAppend_(o) {
  var sh = inqSheet_(true);
  if (sh.getRange(1, 11).getValue() !== INQ_HEAD[10]) sh.getRange(1, 11).setValue(INQ_HEAD[10]);   // 처음 만든 시트에는 '묶음' 칸이 없었다
  var id = 'q' + Date.now() + Math.floor(Math.random() * 1000);
  sh.getRange(sh.getLastRow() + 1, 1, 1, INQ_HEAD.length).setNumberFormat('@').setValues([[
    id, Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'), o.name, o.type, o.from, o.kind || '', inqSafe_(o.text), '', '', inqSafe_(o.info), o.root || id
  ]]);
  return id;
}

// root 를 주면 내 문의에 이어서 쓰기, 없으면 새 문의
function inqSave_(viewer, p) {
  var text = String(p.text || '').trim().slice(0, 1000), root = String(p.root || '');
  if (!text) return { success: false, message: '내용을 써 주세요.' };
  var cache = CacheService.getScriptCache(), ck = 'inq_' + viewer.name, cnt = Number(cache.get(ck) || 0);
  if (cnt >= INQ_MAX_PER_10MIN) return { success: false, message: '너무 많이 보냈습니다. 10분 뒤에 다시 해 주세요.' };
  cache.put(ck, String(cnt + 1), 600);
  var kind = INQ_KINDS.indexOf(p.kind) >= 0 ? p.kind : INQ_KINDS[2];
  var id = reportLocked_(function () {
    if (root && !inqRead_().some(function (m) { return m.id === root && m.root === root && inqMine_(m, viewer); })) return '';
    return inqAppend_({
      name: viewer.name, type: viewer.userType === 'family' ? '가족' : '기사', from: '사용자', kind: root ? '' : kind, text: text, root: root,
      info: !root && kind === '오류' ? String(p.info || '').trim().slice(0, 400) : ''
    });
  });
  if (!id) return { success: false, message: '이어서 쓸 문의를 찾지 못했습니다.' };
  try { pushNotifyAdmin_(root ? '문의에 이어서 쓴 글' : '새 문의 (' + kind + ')', viewer.name + ' 님이 문의를 보냈습니다. 관리자 메뉴의 [문의]에서 확인해 주세요.'); } catch (e) { }
  return { success: true, id: id };
}

// peek=1 이면 안 읽은 답장 수(관리자는 답을 기다리는 문의 수)만, 아니면 내 문의 전체
function inqGet_(viewer, p) {
  var all = inqRead_();
  if (String(p.peek || '') !== '1') return { success: true, messages: all.filter(function (m) { return inqMine_(m, viewer); }).map(inqOut_) };
  if (authIsAdmin_(viewer)) {
    var last = {};
    all.forEach(function (m) { last[m.root] = m; });
    return { success: true, unread: Object.keys(last).filter(function (k) { return last[k].from !== '관리자' && !last[k].done; }).length };
  }
  return { success: true, unread: all.filter(function (m) { return inqMine_(m, viewer) && m.from === '관리자' && !m.seen; }).length };
}

// 내가 연 문의의 답장을 읽음으로 표시
function inqSee_(viewer, p) {
  var sh = inqSheet_(false);
  inqRead_().forEach(function (m) {
    if (m.root === String(p.root || '') && inqMine_(m, viewer) && m.from === '관리자' && !m.seen) sh.getRange(m.row, 9).setValue('Y');
  });
  return { success: true };
}

function inqAdminList_(viewer) {
  if (!authIsAdmin_(viewer)) return { success: false, message: '관리자만 할 수 있습니다.' };
  return {
    success: true, inquiries: inqRead_().slice(-INQ_MAX_LIST).map(function (m) {
      var o = inqOut_(m); o.name = m.name; o.type = m.type; o.info = m.info; return o;
    })
  };
}

function inqAdminReply_(viewer, p) {
  if (!authIsAdmin_(viewer)) return { success: false, message: '관리자만 할 수 있습니다.' };
  var text = String(p.text || '').trim().slice(0, 1000), root = String(p.root || ''), to = null;
  if (!text) return { success: false, message: '답장을 써 주세요.' };
  var id = reportLocked_(function () {
    to = inqRead_().filter(function (m) { return m.id === root && m.from !== '관리자'; })[0];
    return to ? inqAppend_({ name: to.name, type: to.type, from: '관리자', text: text, root: to.root }) : '';
  });
  if (!id) return { success: false, message: '답장할 문의를 찾지 못했습니다. 앱을 껐다 켠 뒤 다시 해 주세요.' };
  var sent = 0;
  if (to.type === '기사') {
    try { sent = pushNotifyDriver_(to.name, { title: '문의에 답장이 왔어요', body: '설정의 [문의 · 오류 제보]에서 확인해 주세요.', tag: 'inquiry-' + id, ttl: 259200 }); } catch (e) { }
  }
  return { success: true, id: id, notified: sent };
}

// 화면에서 본 마지막 글(lastId)까지만 해결로 한다. 그 뒤에 이어서 쓴 글이 있으면 '새 글'로 남는다
function inqAdminDone_(viewer, p) {
  if (!authIsAdmin_(viewer)) return { success: false, message: '관리자만 할 수 있습니다.' };
  return reportLocked_(function () {
    var list = inqRead_().filter(function (m) { return m.root === String(p.root || ''); });
    var end = list.map(function (m) { return m.id; }).indexOf(String(p.lastId || ''));
    if (end < 0) return { success: false, message: '문의를 찾지 못했습니다. 앱을 껐다 켠 뒤 다시 해 주세요.' };
    var sh = inqSheet_(false);
    list.slice(0, end + 1).forEach(function (m) { if (!m.done) sh.getRange(m.row, 8).setValue('Y'); });
    return { success: true };
  });
}

// Auth.js 의 authHandle_ 에서 부른다. 해당 없으면 null
function inquiryHandle_(p, viewer) {
  if (!viewer) return null;
  switch (String(p.action || '')) {
    case 'save_inquiry': return inqSave_(viewer, p);
    case 'get_inquiry': return inqGet_(viewer, p);
    case 'see_inquiry': return inqSee_(viewer, p);
    case 'admin_list_inquiry': return inqAdminList_(viewer);
    case 'admin_reply_inquiry': return inqAdminReply_(viewer, p);
    case 'admin_done_inquiry': return inqAdminDone_(viewer, p);
    default: return null;
  }
}
