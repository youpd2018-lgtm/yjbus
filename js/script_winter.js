/* 겨울 효과(시험): 주소(또는 시연 페이지 주소)에 ?winter=1 이 있을 때만. 메인 카드 위 반짝이 전구 + 눈 내림. 디자인은 그대로. */
(function () {
    var q = location.search;
    try { if (window.parent !== window) q += ' ' + window.parent.location.search; } catch (e) {}
    if (!/[?&]winter=1/.test(q)) return;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    function lights() {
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
            b += '<g class="yb4-bulb" style="--c:' + c + ';animation-delay:' + (-(i % 4) * 0.45).toFixed(2) + 's">' +
                 '<rect x="' + (p[0] - 2.5).toFixed(1) + '" y="' + (p[1] - 1).toFixed(1) + '" width="5" height="4" rx="1" fill="#2b3a2e"/>' +
                 '<ellipse cx="' + p[0].toFixed(1) + '" cy="' + (p[1] + 8).toFixed(1) + '" rx="4.6" ry="6.6" fill="' + c + '"/></g>';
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
            '.yb4-bulb ellipse{filter:drop-shadow(0 0 4px var(--c)) drop-shadow(0 0 8px var(--c))}' +
            '.yb4-bulb{animation:ybTw 1.8s ease-in-out infinite}' +
            '@keyframes ybTw{0%,100%{opacity:1}50%{opacity:.35}}' +
            '#ybSnow{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50}' +
            '@media (prefers-reduced-motion: reduce){.yb4-bulb{animation:none}}';
        document.head.appendChild(st);
    }

    function snow() {
        if (reduce) return;
        var cv = document.createElement('canvas'); cv.id = 'ybSnow'; document.body.appendChild(cv);
        var cx = cv.getContext('2d'), fl = [], W = 0, H = 0, last = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
        function size() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); }
        size(); addEventListener('resize', size);
        for (var i = 0; i < 45; i++) fl.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.2, v: 0.4 + Math.random() * 0.8, p: Math.random() * 6 });
        function on() {   // 메인 화면이 보일 때만
            var b = document.getElementById('yb4Bus');
            return b && b.offsetParent !== null && !document.hidden;
        }
        function tick(t) {
            requestAnimationFrame(tick);
            if (t - last < 33) return; last = t;
            cx.clearRect(0, 0, W, H);
            if (!on()) return;
            cx.fillStyle = 'rgba(255,255,255,0.8)';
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
