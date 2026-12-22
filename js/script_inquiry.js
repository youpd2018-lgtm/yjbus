// ================================================================
// 💬 [문의 · 오류 제보] script_inquiry.js  (서버: Inquiry.js)
// - 기사는 설정의 [문의 · 오류 제보], 가족은 아래 메뉴의 [문의]에서 연다. 내 글과 관리자 답장이 대화처럼 보인다.
// - 관리자는 관리자 메뉴의 [문의]에서 사람별 목록을 보고 답장하거나 [해결]로 표시한다.
// - 답장이 오면(관리자는 새 글이 오면) 메뉴에 빨간 점. 앱을 열 때와 다시 볼 때 10분에 한 번만 확인한다.
// ================================================================
(function () {
  var KINDS = ['오류', '건의', '하고 싶은 말'], CHECK_MS = 600000, lastCheck = 0, checkedFor = '';
  function $(id) { return document.getElementById(id); }
  function me() { return String(window.currentDriver || ''); }
  function family() { return typeof isFamilyUser !== 'undefined' && !!isFamilyUser; }
  function admin() { return me() === '유재필' && !family(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function call(o) {
    return fetch(window.GAS_WEB_APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(o) }).then(function (r) { return r.json(); });
  }
  function failMsg(res) { return (res && res.message) || '처리하지 못했습니다. 잠시 뒤 다시 해 주세요.'; }
  var OFFLINE = '서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.';

  // ── 빨간 점 ──
  function dot(n) {
    ['tabSettings', 'tabInquiry', 'btnInquiry', 'tabRouteConfig', 'btnAdminInquiry'].forEach(function (id) {
      var el = $(id); if (!el) return;
      var forAdmin = id === 'tabRouteConfig' || id === 'btnAdminInquiry';
      el.classList.toggle('inq-dot', n > 0 && forAdmin === admin());
    });
  }
  function check(force) {
    if (!me() || document.hidden) return;
    if (!force && checkedFor === me() && Date.now() - lastCheck < CHECK_MS) return;
    lastCheck = Date.now(); checkedFor = me();
    var who = me();
    call({ action: 'get_inquiry', peek: 1 }).then(function (r) { if (r && typeof r.unread === 'number' && who === me()) dot(r.unread); }).catch(function () { });
  }
  document.addEventListener('visibilitychange', function () { check(false); });
  // 로그인할 때까지 기다렸다가 확인(다른 사람으로 바꿔 로그인하면 다시 확인)
  setInterval(function () {
    var t = $('tabInquiry');
    if (t) t.style.display = me() && family() ? 'flex' : 'none';
    if (me() && checkedFor !== me()) { dot(0); check(true); }
  }, 3000);

  // ── 화면 틀 ──
  function close() { var w = $('ybInq'); if (w) w.remove(); }
  function sheet(title, foot) {
    close();
    var w = document.createElement('div');
    w.id = 'ybInq';
    w.innerHTML = '<div class="iq-head"><button type="button" data-x aria-label="닫기">‹</button><b>' + esc(title) + '</b></div><div class="iq-list"><div class="iq-empty">불러오는 중…</div></div><div class="iq-foot">' + foot + '</div>';
    document.body.appendChild(w);
    w.querySelector('[data-x]').onclick = close;
    return w;
  }
  function bubbles(w, list, mineIsAdmin, empty) {
    var box = w.querySelector('.iq-list'), day = '';
    box.innerHTML = list.length ? list.map(function (m) {
      var d = String(m.at).slice(0, 10), h = d !== day ? '<div class="iq-day">' + esc(d) + '</div>' : ''; day = d;
      var mine = !!m.admin === mineIsAdmin;
      return h + '<div class="iq-msg' + (mine ? ' mine' : '') + '">' + (mine ? '' : '<span class="iq-who">' + (m.admin ? '유재필 (관리자)' : esc(m.name || '')) + '</span>') +
        '<div class="iq-b">' + (m.kind ? '<em>' + esc(m.kind) + '</em>' : '') + esc(m.text) + '</div>' +
        (m.info ? '<span class="iq-info">' + esc(m.info) + '</span>' : '') + '<span class="iq-t">' + esc(String(m.at).slice(11, 16)) + '</span></div>';
    }).join('') : '<div class="iq-empty">' + empty + '</div>';
    box.scrollTop = box.scrollHeight;
  }
  function note(w, t) { if (w.isConnected) w.querySelector('.iq-list').innerHTML = '<div class="iq-empty">' + esc(t) + '</div>'; }

  // 오류를 찾는 데 필요한 것만: 폰 기종, 화면 크기, 보던 날짜와 노선
  function phoneInfo() {
    var ua = navigator.userAgent, m = ua.match(/\(([^)]*)\)/), date = ($('searchDate') || {}).value || '', route = '';
    try { route = (JSON.parse(localStorage.getItem('jpil_user_' + (family() ? targetDriverName : me()) + '_sched_' + date) || '{}') || {}).route || ''; } catch (e) { }
    var tail = ' · 화면 ' + screen.width + 'x' + screen.height + (date ? ' · ' + date : '') + (route ? ' · ' + route : '');
    var base = (m ? m[1] : ua.slice(0, 80));
    var hi = navigator.userAgentData && navigator.userAgentData.getHighEntropyValues;
    if (!hi) return Promise.resolve(base + tail);
    return navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']).then(function (v) {
      return (v.model ? v.model + ' (안드로이드 ' + String(v.platformVersion || '').split('.')[0] + ')' : base) + tail;
    }).catch(function () { return base + tail; });
  }

  // ── 사용자: 문의하기 ──
  window.openInquiry = function () {
    if (!me()) { alert('로그인 후에 사용할 수 있습니다.'); return; }
    if (admin()) { switchPage('routeConfigPage'); window.selectAdminMenu('inquiry'); return; }
    var kind = KINDS[0];
    var w = sheet('문의 · 오류 제보', '<div class="iq-kinds">' + KINDS.map(function (k) { return '<button type="button" data-k="' + k + '">' + k + '</button>'; }).join('') + '</div>' +
      '<div class="iq-tip"></div><textarea maxlength="1000" rows="3" placeholder="내용을 써 주세요"></textarea><button type="button" class="iq-send">보내기</button>');
    var ta = w.querySelector('textarea'), send = w.querySelector('.iq-send');
    function paint() {
      w.querySelectorAll('[data-k]').forEach(function (b) { b.classList.toggle('on', b.dataset.k === kind); });
      w.querySelector('.iq-tip').textContent = kind === '오류' ? '폰 기종, 화면 크기, 보던 날짜와 노선이 함께 보내집니다.' : '관리자(유재필)만 볼 수 있습니다.';
    }
    w.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind = b.dataset.k; paint(); }; });
    paint();
    function load() {
      return call({ action: 'get_inquiry' }).then(function (r) {
        if (!w.isConnected) return;
        if (!r || !Array.isArray(r.messages)) { note(w, failMsg(r)); return; }
        bubbles(w, r.messages, false, '앱이 이상하거나 하고 싶은 말이 있으면 편하게 보내 주세요.<br>답장도 여기에 나옵니다.');
        dot(0);
      }).catch(function () { note(w, OFFLINE); });
    }
    load();
    send.onclick = function () {
      var text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      send.disabled = true; send.textContent = '보내는 중…';
      function back(msg) { send.disabled = false; send.textContent = '보내기'; if (msg) alert(msg); }
      (kind === '오류' ? phoneInfo() : Promise.resolve('')).then(function (info) {
        return call({ action: 'save_inquiry', kind: kind, text: text, info: info });
      }).then(function (r) {
        if (r && r.localOnly) { back('테스트 계정이라 실제로 보내지 않았습니다.'); return; }
        // id 가 없으면 서버가 문의를 모르는 옛 버전이다. 보낸 것으로 알리지 않고 쓴 글도 그대로 둔다
        if (!r || !r.success || !r.id) { back(failMsg(r)); return; }
        ta.value = ''; back(); load();
      }).catch(function () { back(OFFLINE); });
    };
  };

  // ── 관리자: 문의 목록과 답장 ──
  function people(list) {
    var by = {}, out = [];
    list.forEach(function (m) {
      var k = m.type + '|' + m.name;
      if (!by[k]) { by[k] = { name: m.name, type: m.type, msgs: [] }; out.push(by[k]); }
      by[k].msgs.push(m);
    });
    out.forEach(function (p) {
      p.last = p.msgs[p.msgs.length - 1];
      p.state = p.last.done ? '해결' : (p.last.admin ? '답변함' : '새 글');
    });
    // 새 글을 맨 위로, 그 안에서는 최근 것부터
    return out.sort(function (a, b) { return (b.state === '새 글') - (a.state === '새 글') || (a.last.at < b.last.at ? 1 : -1); });
  }
  function fetchAll() {
    return call({ action: 'admin_list_inquiry' }).then(function (r) {
      if (!r || !Array.isArray(r.inquiries)) throw new Error(failMsg(r));
      var ps = people(r.inquiries);
      dot(ps.filter(function (p) { return p.state === '새 글'; }).length);
      return ps;
    }, function () { throw new Error(OFFLINE); });
  }
  window.openAdminInquiry = function () {
    var box = $('adminInquiryList'); if (!box) return;
    if (!box.children.length) box.innerHTML = '<div class="iq-empty">불러오는 중…</div>';
    fetchAll().then(function (ps) {
      box.innerHTML = ps.length ? '' : '<div class="iq-empty">아직 받은 문의가 없습니다.</div>';
      ps.forEach(function (p) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'iq-item';
        b.innerHTML = '<span class="iq-st s' + ['새 글', '답변함', '해결'].indexOf(p.state) + '">' + p.state + '</span><div><b>' + esc(p.name) + (p.type === '가족' ? ' (가족)' : '') + '</b><p>' + (p.last.admin ? '나: ' : '') + esc(p.last.text) + '</p></div><time>' + esc(String(p.last.at).slice(5)) + '</time>';
        b.onclick = function () { openTalk(p); };
        box.appendChild(b);
      });
    }).catch(function (e) { box.innerHTML = '<div class="iq-empty">' + esc(e.message) + '</div>'; });
  };
  function openTalk(p) {
    var w = sheet(p.name + (p.type === '가족' ? ' (가족)' : ' 기사님'), (p.type === '가족' ? '<div class="iq-tip">가족은 폰 알림이 없어 앱을 열 때 빨간 점으로 알게 됩니다.</div>' : '') +
      '<textarea maxlength="1000" rows="3" placeholder="답장을 써 주세요"></textarea><div class="iq-two"><button type="button" class="iq-done">해결</button><button type="button" class="iq-send">답장 보내기</button></div>');
    var ta = w.querySelector('textarea'), send = w.querySelector('.iq-send'), done = w.querySelector('.iq-done');
    function paint() {
      bubbles(w, p.msgs, true, '');
      done.disabled = p.state === '해결'; done.textContent = p.state === '해결' ? '해결됨' : '해결';
    }
    paint();
    function reload() {
      window.openAdminInquiry();
      return fetchAll().then(function (ps) {
        var n = ps.filter(function (x) { return x.name === p.name && x.type === p.type; })[0];
        if (n && w.isConnected) { p = n; paint(); }
      }).catch(function () { });
    }
    function act(btn, label, o, ok) {
      btn.disabled = true; btn.textContent = '처리 중…';
      call(o).then(function (r) {
        btn.disabled = false; btn.textContent = label;
        if (!r || !r.success) { alert(failMsg(r)); return; }
        ok(r); reload();
      }).catch(function () { btn.disabled = false; btn.textContent = label; alert(OFFLINE); });
    }
    send.onclick = function () {
      var text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      act(send, '답장 보내기', { action: 'admin_reply_inquiry', name: p.name, type: p.type, text: text }, function () { ta.value = ''; });
    };
    done.onclick = function () { act(done, '해결', { action: 'admin_done_inquiry', name: p.name, type: p.type, lastId: p.last.id }, function () { }); };
  }
})();
