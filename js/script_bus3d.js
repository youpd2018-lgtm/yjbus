/* 시험용 3D 버스 (주소에 ?card=bus 가 있을 때만 불러옴). 못 그리는 폰은 기존 그림 버스를 그대로 둠. */
import * as T from 'three';
import { GLTFLoader } from '../lib/three/loaders/GLTFLoader.js';
import { DRACOLoader } from '../lib/three/loaders/DRACOLoader.js';
import { RoomEnvironment } from '../lib/three/environments/RoomEnvironment.js';

(function () {
    var wrap = document.getElementById('yb4Bus');
    var host = wrap && wrap.querySelector('.yb4-bz');
    if (!host) return;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var canvas = document.createElement('canvas');
    canvas.id = 'yb4Bus3d';
    var renderer;
    try { renderer = new T.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); }
    catch (e) { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    var scene = new T.Scene();
    var pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    var sun = new T.DirectionalLight(0xffffff, 1.4); sun.position.set(-4, 8, 6); scene.add(sun);
    var cam = new T.PerspectiveCamera(24, 3, 0.1, 200);
    var pivot = new T.Group(); scene.add(pivot);
    var bus = null, baseY = 0;

    var draco = new DRACOLoader(); draco.setDecoderPath('lib/three/draco/');
    var loader = new GLTFLoader(); loader.setDRACOLoader(draco);
    loader.load('data/bus/ganseon.glb', function (g) {
        bus = g.scene;
        var b = new T.Box3().setFromObject(bus), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
        bus.position.sub(c);
        var holder = new T.Group(); holder.add(bus); pivot.add(holder);
        // 버스 길이를 화면 폭에 맞춤 (길이 = x 또는 z 중 긴 쪽)
        var len = Math.max(s.x, s.z);
        if (s.z > s.x) holder.rotation.y = -Math.PI / 2;
        pivot.userData.len = len;
        host.insertBefore(canvas, host.firstChild);
        wrap.classList.add('b3d');
        resize(); start();
    }, undefined, function () { /* 실패하면 그림 버스 유지 */ });

    function resize() {
        var w = canvas.parentNode ? canvas.parentNode.clientWidth : 0, h = Math.round(w * 0.34);
        if (!w) return;
        renderer.setSize(w, h, false);
        canvas.style.height = h + 'px';
        cam.aspect = w / h; cam.updateProjectionMatrix();
        var len = pivot.userData.len || 11;
        var fov = cam.fov * Math.PI / 180, dist = (len * 0.72) / (Math.tan(fov / 2) * cam.aspect);
        cam.userData.dist = dist;
    }
    window.addEventListener('resize', resize);

    var t0 = performance.now(), last = 0, running = false;
    function frame(now) {
        if (!running) return;
        requestAnimationFrame(frame);
        if (document.hidden || now - last < 33) return;   // 약 30장/초
        last = now;
        var off = wrap.classList.contains('off');
        var t = (now - t0) / 1000;
        var yaw = off ? 0.1 : 0.1 + Math.sin(t * 0.5) * 0.06;     // 살짝 좌우로 흔들림
        var bob = off || reduce ? 0 : Math.sin(t * 7.5) * 0.012;   // 달리는 진동
        pivot.rotation.y = yaw;
        pivot.position.set(off ? -1.3 : 0, bob, 0);
        var d = cam.userData.dist || 20;
        cam.position.set(0, 2.2, d); cam.lookAt(0, 0.1, 0);
        renderer.render(scene, cam);
    }
    function start() { if (running) return; running = true; requestAnimationFrame(frame); }
    if (reduce) { setTimeout(function () { running = true; frame(performance.now() + 100); running = false; }, 300); }
})();
