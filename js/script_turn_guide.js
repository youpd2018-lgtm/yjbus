// ================================================================
// ↰ [회전 안내] script_turn_guide.js  (2027-01-01 사용자 지시)
// - 라이브 모드의 원에서 노란 화살표가 뻗어 나와 200m 앞부터 좌회전·우회전·유턴과 남은 거리를 보여 준다. 한글·음성 없음.
// - 원이 빨갛게 되어 있으면(하차 등록) 화살표의 시작 부분도 빨강에서 노랑으로 이어진다.
// - 자료: data/turns/<노선>.json (D:\\YJBusApp\\tools\\build_turns.py 로 만듦. 회전마다 종류 t, 그 앞 560m 길 p, 돌고 난 길 o, 다음 회전까지 거리 g). 길 위 30m 안에 있고 같은 쪽으로 가고 있을 때만 나온다.
// - 2027-01-01 재필씨: 공고 없이 노선지도에서 모두에게 연다(TRIAL=null). 한 사람에게만 보이게 하려면 TRIAL 에 이름을 적는다. 틀린 곳은 data/turns 에서 고친다.
// ================================================================
(function () {
  var TRIAL = null;
  var ROUTES = ['202', '202A', '203', '203A', '204', '205', '206', '221', '281', '282', '2201', '2202', '2251', 'e음13', 'e음15', 'e음16'], SHOW_M = 200, END_M = 8, SIDE_M = 30, TURN_DEG = 50;
  var data = {}, last = null, head = null, key = '', hideAt = 0;
  function $(id) { return document.getElementById(id); }
  function allowed() { return !TRIAL || !!window.__turnTest || TRIAL.indexOf(String(window.currentDriver || '')) >= 0; }
  function load(route) {
    if (ROUTES.indexOf(route) < 0) return null;
    if (data[route] === undefined) {
      data[route] = null;
      fetch('data/turns/' + encodeURIComponent(route) + '.json').then(function (r) { return r.ok ? r.json() : Promise.reject(); })
        .then(function (j) { data[route] = j.turns.map(prep); })
        .catch(function () { setTimeout(function () { delete data[route]; }, 60000); });
    }
    return data[route];
  }
  function prep(t) {      // 미터 좌표로 바꾸고 끝(회전 지점)까지 남은 길이를 미리 재 둔다
    var e = t.p[t.p.length - 1], kx = 111320 * Math.cos(e[0] * Math.PI / 180), q = t.p.map(function (c) { return [(c[1] - e[1]) * kx, (c[0] - e[0]) * 111000]; }), left = [0];
    for (var i = q.length - 2; i >= 0; i--) left.unshift(left[0] + Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]));
    return { t: t.t, lat: e[0], lon: e[1], kx: kx, q: q, left: left, p: t.p, o: t.o, g: t.g, s: t.s };
  }
  function diff(a, b) { return Math.abs(((a - b + 540) % 360) - 180); }
  // 지금 자리(lat, lon)와 진행 방향 hd(북쪽 0도)로 가장 가까운 앞 회전을 찾는다
  // seg = 방금 지난 정류장 번호(노선지도). 있으면 그 앞 1개 ~ 뒤 4개 정류장 사이의 회전만 본다
  function find(turns, lat, lon, hd, max, seg) {
    var best = null; max = max || SHOW_M;
    if (hd === null || hd === undefined || isNaN(hd)) return null;
    for (var n = 0; n < turns.length; n++) {
      var t = turns[n], x = (lon - t.lon) * t.kx, y = (lat - t.lat) * 111000, side = SIDE_M, m = null;
      if (typeof seg === 'number' && (t.s < seg - 1 || t.s > seg + 4)) continue;
      if (Math.abs(x) > max + 60 || Math.abs(y) > max + 60) continue;
      for (var i = 0; i < t.q.length - 1; i++) {
        var a = t.q[i], b = t.q[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
        if (!L || diff(Math.atan2(dx, dy) * 180 / Math.PI, hd) > TURN_DEG) continue;
        var f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)), d = Math.hypot(x - a[0] - dx * f, y - a[1] - dy * f);
        if (d < side) { side = d; m = t.left[i] - Math.sqrt(L) * f; }
      }
      if (m !== null && m > END_M && m <= max && (!best || m < best.m)) best = { t: t.t, m: m, n: n };
    }
    return best;
  }
  // ---------- 그림 (원 좌표 300x300, 반지름 136) ----------
  function stops(a) { return a.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '" stop-opacity="' + (s[2] === undefined ? 1 : s[2]) + '"/>'; }).join(''); }
  function light(d) {     // 화살표 끝으로 흐르는 불빛: 길이가 다른 네 줄을 머리를 맞춰 겹쳐 꼬리가 옅어지게
    return [5, 11, 17, 24].map(function (w) { return '<path class="yb-turn-light" d="' + d + '" pathLength="100" stroke-dasharray="' + w + ' 300" style="--a:' + w + 'px;--b:' + (w - 130) + 'px"/>'; }).join('');
  }
  function draw(b, m, red) {
    var el = $('ybTurn'), g = $('yb3Gauge'); if (!g) return;
    if (!el) { el = document.createElement('div'); el.id = 'ybTurn'; el.setAttribute('aria-hidden', 'true'); g.insertBefore(el, g.querySelector('.yb3-center')); }
    var k = b ? b.t + (red ? 'r' : 'g') : '';
    if (k !== key) {
      key = k; g.classList.toggle('yb-turning', !!b);
      if (b) {
        var c0 = red ? '#ef4444' : '#4aa381', c1 = red ? '#f2603c' : '#6fcf7a', o = red ? 0.3 : 0.45, body;
        if (b.t === 'U') {
          body = '<defs><linearGradient id="ybTa" gradientUnits="userSpaceOnUse" x1="0" y1="150" x2="0" y2="292">' + stops([[0, c0], [0.5, c0, 0.8], [1, c0, 0]]) + '</linearGradient><linearGradient id="ybTb" gradientUnits="userSpaceOnUse" x1="286" y1="0" x2="14" y2="0">' + stops([[0, c0], [o, c1], [1, '#fde047']]) + '</linearGradient></defs>' +
            '<path d="M286 149.5V292" stroke="url(#ybTa)"/><path d="M286 150A136 136 0 0 0 14 150" stroke="url(#ybTb)"/><path d="M14 149.5V262" stroke="#fde047"/><path class="yb-turn-tip" d="M-7 259L14 294L35 259Z"/>' + light('M286 292V150A136 136 0 0 0 14 150V290');
        } else {
          body = '<defs><linearGradient id="ybTb" gradientUnits="userSpaceOnUse" x1="14" y1="150" x2="200" y2="14">' + stops([[0, c0], [o, c1], [1, '#fde047']]) + '</linearGradient></defs>' +
            '<path d="M14 150A136 136 0 0 1 150 14H296" stroke="url(#ybTb)"/><path class="yb-turn-tip" d="M293 -7L328 14L293 35Z"/>' + light('M14 150A136 136 0 0 1 150 14H322');
        }
        el.innerHTML = '<svg viewBox="0 0 300 300"><g class="yb-turn-road"' + (b.t === 'L' ? ' transform="translate(300 0) scale(-1 1)"' : '') + '>' + body + '</g><text class="' + (b.t === 'R' ? 'r' : 'l') + '" x="' + (b.t === 'R' ? 303 : -1) + '" y="' + (b.t === 'U' ? 62 : 66) + '"><tspan></tspan><tspan class="u">m</tspan></text></svg>';
      }
    }
    if (b) { var ts = el.querySelector('tspan'), v = String(m); if (ts && ts.textContent !== v) ts.textContent = v; }
  }
  // 라이브 모드의 화살표는 재필씨 결정으로 꺼 둠(2027-01-01: 길 안내는 노선지도에서만, 지우지 말고 보관). 다시 켜려면 LIVE 를 true 로, css/live2.css 의 .yb3-flow 숨김 줄도 지운다.
  var LIVE = false;
  function tick() {
    if (!LIVE) return;
    var modal = $('liveModal'), g = window.lastGpsPosition, b = null, now = Date.now();
    if (!modal || !modal.classList.contains('active') || !allowed() || !g || !g.time || now - new Date(g.time).getTime() > 8000) { last = null; if (key) draw(null); return; }
    var turns = load(window.ybLiveRoute ? window.ybLiveRoute() : '');
    if (!turns) { if (key) draw(null); return; }
    // 진행 방향: 폰이 알려 주면 그대로, 아니면 8m 이상 움직인 자리로 계산. 서 있는 동안은 마지막 방향을 쓴다(신호 대기 중에도 화살표 유지)
    var hd = g.heading;
    if (typeof hd === 'number' && !isNaN(hd) && (g.speedKmh || 0) >= 5) { head = hd; last = g; }
    else if (!last) last = g;
    else {
      var x = (g.lon - last.lon) * 111320 * Math.cos(g.lat * Math.PI / 180), y = (g.lat - last.lat) * 111000, d = Math.hypot(x, y);
      if (d > 500) { head = null; last = g; } else if (d >= 8) { head = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360; last = g; }
    }
    b = find(turns, g.lat, g.lon, head);
    if (b) hideAt = now + 1500; else if (key && now < hideAt) return;      // 잠깐 놓쳐도 깜빡이지 않게
    var gauge = $('yb3Gauge');
    draw(b, b ? Math.max(10, Math.round(b.m / 10) * 10) : 0, !!(gauge && gauge.classList.contains('yb3-bell')));
  }
  setInterval(function () { try { tick(); } catch (e) { console.warn('[회전 안내]', e); } }, 500);
  window.YbTurn = { find: find, prep: prep, draw: draw, load: load, trial: TRIAL };   // 노선지도(js/script_turn_map.js)도 같이 쓴다
})();
