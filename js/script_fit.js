// 📐 작은 휴대폰·큰 글자 설정에서도 화면이 넘치지 않게 맞춤 (2026-12-23)
// 안드로이드 앱(웹뷰)은 viewport의 width=390을 무시하고, 휴대폰의 '글자 크게' 설정을 모든 글자에 곱한다. 그래서 여기서 직접 맞춘다.
//  1) 폭: 앱에서 짧은 쪽 폭이 390보다 좁으면 화면 전체를 zoom으로 줄인다 → window.ybFit (줄인 비율, 보통 1)
//  2) 글자: 휴대폰이 키운 배율(예: 1.3)을 재서 모든 글자 크기에 거꾸로 곱한다 → CSS 변수 --tz
// 보통 폰(폭 390 이상, 글자 보통)에서는 아무것도 바꾸지 않는다. 끄기: 주소 끝 ?fit=0
// 스타일시트 <link>보다 뒤, <body>보다 앞에 넣는다. 지도처럼 줄이면 안 되는 쪽은 <script data-zoom="0">.
(function () {
    window.ybFit = 1;
    if (/[?&]fit=0/.test(location.search)) return;
    var BASE = 390, root = document.documentElement;
    var me = document.currentScript, noZoom = !!(me && me.getAttribute('data-zoom') === '0');
    var inApp = /YJBusApp/.test(navigator.userAgent);

    // ---- 1) 폭 ----
    function applyFit() {
        if (noZoom || !inApp) return;
        var w = Math.min(screen.width || 9999, screen.height || 9999, root.clientWidth || 9999);
        var f = (w > 200 && w < BASE) ? w / BASE : 1;
        if (f === window.ybFit) return;
        window.ybFit = f;
        root.style.zoom = f === 1 ? '' : f;
        root.style.setProperty('--vk', 1 / f);
    }

    // ---- 2) 글자 ----
    function textScale() {
        var d = document.createElement('div');
        d.style.cssText = 'position:absolute;visibility:hidden;font-size:100px';
        root.appendChild(d);
        var s = parseFloat(getComputedStyle(d).fontSize) / 100;
        d.remove();
        return s;
    }
    var tz = 1, UNIT = /[\d.](px|pt|vw|vh|cqw|cqh|cqi|cqmin)\b|var\(/, REL = /[\d.](em|rem|%)/, VU = /([\d.]+[dsl]?v[wh])\b/g;
    function fixFont(st) {
        var v = st.fontSize;
        if (!v || v.indexOf('--tz') >= 0 || !UNIT.test(v) || REL.test(v)) return;
        st.setProperty('font-size', 'calc((' + v + ') * var(--tz))', st.getPropertyPriority('font-size'));
    }
    // 휴대폰 배율은 글자에만 곱해지고 em으로 정한 칸(숫자 한 칸 폭 등)에는 안 곱해져, 칸이 글자보다 좁아진다 → 칸에도 곱한다
    function fixEm(st) {
        for (var i = st.length - 1; i >= 0; i--) {
            var p = st[i], v = st.getPropertyValue(p);
            if (p === 'font-size' || p.indexOf('--') === 0 || v.indexOf('--ts') >= 0 || !/[\d.]em\b/.test(v)) continue;
            st.setProperty(p, v.replace(/(-?[\d.]+em)\b/g, 'calc($1 * var(--ts))'), st.getPropertyPriority(p));
        }
    }
    // 줄인 화면에서는 100vh 같은 화면 단위도 같이 줄어 빈 곳이 생기므로 되돌린다
    function fixUnits(st) {
        for (var i = st.length - 1; i >= 0; i--) {
            var p = st[i], v = st.getPropertyValue(p);
            if (!v || v.indexOf('--vk') >= 0 || !/[\d.][dsl]?v[wh]\b/.test(v)) continue;
            st.setProperty(p, v.replace(VU, 'calc($1 * var(--vk, 1))'), st.getPropertyPriority(p));
        }
    }
    function fixRules(rules) {
        for (var i = 0; i < rules.length; i++) {
            var r = rules[i];
            if (r.type === 5) continue;                       // @font-face
            if (r.style) { if (inApp && !noZoom) fixUnits(r.style); if (tz !== 1) { fixFont(r.style); if (!/iconify/.test(r.selectorText || '')) fixEm(r.style); } }
            if (r.cssRules && r.cssRules.length) fixRules(r.cssRules);
        }
    }
    function fixSheet(sh) { try { if (sh && sh.cssRules) fixRules(sh.cssRules); } catch (e) { } }   // 다른 사이트의 CSS는 읽을 수 없음
    function fixTree(n) {
        if (n.nodeType !== 1) return;
        if (n.tagName === 'STYLE') return fixSheet(n.sheet);
        if (inApp && !noZoom) {
            var u = n.querySelectorAll('[style*="vh"],[style*="vw"]');
            for (var j = 0; j < u.length; j++) fixUnits(u[j].style);
            if (n.style && !n.style.zoom) fixUnits(n.style);      // zoom을 따로 정한 칸(노선지도 등)은 그대로
        }
        if (tz === 1) return;
        if (n.style) fixFont(n.style);
        var a = n.querySelectorAll('[style*="font"]');
        for (var i = 0; i < a.length; i++) fixFont(a[i].style);
        var s = n.querySelectorAll('style');
        for (i = 0; i < s.length; i++) fixSheet(s[i].sheet);
    }

    // ---- 3) 라이브 모드: 짧은 폰에서도 [닫기]까지 한눈에 보이게 높이에 맞춰 줄인다(운전 중에는 밀어 올릴 수 없음) ----
    var liveK = 1;
    function fitLive() {
        var box = document.querySelector('#liveModal .live-modal-content'), btn = box && box.querySelector('.ios-close-btn');
        if (!btn || !btn.offsetHeight) { root.classList.remove('yb-live-fit'); return; }
        root.classList.toggle('yb-live-fit', liveK !== 1);
        var k = 1, all = window.ybFit;
        if (window.innerHeight > window.innerWidth) {
            var need = (btn.getBoundingClientRect().bottom - box.getBoundingClientRect().top + box.scrollTop * all * liveK) / (all * liveK) + 8;
            k = Math.max(0.65, Math.min(1, window.innerHeight * 0.92 / (need * all)));
            if (k > 0.985) k = 1;
        }
        if (k === liveK || (k !== 1 && Math.abs(k - liveK) < 0.012)) return;
        liveK = k;
        root.classList.toggle('yb-live-fit', k !== 1);
        if (k === 1) { box.style.zoom = ''; box.style.removeProperty('height'); box.style.removeProperty('max-height'); return; }
        var h = Math.floor(window.innerHeight * 0.92 / (all * k)) + 'px';
        box.style.zoom = k;
        box.style.setProperty('height', h, 'important');
        box.style.setProperty('max-height', h, 'important');
    }
    if (!noZoom && /Android.*Chrome\//.test(navigator.userAgent)) {
        setInterval(fitLive, 700);
        window.addEventListener('resize', function () { setTimeout(fitLive, 50); });
        document.addEventListener('click', function () { setTimeout(fitLive, 30); }, true);
    }

    try {
        applyFit();
        window.addEventListener('resize', applyFit);
        var s = textScale();
        if (s > 1.01 && s < 4) {
            tz = s;
            root.style.setProperty('--tz', 1 / s);
            root.style.setProperty('--ts', s);
            var base = document.createElement('style');
            base.textContent = ':where(html){font-size:16px}:where(button,input,select,textarea){font-size:13.333px}iconify-icon{zoom:' + s + '}';   // 아이콘은 휴대폰 배율을 안 받으므로 같이 작아지지 않게
            document.head.insertBefore(base, document.head.firstChild);
        }
        if (tz === 1 && window.ybFit === 1) return;
        for (var i = 0; i < document.styleSheets.length; i++) fixSheet(document.styleSheets[i]);
        new MutationObserver(function (ms) {
            for (var i = 0; i < ms.length; i++) {
                var m = ms[i];
                if (m.type === 'attributes') { if (tz !== 1) fixFont(m.target.style); }
                else for (var k = 0; k < m.addedNodes.length; k++) fixTree(m.addedNodes[k]);
            }
        }).observe(root, tz !== 1 ? { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] } : { childList: true, subtree: true });
    } catch (e) { }
})();
