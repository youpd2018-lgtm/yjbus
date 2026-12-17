// ================================================================
// 🚌 간선/지선 나눠 보기 (2026-12-17 사용자 지시)
// - 지선 기사는 지선 근무·시간표만, 간선 기사는 간선 근무·시간표만 본다
// - 기사 연락처도 같은 쪽만 (서버 Auth.js authUsersFor_ 가 다른 쪽 번호를 빼고 보냄). 긴급 연락처는 모두
// - 관리자(유재필)는 관리 때문에 모두 본다. 가족은 연결된 기사의 구분을 따른다
// - 노선 구분: 2201·2202·2251 같은 22xx, e음, 영종(공영) = 지선, 나머지 = 간선
// ================================================================
(function () {
  function routeLine(route) {
    const r = String(route || '').replace(/\s/g, '');
    return /^22\d\d/.test(r) || /^e음/i.test(r) || /^영종/.test(r) ? 'jiseon' : 'ganseon';
  }
  function users() { try { return typeof getUsersList === 'function' ? getUsersList() : []; } catch (e) { return []; } }
  function myName() {
    try { return (typeof isFamilyUser !== 'undefined' && isFamilyUser) ? targetDriverName : (window.currentDriver || (typeof currentDriver !== 'undefined' ? currentDriver : '')); } catch (e) { return ''; }
  }
  function isAdmin() {
    try {
      if (typeof isFamilyUser !== 'undefined' && isFamilyUser) return false;
      return (window.currentDriver || (typeof currentDriver !== 'undefined' ? currentDriver : '')) === '유재필';
    } catch (e) { return false; }
  }
  function userLine(name) {
    const u = users().find(x => x && x.name === name && x.userType !== 'family');
    return u && u.line === 'jiseon' ? 'jiseon' : 'ganseon';
  }
  function myLine() { return userLine(myName()); }
  window.ybRouteLine = routeLine;
  window.ybUserLine = userLine;
  window.ybMyLine = myLine;
  window.ybLineAll = isAdmin;   // true면 나눠 보기 없이 모두
  // 노선 목록에서 내 쪽 노선만
  window.ybLineRoutes = function (list) {
    if (!Array.isArray(list) || isAdmin()) return list || [];
    const me = myLine();
    return list.filter(r => routeLine(r) === me);
  };
  // 기사(사용자) 목록에서 내 쪽 기사만
  window.ybLineUsers = function (list) {
    if (!Array.isArray(list) || isAdmin()) return list || [];
    const me = myLine();
    return list.filter(u => !u || u.userType === 'family' || (u.line === 'jiseon' ? 'jiseon' : 'ganseon') === me);
  };
})();
