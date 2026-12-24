// ================================================================
// 🙂 [손님의견] script_guest_report.js  (2026-12-24 사용자 지시, 서버: GuestBell.js guest_report)
// - 근무정보 > [손님의견]: 내가 받은 별점(주간·월간·전체), 이용 횟수(QR로 들어온 손님), 손님 한마디(최신 200개).
// - 시험 중: 아래 DRIVERS 기사에게만 버튼이 보인다(공고문 버튼이 반으로 줄고 그 옆). 본인 것만 서버가 내려 준다.
// ================================================================
(function () {
  var DRIVERS = ['유재필'], data = null, owner = '', kind = 'week', off = 0, seq = 0;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function allowed() { return !(typeof isFamilyUser !== 'undefined' && isFamilyUser) && DRIVERS.indexOf(String(window.currentDriver || '')) >= 0; }

  function paintButton() {
    var b = $('btnStatsGuest'), n = $('btnStatsNotice'), on = allowed();
    if (!b || !n) return;
    if (owner && owner !== window.currentDriver) { data = null; owner = ''; seq++; }
    if ((b.style.display !== 'none') === on) return;
    b.style.display = on ? '' : 'none';
    n.style.gridColumn = on ? '' : 'span 2';
    if (!on && window.currentStatsSubView === 'guest') window.selectStatsSubView('summary');
  }
  setInterval(paintButton, 1000);

  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function md(s) { return Number(s.slice(5, 7)) + '월 ' + Number(s.slice(8, 10)) + '일'; }
  function range() {   // 주간은 월요일~일요일(주간일정과 같음)
    var t = new Date(), a, b;
    if (kind === 'week') {
      a = new Date(t.getFullYear(), t.getMonth(), t.getDate() - (t.getDay() + 6) % 7 + off * 7);
      b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6);
      return [ymd(a), ymd(b), md(ymd(a)) + ' ~ ' + md(ymd(b))];
    }
    if (kind === 'month') {
      a = new Date(t.getFullYear(), t.getMonth() + off, 1);
      b = new Date(a.getFullYear(), a.getMonth() + 1, 0);
      return [ymd(a), ymd(b), a.getFullYear() + '년 ' + (a.getMonth() + 1) + '월'];
    }
    return ['0000', '9999', '전체 기간'];
  }

  var CARD = 'background:#0f172a; border:1.5px solid #334155; border-radius:12px; padding:14px 12px; margin-bottom:10px;';
  var HEAD = 'font-size:15px; font-weight:900; color:#94a3b8; margin-bottom:8px;';
  function render() {
    var box = $('guestReportBox');
    if (!box) return;
    if (!data) { box.innerHTML = '<p style="font-size:14px; color:#94a3b8; text-align:center; margin:16px 0;">불러오는 중...</p>'; return; }
    var msgs = data.msgs, r = range(), c = [0, 0, 0, 0, 0], use = 0, n = 0, sum = 0, i;
    Object.keys(data.rates).forEach(function (d) { if (d >= r[0] && d <= r[1]) data.rates[d].forEach(function (v, k) { c[k] += v; }); });
    Object.keys(data.use).forEach(function (d) { if (d >= r[0] && d <= r[1]) use += data.use[d]; });
    for (i = 0; i < 5; i++) { n += c[i]; sum += c[i] * (i + 1); }
    var avg = n ? sum / n : 0, max = Math.max.apply(null, c) || 1;
    var seg = [['week', '주간'], ['month', '월간'], ['all', '전체']].map(function (x) {
      var on = kind === x[0];
      return '<button type="button" data-k="' + x[0] + '" style="flex:1; height:42px; border-radius:10px; border:1.5px solid ' + (on ? '#facc15' : '#475569') + '; background:' + (on ? '#facc15' : '#0f172a') + '; color:' + (on ? '#1e293b' : '#e2e8f0') + '; font-size:16px; font-weight:900;">' + x[1] + '</button>';
    }).join('');
    function arrow(v, t, dis) { return '<button type="button" data-m="' + v + '" aria-label="' + t + '"' + (dis ? ' disabled' : '') + ' style="width:44px; height:40px; border:none; border-radius:10px; background:#334155; color:#fff; font-size:20px; font-weight:900; opacity:' + (dis ? '.3' : '1') + ';">' + (v < 0 ? '‹' : '›') + '</button>'; }
    var nav = kind === 'all' ? '' : '<div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">' + arrow(-1, '이전', false) + '<b style="font-size:17px; color:#f8fafc;">' + r[2] + '</b>' + arrow(1, '다음', off >= 0) + '</div>';
    var stars = '<div style="position:relative; display:inline-block; font-size:26px; line-height:1; color:#475569; white-space:nowrap;">★★★★★<div style="position:absolute; left:0; top:0; overflow:hidden; width:' + (avg / 5 * 100) + '%; color:#facc15;">★★★★★</div></div>';
    var bars = '';
    for (i = 4; i >= 0; i--) bars += '<div style="display:flex; align-items:center; gap:8px; margin-top:6px;"><span style="width:32px; font-size:14px; font-weight:800; color:#e2e8f0;">' + (i + 1) + '점</span><span style="flex:1; height:12px; border-radius:6px; background:#1e293b; overflow:hidden;"><span style="display:block; height:100%; width:' + (c[i] / max * 100) + '%; background:#facc15;"></span></span><span style="width:44px; text-align:right; font-size:14px; font-weight:800; color:#e2e8f0;">' + c[i] + '명</span></div>';
    function num(t, v, u, col) { return '<div style="flex:1; text-align:center;"><div style="font-size:14px; font-weight:800; color:#94a3b8;">' + t + '</div><div style="font-size:30px; font-weight:900; color:' + col + ';">' + v + '<small style="font-size:15px; margin-left:2px;">' + u + '</small></div></div>'; }
    box.innerHTML = '<div style="display:flex; gap:6px; margin-bottom:10px;">' + seg + '</div>' + nav +
      '<div style="' + CARD + '"><div style="' + HEAD + '">내가 받은 별점</div>' +
      (n ? '<div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;"><b style="font-size:40px; line-height:1; color:#facc15;">' + avg.toFixed(1) + '</b>' + stars + '<span style="font-size:16px; font-weight:800; color:#e2e8f0;">' + n + '명</span></div>' + bars
        : '<div style="font-size:15px; font-weight:700; color:#cbd5e1;">이 기간에 받은 별점이 없습니다.</div>') + '</div>' +
      '<div style="' + CARD + '"><div style="' + HEAD + '">이용 횟수</div><div style="display:flex;">' + num('QR로 들어온 손님', use, '명', '#38bdf8') + '</div></div>' +
      '<div style="' + CARD + 'margin-bottom:0;"><div style="' + HEAD + '">손님 한마디</div>' +
      (msgs.length ? '<div style="max-height:420px; overflow-y:auto; -webkit-overflow-scrolling:touch;">' + msgs.map(function (m, k) {
        return '<div style="padding:10px 0;' + (k ? ' border-top:1px solid #334155;' : '') + '"><div style="font-size:17px; font-weight:700; line-height:1.45; color:#f8fafc; overflow-wrap:anywhere;">' + esc(m[3]) + '</div><div style="font-size:13px; font-weight:700; color:#94a3b8; margin-top:3px;">' + esc(md(m[0]) + ' ' + m[1] + (m[2] ? ' · ' + m[2] + '번' : '')) + '</div></div>';
      }).join('') + '</div>' : '<div style="font-size:15px; font-weight:700; color:#cbd5e1;">아직 받은 한마디가 없습니다.</div>') + '</div>';
    box.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind = b.getAttribute('data-k'); off = 0; render(); }; });
    box.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { off = Math.min(0, off + Number(b.getAttribute('data-m'))); render(); }; });
  }

  window.renderGuestReport = function () {
    if (!allowed()) return;
    var me = window.currentDriver, mine = ++seq;
    render();
    fetch(window.GAS_WEB_APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'guest_report' }) })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (mine !== seq || me !== window.currentDriver) return;
        if (!r || !r.success) throw new Error('report');
        data = r; owner = me; render();
      }).catch(function () {
        if (mine === seq && !data) $('guestReportBox').innerHTML = '<p style="font-size:14px; color:#f87171; text-align:center; margin:16px 0;">불러오지 못했습니다. 잠시 후 다시 눌러 주세요.</p>';
      });
  };
})();
