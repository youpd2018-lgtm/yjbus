// ================================================================
// 🚨 [신고 · 차단 · 이용 약속] (2026-12-22 사용자 승인 시안)
// - 설정 맨 아래와 '오늘의 한마디' 쓰는 창에서 연다(가족은 설정 화면이 없다). 신고는 서버(ContentReport.js)로 가고 관리자만 본다.
// - 차단 = 그 사람의 한마디를 내 화면에서 숨기기. 숨긴 이름은 내 자료(jpil_user_<이름>_blocked)에 저장한다.
// - 이용 약속은 함께 보는 글을 처음 쓸 때 한 번만 동의받는다(jpil_user_<이름>_terms).
// ================================================================
(function () {
  var REASONS = ['욕설 · 비방', '개인정보가 들어 있음', '틀리거나 위험한 내용'];
  function me() { return String(window.currentDriver || ''); }
  function key(k) { return 'jpil_user_' + me() + '_' + k; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function readArr(k) { try { var a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function save(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { }
    try { google.script.run.withSuccessHandler(function () { }).withFailureHandler(function () { }).saveToServer(k, v); } catch (e) { }
  }
  function author(msg) { var m = String(msg || '').match(/\[([^\[\]]+)\]\s*$/); return m ? m[1].replace(/\s*(기사|\(가족\))$/, '').trim() : ''; }
  function body(msg) { return String(msg || '').replace(/\s*\[[^\[\]]+\]\s*$/, ''); }
  function repaint() { if (typeof renderMessages === 'function') renderMessages(readArr('latest_colleague_msg')); }

  // ── 차단: script_weather_msg.js 가 한마디를 그릴 때 물어본다 ──
  window.ybMsgHidden = function (msg) { var a = author(msg); return !!a && a !== me() && readArr(key('blocked')).indexOf(a) >= 0; };
  function setBlocked(name, on) {
    var a = readArr(key('blocked')).filter(function (n) { return n !== name; });
    if (on) a.push(name);
    save(key('blocked'), JSON.stringify(a));
    repaint();
  }

  // ── 화면 틀 ──
  function close() { var w = document.getElementById('ybReport'); if (w) w.remove(); }
  function sheet(html) {
    close();
    var w = document.createElement('div');
    w.id = 'ybReport';
    w.innerHTML = '<div class="rp-box">' + html + '</div>';
    document.body.appendChild(w);
    return w;
  }
  var TERMS = '동료가 함께 보는 글입니다.<ul><li>욕설, 비방, 차별하는 말을 쓰지 않습니다.</li><li>남의 개인정보를 쓰지 않습니다.</li><li>음란하거나 폭력적인 글을 쓰지 않습니다.</li></ul>어긴 글은 관리자가 지우고, 글쓰기를 막을 수 있습니다.';

  window.openTerms = function () {
    var w = sheet('<h2>이용 약속</h2><div class="rp-text">' + TERMS + '</div><button type="button" class="rp-btn gray" data-x>닫기</button>');
    w.querySelector('[data-x]').onclick = close;
  };
  // 동의했으면 true. 아니면 약속을 보여 주고, 동의하면 next 를 이어서 한다
  window.ybTermsOk = function (next) {
    if (localStorage.getItem(key('terms'))) return true;
    var w = sheet('<h2>이용 약속</h2><div class="rp-text">' + TERMS + '</div><button type="button" class="rp-btn" data-ok>동의하고 글쓰기</button><button type="button" class="rp-btn gray" data-x>취소</button>');
    w.querySelector('[data-x]').onclick = close;
    w.querySelector('[data-ok]').onclick = function () { save(key('terms'), new Date().toISOString().slice(0, 10)); close(); next(); };
    return false;
  };

  // ── 신고할 것 모으기 ──
  function targets() {
    var out = [];
    readArr('latest_colleague_msg').forEach(function (m) {
      var a = author(m);
      if (!String(m || '').trim() || a === me() || a === '영종운수' || window.ybMsgHidden(m)) return;
      out.push({ kind: 'msg', title: '오늘의 한마디', sub: '"' + body(m) + '"' + (a ? ' - ' + a : ''), content: String(m), author: a });
    });
    [['ROUTE', '노선 메모'], ['SHIFT', '교대 메모']].forEach(function (x) {
      try {
        var k = getBoardTargetKey(x[0]), t = String(localStorage.getItem('board_memo_' + x[0] + '_' + k) || '').trim();
        if (t) out.push({ kind: 'memo', title: '동료와 함께 보는 메모', sub: x[1] + ' (' + (k === 'HOLIDAY' ? '휴일' : k) + ') "' + t.slice(0, 40) + (t.length > 40 ? '…' : '') + '"', content: t, category: x[0], targetKey: k });
      } catch (e) { }
    });
    var ai = window.ybLastAi;
    if (ai && ai.a) out.push({ kind: 'ai', title: '음성 비서 답변', sub: '"' + ai.a.slice(0, 60) + (ai.a.length > 60 ? '…' : '') + '"', content: '질문: ' + ai.q + '\n답변: ' + ai.a });
    return out;
  }
  function call(o) {
    return fetch(window.GAS_WEB_APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(o) }).then(function (r) { return r.json(); });
  }
  function fail(res) { alert((res && res.message) || '처리하지 못했습니다. 잠시 뒤 다시 해 주세요.'); }

  window.openReport = function () {
    if (!me()) { alert('로그인 후에 사용할 수 있습니다.'); return; }
    var list = targets(), pick = 0, why = 0, blocked = readArr(key('blocked'));
    var html = '<h2>신고 · 차단</h2>';
    if (me() === '유재필' && !(typeof isFamilyUser !== 'undefined' && isFamilyUser)) html += '<button type="button" class="rp-btn gray" data-admin style="margin:0 0 14px;">받은 신고 보기 (관리자)</button>';
    html += '<div class="rp-label">무엇을 신고하나요?</div>';
    html += list.length ? list.map(function (t, i) { return '<button type="button" class="rp-opt" data-t="' + i + '"><b>' + esc(t.title) + '</b><span>' + esc(t.sub) + '</span></button>'; }).join('')
      : '<div class="rp-empty">지금 신고할 글이나 음성 비서 답변이 없습니다.</div>';
    if (list.length) {
      html += '<div class="rp-label">까닭</div>' + REASONS.map(function (r, i) { return '<button type="button" class="rp-opt" data-r="' + i + '"><b>' + r + '</b></button>'; }).join('');
      html += '<label class="rp-opt rp-check"><input type="checkbox" id="rpBlock">이 사람의 글을 내 화면에서 숨기기 (차단)</label>';
      html += '<button type="button" class="rp-btn" data-send>신고 보내기</button>';
    }
    if (blocked.length) html += '<div class="rp-label">숨긴 사람</div>' + blocked.map(function (n) { return '<div class="rp-row"><span>' + esc(n) + '</span><button type="button" data-un="' + esc(n) + '">다시 보기</button></div>'; }).join('');
    html += '<button type="button" class="rp-btn gray" data-x>닫기</button>';
    var w = sheet(html);
    function paint() {
      w.querySelectorAll('[data-t]').forEach(function (b, i) { b.classList.toggle('on', i === pick); });
      w.querySelectorAll('[data-r]').forEach(function (b, i) { b.classList.toggle('on', i === why); });
      var has = !!list[pick].author;
      w.querySelector('.rp-check').style.display = has ? '' : 'none';
      if (!has) w.querySelector('#rpBlock').checked = false;
    }
    w.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t) { pick = +b.dataset.t; paint(); }
      else if (b.dataset.r) { why = +b.dataset.r; paint(); }
      else if (b.hasAttribute('data-x')) close();
      else if (b.hasAttribute('data-admin')) openAdmin();
      else if (b.dataset.un) { setBlocked(b.dataset.un, false); window.openReport(); }
      else if (b.hasAttribute('data-send')) {
        var t = list[pick], hide = !!t.author && w.querySelector('#rpBlock').checked;
        b.disabled = true; b.textContent = '보내는 중…';
        if (hide) setBlocked(t.author, true);   // 숨기기는 이 폰에서 바로 한다(전송이 실패해도 숨긴 것은 그대로)
        call({ action: 'report_content', kind: t.kind, content: t.content, category: t.category || '', targetKey: t.targetKey || '', reason: REASONS[why] }).then(function (res) {
          // id 가 없으면 서버가 신고를 모르는 옛 버전이다. 보낸 것으로 알리지 않는다
          if (!res || !res.success || !res.id) { b.disabled = false; b.textContent = '신고 보내기'; fail(res); return; }
          close();
          alert('신고를 보냈습니다. 관리자가 확인합니다.' + (hide ? '\n' + t.author + ' 님의 글은 이제 보이지 않습니다.' : ''));
        }).catch(function () { b.disabled = false; b.textContent = '신고 보내기'; alert('서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.'); });
      }
    };
    if (list.length) paint();
  };

  // ── 관리자: 받은 신고 ──
  function openAdmin() {
    var w = sheet('<h2>받은 신고</h2><div class="rp-empty">불러오는 중…</div>');
    call({ action: 'admin_list_reports' }).then(function (res) {
      if (!document.body.contains(w)) return;
      if (!res || !Array.isArray(res.reports)) { close(); fail(res); return; }
      var muted = res.muted || [], K = { msg: '오늘의 한마디', memo: '함께 보는 메모', ai: '음성 비서 답변' };
      var html = '<h2>받은 신고</h2>' + (res.reports.length ? '' : '<div class="rp-empty">받은 신고가 없습니다.</div>');
      res.reports.forEach(function (x) {
        html += '<div class="rp-card' + (x.done ? ' done' : '') + '"><b>' + esc(x.where || K[x.kind] || '') + ' · ' + esc(x.reason) + '</b><p>' + esc(x.content) + '</p><span>' + esc(x.at) + ' · 신고한 사람 ' + esc(x.by) +
          (x.author ? ' · ' + (x.kind === 'memo' ? '마지막으로 고친 사람 ' : '글쓴이 ') + esc(x.author) : '') + (x.removed ? ' · 글 지움' : (x.done ? ' · 확인 완료' : '')) + '</span><div class="rp-acts">' +
          (x.kind === 'msg' && !x.removed ? '<button type="button" data-a="admin_report_remove" data-id="' + esc(x.id) + '">글 지우기</button>' : '') +
          (x.author && x.author !== '유재필' && muted.indexOf(x.author) < 0 ? '<button type="button" data-a="admin_mute_user" data-on="1" data-n="' + esc(x.author) + '">글쓰기 막기</button>' : '') +
          (x.done ? '' : '<button type="button" data-a="admin_report_done" data-id="' + esc(x.id) + '">확인 완료</button>') + '</div>' +
          (x.kind === 'memo' && !x.done ? '<span style="margin-top:8px;">메모는 여러 사람 글이 섞여 있어, 메모 화면에서 직접 고쳐 주세요.</span>' : '') + '</div>';
      });
      if (muted.length) html += '<div class="rp-label">글쓰기를 막은 사람</div>' + muted.map(function (n) { return '<div class="rp-row"><span>' + esc(n) + '</span><button type="button" data-a="admin_mute_user" data-on="0" data-n="' + esc(n) + '">풀기</button></div>'; }).join('');
      w.querySelector('.rp-box').innerHTML = html + '<button type="button" class="rp-btn gray" data-x>닫기</button>';
      w.onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.hasAttribute('data-x')) { close(); return; }
        var a = b.dataset.a; if (!a) return;
        if (a === 'admin_report_remove' && !confirm('이 글을 모든 사람 화면에서 지울까요?')) return;
        if (a === 'admin_mute_user' && b.dataset.on === '1' && !confirm(b.dataset.n + ' 님이 함께 보는 글을 못 쓰게 할까요?')) return;
        b.disabled = true;
        call({ action: a, id: b.dataset.id || '', name: b.dataset.n || '', on: b.dataset.on || '' }).then(function (r) {
          if (!r || !r.success) { b.disabled = false; fail(r); return; }
          if (a === 'admin_report_remove' && typeof loadLatestColleagueMessage === 'function') { localStorage.removeItem('latest_colleague_msg'); loadLatestColleagueMessage(); }
          openAdmin();
        }).catch(function () { b.disabled = false; fail(); });
      };
    }).catch(function () { close(); alert('서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.'); });
  }
})();
