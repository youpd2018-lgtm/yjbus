// ================================================================
// 🎬 [웰컴 영상] 앱을 켤 때 하루에 한 번만(매일 새벽 3시에 초기화) 전체 화면으로 보여 준다. (2026-12-28 사용자 지시)
//    버스가 멈추면 구차장이 걸어 나와 인사하고, 맨 위 막대에 매달려 당긴다. 그 순간(PULL_AT) 영상 화면을 통째로 아래로 내려 진짜 메인(또는 로그인) 화면이 위에서부터 나온다.
// - 지선 기사(가족은 연결된 기사)는 초록 버스 video/welcome_jiseon2.mp4, 나머지와 로그인 전은 파란 간선 버스 video/welcome2.mp4 (만드는 법: D:\YJBusApp\오프닝_구상\합치기.py)
// - 화면을 누르면 바로 건너뜀. 영상이 안 뜨거나 느리면(2.5초) 조용히 건너뜀(기록 안 함).
// - 끄기: 주소 끝 ?welcome=0 / 항상 보기(시험): ?welcome=1
// - 소리는 켠 채로 시도하고, 폰이 막으면(아이폰 등) 소리 없이 재생
// - 시연 페이지(iframe)에서는 안 나옴. 본 날짜(새벽 3시 기준)는 localStorage yb_welcome_day2
// ================================================================
(function () {
    var KEY = 'yb_welcome_day2', RESET_HOUR = 3, FADE_MS = 600, GIVEUP_MS = 2500;
    // 하루의 기준: 새벽 3시에 바뀜 (새벽 2시 59분까지는 전날로 본다)
    function dayKey() {
        var d = new Date(Date.now() - RESET_HOUR * 3600 * 1000);
        return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    }
    try {
        if (/[?&]welcome=0/.test(location.search)) return;
        var force = /[?&]welcome=1/.test(location.search);
        if (!force && window.parent !== window) return;
        if (!force && localStorage.getItem(KEY) === dayKey()) return;
    } catch (e) { return; }

    // 마지막으로 로그인한 기사가 지선인지 (이 파일은 다른 스크립트보다 먼저 돌아서 저장된 목록을 직접 읽는다)
    function isJiseon() {
        try {
            var me = localStorage.getItem('loggedInUser'), us = JSON.parse(localStorage.getItem('yeongjong_users_db') || '[]');
            var find = function (n) { return us.filter(function (u) { return u && u.name === n; })[0]; };
            var u = find(me);
            if (u && u.userType === 'family') u = find(u.targetDriver);
            return !!u && u.line === 'jiseon';
        } catch (e) { return false; }
    }

    var box = document.createElement('div');
    box.id = 'ybWelcome';
    box.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:#fff;opacity:1;transition:opacity ' + FADE_MS + 'ms ease;';
    var v = document.createElement('video');
    var JS = isJiseon();
    v.src = JS ? 'video/welcome_jiseon2.mp4' : 'video/welcome2.mp4';
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.preload = 'auto';
    v.style.cssText = 'width:100%;height:100%;object-fit:cover;object-position:50% 0;display:block;background:#fff;';
    box.appendChild(v);
    // 오른쪽 위 건너뛰기 표시(누르면 건너뜀. 화면 어디를 눌러도 됨)
    var skip = document.createElement('div');
    skip.textContent = '건너뛰기';
    skip.style.cssText = 'position:absolute;right:14px;top:calc(env(safe-area-inset-top,0px) + 12px);padding:6px 12px;border-radius:14px;background:rgba(15,23,42,.45);color:#fff;font:600 13px sans-serif;';
    box.appendChild(skip);

    var done = false, fading = false;
    function remove() { if (done) return; done = true; try { box.parentNode && box.parentNode.removeChild(box); } catch (e) { } }
    function fade() {
        if (fading) return; fading = true;
        box.style.opacity = '0';
        box.style.pointerEvents = 'none';
        setTimeout(remove, FADE_MS + 80);
    }
    box.addEventListener('click', fade);

    // ---- 구차장이 당기는 순간 영상 화면이 아래로 내려가며 앱이 위에서부터 나온다 ----
    var PULL_AT = 6.73, PULL_MS = 950;   // 영상 속에서 당기는 시각(초), 내려가는 시간
    var pulled = false;
    function pull() {
        if (pulled || fading || done) return;
        try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) { fade(); return; } } catch (e) { }
        pulled = true; skip.style.display = 'none';
        box.style.pointerEvents = 'none';
        box.style.transition = 'transform ' + PULL_MS + 'ms cubic-bezier(.55,.06,.6,1)';
        box.style.transform = 'translateY(102%)';
        setTimeout(remove, PULL_MS + 60);
    }

    function mount() {
        if (document.body) { document.body.insertBefore(box, document.body.firstChild); start(); }
        else document.addEventListener('DOMContentLoaded', mount);
    }

    function start() {
        var giveUp = setTimeout(remove, GIVEUP_MS);   // 2.5초 안에 재생이 시작되지 않으면 건너뜀
        v.addEventListener('playing', function () {
            clearTimeout(giveUp);
            try { localStorage.setItem(KEY, dayKey()); } catch (e) { }
        });
        v.addEventListener('error', function () { clearTimeout(giveUp); remove(); });
        v.addEventListener('timeupdate', function () {
            if (v.currentTime >= PULL_AT) pull();
        });
        v.addEventListener('ended', pull);
        setTimeout(fade, 11000);   // 만약을 위한 안전장치
        v.muted = false;
        var p = v.play();
        if (p && p.catch) p.catch(function () {
            v.muted = true;   // 소리 재생이 막히면 소리 없이
            var q = v.play();
            if (q && q.catch) q.catch(function () { clearTimeout(giveUp); remove(); });
        });
    }
    mount();
})();
