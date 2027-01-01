// ================================================================
// 🧭 [노선지도 회전 안내] script_turn_map.js  (2027-01-01 사용자 지시: 티맵·카카오내비처럼)
// - 회전 400m 앞부터 지도 위에 파란 배너(화살표·남은 거리·좌회전/우회전/유턴)와 길 위의 흰 화살표를 보여 준다.
// - 300m 앞부터 지도가 자동으로 확대되고 지나면 돌아온다.
// - 구차장 목소리(sounds/turn/<L|R|U><거리>.mp3): 처음에 한 번(300m, 늦게 잡히면 200·150·100·50m), 가까워지면 한 번 더(100m 또는 50m).
// - 곧바로 이어지는 회전(250m 안)은 배너 오른쪽에 '이어서' 화살표로 미리 보여 준다.
// - 길 찾기와 자료는 js/script_turn_guide.js(라이브 모드)와 같은 것을 쓴다. 공개 범위(trial)도 거기서 정한다.
// - 설정의 효과음을 끄면 목소리도 나오지 않는다.
// ================================================================
(function () {
  var SHOW_M = 400, NEXT_M = 250, ZOOM_M = 300, ZOOM_LV = 3, VOICE = [50, 100, 150, 200, 300], NAME = { L: '좌회전', R: '우회전', U: '유턴' };
  var ICON = { L: 'M46 56V30Q46 22 38 22H12M24 9L11 22L24 35', R: 'M18 56V30Q18 22 26 22H52M40 9L53 22L40 35', U: 'M48 56V26Q48 10 33 10Q18 10 18 26V46M6 35L18 48L30 35' };
  var said = {}, cur = -1, curZ = false, lastAt = 0, lines = [], loaded = false, backLv = 0;
  function $(id) { return document.getElementById(id); }
  function host() { try { if (window.parent !== window && window.parent.sfxPlay) return window.parent; } catch (e) { } return null; }
  function on() { var h = host(); return !YbTurn.trial || isAdmin || !!(h && h.__turnTest); }
  function url(k) { return 'sounds/turn/' + k + '.mp3'; }
  function preload() {
    if (loaded) return; loaded = true;
    var h = host(); if (h && h.sfxLoad) ['L', 'R', 'U'].forEach(function (t) { VOICE.forEach(function (v) { h.sfxLoad('turn' + t + v, url(t + v)); }); });
  }
  function speak(k) {
    var h = host(), wait = 0;
    try { if (h && h.sfxIsOn && !h.sfxIsOn()) return; } catch (e) { }
    try { var d = Date.now() - (+localStorage.getItem('yb_cam_ding_at') || 0); if (d >= 0 && d < 1200) wait = 1200 - d; } catch (e) { }   // 단속카메라 띵동과 겹치지 않게
    setTimeout(function () {
      (window.__turnSaid = window.__turnSaid || []).push(k);
      if (h) { h.sfxPlay('turn' + k); return; }
      try { var p = new Audio(url(k)).play(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
    }, wait);
  }
  function voice(b) {
    var s = said[b.n], now = Date.now(), v = VOICE.filter(function (x) { return b.m <= x + 15; })[0];
    if (!s || now - s.t > 180000) s = said[b.n] = { t: now, first: 0, again: false };
    s.t = now;
    if (!v || b.m < v - 25) return;
    if (!s.first) { s.first = v; speak(b.t + v); }
    else if (!s.again && ((s.first >= 200 && v === 100) || (s.first === 150 && v === 50))) { s.again = true; speak(b.t + v); }
  }
  function arrow(t) {     // 길 위의 흰 화살표: 회전 40m 앞에서 돌고 난 45m 까지
    lines.forEach(function (l) { l.setMap(null); }); lines = [];
    if (!t || !map || map.getLevel() > ZOOM_LV + 1) return;      // 넓게 볼 때는 뭉개져 보여서 그리지 않는다
    var pts = [], i = t.left.length - 1;
    while (i > 0 && t.left[i - 1] <= 40) i--;
    if (i > 0) { var f = (t.left[i - 1] - 40) / (t.left[i - 1] - t.left[i]), a = t.p[i - 1], b = t.p[i]; pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    pts = pts.concat(t.p.slice(i), t.o.slice(1));
    var e = pts[pts.length - 1], q = pts[pts.length - 2], kx = t.kx, ky = 111000, dx = (e[1] - q[1]) * kx, dy = (e[0] - q[0]) * ky, L = Math.hypot(dx, dy) || 1, k = Math.pow(2, map.getLevel() - 3);
    dx /= L; dy /= L;
    function at(f, s) { return new kakao.maps.LatLng(e[0] + (dy * f - dx * s) * k / ky, e[1] + (dx * f + dy * s) * k / kx); }   // 끝에서 앞으로 f m, 옆으로 s m
    var path = pts.map(function (p) { return new kakao.maps.LatLng(p[0], p[1]); }), tri = [at(20, 0), at(-1, 15), at(-1, -15)], O = '#0b2a6b', W = '#ffffff';
    lines = [[15, O, 6], [9, W, 8]].map(function (w) { return new kakao.maps.Polyline({ map: map, path: path, strokeWeight: w[0], strokeColor: w[1], strokeOpacity: 1, zIndex: w[2] }); });
    lines.push(new kakao.maps.Polygon({ map: map, path: tri, strokeWeight: 3, strokeColor: O, strokeOpacity: 1, fillColor: W, fillOpacity: 1, zIndex: 7 }));
  }
  // 티맵처럼 회전 300m 앞부터 길이 잘 보이게 확대하고, 지나면 원래 크기로. 그 사이 손으로 크기를 바꾸면 그대로 둔다
  function zoom(b) {
    if (!map || !follow) return;
    var lv = map.getLevel();
    if (b && b.m <= ZOOM_M && !backLv && lv > ZOOM_LV) { backLv = lv; map.setLevel(ZOOM_LV); }
    else if (!b && backLv) { if (lv === ZOOM_LV) map.setLevel(backLv); backLv = 0; }
  }
  function show(b, turns) {
    zoom(b);
    document.body.classList.toggle('hasTurn', !!b);
    var n = b ? b.n : -1;
    var z = b && map ? map.getLevel() <= ZOOM_LV + 1 : false;
    if (n !== cur || z !== curZ) {
      cur = n; curZ = z; arrow(b ? turns[n] : null);
      if (b) {
        $('turnIcon').setAttribute('d', ICON[b.t]); $('turnName').textContent = NAME[b.t];
        var g = turns[n].g, nx = g > 0 && g <= NEXT_M && turns[n + 1];
        $('turnNext').classList.toggle('on', !!nx); if (nx) $('turnNext').querySelector('path').setAttribute('d', ICON[nx.t]);
      }
    }
    if (b) { var h = Math.max(10, Math.round(b.m / 10) * 10) + '<small>m</small>'; if ($('turnDist').innerHTML !== h) $('turnDist').innerHTML = h; }
  }
  function tick() {
    var turns = route && on() ? YbTurn.load(route.name) : null, now = Date.now();
    if (!turns || !me || now - fixAt > 8000) { if (cur !== -1 || document.body.classList.contains('hasTurn')) show(null); return; }
    preload();
    var b = YbTurn.find(turns, me.lat, me.lon, heading, SHOW_M, route.prog);
    if (b) { lastAt = now; show(b, turns); voice(b); } else if (cur !== -1 && now - lastAt > 1500) show(null);
  }
  setInterval(function () { try { tick(); } catch (e) { console.warn('[지도 회전 안내]', e); } }, 500);
})();
