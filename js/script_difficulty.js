// ================================================================
// 🎨 [비밀 기능] 노선·순번 운행 난이도 색 버튼 (+ 가족 메시지 노란색)
//  - 메인 카드 우상단의 작은 파스텔 동그라미. 눌러서 빨강/노랑/파랑 선택
//  - 빨강: 이 노선 이 순번 아주 힘듦 / 노랑: 그럭저럭 / 파랑: 아주 편함
//  - 저장: 시트 '색선택' 한 곳에만 (날짜 | 노선+순번 | 이름 | 색 | 시각, 고를 때마다 한 줄, ColorLog.js)
//          BOARD_DB 에는 쓰지 않음 (2026-10-12)
//    묶음 키 = 노선+평일/휴일+대수+순번 (예: 202평일16대1순번)
//    표시: 개인별 — 이 묶음에서 내가 마지막으로 고른 색 (2026-12-14). 기록은 서버 시트에 모두 쌓임
//  - 누구나 바꿀 수 있음
// ================================================================
(function () {
  var CATEGORY = 'DIFFICULTY';          // 현재 색 (노선-순번당 1줄)
  var LOG_CATEGORY = 'DIFFICULTY_LOG';  // 누적 기록 (바꿀 때마다 1줄)
  var COLORS = {
    green:  { bg: '#4ade80', ring: '#86efac', glow: 'rgba(74,222,128,.8)' },
    red:    { bg: '#ff2d55', ring: '#ff6b8a', glow: 'rgba(255,45,85,.85)' },
    yellow: { bg: '#ffe600', ring: '#fff27a', glow: 'rgba(255,230,0,.8)' },
    blue:   { bg: '#00c8ff', ring: '#7fe4ff', glow: 'rgba(0,200,255,.85)' }
  };
  var NONE = { bg: '#0f172a', ring: '#38bdf8', glow: 'rgba(56,189,248,.45)' };
  var current = '';      // 현재 노선-순번의 색 (red/yellow/blue/'')
  var currentKey = '';
  var open = false;

  // ── 가족 메시지 글자색을 노란색으로 (기존 연한 녹색 → 노랑) ──
  if (typeof window.formatMessageDisplay === 'function') {
    var origFormat = window.formatMessageDisplay;
    window.formatMessageDisplay = function (raw) {
      return String(origFormat(raw)).split('#86efac').join('#fde047');
    };
  }

  function getBaseKey() {
    // 한 묶음 = 노선 + 평일/휴일 + 대수 + 순번  예) 202평일16대1순번
    var r = (document.getElementById('bliRouteNum') || {}).innerText || '';
    var sub = (document.getElementById('resRouteSub') || {}).innerText || '';
    var s = (document.getElementById('bliSeqNum') || {}).innerText || '';
    r = r.trim(); s = s.trim(); sub = sub.replace(/\s+/g, '');
    if (!r || r === '-' || !s || s === '-' || !sub || sub === '-') return '';
    return r + sub + s + '순번';
  }
  // 회차별 기록: 순번 키 뒤에 '3회차'를 붙임 예) 202평일16대1순번3회차 (회차를 모르면 순번 키 그대로)
  function realTrip() {
    try { return typeof window.ybCurrentTrip === 'function' ? (window.ybCurrentTrip() || 0) : 0; } catch (e) { return 0; }
  }
  var tripOverride = 0;   // 색 고르는 창에서 회차를 직접 고른 경우 (창을 닫으면 지움)
  function getTrip() { return tripOverride || realTrip(); }
  function myTrips() {   // 오늘 내 회차 목록 [{trip, round}] (round = 왕복 회차)
    try { return typeof window.ybMyTrips === 'function' ? (window.ybMyTrips() || []) : []; } catch (e) { return []; }
  }
  function tripIsRound(t) {
    var a = myTrips();
    for (var i = 0; i < a.length; i++) if (a[i].trip === t) return !!a[i].round;
    return false;
  }
  // 2026-12-14 사용자 지시: 요일 + 회차 + 편도를 한 묶음으로 기록 예) 202평일16대1순번월3회차가는길
  //   요일 = 근무정보에서 고른 날짜의 요일, 편도 = 왕복 회차의 가는길/오는길(편도만 있는 회차는 없음)
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function getDow() {
    var v = (document.getElementById('searchDate') || {}).value || '';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return '';
    return DOW[new Date(+m[1], +m[2] - 1, +m[3]).getDay()];
  }
  var legOverride = '';   // 색 고르는 창에서 가는길/오는길을 직접 고른 경우 (창을 닫으면 지움)
  function realLeg() {
    try { return typeof window.ybCurrentLeg === 'function' ? (window.ybCurrentLeg() || '') : ''; } catch (e) { return ''; }
  }
  function getLeg() {
    if (tripOverride) return tripIsRound(tripOverride) ? (legOverride || '가는길') : '';   // 다른 회차를 고르면 가는길부터
    var r = realLeg();
    return (r && legOverride) ? legOverride : r;   // 왕복 회차일 때만 바꿀 수 있음
  }
  function getKey() {
    var b = getBaseKey();
    if (!b) return '';
    var t = getTrip(), d = getDow();
    if (!t || !d) return b;
    return b + d + t + '회차' + getLeg();
  }
  // 화면용 이름 예) '월 3회차 가는길'
  function getLabel() {
    var t = getTrip(), d = getDow(), l = getLeg();
    if (!t || !d) return '';
    return d + ' ' + t + '회차' + (l ? ' ' + l : '');
  }

  function getWriter() {
    if (typeof getLoggedInDriverName === 'function') return getLoggedInDriverName() || '동료기사';
    return window.currentDriver || '동료기사';
  }

  function dot(color, size, extra) {
    var c = COLORS[color] || NONE;
    return 'width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:' + c.bg +
      ';border:1.5px solid ' + c.ring + ';padding:0;cursor:pointer;box-shadow:0 0 6px ' + c.glow + ',0 0 14px ' + c.glow + ';' + (extra || '');
  }

  function render() {
    var wrap = document.getElementById('ybDiffWrap');
    if (!wrap) return;
    wrap.style.cssText = 'position:absolute;top:10px;right:12px;z-index:8;display:' + (currentKey ? 'flex' : 'none') +
      ';align-items:center;gap:8px;';
    var html = '';
    if (open) {
      ['red', 'yellow', 'blue'].forEach(function (c) {
        html += '<button type="button" data-c="' + c + '" style="' + dot(c, 24, c === current ? 'outline:2px solid #fff;outline-offset:1px;' : '') + '"></button>';
      });
    }
    html += '<button type="button" id="ybDiffMain" style="' + dot(current, 22, '') + '"></button>';
    wrap.innerHTML = html;
    try { document.dispatchEvent(new CustomEvent('yb-diff-change')); } catch (e) {}   // 새 메인 화면(ui3)의 헤드라이트 색 갱신용
  }

  // 새 메인 화면(ui3)의 '헤드라이트 눈'이 같은 기능을 쓰도록 바깥에 열어 둠
  window.ybDiffApi = {
    color: function () { return current; },
    hasKey: function () { return !!currentKey; },
    label: getLabel,
    leg: getLeg,
    canPickLeg: function () { return tripOverride ? tripIsRound(tripOverride) : !!realLeg(); },
    trip: getTrip,
    trips: myTrips,
    setTrip: function (n) { n = +n || 0; tripOverride = (n && n !== realTrip()) ? n : 0; legOverride = ''; load(); try { document.dispatchEvent(new CustomEvent('yb-diff-change')); } catch (e) {} },
    reset: function () { tripOverride = 0; legOverride = ''; load(); try { document.dispatchEvent(new CustomEvent('yb-diff-change')); } catch (e) {} },
    setLeg: function (l) { legOverride = (l === '가는길' || l === '오는길') ? l : ''; load(); try { document.dispatchEvent(new CustomEvent('yb-diff-change')); } catch (e) {} },
    set: function (c) { if (COLORS[c] && currentKey) save(c); },
    // 아무 회차·편도의 색 (라이브 화면 포인트 시간 사이 버스용, 2026-12-14). 폰에 저장된 값을 바로 주고 서버 값은 뒤에서 받아 옴
    colorOf: function (trip, leg) { return colorOf(trip, leg); },
    colors: COLORS
  };

  var peekAt = {};
  function colorOf(trip, leg) {
    var b = getBaseKey(), d = getDow();
    if (!b || !d || !trip) return '';
    var key = b + d + trip + '회차' + (leg || '');
    if (key === currentKey) return current;
    var v = '';
    try { v = localStorage.getItem('yb_diff_' + key) || ''; } catch (e) {}
    var now = Date.now();
    if (!(peekAt[key] > now - 60000) && typeof google !== 'undefined' && google.script && google.script.run) {
      peekAt[key] = now;
      google.script.run
        .withSuccessHandler(function (res) {
          var c = (res && res.success && res.content) ? String(res.content).trim() : '';
          if (!COLORS[c]) c = '';
          var old = ''; try { old = localStorage.getItem('yb_diff_' + key) || ''; localStorage.setItem('yb_diff_' + key, c); } catch (e) {}
          if (old !== c) { try { document.dispatchEvent(new CustomEvent('yb-diff-change')); } catch (e) {} }
        })
        .withFailureHandler(function () {})
        .loadBoardMemo(CATEGORY, key);
    }
    return COLORS[v] ? v : '';
  }

  function load() {
    var key = getKey();
    if (key === currentKey) return;
    currentKey = key;
    open = false;
    var cached = '';
    try { cached = localStorage.getItem('yb_diff_' + key) || ''; } catch (e) {}
    current = COLORS[cached] ? cached : '';
    render();
    if (!key) return;
    if (typeof google === 'undefined' || !google.script || !google.script.run) return;
    function ask(k, onNone) {
      google.script.run
        .withSuccessHandler(function (res) {
          if (key !== currentKey) return;   // 그 사이 다른 날짜·회차로 이동했으면 무시
          var v = (res && res.success && res.content) ? String(res.content).trim() : '';
          if (!COLORS[v] && onNone) { onNone(); return; }
          current = COLORS[v] ? v : '';
          try { localStorage.setItem('yb_diff_' + k, current); } catch (e) {}
          render();
        })
        .withFailureHandler(function () {})
        .loadBoardMemo(CATEGORY, k);
    }
    // 이 묶음(요일·회차·편도)의 색만 봄. 없으면 기본 파랑 (2026-12-14 사용자 지시)
    ask(key, null);
  }

  function save(color) {
    current = color;
    open = false;
    try { localStorage.setItem('yb_diff_' + currentKey, color); } catch (e) {}
    render();
    if (typeof google !== 'undefined' && google.script && google.script.run) {
      var writer = getWriter();
      // 서버가 '색선택' 시트에 날짜·노선+순번·이름·색을 한 줄 기록하고(ColorLog.js),
      // 현재 색(마지막에 고른 색)을 노선+순번마다 한 줄만 유지한다.
      // 하루가 바뀌면 서버가 전날 가장 많이 고른 색으로 바꿔 준다.
      var k = currentKey;
      google.script.run
        .withSuccessHandler(function () { if (k === currentKey) { currentKey = ''; load(); } })   // 저장 뒤 서버 값으로 다시 표시
        .withFailureHandler(function () {})
        .saveBoardMemo(CATEGORY, k, color, writer);
    }
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var wrap = t.closest('#ybDiffWrap');
    if (!wrap) { if (open) { open = false; render(); } return; }
    ev.stopPropagation();
    var btn = t.closest('button');
    if (!btn) return;
    if (btn.id === 'ybDiffMain') { open = !open; render(); return; }
    if (btn.getAttribute('data-c')) save(btn.getAttribute('data-c'));
  }, true);

  function start() {
    var ids = ['bliRouteNum', 'bliSeqNum', 'resRouteSub'];
    var obs = new MutationObserver(function () { load(); });
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) obs.observe(el, { childList: true, characterData: true, subtree: true });
    });
    load();
    setInterval(load, 20000);   // 회차·편도가 바뀌면 그 묶음의 색으로
    document.addEventListener('yb-trip-change', load);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

// ================================================================
// 🏷️ 메인 카드 빈자리: 로고 + "OOO 기사님 근무표" 타이포그래피
//  - 기존 헤더(숨겨 둠, 나중에 재활용)의 로고·제목을 복제해서 표시
// ================================================================
(function () {
  function sync() {
    var box = document.getElementById('ybHeroTitle');
    var src = document.getElementById('headerTitleText');
    var logo = document.querySelector('#appHeaderTitle img');
    if (!box || !src) return;
    var txt = (src.textContent || '').trim();
    if (!box.firstChild && logo) {
      var img = logo.cloneNode(true);
      img.style.cssText = 'height:19px;width:19px;object-fit:contain;flex-shrink:0;opacity:.7;';
      box.appendChild(img);
      var sp = document.createElement('span');
      sp.id = 'ybHeroTitleText';
      sp.style.cssText = 'font-size:15px;font-weight:700;color:#94a3b8;letter-spacing:-0.3px;text-shadow:0 1px 6px rgba(0,0,0,.7);';
      box.appendChild(sp);
    }
    var out = document.getElementById('ybHeroTitleText');
    if (out) out.textContent = txt.replace(/\s*근무표\s*$/, '');
  }
  function start() {
    var src = document.getElementById('headerTitleText');
    if (src) new MutationObserver(sync).observe(src, { childList: true, characterData: true, subtree: true });
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* ── 오늘의 한마디: 글이 칸보다 길면 흐르지 않고 '앞부분 3초 → 뒷부분 2초' 순서로 끊어서 보여 줌 ── */
(function () {
  var busy = false;
  function setup() {
    var el = document.getElementById('liveColleagueMessage');
    if (!el || busy) return;
    if (el.firstElementChild && el.firstElementChild.classList.contains('yb-marq')) return;
    busy = true;
    try {
      var inner = document.createElement('div');
      inner.className = 'yb-marq';
      while (el.firstChild) inner.appendChild(el.firstChild);
      el.appendChild(inner);
      var w = el.clientWidth, over = inner.scrollWidth - w;
      if (over > 4 && w > 0) {
        // 보여 줄 위치들: 0, -w, -2w ... 마지막은 글 끝이 딱 맞는 위치
        var pos = [0], x = w;
        while (x < over) { pos.push(x); x += w; }
        pos.push(over);
        var i = 0;
        var step = function () {
          if (!inner.isConnected) return;
          inner.style.transform = 'translateX(-' + pos[i] + 'px)';
          var wait = i === 0 ? 3000 : 2000;
          i = (i + 1) % pos.length;
          setTimeout(step, wait);
        };
        step();
      }
    } catch (e) {}
    busy = false;
  }
  function start() {
    var el = document.getElementById('liveColleagueMessage');
    if (!el) return;
    new MutationObserver(function () { if (!busy) setTimeout(setup, 30); })
      .observe(el, { childList: true });
    setup();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
