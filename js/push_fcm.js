// ================================================================
// 🔔 [FCM 푸시 알림] 권한 요청 · 토큰 발급 · 서버(스프레드시트 DB) 등록
// - 서버 푸시(첫 운행 1시간 전 / 출발 10분 전)를 받기 위한 클라이언트 로직
// - 토큰은 DB 시트에 'fcm_<기사명>_<토큰끝16자>' 키로 저장 (발송 서버가 'fcm_' 접두어로 조회)
// ================================================================
(function () {
  const TOKEN_LS_KEY = 'yeongjong_fcm_token';
  let messaging = null;

  function isPushSupported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window &&
           typeof firebase !== 'undefined' && !!window.FIREBASE_CONFIG;
  }

  function getMessaging() {
    if (messaging) return messaging;
    if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
    messaging = firebase.messaging();
    // 앱이 화면에 열려 있을 때 수신한 푸시는 앱 안에서 표시
    messaging.onMessage(function (payload) {
      const n = payload.notification || payload.data || {};
      if (window.Swal) {
        Swal.fire({ toast: true, position: 'top', timer: 6000, showConfirmButton: false,
                    title: n.title || '영종운수', text: n.body || '' });
      }
    });
    return messaging;
  }

  function tokenDbKey(driver, token) {
    return 'fcm_' + String(driver || 'unknown').trim() + '_' + token.slice(-16);
  }

  // 가족 사용자는 푸시 알림이 필요 없어 토큰을 만들거나 서버에 등록하지 않는다
  function isFamilyLogin() {
    try { return (JSON.parse(localStorage.getItem('yeongjong_logged_user')) || {}).userType === 'family'; } catch (e) { return false; }
  }

  function saveTokenToServer(token) {
    if (isFamilyLogin()) return;
    const driver = window.currentDriver || (function () {
      try { return (JSON.parse(localStorage.getItem('yeongjong_logged_user')) || {}).name; } catch (e) { return null; }
    })();
    if (!driver || typeof google === 'undefined' || !google.script || !google.script.run) return;
    const value = JSON.stringify({ driver: driver, token: token, updatedAt: new Date().toISOString(),
                                   ua: navigator.userAgent.slice(0, 120) });
    google.script.run.withSuccessHandler(function () {}).withFailureHandler(function () {})
      .saveToServer(tokenDbKey(driver, token), value);
  }

  // 알림 권한 요청(사용자 클릭 필요) + 토큰 발급 + 서버 등록
  async function enablePushNotifications() {
    if (!isPushSupported()) {
      alert('이 브라우저는 푸시 알림을 지원하지 않습니다.\n(iPhone은 홈 화면에 추가한 앱에서만 가능합니다.)');
      return null;
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      alert('알림 권한이 허용되지 않았습니다.\n브라우저 설정에서 알림을 허용해 주세요.');
      updatePushButton();
      return null;
    }
    return refreshPushToken();
  }

  async function issueToken() {
    const registration = await navigator.serviceWorker.ready;
    return getMessaging().getToken({ vapidKey: window.FCM_VAPID_KEY, serviceWorkerRegistration: registration });
  }

  // 가입 신청을 마친 사람에게 '승인되면 알림 받기'를 묻는다 (2026-12-22 사용자 승인 시안).
  // 푸시가 안 되는 곳(안드로이드 앱, 홈 화면에 추가하지 않은 아이폰)이나 알림을 막아 둔 폰이면 false → 부른 쪽이 예전 안내를 보여 준다
  window.askSignupPush = function (name, pin) {
    if (!isPushSupported() || Notification.permission === 'denied') return false;
    const w = document.createElement('div');
    w.id = 'ybReport';
    w.innerHTML = '<div class="rp-box rp-signup"><div class="rp-ok">✓</div><h2>가입을 신청했어요</h2>' +
      '<div class="rp-text">관리자가 승인하면 기사번호로 로그인할 수 있어요.<br><br><b>승인되면 이 폰으로 알려 드릴까요?</b></div>' +
      '<button type="button" class="rp-btn" data-on>승인되면 알림 받기</button><button type="button" class="rp-btn gray" data-x>괜찮아요</button></div>';
    document.body.appendChild(w);
    const FAIL = '알림을 켜지 못했어요. 가입 신청은 잘 되었어요.\n승인된 뒤 기사번호로 로그인해 주세요.';
    w.querySelector('[data-x]').onclick = function () { w.remove(); };
    const btn = w.querySelector('[data-on]');
    btn.onclick = function () {
      btn.disabled = true; btn.textContent = '알림을 켜는 중…';
      Notification.requestPermission().then(function (p) {
        if (p !== 'granted') throw new Error('권한 없음');
        return issueToken();
      }).then(function (token) {
        if (!token) throw new Error('토큰 없음');
        return fetch(window.GAS_WEB_APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ action: 'save_signup_push', name: name, pin: pin, token: token, ua: navigator.userAgent.slice(0, 120) }) });
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (!res || !res.success) throw new Error('저장 실패');
        w.remove();
        alert(res.approved ? '벌써 승인되었어요. 기사번호로 로그인해 주세요.' : '알림을 켰어요. 승인되면 바로 알려 드릴게요.');
      }).catch(function (err) {
        console.warn('승인 알림 켜기 실패:', err);
        w.remove();
        alert(FAIL);
      });
    };
    return true;
  };

  // 권한이 이미 허용된 경우 토큰을 (재)발급하고 서버에 등록
  async function refreshPushToken() {
    if (!isPushSupported() || Notification.permission !== 'granted' || isFamilyLogin()) return null;
    try {
      const token = await issueToken();
      if (!token) return null;
      try { localStorage.setItem(TOKEN_LS_KEY, token); } catch (e) {}
      saveTokenToServer(token);
      updatePushButton();
      return token;
    } catch (err) {
      console.warn('FCM 토큰 발급 실패:', err);
      return null;
    }
  }

  // 알림 해제: 토큰 삭제 + 서버 등록 정보 비우기
  async function disablePushNotifications() {
    if (!isPushSupported()) return;
    const token = localStorage.getItem(TOKEN_LS_KEY);
    try { await getMessaging().deleteToken(); } catch (e) { console.warn('FCM 토큰 삭제 실패:', e); }
    if (token && window.currentDriver && google.script && google.script.run) {
      google.script.run.withSuccessHandler(function () {}).withFailureHandler(function () {})
        .saveToServer(tokenDbKey(window.currentDriver, token), '');
    }
    try { localStorage.removeItem(TOKEN_LS_KEY); } catch (e) {}
    updatePushButton();
  }

  function updatePushButton() {
    if (typeof window.onPushStateChanged === 'function') window.onPushStateChanged();
    const btn = document.getElementById('pushBtn');
    if (!btn) return;
    const on = 'Notification' in window && Notification.permission === 'granted' && !!localStorage.getItem(TOKEN_LS_KEY);
    btn.style.opacity = on ? '1' : '0.55';
    btn.title = on ? '푸시 알림 켜짐 (눌러서 끄기)' : '푸시 알림 켜기';
  }

  function isPushOn() {
    return 'Notification' in window && Notification.permission === 'granted' && !!localStorage.getItem(TOKEN_LS_KEY);
  }

  window.togglePushNotifications = function () {
    const on = 'Notification' in window && Notification.permission === 'granted' && !!localStorage.getItem(TOKEN_LS_KEY);
    return on ? disablePushNotifications() : enablePushNotifications();
  };
  window.refreshPushToken = refreshPushToken;
  window.enablePushNotifications = enablePushNotifications;
  window.disablePushNotifications = disablePushNotifications;
  window.isPushOn = isPushOn;

  // 새로 가입·처음 로그인한 사용자: 로그인 후 첫 터치 때 알림 허용창을 한 번 띄우고(브라우저 규칙상 터치가 있어야 띄울 수 있음),
  // 이미 허용된 기기면 그 사용자 이름으로 알림 등록을 바로 해 준다. 사용자별로 한 번만.
  const ASKED_KEY = 'yb_push_first_asked_';
  function autoAskOnFirstTouch() {
    const handler = function () {
      try {
        if (!isPushSupported() || Notification.permission === 'denied') { cleanup(); return; }
        let u = null;
        try { u = JSON.parse(localStorage.getItem('yeongjong_logged_user')); } catch (e) { }
        if (!u || !u.name || u.userType === 'family') return; // 로그인 전·가족이면 다음 터치에 다시 확인
        const key = ASKED_KEY + u.name;
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, '1');
        if (Notification.permission === 'granted') { refreshPushToken(); return; }
        Notification.requestPermission().then(function (p) { if (p === 'granted') refreshPushToken(); }).catch(function () {});
      } catch (e) { cleanup(); }
    };
    function cleanup() { document.removeEventListener('pointerup', handler, true); }
    document.addEventListener('pointerup', handler, true);
  }

  window.addEventListener('load', function () {
    autoAskOnFirstTouch();
    updatePushButton();
    // 이미 허용된 기기는 조용히 토큰 갱신 (로그인 정보가 준비된 뒤)
    setTimeout(refreshPushToken, 3000);
  });
})();
