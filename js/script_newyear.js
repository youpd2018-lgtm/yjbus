/* 새해 효과(2번 불꽃놀이, 재필씨 2026-12-30): 눈·전구 대신 불꽃놀이 + 금가루 + 'HAPPY★2027' 깃발 + 이름 옆 '2027'. 기본 틀은 그대로.
   2026-12-31 0시부터 저절로 시작(그 전에는 눈·전구), 재필씨가 바꾸자고 할 때까지 계속 나옴. 켜져 있으면 js/script_winter.js(눈·전구)는 쉼. 끄기: ?winter=0 , 미리 보기: ?newyear=1 , 눈으로 되돌리기: index.html 에서 이 파일 줄을 뺌 */
(function () {
    var q = location.search;
    try { if (window.parent !== window) q += ' ' + window.parent.location.search; } catch (e) {}
    if (/[?&]winter=0/.test(q)) return;
    var YEAR = '2027', START = new Date(2026, 11, 31).getTime(), force = /[?&]newyear=1/.test(q);
    function rnd(i) { var x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }

    function css() {
        var u = function (n) { return 'calc(var(--u)*' + n + ')'; }, st = document.createElement('style');
        st.textContent =
            '.nyL{position:absolute;left:0;top:' + u(263) + ';width:100%;height:' + u(80) + ';pointer-events:none;z-index:4}.nyL svg{width:100%;height:100%;overflow:visible}' +
            '.nyL g{animation:nyS 3.2s ease-in-out infinite}@keyframes nyS{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}' +
            '.nyB{position:absolute;right:' + u(6) + ';top:0;height:' + u(34) + ';display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;z-index:5;pointer-events:none}' +
            ".nyB b{font-family:'GMarketSans',sans-serif;font-size:" + u(25) + ";font-weight:700;background:linear-gradient(100deg,#ffe9a6 20%,#f5b82e 45%,#fff6d6 55%,#f0a91f 80%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:nyH 4s linear infinite}@keyframes nyH{from{background-position:210% 0}to{background-position:-10% 0}}" +
            '.nyB em{font-style:normal;font-size:' + u(9) + ';font-weight:800;letter-spacing:.04em;color:#ffe3a1;white-space:nowrap}' +
            '.nyF{margin-top:4px;pointer-events:none;text-align:center;font-family:GMarketSans,sans-serif;font-weight:700;font-size:21px;color:#ffd76a;text-shadow:0 0 12px rgba(255,190,60,.45)}' +
            '#ybSnow{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000}';
        document.head.appendChild(st);
    }

    function deco() {
        var bus = document.getElementById('yb4Bus'), drive = document.getElementById('yb4Drive');
        if (!bus || !drive || bus.querySelector('.nyL')) return;
        var W = 362, pts = [], s = '', g = '', i;
        for (i = 0; i <= 120; i++) {   // 줄: 카드 바로 밑에 세 번 처짐 (노선 번호를 가려 아래로 옮김, 재필씨 2026-12-31)
            var x = 14 + (W - 28) * i / 120, y = 50 + 9 * Math.sin(Math.PI * ((i / 40) % 1));
            pts.push([x, y]); s += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
        }
        ('HAPPY★' + YEAR).split('').forEach(function (ch, n) {
            var p = pts[Math.round((n + 0.5) / 10 * 120)], X = p[0], Y = p[1];
            g += '<g style="transform-origin:' + X + 'px ' + Y + 'px;animation-delay:-' + (n * 0.3).toFixed(1) + 's">' +
                 '<path d="M' + (X - 11) + ' ' + (Y - 1) + 'H' + (X + 11) + 'V' + (Y + 14) + 'L' + X + ' ' + (Y + 20) + 'L' + (X - 11) + ' ' + (Y + 14) + 'Z" fill="' + (n % 2 ? '#f2b92e' : '#d92d2a') + '"/>' +
                 '<text x="' + X + '" y="' + (Y + 12) + '" text-anchor="middle" font-size="12.5" font-weight="700" font-family="GMarketSans" fill="' + (n % 2 ? '#7a1512' : '#fff1c4') + '">' + ch + '</text></g>';
        });
        function add(to, cls, html) { var e = document.createElement('div'); e.className = cls; e.setAttribute('aria-hidden', 'true'); e.innerHTML = html; to.appendChild(e); }
        add(bus, 'nyL', '<svg viewBox="0 0 362 80"><path d="' + s + '" fill="none" stroke="#c99b3b" stroke-width="1.6"/>' + g + '</svg>');
        add(bus, 'nyB', '<b>' + YEAR + '</b><em>HAPPY NEW YEAR</em>');
        add(drive, 'nyF', '새해에도 안전운전!');
    }
    // 이름이 길어 '2027'과 겹치면 2027을 숨김
    function fit() {
        var b = document.querySelector('.nyB'), w = document.querySelector('#yb4Bus .yb4-who');
        if (!b || !w) return;
        var R = 0; for (var i = 0; i < w.children.length; i++) R = Math.max(R, w.children[i].getBoundingClientRect().right);
        b.style.visibility = R + 4 > b.getBoundingClientRect().left ? 'hidden' : '';
    }

    function sky() {
        var cv = document.createElement('canvas'); cv.id = 'ybSnow'; document.body.appendChild(cv);
        var c = cv.getContext('2d'), W = 0, H = 0, last = 0, lastFit = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
        function size() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); }
        size(); addEventListener('resize', size);
        function area() {   // 메인 화면이 보일 때만 (다른 메뉴·팝업이 덮고 있으면 끔)
            var b = document.getElementById('yb4Bus');
            if (!b || document.hidden || !b.getClientRects().length) return null;
            var r = b.getBoundingClientRect(); if (r.width < 10 || r.bottom < 0 || r.top > innerHeight) return null;
            var hit = document.elementFromPoint(r.left + r.width / 2, Math.max(1, r.top + r.height / 2));
            return hit && !b.contains(hit) ? null : r;
        }
        var COL = ['#ffd45c', '#ff7a6b', '#8fe6ff', '#ffb3f0'], P = 2.6;
        function draw(t) {
            var n, k;
            c.fillStyle = '#ffe08a';   // 금가루
            for (n = 0; n < 26; n++) {
                var y = (rnd(n) * H + t * (28 + rnd(n + 9) * 34)) % (H + 30) - 15, x = rnd(n + 50) * W + Math.sin(t * 0.9 + n) * 14;
                c.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(t * 3 + n));
                c.beginPath(); c.arc(x, y, 1 + rnd(n + 1) * 1.4, 0, 6.283); c.fill();
            }
            for (k = 0; k < 3; k++) {   // 불꽃: 화면 전체에서 크고 작게 (글자를 잠깐 덮어도 괜찮음, 재필씨 2026-12-30)
                var T = t + k * P / 3, m = Math.floor(T / P) % 9973, a = T % P;
                var X = W * (0.1 + 0.8 * rnd(m * 7 + k * 31)), Y = H * (0.1 + 0.72 * rnd(m * 5 + k * 13)), big = W * (0.2 + 0.13 * rnd(m * 3 + k * 17));   // big = 다 퍼졌을 때 반지름
                c.strokeStyle = c.fillStyle = COL[(m + k) % 4];
                if (a < 0.5) { c.globalAlpha = 0.8; c.fillStyle = '#fff2cc'; c.beginPath(); c.arc(X, Y + (0.5 - a) * 160, 1.8, 0, 6.283); c.fill(); continue; }
                var e = (a - 0.5) / 2.1, R = big * (1 - Math.pow(1 - Math.min(1, e * 1.3), 3));
                c.globalAlpha = Math.max(0, 1 - e * 1.1); c.lineWidth = 2;
                for (n = 0; n < 40; n++) {
                    var g = n / 40 * 6.283, rr = R * (n % 2 ? 1 : 0.62), xx = X + Math.cos(g) * rr, yy = Y + Math.sin(g) * rr + e * e * 36;
                    c.beginPath(); c.moveTo(X + Math.cos(g) * rr * 0.8, Y + Math.sin(g) * rr * 0.8 + e * e * 24); c.lineTo(xx, yy); c.stroke();
                    c.beginPath(); c.arc(xx, yy, 2.4, 0, 6.283); c.fill();
                }
            }
            c.globalAlpha = 1;
        }
        function tick(t) {
            requestAnimationFrame(tick);
            if (t - last < 33) return; last = t;
            c.clearRect(0, 0, W, H);
            if (!area()) return;
            if (t - lastFit > 1500) { lastFit = t; fit(); }
            draw(t / 1000);
        }
        requestAnimationFrame(tick);
    }

    function init() { css(); deco(); sky(); setTimeout(deco, 1500); }
    function start() {
        window.ybNewYear = true;   // 눈·전구 멈춤
        document.querySelectorAll('.yb4-lights, #ybSnow').forEach(function (e) { e.remove(); });
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
    }
    function due() { return force || Date.now() >= START; }
    if (due()) return start();
    var iv = setInterval(check, 20000);   // 앱을 켜 둔 채 자정을 넘겨도 바뀌게
    function check() { if (iv && due()) { clearInterval(iv); iv = 0; start(); } }
    document.addEventListener('visibilitychange', check);
})();
