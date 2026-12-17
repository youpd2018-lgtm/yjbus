// ================================================================
// 🎬 [웰컴 영상] 앱을 켤 때 하루에 한 번만(매일 새벽 3시에 초기화) video/welcome.mp4 (3초) 를 전체 화면으로 보여 주고,
//    끝나기 직전부터 서서히 사라지면서 아래 메인(또는 로그인) 화면이 자연스럽게 나타난다.
// - 화면을 누르면 바로 건너뜀. 영상이 안 뜨거나 느리면(2.5초) 조용히 건너뜀(기록 안 함).
// - 끄기: 주소 끝 ?welcome=0 / 항상 보기(시험): ?welcome=1
// - 소리는 켠 채로 시도하고, 폰이 막으면(아이폰 등) 소리 없이 재생
// - 시연 페이지(iframe)에서는 안 나옴. 본 날짜(새벽 3시 기준)는 localStorage yb_welcome_day
// ================================================================
(function () {
    var KEY = 'yb_welcome_day', RESET_HOUR = 3, FADE_MS = 600, GIVEUP_MS = 2500;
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

    var box = document.createElement('div');
    box.id = 'ybWelcome';
    box.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:#fff;opacity:1;transition:opacity ' + FADE_MS + 'ms ease;';
    var v = document.createElement('video');
    v.src = 'video/welcome.mp4';
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.preload = 'auto';
    v.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;background:#fff;';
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
            if (v.duration && v.currentTime >= v.duration - FADE_MS / 1000 - 0.05) fade();   // 끝나기 직전부터 서서히 사라짐
        });
        v.addEventListener('ended', fade);
        setTimeout(fade, 8000);   // 만약을 위한 안전장치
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
