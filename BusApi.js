// ================================================================
// 🚌 [공공데이터 버스 API 모듈] BusApi.js
// ================================================================

// 💡 영종운수 8대 정규 노선 + 새벽 특수 노선(202A, 203A) 공식 고유 Route ID 매핑 테이블
const YEONGJONG_ROUTE_MAP = {
  "202": "ICB365000059",  // 202번 정규 (인천공항T1장기주차장 ~ 대우하나)
  "202A": "ICB368000006", // 202A번 새벽 (신현여중후문 ~ 공항T1)
  "203": "ICB365000060",  // 203번 정규 (영종버스공영차고지 ~ 인천공항T2)
  "203A": "ICB368000056", // 203A번 새벽 (영종스타힐스옆문 ~ 공항T2 14번)
  "204": "ICB365000445",  // 204번 정규 (영종아레나 ~ 입구지입구)
  "205": "ICB368000003",  // 205번 정규 (영종아레나 ~ 인천공항T2)
  "206": "ICB368000041",  // 206번 정규 (영종버스공영차고지 ~ 인천공항T1)
  "221": "ICB368000054",  // 221번 정규 (영종버스공영차고지 ~ 인천공항T2)
  "281": "ICB368000065",  // 281번 정규 (인천공항T2 ~ 대우하나)
  "282": "ICB368000066"   // 282번 정규 (우미린1단지후문 ~ 석남역)
};

// 🚌 0. 국토부(TAGO) 자료 받기 (2026-12-29: 서버 이전으로 주소가 바뀜, 옛 주소는 2027-03-29쯤 중지 예정)
// 새 주소를 먼저 쓰고, 안 되면 옛 주소로 받는다. 새 주소는 기능 이름의 첫 글자가 대문자(Get...)다.
// 옛 주소가 끊긴 뒤에는 oldUrl 부분만 지우면 된다.
const TAGO_HOST = "https://apis.data.go.kr/1613000/";
function tagoOk_(text) {
  return /<resultCode>\s*0+\s*<\/resultCode>|"resultCode"\s*:\s*"?0+"?\s*[,}]/i.test(text);
}
const TAGO_USED = {};   // 이번 요청에서 어느 주소로 받았는지(new/old/fail), 관리자 확인용
function tagoFetch_(service, op, query) {   // service: BusLcInfo | BusRouteInfo, op: getRouteNoList 등(옛 이름)
  const cache = CacheService.getScriptCache();
  const offKey = "TAGO_NEW_OFF_" + service;
  const newUrl = TAGO_HOST + service + "/" + op.charAt(0).toUpperCase() + op.slice(1) + query;
  const oldUrl = TAGO_HOST + service + "InqireService/" + op + query;
  let first = "";
  if (!cache.get(offKey)) {
    try { first = UrlFetchApp.fetch(newUrl, { muteHttpExceptions: true }).getContentText(); } catch (e) { first = ""; }
    if (tagoOk_(first)) { TAGO_USED[service] = "new"; return first; }
    // 인증키가 새 주소에서 거절되면 10분 동안은 옛 주소만 쓴다(매번 두 번 부르지 않게)
    if (/SERVICE_KEY|SERVICE_ACCESS_DENIED|Unauthorized|Forbidden/i.test(first)) cache.put(offKey, "1", 600);
    Logger.log("⚠️ TAGO 새 주소 실패(" + service + "), 옛 주소로 다시 받음");
  }
  TAGO_USED[service] = "fail";
  try {
    const second = UrlFetchApp.fetch(oldUrl, { muteHttpExceptions: true }).getContentText();
    if (tagoOk_(second)) { TAGO_USED[service] = "old"; return second; }
    return first || second;
  } catch (e) {
    if (first) return first;
    throw new Error("TAGO 자료를 받지 못함");   // 주소(키 포함)가 섞이지 않게 새로 쓴다
  }
}

// 🚌 1. TAGO 노선번호 조회 API로 정식 routeId 취득 (직결 맵 우선 + 정확 일치 폴백)
function getTagoRouteId(routeNo) {
  if (!routeNo) return null;
  // 💡 [핵심] 영문자('A' 등)를 보존하여 202A, 203A 노선번호가 202로 훼손되지 않도록 보호합니다.
  var cleanNo = String(routeNo).trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!cleanNo) return null;

  // 1. 영종운수 공식 노선 직결 테이블 우선 반환 (0ms 즉시 반환 & 100% 정확)
  if (YEONGJONG_ROUTE_MAP[cleanNo]) {
    return YEONGJONG_ROUTE_MAP[cleanNo];
  }

  // 2. 캐시 확인 (새로운 캐시 키 버전 v3)
  var cache = CacheService.getScriptCache();
  var cachedId = cache.get("TAGO_ROUTE_ID_V3_" + cleanNo);
  if (cachedId) return cachedId;

  try {
    var serviceKey = typeof BUS_SERVICE_KEY !== 'undefined' ? BUS_SERVICE_KEY : "";
    var query = "?serviceKey=" + serviceKey
      + "&cityCode=23"
      + "&routeNo=" + cleanNo
      + "&_type=xml";

    var xmlText = tagoFetch_("BusRouteInfo", "getRouteNoList", query);

    // 💡 항목별로 파싱하여 routeno가 완전 일치하는 routeid만 추출
    var itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    var itemMatch;
    var matchedRouteId = null;

    while ((itemMatch = itemRegex.exec(xmlText)) !== null) {
      var itemXml = itemMatch[1];
      var noMatch = itemXml.match(/<routeno>(.*?)<\/routeno>/i);
      var idMatch = itemXml.match(/<routeid>(.*?)<\/routeid>/i);

      if (noMatch && idMatch && noMatch[1].trim().toUpperCase() === cleanNo) {
        matchedRouteId = idMatch[1].trim();
        break; // 완전 일치 발견 시 즉시 종료
      }
    }

    // 만약 완전 일치가 없고 첫 번째라도 있다면 최후의 폴백
    if (!matchedRouteId) {
      var fallbackMatch = xmlText.match(/<routeid>(.*?)<\/routeid>/i);
      if (fallbackMatch && fallbackMatch[1]) {
        matchedRouteId = fallbackMatch[1].trim();
      }
    }

    if (matchedRouteId) {
      cache.put("TAGO_ROUTE_ID_V3_" + cleanNo, matchedRouteId, 21600);
      Logger.log("✅ [노선ID 조회 성공] " + cleanNo + "번 -> ID: " + matchedRouteId);
      return matchedRouteId;
    } else {
      Logger.log("⚠️ 노선 ID를 찾지 못함. XML 응답: " + xmlText);
    }
  } catch (e) {
    Logger.log("❌ getTagoRouteId 에러: " + e.toString());
  }
  return null;
}

// 🚌 2. 취득한 routeId로 실시간 버스 위치 조회 (특수노선 202A/203A 스마트 트윈 폴백 지원)
function getIncheonBusLive(routeShort, targetPlateNo) {
  try {
    var serviceKey = typeof BUS_SERVICE_KEY !== 'undefined' ? BUS_SERVICE_KEY : "";

    var routeId = getTagoRouteId(routeShort);
    if (!routeId) {
      return "ERROR_ROUTE_ID_NOT_FOUND";
    }

    var query = "?serviceKey=" + serviceKey
      + "&cityCode=23"
      + "&routeId=" + routeId
      + "&numOfRows=100"
      + "&pageNo=1"
      + "&_type=xml";

    var xmlText = tagoFetch_("BusLcInfo", "getRouteAcctoBusLcList", query);

    // 💡 [스마트 트윈 안테나 폴백]
    // 202A 또는 203A 조회 시, 타겟 차량번호가 202A/203A에 잡히지 않으면
    // 기사님이 아직 단말기를 정규 노선(202/203)으로 켜두셨을 가능성을 대비해 정규 노선도 함께 조회하여 병합합니다.
    var cleanRoute = String(routeShort || '').trim().toUpperCase();
    var cleanPlate = String(targetPlateNo || '').replace(/[^0-9]/g, '');

    if ((cleanRoute === '202A' || cleanRoute === '203A') && cleanPlate) {
      var hasBus = xmlText.indexOf(cleanPlate) !== -1;
      if (!hasBus) {
        var regularRoute = cleanRoute.replace('A', '');
        var regularRouteId = YEONGJONG_ROUTE_MAP[regularRoute];
        if (regularRouteId) {
          try {
            var fallbackQuery = "?serviceKey=" + serviceKey
              + "&cityCode=23"
              + "&routeId=" + regularRouteId
              + "&numOfRows=100"
              + "&pageNo=1"
              + "&_type=xml";
            var fallbackXml = tagoFetch_("BusLcInfo", "getRouteAcctoBusLcList", fallbackQuery);
            if (fallbackXml.indexOf(cleanPlate) !== -1) {
              Logger.log("📡 [트윈 안테나 감지] " + cleanRoute + " 대신 정규 " + regularRoute + "에서 차량 " + cleanPlate + " 포착 성공!");
              return fallbackXml; // 정규 노선에서 차량 발견 시 반환
            }
          } catch (fallbackErr) {
            Logger.log("⚠️ 트윈 폴백 조회 중 오류: " + fallbackErr.toString());
          }
        }
      }
    }

    return xmlText;
  } catch (e) {
    Logger.log("❌ GAS fetch 에러: " + e.toString());
    return "ERROR_GAS: " + e.toString();
  }
}

// ================================================================
// 🚨 [국토교통부 ITS] 실시간 교통 돌발상황 및 소통정보 모듈
// ================================================================
// 키는 GitHub에 올리지 않는다: Apps Script > 프로젝트 설정 > 스크립트 속성에 ITS_API_KEY 로 저장
const ITS_API_KEY = PropertiesService.getScriptProperties().getProperty('ITS_API_KEY') || "";

// 오류 메시지에 주소(키 포함)가 섞여 화면으로 나가지 않도록 키를 가린다
function itsSafeError_(err) {
  let m = String(err);
  if (ITS_API_KEY) m = m.split(ITS_API_KEY).join('***');
  return m.replace(/apiKey=[^&\s"]*/g, 'apiKey=***');
}

// 1. 실시간 돌발상황 (사고, 공사, 통제) 조회 및 3분 캐싱
function getTrafficIncidentLive() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get("ITS_INCIDENTS_V2");
  if (cached) {
    try { return JSON.parse(cached); } catch(e) {}
  }

  try {
    const url = "https://openapi.its.go.kr:9443/eventInfo?apiKey=" + ITS_API_KEY + "&type=all&eventType=all&getType=json";
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const json = JSON.parse(response.getContentText());

    let items = [];
    if (json && json.body && Array.isArray(json.body.items)) {
      items = json.body.items;
    }

    // 영종도, 인천, 공항고속도로, 경인선 등 수도권 서부 관내 중심 필터링
    const incheonIncidents = items.filter(function(item) {
      const cx = parseFloat(item.coordX);
      const cy = parseFloat(item.coordY);
      const rName = String(item.roadName || '');
      const msg = String(item.message || '');

      const isCoordMatch = (cx >= 126.30 && cx <= 126.85 && cy >= 37.30 && cy <= 37.65);
      const isNameMatch = rName.indexOf('영종') !== -1 || rName.indexOf('인천') !== -1 || rName.indexOf('공항') !== -1 || rName.indexOf('경인') !== -1 || rName.indexOf('제2경인') !== -1 || rName.indexOf('북인천') !== -1 || rName.indexOf('청라') !== -1 || rName.indexOf('하늘') !== -1;
      const isMsgMatch = msg.indexOf('영종') !== -1 || msg.indexOf('인천') !== -1 || msg.indexOf('공항') !== -1 || msg.indexOf('대교') !== -1;

      return isCoordMatch || isNameMatch || isMsgMatch;
    });

    const result = {
      success: true,
      timestamp: Utilities.formatDate(new Date(), "GMT+9", "yyyy-MM-dd HH:mm:ss"),
      incidents: incheonIncidents.length > 0 ? incheonIncidents : items.slice(0, 5)
    };

    cache.put("ITS_INCIDENTS_V2", JSON.stringify(result), 180); // 3분 캐시
    return result;
  } catch (err) {
    Logger.log("❌ getTrafficIncidentLive 에러: " + err.toString());
    return { success: false, error: itsSafeError_(err), incidents: [] };
  }
}

// 2. 실시간 교통 소통 정보 조회 (영종/인천 일대 바운딩 박스)
function getTrafficFlowLive() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get("ITS_TRAFFIC_FLOW_V2");
  if (cached) {
    try { return JSON.parse(cached); } catch(e) {}
  }

  try {
    const url = "https://openapi.its.go.kr:9443/trafficInfo?apiKey=" + ITS_API_KEY 
      + "&type=all&getType=json&minX=126.35&maxX=126.85&minY=37.35&maxY=37.65";
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const json = JSON.parse(response.getContentText());

    let items = [];
    if (json && json.body && Array.isArray(json.body.items)) {
      items = json.body.items;
    }

    const result = {
      success: true,
      timestamp: Utilities.formatDate(new Date(), "GMT+9", "yyyy-MM-dd HH:mm:ss"),
      items: items.slice(0, 80)
    };

    cache.put("ITS_TRAFFIC_FLOW_V2", JSON.stringify(result), 180); // 3분 캐시
    return result;
  } catch (err) {
    Logger.log("❌ getTrafficFlowLive 에러: " + err.toString());
    return { success: false, error: itsSafeError_(err), items: [] };
  }
}

// 🚏 [관리자] 국토부(TAGO) 노선별 경유 정류장 목록 (2026-12-21, 지선 노선 파일 만들기용, tago_stops.html)
// 노선번호로 인천(cityCode 23) 노선을 찾아, 번호가 같은 노선마다 정류장 순서·이름·ID·번호·좌표·상하행을 돌려준다.
function getTagoRouteStops(routeNo) {
  var key = typeof BUS_SERVICE_KEY !== 'undefined' ? BUS_SERVICE_KEY : '';
  if (!key) return { success: false, error: 'BUS_SERVICE_KEY 없음' };
  var no = String(routeNo || '').trim();
  if (!no) return { success: false, error: '노선번호 없음' };
  function getJson(op, query) {
    var t = tagoFetch_('BusRouteInfo', op, query);
    try { return JSON.parse(t); } catch (e) { throw new Error('응답 형식 오류: ' + t.slice(0, 200)); }
  }
  function items(j) {
    var it = j && j.response && j.response.body && j.response.body.items && j.response.body.items.item;
    return !it ? [] : (Array.isArray(it) ? it : [it]);
  }
  try {
    // 이름이 조금 달라도 찾도록(공백·'번'·이음/e음 차이), 못 찾으면 비슷한 후보 이름을 알려 줌
    function norm(x) { return String(x || '').replace(/\s|번/g, '').replace(/^인천/, '').replace(/^이음/, 'e음').toLowerCase(); }
    var tries = [no];
    var m = no.match(/^e음(\d+)$/i);
    if (m) tries.push('이음' + m[1], m[1]);
    var routes = [], cands = [];
    for (var ti = 0; ti < tries.length && !routes.length; ti++) {
      var all = items(getJson('getRouteNoList', '?serviceKey=' + key + '&cityCode=23&routeNo=' + encodeURIComponent(tries[ti]) + '&numOfRows=100&_type=json'));
      all.forEach(function (r) { var c = String(r.routeno) + '(' + (r.routetp || '') + ')'; if (cands.indexOf(c) < 0) cands.push(c); });
      routes = all.filter(function (r) { return norm(r.routeno) === norm(no); });
    }
    if (!routes.length) return { success: false, error: no + '번 노선을 국토부 자료에서 찾지 못함' + (cands.length ? ' (비슷한 이름: ' + cands.slice(0, 15).join(', ') + ')' : ' (비슷한 이름도 없음)') };
    var out = routes.map(function (r) {
      var st = items(getJson('getRouteAcctoThrghSttnList', '?serviceKey=' + key + '&cityCode=23&routeId=' + encodeURIComponent(r.routeid) + '&numOfRows=500&_type=json'))
        .map(function (s) { return { ord: Number(s.nodeord), name: s.nodenm, id: s.nodeid, no: s.nodeno || '', lat: Number(s.gpslati), lng: Number(s.gpslong), updown: s.updowncd }; })
        .sort(function (a, b) { return a.ord - b.ord; });
      return { routeNo: String(r.routeno), routeId: r.routeid, type: r.routetp || '', start: r.startnodenm || '', end: r.endnodenm || '', first: r.startvehicletime || '', last: r.endvehicletime || '', stops: st };
    });
    getIncheonBusLive('202');   // 위치 자료도 어느 주소로 받는지 함께 확인
    return { success: true, api: TAGO_USED, routeNo: no, routes: out, fetchedAt: new Date().toISOString() };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}
