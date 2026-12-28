// 단속카메라 전방 알림: 진행 방향 앞 500m 안의 카메라를 글자로 알리고(500m 노랑, 200m 빨강 깜빡),
// 200m 앞에서 한 번만 띵동 경고음을 내고, 카메라 제한속도를 넘으면 화면 테두리가 빨갛게 깜빡인다. 노선지도·라이브 모달 공용. 데이터: data/camera/cameras.json
(function () {
  var ALERT_M = 500, NEAR_M = 200, NAME = { speed: '과속', signal: '신호 과속', both: '신호 과속', other: '단속카메라' }, CAUTION_M = 100;
  var cams = null, secs = null, loading = false, secState = {}, prev = null, heading = null, caution = null;

  function dist(a, b, c, d) {
    var r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r;
    return 6371000 * Math.sqrt(x * x + y * y);
  }
  function bear(a, b, c, d) {
    var r = Math.PI / 180, y = Math.sin((d - b) * r) * Math.cos(c * r);
    var x = Math.cos(a * r) * Math.sin(c * r) - Math.sin(a * r) * Math.cos(c * r) * Math.cos((d - b) * r);
    return (Math.atan2(y, x) / r + 360) % 360;
  }
  function load() {
    if (cams || loading) return; loading = true;
    fetch('data/camera/cameras.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : { cameras: [] }; })
      .then(function (j) { cams = j.cameras || []; }).catch(function () { cams = []; loading = false; });
    fetch('data/camera/sections.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : { sections: [] }; })
      .then(function (j) { secs = j.sections || []; window.YbCamera.sections = secs; }).catch(function () { secs = []; });
  }
  // 경고음 (2026-11-01 사용자 지시): 카메라마다 200m 앞에서 띵동 '한 번'만. 500m에서는 글자만, 소리 없음.
  //   노선지도 iframe과 앱이 각자 이 파일을 돌리므로 기록은 저장소(localStorage)와 이 화면 메모리 둘 다에 두고,
  //   가까이 붙은 카메라(상·하행 쌍, 신호+과속 등) 60m 안은 한 묶음으로 한 번만, 경고음 사이는 최소 5초.
  function ding() {
    try { var w = window.sfxPlay ? window : (window.parent && window.parent.sfxPlay ? window.parent : null);
      if (w) { w.sfxPlay('depart'); return; } } catch (e) { }
    try { var a = new Audio('sounds/depart_ding.mp3'), p = a.play(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
  }
  var memSp = {}, lastDing = 0, DING_GAP_MS = 5000, KEEP_MS = 600000;
  function chime(c, d) {
    if (d > NEAR_M) return;
    var now = Date.now(), sp = {};
    try { sp = JSON.parse(localStorage.getItem('yb_cam_spoken3') || '{}') || {}; } catch (e) { sp = {}; }
    for (var mk in memSp) if (!sp[mk]) sp[mk] = memSp[mk];
    for (var k in sp) {
      var o = sp[k]; if (!o || now - o.t > KEEP_MS) { delete sp[k]; continue; }
      if (dist(o.lat, o.lng, c.lat, c.lng) <= 60) { memSp = sp; return; }
    }
    sp[c.lat + ',' + c.lng] = { lat: c.lat, lng: c.lng, t: now };
    memSp = sp;
    try { localStorage.setItem('yb_cam_spoken3', JSON.stringify(sp)); } catch (e) { }
    try { var lg = +(localStorage.getItem('yb_cam_ding_at') || 0); if (lg > lastDing && lg <= now) lastDing = lg; } catch (e) { }
    if (now - lastDing < DING_GAP_MS) return;
    lastDing = now;
    try { localStorage.setItem('yb_cam_ding_at', String(now)); } catch (e) { }
    ding();
  }
  // 제한속도를 넘으면 화면 전체에 은은한 빨간 테두리가 소리 없이 깜빡임
  function over(on) {
    var o = document.getElementById('ybCamOver');
    if (!o) { if (!on) return; o = document.createElement('div'); o.id = 'ybCamOver'; o.className = 'yb-cam-over'; document.body.appendChild(o); }
    o.classList.toggle('on', !!on);
  }
  // 악천후(비·눈·안개·뇌우)에는 제한속도가 줄어드는 도로(예: 인천공항고속도로 100→80): 카메라에 wetLimit 이 있으면 날씨를 보고 고른다
  var wxCode = null, wxAt = 0, wxFetching = false;
  function wxBad() {
    var code = null;
    try { var c = window._weatherCache || (window.parent && window.parent._weatherCache); if (c && c.current && c.current.weather_code != null) code = c.current.weather_code; } catch (e) { }
    if (code == null) {   // 노선지도처럼 앱 날씨가 없으면 영종도 날씨를 직접 받아 20분 동안 저장
      try { var o = JSON.parse(localStorage.getItem('yb_wx') || 'null'); if (o && Date.now() - o.at < 1200000) code = o.code; } catch (e) { }
      if (code == null && !wxFetching) {
        wxFetching = true;
        fetch('https://api.open-meteo.com/v1/forecast?latitude=37.4917&longitude=126.4883&current=weather_code&timezone=Asia%2FSeoul').then(function (r) { return r.json(); })
          .then(function (j) { try { localStorage.setItem('yb_wx', JSON.stringify({ at: Date.now(), code: j.current.weather_code })); } catch (e) { } wxFetching = false; }).catch(function () { setTimeout(function () { wxFetching = false; }, 120000); });
      }
    }
    return code != null && (code === 45 || code === 48 || (code >= 51 && code <= 67) || (code >= 71 && code <= 77) || (code >= 80 && code <= 82) || code >= 95);
  }
  function limitOf(c) { return c.wetLimit && wxBad() ? c.wetLimit : c.limit; }

  // 구간단속을 이미 벗어났는지(2026-12-28): 끝점 80m 안에서 GPS가 끊기면(화면 꺼짐 등) 끝난 줄 모르고 막대가 최대 1시간 남던 문제.
  //   시작→끝 방향으로 잰 위치가 끝을 지났거나, 시작 뒤로 돌아갔거나, 길에서 크게 벗어났거나, 반대로 달리면 끝난 것으로 본다.
  function leftSection(sc, pos) {
    var k = Math.cos(sc.start.lat * Math.PI / 180), M = 111195;
    var ex = (sc.end.lng - sc.start.lng) * k * M, ey = (sc.end.lat - sc.start.lat) * M, L = Math.sqrt(ex * ex + ey * ey) || 1;
    var px = (pos.lon - sc.start.lng) * k * M, py = (pos.lat - sc.start.lat) * M;
    var along = (px * ex + py * ey) / L, side = Math.abs(px * ey - py * ex) / L;
    if (along >= L || along < -200 || side > 1200) return true;
    return heading != null && pos.speed != null && pos.speed >= 20 && Math.abs(((bear(sc.start.lat, sc.start.lng, sc.end.lat, sc.end.lng) - heading + 540) % 360) - 180) > 120;
  }

  // pos = { lat, lon, speed(km/h), heading }, route = 노선 이름(예: '202'), el = 알림 칸
  function update(pos, route, el) {
    if (!el) return; load();
    var best = null, bd = 1e9;
    if (pos && cams && route && (pos.speed == null || pos.speed >= 5)) {
      if (pos.heading != null && !isNaN(pos.heading)) heading = pos.heading;
      else if (prev && dist(prev.lat, prev.lon, pos.lat, pos.lon) > 10) heading = bear(prev.lat, prev.lon, pos.lat, pos.lon);
      if (!prev || dist(prev.lat, prev.lon, pos.lat, pos.lon) > 10) prev = { lat: pos.lat, lon: pos.lon };
      if (heading != null) cams.forEach(function (c) {
        if (c.routes.indexOf(route) < 0) return;
        var d = dist(pos.lat, pos.lon, c.lat, c.lng); if (d > ALERT_M || d >= bd) return;
        if (Math.abs(((bear(pos.lat, pos.lon, c.lat, c.lng) - heading + 540) % 360) - 180) > 50) return;
        // 카메라가 걸리는 진행 방향(dirs, tools/camera_dirs.py)이 정해져 있으면 반대 방향(왕복 중 다른 편) 카메라는 무시
        var cd = c.dirs && c.dirs[route];
        if (cd != null && Math.abs(((cd - heading + 540) % 360) - 180) > 75) return;
        best = c; bd = d;
      });
    }
    // 100m 안으로 들어오면 그 카메라를 붙잡아 두고, 지나칠 때까지 남은 거리를 계속 줄여 보여 준다 (2026-10-15: '주의하세요' 글자는 뺌)
    if (caution && pos) {
      var dl = dist(pos.lat, pos.lon, caution.c.lat, caution.c.lng);
      if (dl < caution.min) caution.min = dl;
      if (dl > caution.min + 30 || dl > 300) caution = null; else { best = caution.c; bd = dl; }
    } else if (caution) caution = null;
    if (!caution && best && bd <= CAUTION_M) caution = { c: best, min: bd };
    // ---- 구간단속: 시작점 접근 알림 → 구간 안 평균속도·남은 거리 → 끝점 통과 ----
    var sec = null, secD = 0, inSec = null;
    if (pos && secs && route) {
      var nowT = Date.now();
      secs.forEach(function (sc) {
        if (sc.routes.indexOf(route) < 0) return;
        var st = secState[sc.name], ds = dist(pos.lat, pos.lon, sc.start.lat, sc.start.lng), de = dist(pos.lat, pos.lon, sc.end.lat, sc.end.lng);
        if (st) {   // 구간 안
          var step = dist(st.last.lat, st.last.lon, pos.lat, pos.lon);
          if (step > 3) { st.dist += step; st.last = { lat: pos.lat, lon: pos.lon }; }
          if (de <= 80 || nowT - st.t0 > 3600000 || leftSection(sc, pos)) { delete secState[sc.name]; return; }
          inSec = { sc: sc, st: st, left: de }; return;
        }
        if (heading == null || (pos.speed != null && pos.speed < 5)) return;
        var okDir = Math.abs(((bear(sc.start.lat, sc.start.lng, sc.end.lat, sc.end.lng) - heading + 540) % 360) - 180) <= 60;
        if (!okDir) return;
        if (ds <= 80) { secState[sc.name] = { t0: nowT, dist: 0, last: { lat: pos.lat, lon: pos.lon } }; inSec = { sc: sc, st: secState[sc.name], left: de, fresh: true }; return; }
        if (ds <= ALERT_M && ds < (sec ? secD : 1e9) && Math.abs(((bear(pos.lat, pos.lon, sc.start.lat, sc.start.lng) - heading + 540) % 360) - 180) <= 50) { sec = sc; secD = ds; }
      });
    }
    if (inSec) {
      var sc = inSec.sc, sp = inSec.st, secs_ = (Date.now() - sp.t0) / 1000;
      var avg = secs_ > 20 && sp.dist > 100 ? sp.dist / secs_ * 3.6 : (pos.speed != null ? pos.speed : 0);
      var bad = sc.limit > 0 && (avg > sc.limit || (pos.speed != null && pos.speed > sc.limit));
      el.className = 'yb-cam on' + (bad ? ' near' : '');
      el.innerHTML = '<span>구간단속 <b class="lim">' + sc.limit + '</b>km · 평균 <b class="lim">' + Math.round(avg) + '</b></span><b>' + (inSec.left >= 1000 ? (inSec.left / 1000).toFixed(1) + 'km' : Math.round(inSec.left / 10) * 10 + 'm') + '</b>';
      if (inSec.fresh) chime({ lat: sc.start.lat, lng: sc.start.lng }, 0);
      over(bad); return;
    }
    if (sec && (!best || secD < bd)) {
      el.className = 'yb-cam on' + (secD <= NEAR_M ? ' near' : '');
      el.innerHTML = '<span>구간단속 시작 <b class="lim">' + sec.limit + '</b>km</span><b>' + (Math.round(secD / 10) * 10) + 'm</b>';
      chime({ lat: sec.start.lat, lng: sec.start.lng }, secD); over(false); return;
    }
    if (!best) { el.className = 'yb-cam'; over(false); return; }
    el.className = 'yb-cam on' + (bd <= NEAR_M || caution ? ' near' : '');
    var lim = limitOf(best);
    el.innerHTML = '<span>' + NAME[best.type] + (lim ? ' <b class="lim">' + lim + '</b>km' : '') + (best.wetLimit && lim === best.wetLimit ? ' 악천후' : '') + '</span><b>' + (Math.round(bd / 10) * 10 + 'm') + '</b>';
    chime(best, bd);
    over(lim > 0 && pos.speed != null && pos.speed > lim);
  }
  window.YbCamera = { update: update, load: load };
})();
