/* 겨울 효과: 모든 기사 메인 화면, 기간 제한 없음(2026-12-15 사용자 지시). 메인 카드 위 반짝이 전구 + 눈 내림. 디자인은 그대로. */
(function () {
    var q = location.search;
    try { if (window.parent !== window) q += ' ' + window.parent.location.search; } catch (e) {}
    // 모든 기사에게 항상 켬(재필씨가 바꾸자고 할 때까지, 2026-12-15 사용자 지시). ?winter=0 은 끔.
    var on = !/[?&]winter=0/.test(q);
    if (!on || window.ybNewYear) return;   // 새해 효과(js/script_newyear.js)가 켜져 있으면 쉼

    function lights() {
        if (window.ybNewYear) return;
        var bus = document.getElementById('yb4Bus');
        if (!bus || bus.querySelector('.yb4-lights')) return;
        var N = 13, W = 362, pts = [], i, s = '', b = '';
        var cols = ['#ff4d4d', '#ffd43b', '#51cf66', '#4dabf7', '#f783ac'];
        // 전선: 카드 윗선을 따라 세 번 처짐
        for (i = 0; i <= 120; i++) {
            var x = 14 + (W - 28) * i / 120, ph = (i / 120) * 3;
            var y = 50 + 10 * Math.sin(Math.PI * (ph % 1));
            pts.push([x, y]); s += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
        }
        for (i = 0; i < N; i++) {
            var p = pts[Math.round(i * 120 / (N - 1))], c = cols[i % cols.length];
            b += '<g class="yb4-bulb" style="--c:' + c + ';animation-duration:' + (0.9 + (i * 37 % 9) / 10).toFixed(1) + 's;animation-delay:' + (-(i * 53 % 17) / 10).toFixed(1) + 's">' +
                 '<rect x="' + (p[0] - 2.5).toFixed(1) + '" y="' + (p[1] - 1).toFixed(1) + '" width="5" height="4" rx="1" fill="#2b3a2e"/>' +
                 '<ellipse cx="' + p[0].toFixed(1) + '" cy="' + (p[1] + 8).toFixed(1) + '" rx="4.6" ry="6.6" fill="' + c + '"/>' +
                 '<ellipse class="hl" cx="' + (p[0] - 1.3).toFixed(1) + '" cy="' + (p[1] + 5.5).toFixed(1) + '" rx="1.3" ry="2.2" fill="#fff"/></g>';
        }
        var el = document.createElement('div');
        el.className = 'yb4-lights';
        el.innerHTML = '<svg viewBox="0 0 362 80" aria-hidden="true"><path d="' + s + '" fill="none" stroke="#1f2d22" stroke-width="1.6"/>' + b + '</svg>';
        bus.appendChild(el);
    }

    function css() {
        var st = document.createElement('style');
        st.textContent =
            '.yb4-lights{position:absolute;left:0;top:calc(var(--u)*-16);width:100%;height:calc(var(--u)*80);pointer-events:none;z-index:4}' +
            '.yb4-lights svg{width:100%;height:100%;overflow:visible}' +
            '.yb4-bulb ellipse{filter:drop-shadow(0 0 3px var(--c)) drop-shadow(0 0 9px var(--c)) drop-shadow(0 0 16px var(--c))}' +
            '.yb4-bulb ellipse.hl{filter:none;opacity:.85}' +
            '.yb4-bulb{animation:ybTw 1.2s ease-in-out infinite}' +
            '@keyframes ybTw{0%,100%{opacity:1;filter:brightness(1.5)}12%{opacity:1;filter:brightness(2)}50%{opacity:.18;filter:brightness(.7)}}' +
            '#ybSnow{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000}';
        document.head.appendChild(st);
    }

    function snow() {
        var cv = document.createElement('canvas'); cv.id = 'ybSnow'; document.body.appendChild(cv);
        var cx = cv.getContext('2d'), fl = [], W = 0, H = 0, last = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
        function size() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); }
        size(); addEventListener('resize', size);
        for (var i = 0; i < 55; i++) fl.push({ x: Math.random() * W, y: Math.random() * H, r: 1.5 + Math.random() * 2.5, v: 0.6 + Math.random() * 1.0, p: Math.random() * 6 });
        function on() {   // 메인 화면이 보일 때만
            var b = document.getElementById('yb4Bus');
            if (!b || document.hidden || !b.getClientRects().length) return false;
            var r = b.getBoundingClientRect(); if (r.width < 10 || r.bottom < 0 || r.top > innerHeight) return false;
            // 다른 메뉴·팝업이 위를 덮고 있으면 눈 끔 (카드 가운데에 보이는 게 카드인지 확인)
            var hit = document.elementFromPoint(r.left + r.width / 2, Math.max(1, r.top + r.height / 2));
            if (hit && !b.contains(hit) && hit !== b) return false;
            return true;
        }
        function tick(t) {
            if (window.ybNewYear) return;
            requestAnimationFrame(tick);
            if (t - last < 33) return; last = t;
            cx.clearRect(0, 0, W, H);
            if (!on()) return;
            cx.fillStyle = 'rgba(255,255,255,0.9)'; cx.shadowColor = 'rgba(255,255,255,0.8)'; cx.shadowBlur = 4;
            for (var i = 0; i < fl.length; i++) {
                var f = fl[i];
                f.y += f.v; f.x += Math.sin((t / 1000) + f.p) * 0.3;
                if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
                cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 6.283); cx.fill();
            }
        }
        requestAnimationFrame(tick);
    }

    function init() { css(); lights(); snow(); setTimeout(lights, 1500); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
