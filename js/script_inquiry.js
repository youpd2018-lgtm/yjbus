// ================================================================
// 💬 [문의 · 오류 제보] script_inquiry.js  (서버: Inquiry.js)
// - 기사는 설정의 [문의 · 오류 제보], 가족은 아래 메뉴의 [문의]에서 연다. 위에는 내가 보낸 문의 목록과 상태(기다리는 중·답장 왔어요·해결),
//   누르면 그 문의의 글과 답장이 보인다.
// - 관리자는 관리자 메뉴의 [문의]에서 문의 목록을 보고 답장하거나 [해결]로 표시한다.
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

  // ── 문의별로 묶기: 문의 하나 = root 가 같은 글들 ──
  var USER_ST = ['기다리는 중', '답장 왔어요', '해결'], ADMIN_ST = ['새 글', '답변함', '해결'];
  function threads(list) {
    var by = {}, out = [];
    list.forEach(function (m) {
      var k = m.root || m.id;
      if (!by[k]) { by[k] = { root: k, msgs: [] }; out.push(by[k]); }
      by[k].msgs.push(m);
    });
    out.forEach(function (t) {
      t.first = t.msgs[0]; t.last = t.msgs[t.msgs.length - 1];
      t.st = t.last.done ? 2 : (t.last.admin ? 1 : 0);
      t.fresh = t.msgs.filter(function (m) { return m.admin && m.seen === false; }).length;
    });
    return out.reverse();   // 최근 문의가 맨 위
  }
  function rows(box, ts, forAdmin, empty, open) {
    box.innerHTML = ts.length ? '' : '<div class="iq-empty">' + empty + '</div>';
    ts.forEach(function (t) {
      var b = document.createElement('button'), f = t.first;
      b.type = 'button'; b.className = 'iq-item' + (!forAdmin && t.fresh ? ' fresh' : '');
      b.innerHTML = '<div><small>' + (forAdmin ? '<b>' + esc(f.name) + (f.type === '가족' ? ' (가족)' : '') + '</b> · ' : '') + esc(f.kind || '문의') + ' · ' + esc(String(f.at).slice(5)) + '</small><p>' + esc(f.text) + '</p></div>' +
        '<span class="iq-st s' + t.st + (forAdmin ? ' adm' : '') + '">' + (forAdmin ? ADMIN_ST : USER_ST)[t.st] + '</span>';
      b.onclick = function () { open(t); };
      box.appendChild(b);
    });
  }
  function busy(btn, label, o, ok) {
    btn.disabled = true; btn.textContent = '처리 중…';
    function back(msg) { btn.disabled = false; btn.textContent = label; if (msg) alert(msg); }
    var writes = false;
    Promise.resolve(o).then(function (q) { writes = /save_|reply_/.test(q.action); return call(q); }).then(function (r) {
      if (r && r.localOnly) { back('테스트 계정이라 실제로 보내지 않았습니다.'); return; }
      // 새 글은 id 가 있어야 저장된 것이다. 아니면 쓴 글을 그대로 둔다
      if (!r || !r.success || (writes && !r.id)) { back(failMsg(r)); return; }
      back(); ok(r);
    }).catch(function () { back(OFFLINE); });
  }

  // ── 사용자: 위에는 내가 보낸 문의 목록, 아래에는 새 문의 쓰기 ──
  window.openInquiry = function () {
    if (!me()) { alert('로그인 후에 사용할 수 있습니다.'); return; }
    if (admin()) { switchPage('routeConfigPage'); window.selectAdminMenu('inquiry'); return; }
    var kind = KINDS[0];
    var w = sheet('문의 · 오류 제보', '<div class="iq-new">새 문의 쓰기</div><div class="iq-kinds">' + KINDS.map(function (k) { return '<button type="button" data-k="' + k + '">' + k + '</button>'; }).join('') + '</div>' +
      '<div class="iq-tip"></div><textarea maxlength="1000" rows="3" placeholder="내용을 써 주세요"></textarea><button type="button" class="iq-send">보내기</button>');
    var ta = w.querySelector('textarea'), send = w.querySelector('.iq-send');
    function paint() {
      w.querySelectorAll('[data-k]').forEach(function (b) { b.classList.toggle('on', b.dataset.k === kind); });
      w.querySelector('.iq-tip').textContent = kind === '오류' ? '폰 기종, 화면 크기, 보던 날짜와 노선이 함께 보내집니다.' : '관리자(유재필)만 볼 수 있습니다.';
    }
    w.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind = b.dataset.k; paint(); }; });
    paint();
    function load() {
      return fetchMine().then(function (ts) {
        if (!w.isConnected) return;
        var box = w.querySelector('.iq-list');
        box.innerHTML = '<div class="iq-new">내가 보낸 문의' + (ts.length ? ' ' + ts.length + '건' : '') + '</div><div class="iq-rows"></div>';
        rows(box.lastChild, ts, false, '아직 보낸 문의가 없습니다.<br>앱이 이상하거나 하고 싶은 말이 있으면 편하게 보내 주세요.', openMine);
        box.scrollTop = 0;
      }).catch(function (e) { note(w, e.message); });
    }
    load();
    send.onclick = function () {
      var text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      busy(send, '보내기', (kind === '오류' ? phoneInfo() : Promise.resolve('')).then(function (info) {
        return { action: 'save_inquiry', kind: kind, text: text, info: info };
      }), function () { ta.value = ''; ta.blur(); load(); });
    };
  };
  function fetchMine() {
    return call({ action: 'get_inquiry' }).then(function (r) {
      if (!r || !Array.isArray(r.messages)) throw new Error(failMsg(r));
      var ts = threads(r.messages);
      dot(ts.reduce(function (n, t) { return n + t.fresh; }, 0));
      return ts;
    }, function () { throw new Error(OFFLINE); });
  }

  // 문의 하나 열기: 내가 보낸 글과 답장, 이어서 쓰기
  function openMine(t) {
    var w = sheet('내가 보낸 문의', '<textarea maxlength="1000" rows="2" placeholder="이어서 쓸 말이 있으면 써 주세요"></textarea><button type="button" class="iq-send">이어서 보내기</button>');
    var ta = w.querySelector('textarea'), send = w.querySelector('.iq-send');
    w.querySelector('[data-x]').onclick = window.openInquiry;   // 뒤로 = 목록
    function paint() { state(w, t, USER_ST, ''); bubbles(w, t.msgs, false, ''); }
    paint();
    if (t.fresh) call({ action: 'see_inquiry', root: t.root }).then(function () { return fetchMine(); }).catch(function () { });
    send.onclick = function () {
      var text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      busy(send, '이어서 보내기', { action: 'save_inquiry', root: t.root, text: text }, function () {
        ta.value = '';
        fetchMine().then(function (ts) {
          var n = ts.filter(function (x) { return x.root === t.root; })[0];
          if (n && w.isConnected) { t = n; paint(); }
        }).catch(function () { });
      });
    };
  }
  function state(w, t, names, cls) {
    var h = w.querySelector('.iq-head'), s = h.querySelector('.iq-st') || h.appendChild(document.createElement('span'));
    s.className = 'iq-st s' + t.st + cls; s.textContent = names[t.st];
  }

  // ── 관리자: 문의 목록과 답장 ──
  function fetchAll() {
    return call({ action: 'admin_list_inquiry' }).then(function (r) {
      if (!r || !Array.isArray(r.inquiries)) throw new Error(failMsg(r));
      var ts = threads(r.inquiries);
      dot(ts.filter(function (t) { return t.st === 0; }).length);
      return ts.filter(function (t) { return t.st === 0; }).concat(ts.filter(function (t) { return t.st !== 0; }));   // 새 글을 맨 위로
    }, function () { throw new Error(OFFLINE); });
  }
  window.openAdminInquiry = function () {
    var box = $('adminInquiryList'); if (!box) return;
    if (!box.children.length) box.innerHTML = '<div class="iq-empty">불러오는 중…</div>';
    fetchAll().then(function (ts) { rows(box, ts, true, '아직 받은 문의가 없습니다.', openTalk); })
      .catch(function (e) { box.innerHTML = '<div class="iq-empty">' + esc(e.message) + '</div>'; });
  };
  function openTalk(t) {
    var fam = t.first.type === '가족';
    var w = sheet(t.first.name + (fam ? ' (가족)' : ' 기사님'), (fam ? '<div class="iq-tip">가족은 폰 알림이 없어 앱을 열 때 빨간 점으로 알게 됩니다.</div>' : '') +
      '<textarea maxlength="1000" rows="3" placeholder="답장을 써 주세요"></textarea><div class="iq-two"><button type="button" class="iq-done">해결</button><button type="button" class="iq-send">답장 보내기</button></div>');
    var ta = w.querySelector('textarea'), send = w.querySelector('.iq-send'), done = w.querySelector('.iq-done');
    function paint() {
      state(w, t, ADMIN_ST, ' adm'); bubbles(w, t.msgs, true, '');
      done.disabled = t.st === 2; done.textContent = t.st === 2 ? '해결됨' : '해결';
    }
    paint();
    function reload() {
      fetchAll().then(function (ts) {
        rows($('adminInquiryList'), ts, true, '', openTalk);
        var n = ts.filter(function (x) { return x.root === t.root; })[0];
        if (n && w.isConnected) { t = n; paint(); }
      }).catch(function () { });
    }
    send.onclick = function () {
      var text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      busy(send, '답장 보내기', { action: 'admin_reply_inquiry', root: t.root, name: t.first.name, type: t.first.type, text: text }, function () { ta.value = ''; reload(); });
    };
    done.onclick = function () { busy(done, '해결', { action: 'admin_done_inquiry', root: t.root, name: t.first.name, type: t.first.type, lastId: t.last.id }, reload); };
  }
})();
