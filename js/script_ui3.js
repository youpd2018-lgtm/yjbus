// ================================================================
// 🆕 [새 메인 화면 ui3 "버스 콕핏"] script_ui3.js
// - 켜짐/꺼짐: <html> 의 'ui3' 클래스 (index.html head 에서 붙임). 되돌리기 ?ui3=0, 다시 켜기 ?ui3=1
// - 노안모드(html.senior)에서는 CSS 가 적용되지 않아 기존 화면 그대로
// - 값은 script_ui2.js 가 채우는 숨은 박스(#yb2Route 등)를 따라 적는 방식 → 기존 JS 는 그대로 작동
// - 박스 안 버스 아이콘 = 난이도 색 선택 (녹색 쉬움 / 파랑 기본 / 노랑 약간 힘듦 / 빨강 하드)
//   js/script_difficulty.js 의 window.ybDiffApi 로 저장·불러오기 (색을 안 골랐으면 파랑으로 보임)
// ================================================================
(function () {
    var html = document.documentElement;
    function $(id) { return document.getElementById(id); }
    function txt(id) { var e = $(id); return e ? (e.textContent || '').trim() : ''; }
    function setTxt(id, v) { var e = $(id); if (e && e.textContent !== v) e.textContent = v; }
    function watch(id, fn, attrs) {
        var el = $(id);
        if (!el || !window.MutationObserver) return;
        var o = { childList: true, characterData: true, subtree: true };
        if (attrs) { o.attributes = true; o.attributeFilter = attrs; }
        new MutationObserver(fn).observe(el, o);
    }

    // ---- 기사 이름 (박스 바깥 왼쪽 위) ----
    function renderName() {
        var n = '';
        try { n = (typeof getLoggedInDriverName === 'function' ? getLoggedInDriverName() : '') || window.currentDriver || ''; } catch (e) {}
        n = String(n || '').trim();
        setTxt('yb4Name', n ? n + ' 기사님' : '');
        // 이름 옆 간선/지선 표시 (가족 계정은 표시 안 함)
        var lb = document.getElementById('yb4Line');
        if (lb) {
            var me = null;
            try { me = (typeof getUsersList === 'function' ? getUsersList() : []).find(function (u) { return u && u.name === n; }); } catch (e) {}
            if (n && me && me.userType !== 'family') {
                var ln = me.line === 'jiseon' ? 'jiseon' : 'ganseon';
                lb.setAttribute('data-line', ln); lb.textContent = ln === 'jiseon' ? '지선' : '간선'; lb.style.display = '';
            } else { lb.style.display = 'none'; }
        }
    }

    // ---- 휴무일: 박스 안에 계절 창가 그림 + '휴무' (간선·지선 같음). 미등록·운행종료 등은 그림 없이 비워 둠 ----
    var OFFS = ['휴무', '휴일', '연차', '공가', '병가'];
    function renderRest(bus, off) {
        var el = $('yb4Rest'), on = off && txt('yb2CdV') === '휴무';
        bus.classList.toggle('rest', on);
        if (!el || !on) return;
        var inp = $('searchDate'), m = inp && inp.value ? +inp.value.split('-')[1] : new Date().getMonth() + 1;
        var s = m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
        if (el.getAttribute('data-s') !== s) { el.setAttribute('data-s', s); el.style.backgroundImage = 'url(img/rest_' + s + '.webp?v=2)'; }
    }
    // 휴무일 아래 박스: 보고 있는 날 다음의 첫 근무 (45일 안, 없으면 null)
    function nextDuty() {
        var inp = $('searchDate'); if (!inp || !inp.value) return null;
        var p = inp.value.split('-'), z = function (n) { return (n < 10 ? '0' : '') + n; };
        for (var i = 1; i <= 45; i++) {
            var d = new Date(+p[0], +p[1] - 1, +p[2] + i), k = 'sched_' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()), o = null;
            try { o = JSON.parse(localStorage.getItem(typeof getDriverKey === 'function' ? getDriverKey(k) : k)); } catch (e) { }
            if (!o || !o.route || o.route === '-' || OFFS.indexOf(o.workType) >= 0) continue;
            var t = null; try { t = calculateStartAndHandoverTime(o.route, o.seq, o.time); } catch (e) { }
            return { day: (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + '일월화수목금토'.charAt(d.getDay()) + ')', time: t && t.startTime && t.startTime !== '-' ? t.startTime : '', route: String(o.route).replace(/(평일|휴일)?\s*(\(.*\))?$/, '') + '번' };
        }
        return null;
    }

    // ---- 노선·순번·대수·차량번호 ----
    function renderBus() {
        var bus = $('yb4Bus');
        if (!bus) return;
        var route = txt('yb2Route');
        var working = route !== '' && route !== '-';
        bus.classList.toggle('off', !working);   // 휴무·미등록 등
        renderRest(bus, !working);
        setTxt('yb4Route', working ? route : '');
        // 평일 16대 / 6순번
        var sub = txt('yb2Sub'), seq = txt('yb2Seq'), lbl = txt('yb2SeqLbl');
        var seqTxt = seq && seq !== '-' ? seq + (lbl || '순번') : '';
        setTxt('yb4Fleet', sub);
        setTxt('yb4Seq', seqTxt);
        // 가운데 줄이 길어지면 글자를 조금 줄임 (10자까지 44, 그 이상은 비율로 줄여 최소 26)
        var fs = $('yb4Fs');
        if (fs) {
            var len = (sub + ' ' + seqTxt).length;
            var size = Math.max(26, Math.min(44, Math.floor(44 * 10 / Math.max(len, 10))));
            var v = 'calc(var(--u) * ' + size + ')';
            if (fs.style.fontSize !== v) fs.style.fontSize = v;
        }
        // 차량번호: 뒤 네 자리만
        var no = txt('yb2BusNo').replace(/[^\d]/g, '');
        setTxt('yb4Plate', no ? no.slice(-4) : '');
        renderName();
        renderEyes();
        renderArc();
    }

    // ---- 시작 / 종료 / 교대 ----
    function renderTimes() {
        renderPlaces();
        // 시간표에서 빨강인 시작·종료 시간은 빨강 글자로 (교대는 항상 노란색)
        // (노안모드가 쓰는 옛 칸 yb2Start/yb2End 에도 같은 규칙 적용)
        [['yb4Start', 'bliStartTime'], ['yb4End', 'bliEndTime'], ['yb2Start', 'bliStartTime'], ['yb2End', 'bliEndTime']].forEach(function (p) {
            var t = $(p[0]), src = $(p[1]);
            if (t) t.classList.toggle('red', !!src && src.getAttribute('data-c') === 'red');
        });
        setTxt('yb4Hand', showPartner ? partnerText() : txt('yb2Hand'));
        renderArc();
        renderStops();
    }

    // ---- 시작·종료 시간을 누르면 시작 장소·종료 장소 (다시 누르면 시간, 2026-12-28 사용자 지시) ----
    var placeOn = [false, false];
    function placeText(end) {
        var t = txt(end ? 'yb2End' : 'yb2Start');
        try {
            var me = null;
            try { me = (typeof isFamilyUser !== 'undefined' && isFamilyUser) ? targetDriverName : currentDriver; } catch (e) { }
            if (!me) me = localStorage.getItem('loggedInUser');
            var sd = JSON.parse(localStorage.getItem('jpil_user_' + me + '_sched_' + $('searchDate').value) || 'null');
            var rounds = (sd && window.ytTimetableRounds && window.ytTimetableRounds(sd.route, sd.seq)) || [], heads = sd ? getHeaderArray(sd.route, sd.seq) : [];
            var cells = [];
            rounds.forEach(function (r) { for (var c = 1; c <= 3; c++) if (r['time' + c]) cells.push([String(r['time' + c]).trim(), (r.places || heads)[c - 1] || heads[c - 1]]); });
            if (end) cells.reverse();
            var hit = cells.filter(function (x) { return x[0] === t; })[0];
            return (hit && hit[1]) || t;
        } catch (e) { return t; }
    }
    function renderPlaces() {
        ['yb4Start', 'yb4End'].forEach(function (id, j) {
            var t = txt(j ? 'yb2End' : 'yb2Start'), v = placeOn[j] ? placeText(j === 1) : t, el = $(id);
            setTxt(id, v);
            if (el) el.classList.toggle('place', v !== t);
        });
    }

    // ---- 교대 시간을 누르면 교대자 이름 (다시 누르면 교대 시간) ----
    //      정류장 3개 모드에서도 마지막 칸을 누르면 4초 동안 교대자 이름이 나옴(2026-12-14). 교대자 = 같은 날·노선·순번의 반대 근무시간(오전↔오후) 기사
    var showPartner = false;
    var partnerKey = '';   // 정류장 3개 모드: 교대자 이름을 보여 주는 노란(교대) 정류장의 key. 다시 누르면 시간으로
    var lastPicked = null;
    function partnerText() {
        try {
            var inp = $('searchDate'), me = null;
            try { me = (typeof isFamilyUser !== 'undefined' && isFamilyUser) ? targetDriverName : currentDriver; } catch (e) { }
            if (!me) me = localStorage.getItem('loggedInUser');
            if (!inp || !inp.value || !me) return txt('yb2Hand');
            var mine = JSON.parse(localStorage.getItem('jpil_user_' + me + '_sched_' + inp.value) || 'null');
            var ro = JSON.parse(localStorage.getItem('yb_roster_v1') || 'null');
            var day = ro && ro.days && ro.days[inp.value];
            if (!mine || !day || !mine.route || mine.route === '-') return '없음';
            var names = Object.keys(day).filter(function (n) {
                var r = day[n];
                return n !== me && r && r.route === mine.route && r.seq === mine.seq && r.time !== mine.time && r.workType !== '휴무';
            });
            return names.length ? names.join(' ') : '없음';
        } catch (e) { return txt('yb2Hand'); }
    }
    // 2026-12-14 사용자 지시: 노란색(교대) 시간을 누를 때만 교대자 이름, 다시 누르면 시간. 다른 시간은 눌러도 아무 일 없음
    function initPartner() {
        var box = document.querySelector('.yb4-stats');
        if (!box) return;
        var cells = box.querySelectorAll('.yb4-st');
        Array.prototype.forEach.call(cells, function (cell, j) {
            cell.addEventListener('click', function () {
                if (box.classList.contains('stops')) {   // 정류장 3개 모드: 그 칸이 노란 정류장일 때만
                    var it = lastPicked && lastPicked[j];
                    if (!it || it.color !== 'yellow') return;
                    partnerKey = partnerKey === it.key ? '' : it.key;
                    renderStops();
                    return;
                }
                if (!cell.classList.contains('hand')) { placeOn[j] = !placeOn[j]; renderPlaces(); return; }   // 시작·종료: 장소
                showPartner = !showPartner;
                setTxt('yb4Hand', showPartner ? partnerText() : txt('yb2Hand'));
            });
        });
    }
    function syncPartnerCursor() {   // 누를 수 있는 칸(노란 시간)에만 손가락 모양
        var box = document.querySelector('.yb4-stats'); if (!box) return;
        var cells = box.querySelectorAll('.yb4-st'), stops = box.classList.contains('stops');
        for (var j = 0; j < cells.length; j++) {
            var ok = stops ? !!(lastPicked && lastPicked[j] && lastPicked[j].color === 'yellow') : true;
            cells[j].style.cursor = ok ? 'pointer' : '';
        }
    }

    // ---- 교대 시간이 지나면: 시작·종료·교대 자리에 '다음 정류장 3개'를 밀어내듯 보여 줌 (라이브 모달 거점과 같은 방식) ----
    //      [다음 정류장, 그 다음, 그 다음다음] → 정류장을 지나면 한 칸씩 앞으로 밀림. 정류장이 다 끝나면 마지막 정류장까지 마지막 칸에 그대로 둠(원래대로 돌아가지 않음, 날짜가 오늘이 아니거나 교대 전이면 원래 시작·종료·교대).
    var SEQ_COLOR = { yellow: '#fbbf24', red: '#ef4444', important: '#ef4444', blue: '#38bdf8' };
    var lastFirstKey = '';
    function todayStops() {
        var inp = $('searchDate');
        if (!inp || !inp.value) return null;
        if (typeof getDriverKey !== 'function' || typeof customGetItem !== 'function' || typeof getHeaderArray !== 'function' || typeof parseTimeToDate !== 'function') return null;
        var saved = localStorage.getItem(getDriverKey('sched_' + inp.value));
        if (!saved) return null;
        var sched; try { sched = JSON.parse(saved); } catch (e) { return null; }
        if (!sched || !sched.route || !sched.seq || sched.route === '-' || OFFS.indexOf(sched.workType) >= 0 || OFFS.indexOf(sched.route) >= 0) return null;   // 휴무일엔 정류장 시간이 없음(기본 시간표 06:00~ 이 나오던 것 막기)
        var list = customGetItem(sched.route, sched.seq), heads = getHeaderArray(sched.route, sched.seq);
        var cols = heads ? heads.length : 0;
        if (!list || !list.length || !cols) return null;
        var yellow = -1;
        for (var i = 0; i < list.length && yellow < 0; i++)
            for (var c = 1; c <= cols; c++) if (list[i]['c' + c] === 'yellow') { yellow = i; break; }
        var from = 0, to = list.length - 1;
        if (sched.time === '오전') { to = yellow >= 0 ? yellow : Math.min(2, list.length - 1); }
        else if (sched.time === '오후') { from = yellow >= 0 ? yellow + 1 : Math.min(3, list.length - 1); }
        var out = [], prev = null;
        for (var t = from; t <= to; t++) {
            var trip = list[t], h = heads;
            if (t === 0 && typeof getFirstTripHeaderArray === 'function') {
                var fh = getFirstTripHeaderArray(sched.route, sched.seq);
                if (fh && fh.enabled && Array.isArray(fh.headers) && fh.headers.length) h = fh.headers;
            }
            for (var k = 1; k <= cols; k++) {
                var ts = trip['time' + k];
                if (!ts || String(ts).trim() === '' || String(ts).trim() === '-') continue;
                var d = parseTimeToDate(ts, inp.value);
                if (!d) continue;
                if (prev && d.getTime() < prev.getTime() - 2 * 3600 * 1000) d.setDate(d.getDate() + 1);
                prev = new Date(d);
                out.push({ key: t + '-' + k, name: h[k - 1] || ('정류장' + k), time: String(ts).length >= 8 ? String(ts).substring(0, 5) : String(ts), date: d, color: trip['c' + k] || '' });
            }
        }
        return out;
    }
    // 지금(또는 다음으로 갈) 회차 번호: 다음 정류장이 속한 회차. 다 끝났으면 마지막 회차. (난이도 색을 회차별로 기록하는 데 씀)
    window.ybCurrentTrip = function () {
        try {
            var stops = todayStops();
            if (!stops || !stops.length) return 0;
            var now = new Date(), ni = -1;
            for (var i = 0; i < stops.length; i++) if (stops[i].date > now) { ni = i; break; }
            if (ni < 0) ni = stops.length - 1;
            return (+String(stops[ni].key).split('-')[0]) + 1;
        } catch (e) { return 0; }
    };
    // 지금(또는 다음으로 갈) 편도: 왕복 회차(출발·기점·도착이 다 있는 회차)에서 기점 전이면 '가는길', 기점 뒤면 '오는길'. 편도만 있는 회차는 ''.
    // 오늘 내 회차 목록 (색 고르는 창의 회차 단추용): [{trip: 3, round: true}] round = 출발·기점·도착이 다 있는 왕복 회차
    window.ybMyTrips = function () {
        try {
            var stops = todayStops();
            if (!stops || !stops.length) return [];
            var cnt = {}, order = [];
            for (var i = 0; i < stops.length; i++) {
                var t = +String(stops[i].key).split('-')[0] + 1;
                if (!cnt[t]) { cnt[t] = 0; order.push(t); }
                cnt[t]++;
            }
            return order.map(function (t) { return { trip: t, round: cnt[t] >= 3 }; });
        } catch (e) { return []; }
    };
    window.ybCurrentLeg = function () {
        try {
            var stops = todayStops();
            if (!stops || !stops.length) return '';
            var now = new Date(), ni = -1;
            for (var i = 0; i < stops.length; i++) if (stops[i].date > now) { ni = i; break; }
            if (ni < 0) ni = stops.length - 1;
            var t = String(stops[ni].key).split('-')[0], n = 0;
            for (var j = 0; j < stops.length; j++) if (String(stops[j].key).split('-')[0] === t) n++;
            if (n < 3) return '';
            return (+String(stops[ni].key).split('-')[1]) <= 2 ? '가는길' : '오는길';
        } catch (e) { return ''; }
    };
    function renderStops() {
        var box = document.querySelector('.yb4-stats');
        if (!box) return;
        var cells = box.querySelectorAll('.yb4-st');
        var picked = null;
        try {
            var now = new Date(), inp = $('searchDate');
            var isToday = false;
            if (inp && inp.value) { var p = inp.value.split('-'); isToday = +p[0] === now.getFullYear() && +p[1] === now.getMonth() + 1 && +p[2] === now.getDate(); }
            // 오전 근무는 교대 시간이 퇴근 시간이고 오후 근무는 교대 시간이 출근 시간이라, 교대 시간이 아니라
            // '내 첫 운행(첫 정류장 시간)이 시작된 뒤'부터 라이브 모달 거점처럼 움직임. 그 전에는 시작·종료·교대.
            if (isToday) {
                var stops = todayStops();
                if (stops && stops.length && now >= stops[0].date) {
                    var ni = -1;
                    for (var i = 0; i < stops.length; i++) if (stops[i].date > now) { ni = i; break; }
                    if (ni < 0) ni = stops.length - 1;   // 정류장이 다 끝나면 마지막 정류장까지 마지막 칸에 그대로 보여 줌
                    var st0 = Math.max(0, Math.min(ni, stops.length - 3));
                    picked = stops.slice(st0, st0 + 3);
                }
            }
        } catch (e) { picked = null; }
        var on = !!picked && picked.length > 0;
        var was = box.classList.contains('stops');
        box.classList.toggle('stops', on);
        if (on) { showPartner = false; placeOn = [false, false]; ['yb4Start', 'yb4End'].forEach(function (id) { var e = $(id); if (e) e.classList.remove('place'); }); }
        var labels = ['시작', '종료', '교대'];
        for (var j = 0; j < 3; j++) {
            var cell = cells[j]; if (!cell) continue;
            var l = cell.children[0], v = cell.children[1];
            if (on) {
                var it = picked[j];
                if (it && partnerKey && it.key === partnerKey) {   // 노란 교대 정류장을 눌렀으면 교대자 이름 (노란색)
                    cell.style.visibility = '';
                    var pn = partnerText();
                    if (l.textContent !== '교대자') l.textContent = '교대자';
                    if (v.textContent !== pn) v.textContent = pn;
                    v.style.color = '#FDE047'; v.classList.remove('red');
                    continue;
                }
                cell.style.visibility = it ? '' : 'hidden';
                if (it) {
                    if (l.textContent !== it.name) l.textContent = it.name;
                    if (v.textContent !== it.time) v.textContent = it.time;
                    v.style.color = SEQ_COLOR[it.color] || '';
                    v.classList.remove('red');
                }
            } else {
                cell.style.visibility = '';
                if (l.textContent !== labels[j]) l.textContent = labels[j];
                v.style.color = '';
            }
        }
        lastPicked = on ? picked : null;
        if (!on) partnerKey = '';
        syncPartnerCursor();
        if (on) {
            if (lastFirstKey && lastFirstKey !== picked[0].key) { box.classList.remove('slide'); void box.offsetWidth; box.classList.add('slide'); }
            lastFirstKey = picked[0].key;
        } else lastFirstKey = '';
        if (was && !on) renderTimes();   // 원래 시작·종료·교대(빨강 표시 포함)로 되돌림
    }

    // ---- 시간 카운트 (두 줄) ----
    function renderCd() {
        var L = $('yb2CdL'), V = $('yb2CdV'), l = $('yb4CdL'), v = $('yb4CdV');
        if (!L || !V || !l || !v) return;
        renderBus();   // 휴무 글자 따라가기
        var lh = L.innerHTML, vt = V.textContent, rest = $('yb4Bus') && $('yb4Bus').classList.contains('rest'), nd = null;
        if (rest) { nd = nextDuty(); lh = nd ? '다음 근무 ' + nd.day : ''; vt = nd ? nd.time + nd.route : ''; }   // '휴무'는 위 그림에 크게 있음
        if (lh.indexOf('LIVE') >= 0) lh = '여기를 터치하면 라이브 모드로 들어갑니다';   // 운행중 안내 문구
        if (l.innerHTML !== lh) l.innerHTML = lh;
        l.classList.toggle('long', l.textContent.length > 18);   // 긴 문구는 칸을 넘지 않게 글자를 줄임
        v.classList.toggle('next', !!rest);
        if (v.textContent !== vt) {
            v.textContent = rest && nd ? nd.time : vt;
            if (rest && nd) { var rb = document.createElement('b'); rb.textContent = nd.route; v.appendChild(rb); }   // 시작 시간 옆에 노선 번호
        }
        var vc = rest ? '' : V.style.color;
        if (v.style.color !== vc) v.style.color = vc;
    }

    // ---- 하루 진행선: 처음엔 선이 꽉 차 있고, 시간이 지날수록 색이 빠짐 ----
    //      (12시 위치에서 시계 방향으로 지나간 만큼 색이 사라져 마지막엔 비게 됨)
    //      오늘은 시작~종료 사이 지금 위치, 지난 날은 모두 빠진 상태, 앞날은 꽉 찬 상태
    function toMin(s) { var m = /(\d{1,2}):(\d\d)/.exec(s || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; }
    function renderArc() {
        var arc = $('yb4Arc'), bus = $('yb4Bus');
        if (!arc || !bus) return;
        var off = bus.classList.contains('off');
        var frac = 0;   // 지나간 비율 (0 = 아직 안 시작, 1 = 끝남)
        if (!off) {
            var inp = $('searchDate'), s = toMin(txt('yb2Start')), e = toMin(txt('yb2End'));
            if (inp && inp.value && s !== null && e !== null) {
                var p = inp.value.split('-');
                var d = new Date(+p[0], +p[1] - 1, +p[2]);
                var now = new Date();
                var wn = window.ybWorkNow ? window.ybWorkNow() : now, t0 = new Date(wn.getFullYear(), wn.getMonth(), wn.getDate());
                if (d < t0) frac = 1;
                else if (d > t0) frac = 0;
                else {
                    if (e <= s) e += 1440;
                    var cur = now.getHours() * 60 + now.getMinutes();
                    if (cur < s && e > 1440 && cur + 1440 <= e) cur += 1440;   // 자정 넘긴 운행의 새벽 시간
                    frac = Math.max(0, Math.min(1, (cur - s) / (e - s)));
                }
            }
        }
        var gone = Math.round(frac * 1000);
        arc.setAttribute('stroke-dasharray', (1000 - gone) + ' 1000');
        arc.setAttribute('stroke-dashoffset', -gone);
        arc.style.opacity = (off || frac >= 1) ? '0' : '1';   // 다 빠졌거나 근무 없는 날은 색선 없음
    }

    // ---- 날짜 줄: 오늘이면 html 에 표시, 날짜 입력칸 맞추기 ----
    function renderDateBits() {
        html.classList.toggle('yb4-today', txt('yb2DateRel') === '오늘');
        var s = $('searchDate'), i = $('yb4DateIn');
        if (s && i && i.value !== s.value) i.value = s.value;
        renderCd();   // 휴무일끼리 넘길 때도 계절 그림과 다음 근무가 바뀌게
        renderArc();
    }
    window.yb4GoToday = function () {
        var s = $('searchDate');
        if (!s) return;
        var t = window.ybWorkNow ? window.ybWorkNow() : new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
        s.value = t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate());
        if (typeof onDateInputChange === 'function') onDateInputChange();
    };

    // ---- 버스 아이콘 = 난이도 색 ----
    var LEVELS = { green: '#4ADE80', blue: '#60A5FA', yellow: '#FCD34D', red: '#F87171' };
    function shownColor() {
        var api = window.ybDiffApi, c = api && api.color ? api.color() : '';
        return LEVELS[c] ? c : 'blue';   // 아직 아무도 안 골랐으면 기본(파랑·무난)
    }
    function renderEyes() {
        var icon = $('yb4BusIcon'), c = shownColor();
        if (icon) icon.setAttribute('fill', LEVELS[c]);
        var q = document.querySelector('#yb4Lamp .yb4-pick-t'), tr = typeof window.ybCurrentTrip === 'function' ? window.ybCurrentTrip() : 0;
        var lb = window.ybDiffApi && window.ybDiffApi.label ? window.ybDiffApi.label() : '';
        if (q) { var qt = lb ? lb + '은 어떤가요?' : (tr ? tr + '회차는 어떤가요?' : '이 순번은 어떤가요?'); if (q.textContent !== qt) q.textContent = qt; }   // 색은 요일·회차·편도별로 기록됨
        var btns = document.querySelectorAll('#yb4Lamp button[data-c]');
        for (var j = 0; j < btns.length; j++) btns[j].classList.toggle('sel', btns[j].getAttribute('data-c') === c);
        // 회차 고르기: 오늘 내 회차 단추 (2026-12-14 사용자 지시)
        var tw = $('yb4PickTrip'), api3 = window.ybDiffApi;
        if (tw && api3 && api3.trips) {
            var list = api3.trips(), sig = list.map(function (o) { return o.trip; }).join(',');
            if (tw.getAttribute('data-sig') !== sig) {
                tw.setAttribute('data-sig', sig);
                tw.innerHTML = list.map(function (o) { return '<button type="button" data-trip="' + o.trip + '">' + o.trip + '회차</button>'; }).join('');
            }
            tw.hidden = list.length < 2;
            var ct = api3.trip(), tb = tw.querySelectorAll('button[data-trip]');
            for (var q2 = 0; q2 < tb.length; q2++) tb[q2].classList.toggle('on', +tb[q2].getAttribute('data-trip') === ct);
        }
        // 지금 회차의 가는길/오는길 고르기 (왕복 회차일 때만)
        var lg = $('yb4PickLeg'), api2 = window.ybDiffApi;
        if (lg) {
            var can = !!(api2 && api2.canPickLeg && api2.canPickLeg());
            lg.hidden = !can;
            if (can) {
                var cur = api2.leg();
                var lb2 = lg.querySelectorAll('button[data-leg]');
                for (var m = 0; m < lb2.length; m++) lb2[m].classList.toggle('on', lb2[m].getAttribute('data-leg') === cur);
            }
        }
    }
    function lampBox() { return $('yb4Lamp'); }
    window.yb4Lamp = function () {
        var api = window.ybDiffApi, box = lampBox();
        if (!box || !api || !api.hasKey()) return;   // 노선·순번이 정해진 날에만
        box.hidden = !box.hidden;
        if (api.reset) api.reset();   // 열고 닫을 때마다 지금 실제 회차·편도로 시작
        renderEyes();
    };
    function initLamp() {
        var box = lampBox();
        if (!box) return;
        box.addEventListener('click', function (ev) {
            var trb = ev.target.closest && ev.target.closest('button[data-trip]');
            if (trb) {   // 회차 바꾸기: 창은 그대로 두고 그 회차의 색을 보여 줌
                if (window.ybDiffApi && window.ybDiffApi.setTrip) window.ybDiffApi.setTrip(trb.getAttribute('data-trip'));
                renderEyes();
                return;
            }
            var lgb = ev.target.closest && ev.target.closest('button[data-leg]');
            if (lgb) {   // 가는길/오는길 바꾸기: 창은 그대로 두고 그 편도의 색을 보여 줌
                if (window.ybDiffApi && window.ybDiffApi.setLeg) window.ybDiffApi.setLeg(lgb.getAttribute('data-leg'));
                renderEyes();
                return;
            }
            var b = ev.target.closest && ev.target.closest('button[data-c]');
            if (b) {
                if (window.ybDiffApi) window.ybDiffApi.set(b.getAttribute('data-c'));   // 서버 '색선택' 시트에 기록됨
                box.hidden = true;
                if (window.ybDiffApi && window.ybDiffApi.reset) window.ybDiffApi.reset();
                renderEyes();
                return;
            }
            box.hidden = true;   // 빈 곳을 누르면 그냥 닫음
            if (window.ybDiffApi && window.ybDiffApi.reset) window.ybDiffApi.reset();
        });
        document.addEventListener('yb-diff-change', renderEyes);
    }

    function initDateInput() {
        var i = $('yb4DateIn');
        if (!i) return;
        i.addEventListener('change', function () {
            var s = $('searchDate');
            if (!s || !i.value) return;
            s.value = i.value;
            if (typeof onDateInputChange === 'function') onDateInputChange();
        });
    }

    function init() {
        if (!$('yb4Bus')) return;
        // 시험용 버스 표지판 카드: 주소(또는 시연 페이지 주소)에 ?card=bus 가 있을 때만 켬. 평소엔 기존 카드.
        try {
            var q = location.search + ' ' + (window.parent !== window ? window.parent.location.search : '');
            if (/[?&]card=bus/.test(q)) $('yb4Bus').classList.add('bz');
        } catch (e) {}
        ['yb2Route', 'yb2Seq', 'yb2SeqLbl', 'yb2Sub', 'yb2BusNo'].forEach(function (id) { watch(id, renderBus); });
        ['yb2Start', 'yb2End', 'yb2Hand'].forEach(function (id) { watch(id, renderTimes); });
        ['bliStartTime', 'bliEndTime'].forEach(function (id) { watch(id, renderTimes, ['data-c']); });
        watch('yb2CdL', renderCd); watch('yb2CdV', renderCd, ['style']);
        watch('yb2DateRel', renderDateBits);
        var inp = $('searchDate');
        if (inp) inp.addEventListener('change', renderDateBits);
        var dd = $('dateDisplayText');
        if (dd && window.MutationObserver) new MutationObserver(renderDateBits).observe(dd, { childList: true, characterData: true, subtree: true });
        initLamp();
        initDateInput();
        renderBus(); renderTimes(); renderCd(); renderDateBits();
        setInterval(function () { renderArc(); renderName(); }, 30000);
        window.addEventListener('yb-userinfo', renderName);   // 사용자 정보 수정 직후 간선/지선 표시 갱신
        setInterval(renderStops, 5000);
        initPartner();
        setTimeout(renderName, 1500); setTimeout(renderName, 5000);   // 로그인 직후 이름 늦게 채워질 때 대비
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
