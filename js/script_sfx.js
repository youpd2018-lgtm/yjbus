// ================================================================
// 🔔 [효과음] script_sfx.js
// - 매 회차 출발 시각에 "띵동"(sounds/depart_ding.mp3), 매 회차 도착 시각에 "차임"(sounds/arrive_chime.mp3)
// - 회차 목록은 로컬 알림(script_local_alarm.js)과 같은 것을 씀 (window.ybGetTodayTrips)
// - 앱 화면이 켜져 있는 동안만 울림 (웹 앱은 화면이 꺼지면 소리를 못 냄)
// - 설정 > 효과음 에서 켜기/끄기 (기기에 기억, 기본 켜짐)
// ================================================================
(function () {
    var LS_ON = 'yb_sfx_on';
    var SOUNDS = { depart: 'sounds/depart_ding.mp3', arrive: 'sounds/arrive_chime.mp3', tick: 'sounds/count_tick.mp3', base: 'sounds/base_chime.mp3', prestart: 'sounds/pre_start_voice.mp3', postend: 'sounds/post_end_voice.mp3', pre10: 'sounds/pre_10min_voice.mp3', shutter: 'sounds/camera_shutter.mp3', bellpop: 'sounds/bell_pop.mp3' };   // shutter: 정류장 20km 이상 통과 '찰칵'
    var COUNT_BASE_SEC = 3;     // 기점 통과는 딩동 앞뒤로 3초 카운트씩
    var COUNT_SEC = 5;          // 출발·도착 시각 이 시간(초) 전부터 1초마다 '똑' (5,4,3,2,1) 하다가 정각에 띵동/차임
    var GRACE_SEC = 3;          // 정각부터 이 시간(초) 안에서만 울림 (늦게 앱을 켜면 울리지 않음)
    var CHECK_MS = 500;

    function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
    window.sfxIsOn = function () { return lsGet(LS_ON) !== '0'; };

    // ---------- 🎵 다른 앱 음악을 끊지 않도록 (아이폰) ----------
    // 소리 장치를 열기 전·앱으로 돌아올 때마다 오디오 세션을 '섞어 듣기(ambient)'로 맞추고, 화면이 숨겨지면 소리 장치를 쉬게 한다.
    function ambient() { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'ambient'; } catch (e) { } }
    ambient();
    document.addEventListener('visibilitychange', function () {
        ambient();
        try { if (document.hidden && ctx && ctx.state === 'running') ctx.suspend(); } catch (e) { }
    });
    window.addEventListener('pageshow', ambient);
    window.addEventListener('focus', ambient);

    // 🩹 소리 장치 되살리기: 구차장 마이크·음성 답변·전화·다른 앱 음악 뒤에 폰이 소리 장치를 '중단/잠김' 상태로 두고 돌려주지 않는 일이 있어서,
    //    화면이 보이는 동안 2초마다 확인해 쉬고 있으면 깨우고 '섞어 듣기'로 되돌린다(구차장 대화 중에는 건드리지 않음)
    function heal() {
        try {
            if (document.hidden) return;
            if (typeof isVoiceActive !== 'undefined' && isVoiceActive) return;
            ambient();
            if (ctx && ctx.state !== 'running') ctx.resume();
        } catch (e) { }
    }
    window.sfxHeal = heal;
    setInterval(heal, 2000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(heal, 300); });

    // ---------- 소리 재생 (WebAudio, 안 되면 Audio 태그) ----------
    var ctx = null, buffers = {}, loading = {};
    function getCtx() {
        ambient();
        if (!ctx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) { try { ctx = new AC(); } catch (e) { ctx = null; } } }
        return ctx;
    }
    function loadBuffer(name) {
        var c = getCtx();
        if (!c || buffers[name] || loading[name]) return;
        loading[name] = true;
        fetch(SOUNDS[name]).then(function (r) { return r.arrayBuffer(); })
            .then(function (ab) { return new Promise(function (res, rej) { c.decodeAudioData(ab, res, rej); }); })
            .then(function (b) { buffers[name] = b; })
            .catch(function () { })
            .then(function () { loading[name] = false; });
    }
    function unlock() {
        var c = getCtx();
        if (!c) return;
        try {
            if (c.state !== 'running') c.resume();
            var b = c.createBuffer(1, 1, 22050), src = c.createBufferSource();
            src.buffer = b; src.connect(c.destination); src.start(0);
        } catch (e) { }
        loadBuffer('depart'); loadBuffer('arrive'); loadBuffer('tick'); loadBuffer('base'); loadBuffer('prestart'); loadBuffer('postend'); loadBuffer('pre10'); loadBuffer('shutter');
    }
    ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, unlock, { passive: true }); });

    function playTag(name) {   // 대비책: 일반 소리 태그 (소리 장치가 잠겨 있을 때)
        try { var au = new Audio(SOUNDS[name]); au.volume = 1; var p = au.play(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
    }
    function play(name) {
        try {
            ambient();
            var c = ctx;
            if (c && buffers[name]) {
                var go = function () { try { var src = c.createBufferSource(); src.buffer = buffers[name]; src.connect(c.destination); src.start(0); } catch (e) { playTag(name); } };
                if (c.state === 'running') { go(); return; }
                // 소리 장치가 쉬는 중(잠김·통화/마이크 사용 뒤 중단)이면 깨운 뒤 재생, 0.5초 안에 못 깨면 일반 소리 태그로 대신 재생
                var done = false;
                try { var r = c.resume(); if (r && r.then) r.then(function () { if (!done) { done = true; go(); } }, function () { if (!done) { done = true; playTag(name); } }); else { done = true; go(); } } catch (e) { done = true; playTag(name); }
                setTimeout(function () { if (!done) { done = true; playTag(name); } }, 500);
                return;
            }
            playTag(name);
        } catch (e) { }
    }
    window.sfxLoad = function (name, url) { SOUNDS[name] = url; loadBuffer(name); };   // 노선지도 회전 안내 음성처럼 필요할 때만 받는 소리
    window.sfxPlay = play;   // 점검용: sfxPlay('depart') / sfxPlay('arrive')

    // ---------- 회차 시각에 맞춰 재생 ----------
    function check() {
        if (document.hidden || !window.sfxIsOn() || typeof window.ybGetTodayTrips !== 'function') return;
        var info = window.ybGetTodayTrips();
        if (!info || !info.trips || !info.trips.length) return;
        var now = new Date();
        var nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
        info.trips.forEach(function (t) {
            [['depart', t.mins], ['base', t.midMins], ['arrive', t.endMins], ['pre10', t.mins === null ? null : t.mins - 10], ['prestart', t.mins === null ? null : t.mins - 1], ['postend', t.endMins === null ? null : t.endMins + 1]].forEach(function (pair) {
                var kind = pair[0], min = pair[1];
                if (min === null || min === undefined) return;
                if (kind === 'arrive' && min === t.mins) return;      // 출발과 같은 시각이면 도착음은 생략
                if (kind === 'base' && (min === t.mins || min === t.endMins)) return;   // 기점 시각이 출발·도착과 같으면 생략
                var at = min * 60, cnt = kind === 'base' ? COUNT_BASE_SEC : (kind === 'depart' || kind === 'arrive') ? COUNT_SEC : 0;   // 출발 1분 전·종료 1분 후 안내는 카운트 없이 벨+음성
                if (nowSec < at && nowSec >= at - cnt) {   // 출발·도착 카운트: 남은 초마다 한 번씩
                    var ck = 'yb_sfx_' + info.today + '_' + info.driver + '_' + t.idx + '_' + kind + 'tick' + (at - nowSec);
                    try { if (sessionStorage.getItem(ck)) return; sessionStorage.setItem(ck, '1'); } catch (e) { }
                    play('tick'); return;
                }
                if (kind === 'base' && nowSec > at && nowSec <= at + COUNT_BASE_SEC) {   // 기점은 도착하자마자 출발하므로 딩동 뒤에도 3초 카운트
                    var ak = 'yb_sfx_' + info.today + '_' + info.driver + '_' + t.idx + '_basetickA' + (nowSec - at);
                    try { if (sessionStorage.getItem(ak)) return; sessionStorage.setItem(ak, '1'); } catch (e) { }
                    play('tick'); return;
                }
                if (nowSec < at || nowSec >= at + GRACE_SEC) return;
                var key = 'yb_sfx_' + info.today + '_' + info.driver + '_' + t.idx + '_' + kind;
                try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) { }
                play(kind);
            });
        });
    }
    window.addEventListener('load', function () {
        setTimeout(function () { try { Object.keys(SOUNDS).forEach(loadBuffer); } catch (e) { } }, 1500);   // 터치를 기다리지 않고 소리 파일을 미리 준비
        setTimeout(function () { setInterval(check, CHECK_MS); }, 4000);
    });

    // ---------- 설정 화면 켜기/끄기 ----------
    window.setSfx = function (on) {
        lsSet(LS_ON, on ? '1' : '0');
        if (on) { unlock(); play('depart'); }   // 켜면 한 번 들려줌
        window.updateSfxSettingsUI();
    };
    window.updateSfxSettingsUI = function () {
        var on = window.sfxIsOn();
        var sw = document.getElementById('sfxSwitch');
        if (sw) sw.checked = on;
        var txt = document.getElementById('sfxStateText');
        if (txt) txt.innerText = on ? '효과음이 켜져 있어요' : '효과음이 꺼져 있어요';
    };
})();
