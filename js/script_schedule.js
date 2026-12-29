// ================================================================
// 🗂️ [3단 서류철 위젯] 노선정보 / 교대정보 / 오늘의메모 통합 모듈 (BOARD_DB 시트 직결)
// ================================================================

// 1. 로그인 기사명 추출 헬퍼 (유재필 등)
function getLoggedInDriverName() {
  if (window.currentDriver && typeof window.currentDriver === 'string') return window.currentDriver.trim();
  if (typeof currentDriver !== 'undefined' && currentDriver) return String(currentDriver).trim();
  try {
    const saved = localStorage.getItem('loggedInUser');
    if (saved) {
      const u = JSON.parse(saved);
      if (u && u.name) return String(u.name).trim();
    }
  } catch(e) {}
  return "유재필";
}

// 2. 키값 추출 헬퍼 (노선번호 숫자만 / 날짜기사키)
function getCurrentActiveRouteNumber() {
  // 1) 현재 선택된 날짜의 개인 스케줄 데이터 확인 (최우선 정확도)
  try {
    const dateInput = document.getElementById('searchDate');
    const dateStr = dateInput ? dateInput.value : '';
    if (dateStr) {
      const driverKey = typeof getDriverKey === 'function' ? getDriverKey(`sched_${dateStr}`) : `sched_${dateStr}`;
      const saved = localStorage.getItem(driverKey);
      if (saved) {
        const data = JSON.parse(saved);
        if (data && data.route && data.route !== '-' && data.route !== '휴무') {
          const m = String(data.route).match(/\d+/);
          if (m) return m[0];
        }
      }
    }
  } catch(e) {}

  // 2) 메인 화면에 렌더링된 resRoute
  const resRouteEl = document.getElementById('resRoute');
  if (resRouteEl && resRouteEl.innerText && resRouteEl.innerText !== '-' && resRouteEl.innerText !== '휴무') {
    const m = resRouteEl.innerText.match(/\d+/);
    if (m) return m[0];
  }

  // 3) 메인 화면 bliRouteNum (단, '-' 아닌 경우)
  const bliRouteEl = document.getElementById('bliRouteNum');
  if (bliRouteEl && bliRouteEl.innerText && bliRouteEl.innerText !== '-' && bliRouteEl.innerText !== '휴무') {
    const m = bliRouteEl.innerText.match(/\d+/);
    if (m) return m[0];
  }

  // 4) 등록 모달 regRoute
  const regRouteEl = document.getElementById('regRoute');
  if (regRouteEl && regRouteEl.value && regRouteEl.value !== '-' && regRouteEl.value !== '휴무') {
    const m = regRouteEl.value.match(/\d+/);
    if (m) return m[0];
  }

  // 5) 기본값
  return '281';
}

// 2-1. 휴일/휴무일 여부 판별 헬퍼
function isCurrentSelectedDateHoliday() {
  try {
    const dateInput = document.getElementById('searchDate');
    const dateStr = dateInput ? dateInput.value : '';
    if (dateStr) {
      const driverKey = typeof getDriverKey === 'function' ? getDriverKey(`sched_${dateStr}`) : `sched_${dateStr}`;
      const saved = localStorage.getItem(driverKey);
      if (saved) {
        const data = JSON.parse(saved);
        if (data && (data.workType === '휴무' || data.workType === '휴일' || data.workType === '연차' || data.workType === '공가' || data.workType === '병가')) {
          return true;
        }
        if (data && (!data.route || data.route === '-' || data.route === '휴무' || data.route === '휴일')) {
          return true;
        }
      }
    }
  } catch(e) {}

  const resRoute = document.getElementById('resRoute');
  if (resRoute && (resRoute.innerText === '휴무' || resRoute.innerText === '휴일')) {
    return true;
  }
  const resType = document.getElementById('resType');
  if (resType && (resType.innerText === '휴무' || resType.innerText === '휴일')) {
    return true;
  }
  return false;
}

function getBoardTargetKey(category) {
  if (category === 'ROUTE' || category === 'SHIFT') {
    // 💡 [핵심] 휴일인 경우 별도의 키(HOLIDAY)로 완벽히 분리 관리 (다른 노선 메시지 혼선 차단)
    if (isCurrentSelectedDateHoliday()) {
      return 'HOLIDAY';
    }
    // 평일/운행일인 경우 노선 번호(281 등)로 매칭
    return getCurrentActiveRouteNumber();
  } else if (category === 'MEMO') {
    return typeof getMemoKey === 'function' ? getMemoKey() : 'today_memo';
  }
  return 'ALL';
}

// 3. 문장 끝 작성자 이름 (유재필) 형태 자동 부착 헬퍼
function applyDriverSignatureToContent(text, driverName) {
  if (!text || !text.trim() || !driverName) return text || '';
  const lines = text.split('\n');
  const sig = `(${driverName})`;

  // 맨 마지막 내용이 있는 줄 탐색
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line) {
      // 구분선인 경우 서명 부착 제외
      if (line.includes('───') || line.includes('---')) break;
      // 이미 (이름) 형태의 괄호로 끝나는 경우 중복 부착 방지
      const hasSig = /\([^)]+\)$/.test(line);
      if (!hasSig) {
        lines[i] = lines[i] + ` ${sig}`;
      }
      break;
    }
  }
  return lines.join('\n');
}

// 4. 화면 끝까지 칸이 커지며 넘치면 스크롤바가 생기는 반응형 높이 조절기
function autoResizeTextarea(textareaEl) {
  if (!textareaEl) return;
  textareaEl.style.height = 'auto';
  
  // 브라우저 뷰포트 하단 여백을 고려한 최대 가용 높이 계산 (화면 끝까지 늘어남)
  const rect = textareaEl.getBoundingClientRect();
  const windowHeight = window.innerHeight || document.documentElement.clientHeight || 800;
  const maxAvailable = Math.max(220, (windowHeight - rect.top) / (window.ybFit || 1) - 60);

  const scrollHeight = textareaEl.scrollHeight;
  if (scrollHeight > maxAvailable) {
    textareaEl.style.height = maxAvailable + 'px';
    textareaEl.style.overflowY = 'auto';
  } else {
    textareaEl.style.height = Math.max(140, scrollHeight) + 'px';
    textareaEl.style.overflowY = 'hidden';
  }
}

// 5. 통합 시간표 및 메모 탭 전환 / 접이식 토글 함수
let currentScheduleTab = 'timetable';

function switchScheduleTab(tabName) {
  const body = document.getElementById('todayTimetableBody');
  const arrow = document.getElementById('todayTimetableArrow');
  if (!body) return;

  const isClosed = (body.style.display === 'none');

  // 저장하지 않고 다른 메뉴로 이동하거나 접으면 마지막 저장 상태로 되돌림
  if (currentScheduleTab !== 'timetable' && (tabName !== currentScheduleTab || !isClosed)) {
    revertUnsavedMemo(currentScheduleTab === 'route' ? 'ROUTE' : (currentScheduleTab === 'shift' ? 'SHIFT' : 'MEMO'));
  }

  // 같은 탭을 다시 터치한 경우: 접기/펼치기 토글
  if (tabName === currentScheduleTab) {
    if (isClosed) {
      body.style.display = 'block';
      if (arrow) arrow.style.transform = 'rotate(0deg)';
      updateScheduleTabStyles(tabName, true);
      if (tabName !== 'timetable') {
        const textareaId = (tabName === 'route') ? 'routeMemo' : ((tabName === 'shift') ? 'shiftMemo' : 'todayMemo');
        autoResizeTextarea(document.getElementById(textareaId));
      }
    } else {
      body.style.display = 'none';
      if (arrow) arrow.style.transform = 'rotate(-90deg)';
      updateScheduleTabStyles(tabName, false);
    }
    return;
  }

  // 다른 탭을 터치한 경우: 무조건 펼치고 해당 화면으로 전환
  currentScheduleTab = tabName;
  body.style.display = 'block';
  if (arrow) arrow.style.transform = 'rotate(0deg)';

  // 1) 패널 전환 (시간표 / 노선정보 / 교대정보 / 오늘의메모) + 애니메이션 재실행
  const panels = {
    timetable: document.getElementById('panelTimetable'),
    route: document.getElementById('panelRoute'),
    shift: document.getElementById('panelShift'),
    memo: document.getElementById('panelMemo')
  };

  Object.keys(panels).forEach(key => {
    const p = panels[key];
    if (p) {
      if (key === tabName) {
        p.style.display = 'block';
        // 애니메이션 부드러운 재실행
        p.classList.remove('hud-panel-content');
        void p.offsetWidth;
        p.classList.add('hud-panel-content');
      } else {
        p.style.display = 'none';
      }
    }
  });

  // 2) 탭 버튼 스타일 및 테두리 색상/네온 글로우 갱신
  updateScheduleTabStyles(tabName, true);

  // 3) 메모 탭인 경우 데이터 로드 및 높이 조절
  if (tabName !== 'timetable') {
    if (typeof sessionExitFlags !== 'undefined') {
      sessionExitFlags['ROUTE'] = true;
      sessionExitFlags['SHIFT'] = true;
    }
    loadFolderMemoTab(tabName);
    const textareaId = (tabName === 'route') ? 'routeMemo' : ((tabName === 'shift') ? 'shiftMemo' : 'todayMemo');
    setTimeout(() => {
      autoResizeTextarea(document.getElementById(textareaId));
    }, 50);
  }
}

function updateScheduleTabStyles(activeTab, isOpen) {
  const tabs = ['timetable', 'route', 'shift', 'memo'];
  const btnMap = {
    timetable: document.getElementById('todayTimetableTabBtn'),
    route: document.getElementById('tabBtnRoute'),
    shift: document.getElementById('tabBtnShift'),
    memo: document.getElementById('tabBtnMemo')
  };

  const activeThemes = {
    timetable: {
      color: '#38bdf8',
      bg: 'linear-gradient(135deg, rgba(14, 116, 144, 0.35) 0%, rgba(15, 23, 42, 0.9) 100%)',
      border: '1.8px solid #38bdf8',
      shadow: '0 0 16px rgba(56, 189, 248, 0.5), inset 0 0 10px rgba(56, 189, 248, 0.2)',
      textShadow: '0 0 8px rgba(56, 189, 248, 0.6)'
    },
    route: {
      color: '#38bdf8',
      bg: 'linear-gradient(135deg, rgba(2, 132, 199, 0.35) 0%, rgba(15, 23, 42, 0.9) 100%)',
      border: '1.8px solid #0ea5e9',
      shadow: '0 0 16px rgba(14, 165, 233, 0.5), inset 0 0 10px rgba(14, 165, 233, 0.2)',
      textShadow: '0 0 8px rgba(14, 165, 233, 0.6)'
    },
    shift: {
      color: '#fbbf24',
      bg: 'linear-gradient(135deg, rgba(217, 119, 6, 0.35) 0%, rgba(15, 23, 42, 0.9) 100%)',
      border: '1.8px solid #f59e0b',
      shadow: '0 0 16px rgba(245, 158, 11, 0.5), inset 0 0 10px rgba(245, 158, 11, 0.2)',
      textShadow: '0 0 8px rgba(245, 158, 11, 0.6)'
    },
    memo: {
      color: '#c084fc',
      bg: 'linear-gradient(135deg, rgba(147, 51, 234, 0.35) 0%, rgba(15, 23, 42, 0.9) 100%)',
      border: '1.8px solid #a855f7',
      shadow: '0 0 16px rgba(168, 85, 247, 0.5), inset 0 0 10px rgba(168, 85, 247, 0.2)',
      textShadow: '0 0 8px rgba(168, 85, 247, 0.6)'
    }
  };

  const bodyEl = document.getElementById('todayTimetableBody');
  if (bodyEl) {
    const theme = activeThemes[activeTab] || activeThemes.timetable;
    bodyEl.style.borderColor = theme.color;
    bodyEl.style.boxShadow = `0 10px 32px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 0 20px ${theme.color}33`;
  }

  tabs.forEach(k => {
    const btn = btnMap[k];
    if (!btn) return;
    const isThisActive = (k === activeTab);
    if (isThisActive && isOpen) {
      btn.classList.add('active');
      const t = activeThemes[k];
      btn.style.background = t.bg;
      btn.style.border = t.border;
      btn.style.color = t.color;
      btn.style.boxShadow = t.shadow;
      btn.style.textShadow = t.textShadow;
      btn.style.fontWeight = '900';
    } else {
      btn.classList.remove('active');
      btn.style.background = 'rgba(30, 41, 59, 0.5)';
      btn.style.border = '1.5px solid rgba(255, 255, 255, 0.08)';
      btn.style.color = '#94a3b8';
      btn.style.boxShadow = 'none';
      btn.style.textShadow = 'none';
      btn.style.fontWeight = '800';
    }
  });
}

function switchFolderTab(tabName) {
  switchScheduleTab(tabName);
}

// 6. 단일 탭 데이터 로드 (BOARD_DB 연동)
function loadFolderMemoTab(tabName) {
  const category = (tabName === 'route') ? 'ROUTE' : ((tabName === 'shift') ? 'SHIFT' : 'MEMO');
  const targetKey = getBoardTargetKey(category);
  const isHoliday = (targetKey === 'HOLIDAY');

  const textareaId = (tabName === 'route') ? 'routeMemo' : ((tabName === 'shift') ? 'shiftMemo' : 'todayMemo');
  const statusId = (tabName === 'route') ? 'routeMemoSaveStatus' : ((tabName === 'shift') ? 'shiftMemoSaveStatus' : 'todayMemoSaveStatus');
  const textarea = document.getElementById(textareaId);
  const statusText = document.getElementById(statusId);
  if (!textarea) return;

  // 헤더 서브 라벨 및 플레이스홀더 동적 표기
  if (tabName === 'route') {
    const lbl = document.getElementById('routeMemoHeaderLabel');
    if (lbl) {
      lbl.innerText = isHoliday ? '휴일 주의사항 (전체 공유)' : `노선 주의사항 (${targetKey}번 전체 공유)`;
    }
    textarea.placeholder = isHoliday 
      ? '휴일에 기사님들과 공유할 주의사항 등을 입력하세요. (저장 버튼을 눌러야 저장됩니다)'
      : '해당 노선 기사님들과 공유할 주의사항 등을 입력하세요. (저장 버튼을 눌러야 저장됩니다)';
  } else if (tabName === 'shift') {
    const lbl = document.getElementById('shiftMemoHeaderLabel');
    if (lbl) {
      lbl.innerText = isHoliday ? '휴일 특이사항 (전체 공유)' : `교대 특이사항 (${targetKey}번 인계)`;
    }
    textarea.placeholder = isHoliday
      ? '휴일 특이사항을 입력하세요. (저장 버튼을 눌러야 저장됩니다)'
      : '다음 교대자에게 인계할 차량/운행 특이사항을 입력하세요. (저장 버튼을 눌러야 저장됩니다)';
  }

  // 1) 로컬 스토리지 캐시 우선 표시 (0ms 즉시 노출)
  const localCacheKey = `board_memo_${category}_${targetKey}`;
  const cached = localStorage.getItem(localCacheKey);
  if (cached !== null) {
    let cleanText = cached;
    if (cleanText.includes('---DIVIDER---')) {
      cleanText = cleanText.split(/\r?\n?---DIVIDER---\r?\n?/).filter(Boolean).join('\n──────────────────────────────\n');
    }
    textarea.value = cleanText;
    autoResizeTextarea(textarea);
  } else {
    textarea.value = '';
    autoResizeTextarea(textarea);
  }
  savedMemoText[category] = textarea.value;

  // 2) 구글 시트 BOARD_DB 서버 최신 데이터 비동기 로드
  if (typeof google !== 'undefined' && google.script && google.script.run && typeof google.script.run.loadBoardMemo === 'function') {
    if (statusText) {
      statusText.innerText = "☁️ 불러오는 중...";
      statusText.style.color = "#38bdf8";
      statusText.style.opacity = '1';
    }

    google.script.run
      .withSuccessHandler(res => {
        if (res && res.success && res.content !== undefined) {
          let serverContent = res.content || '';
          if (serverContent.includes('---DIVIDER---')) {
            serverContent = serverContent.split(/\r?\n?---DIVIDER---\r?\n?/).filter(Boolean).join('\n──────────────────────────────\n');
          }
          // 작성 중인(저장 전) 글이 있으면 서버 값으로 덮어쓰지 않음
          const isDirty = (textarea.value !== (savedMemoText[category] || ''));
          localStorage.setItem(localCacheKey, serverContent);
          if (!isDirty) {
            textarea.value = serverContent;
            savedMemoText[category] = serverContent;
            autoResizeTextarea(textarea);
          }
          if (statusText) {
            statusText.innerText = "☁️ 구글시트 동기화됨";
            statusText.style.color = "#22c55e";
            setTimeout(() => { if (statusText) statusText.style.opacity = '0'; }, 1500);
          }
        } else {
          if (statusText) statusText.style.opacity = '0';
        }
      })
      .withFailureHandler(err => {
        console.warn(`[BOARD_DB] ${category} 로드 실패:`, err);
        if (statusText) statusText.style.opacity = '0';
      })
      .loadBoardMemo(category, targetKey);
  }
}

// 7. 세션 구분선 바인딩 (자동 저장 없음)
// 📝 노선정보 / 교대정보 / 오늘의메모는 '저장' 버튼을 눌렀을 때만 저장됨 (자동 저장 없음)
//  - 저장 버튼 없이 다른 메뉴·페이지로 나가면 마지막 저장 상태로 되돌림
const savedMemoText = {};   // { ROUTE: '...', SHIFT: '...', MEMO: '...' } 마지막으로 저장(불러온) 글
const MEMO_UI = {
  ROUTE: { id: 'routeMemo', statusId: 'routeMemoSaveStatus', sign: false },
  SHIFT: { id: 'shiftMemo', statusId: 'shiftMemoSaveStatus', sign: false },
  MEMO:  { id: 'todayMemo', statusId: 'todayMemoSaveStatus', sign: false }
};

function revertUnsavedMemo(category) {
  const ui = MEMO_UI[category];
  if (!ui) return;
  const ta = document.getElementById(ui.id);
  if (!ta) return;
  const saved = savedMemoText[category];
  if (saved !== undefined && ta.value !== saved) {
    ta.value = saved;
    autoResizeTextarea(ta);
  }
  const st = document.getElementById(ui.statusId);
  if (st) st.style.opacity = '0';
}
function revertAllUnsavedMemos() {
  ['ROUTE', 'SHIFT', 'MEMO'].forEach(revertUnsavedMemo);
}

// 저장 버튼
function saveMemoByButton(category) {
  const ui = MEMO_UI[category];
  const ta = document.getElementById(ui.id);
  const st = document.getElementById(ui.statusId);
  if (!ta) return;
  if (category !== 'MEMO' && window.ybTermsOk && !window.ybTermsOk(function () { saveMemoByButton(category); })) return;   // 함께 보는 메모는 처음 한 번 이용 약속 동의
  saveFolderCardMemoNow(category, ta, st, ui.sign);
  logBoardMemoHistory(category, ta.value);   // 저장할 때마다 시트에 이력 한 줄 추가
  savedMemoText[category] = ta.value;
  const btn = document.getElementById(ui.id + 'SaveBtn');
  if (btn) { btn.disabled = false; }
}

const folderMemoTimers = {};

// 📜 [이력 기록] 노선정보 / 교대정보 / 오늘의메모를 수정하고 나갈 때마다 BOARD_DB에 새 줄로 쌓아 둠
//  - 화면에는 기존처럼 '마지막 상태'(ROUTE / SHIFT / MEMO 줄)만 보여 주고,
//  - 이력은 종류 ROUTE_LOG / SHIFT_LOG / MEMO_LOG, 구분 키 '날짜 시각|대상|기사', 내용 = 그때의 전체 글
//  - 같은 내용이면 다시 쌓지 않음
const lastLoggedMemo = {};
function logBoardMemoHistory(category, content) {
  try {
    const text = String(content || '');
    const targetKey = getBoardTargetKey(category);
    const memoId = category + '|' + targetKey;
    if (!text.trim()) return;
    let prev = lastLoggedMemo[memoId];
    if (prev === undefined) {
      try { prev = localStorage.getItem('board_log_' + memoId); } catch (e) { prev = null; }
    }
    if (prev === text) return;
    lastLoggedMemo[memoId] = text;
    try { localStorage.setItem('board_log_' + memoId, text); } catch (e) {}

    if (typeof google === 'undefined' || !google.script || !google.script.run) return;
    const d = new Date();
    const p2 = n => (n < 10 ? '0' : '') + n;
    const stamp = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' +
      p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
    const writer = getLoggedInDriverName() || '동료기사';
    google.script.run
      .withSuccessHandler(function () {})
      .withFailureHandler(function () {})
      .saveBoardMemo(category + '_LOG', stamp + '|' + targetKey + '|' + writer, text, writer);
  } catch (e) {
    console.warn('이력 기록 실패:', e);
  }
}

const sessionExitFlags = { ROUTE: true, SHIFT: true };

function setupFolderCardMemos() {
  const configs = [
    { cat: 'ROUTE', id: 'routeMemo', statusId: 'routeMemoSaveStatus', sign: false, divider: true },
    { cat: 'SHIFT', id: 'shiftMemo', statusId: 'shiftMemoSaveStatus', sign: false, divider: true },
    { cat: 'MEMO', id: 'todayMemo', statusId: 'todayMemoSaveStatus', sign: false, divider: false }
  ];

  configs.forEach(cfg => {
    const textarea = document.getElementById(cfg.id);
    const statusText = document.getElementById(cfg.statusId);
    if (!textarea) return;

    // 💡 [핵심] 메뉴를 나간 후 들어와서 새로 작성할 때 자동으로 얇은 회색 구분선 삽입
    textarea.onfocus = function() {
      if ((cfg.divider || cfg.sign) && sessionExitFlags[cfg.cat]) {
        const val = textarea.value;
        const trimmed = val.trim();
        const divider = '──────────────────────────────';
        if (trimmed.length > 0 && !trimmed.endsWith(divider)) {
          textarea.value = val.trimEnd() + '\n' + divider + '\n';
          textarea.selectionStart = textarea.selectionEnd = textarea.value.length;
          autoResizeTextarea(textarea);
        }
        sessionExitFlags[cfg.cat] = false;
      }
    };

    // 입력 시 높이 자동 조절만 수행 (저장은 '저장' 버튼으로)
    textarea.oninput = function() {
      autoResizeTextarea(textarea);
      sessionExitFlags[cfg.cat] = false;
      if (statusText) {
        statusText.innerText = "✏️ 저장 전";
        statusText.style.color = "#f59e0b";
        statusText.style.opacity = '1';
      }
    };

    // 포커스가 벗어나도 저장하지 않음 (다음 진입 시 구분선 플래그만 활성화)
    textarea.onblur = function() {
      sessionExitFlags[cfg.cat] = true;
    };
  });

  // 초기 로드: 오늘의 시간표를 기본 활성화로 설정하고 메모 데이터 사전 캐시
  updateScheduleTabStyles('timetable', true);
  try {
    loadFolderMemoTab('route');
    loadFolderMemoTab('shift');
    loadFolderMemoTab('memo');
  } catch(e) {}

  // 창 크기 변경 시 높이 자동 재계산
  window.addEventListener('resize', () => {
    const activeTextarea = document.querySelector(`#panelRoute textarea, #panelShift textarea, #panelMemo textarea`);
    if (activeTextarea && activeTextarea.offsetParent !== null) autoResizeTextarea(activeTextarea);
  });
}

// 8. 실제 구글 시트 BOARD_DB 저장 함수 ('저장' 버튼에서 호출)
function saveFolderCardMemoNow(category, textarea, statusText, requireSignature) {
  if (!textarea) return;
  const targetKey = getBoardTargetKey(category);
  const driverName = getLoggedInDriverName();
  let rawContent = textarea.value;

  // 만약 내용 없이 구분선만 남겨두고 나간 경우 정리
  const trimmed = rawContent.trimEnd();
  if (trimmed.endsWith('──────────────────────────────')) {
    rawContent = trimmed.slice(0, -30).trimEnd();
    textarea.value = rawContent;
  }

  // 노선정보 / 교대정보: 더이상 사용자이름이 본문에 첨부되지 않음 (사용자 요청 반영)
  if (requireSignature && rawContent.trim()) {
    const signedContent = applyDriverSignatureToContent(rawContent, driverName);
    if (signedContent !== rawContent) {
      textarea.value = signedContent;
      rawContent = signedContent;
      autoResizeTextarea(textarea);
    }
  }

  // 1) 로컬 스토리지 즉시 캐시
  const localCacheKey = `board_memo_${category}_${targetKey}`;
  localStorage.setItem(localCacheKey, rawContent);
  if (category === 'MEMO') {
    localStorage.setItem(targetKey, rawContent);
  }

  // 노선정보 및 교대정보 작성 시 사용자이름 제외
  const memoWriter = (category === 'ROUTE' || category === 'SHIFT') ? '' : driverName;

  // 2) 구글 시트 BOARD_DB 서버 저장
  if (typeof google !== 'undefined' && google.script && google.script.run && typeof google.script.run.saveBoardMemo === 'function') {
    google.script.run
      .withSuccessHandler(res => {
        if (res && res.error === 'muted') {   // 관리자가 글쓰기를 막은 사람
          alert(res.message);
          localStorage.removeItem(localCacheKey);
          loadFolderMemoTab(category === 'ROUTE' ? 'route' : 'shift');
          return;
        }
        if (statusText) {
          statusText.innerText = "☁️ 구글시트 저장됨";
          statusText.style.color = "#22c55e";
          setTimeout(() => { if (statusText) statusText.style.opacity = '0'; }, 2000);
        }
      })
      .withFailureHandler(err => {
        console.warn(`[BOARD_DB] ${category} 저장 실패:`, err);
        if (statusText) {
          statusText.innerText = "⚠️ 임시저장(로컬)";
          statusText.style.color = "#ef4444";
        }
      })
      .saveBoardMemo(category, targetKey, rawContent, memoWriter);
  } else {
    if (statusText) {
      statusText.innerText = "☁️ 저장됨(로컬)";
      statusText.style.color = "#22c55e";
      setTimeout(() => { if (statusText) statusText.style.opacity = '0'; }, 2000);
    }
  }
}

// 레거시 함수 호환 래퍼
function loadTodayMemo() { loadFolderMemoTab('memo'); }
function setupTodayMemoAutoSave() { setupFolderCardMemos(); }
function updateBoardWriterLabels() { /* 통일된 단일창 모듈에서 자동 처리 */ }
function loadBoardItems(cat) { loadFolderMemoTab(cat === 'ROUTE' ? 'route' : (cat === 'SHIFT' ? 'shift' : 'memo')); }


// ================================================================
// 🧭 [노선지도 버튼] 오늘 내 근무 노선의 지도(route_map.html)를 앱 위에 덮어 연다
// - 아래에 라이브 모달을 같이 켜 둔다 → GPS·오차·운행습관 측정이 지도를 보는 동안에도 계속 돌아간다
// - 지도 화면에는 1초마다 시간카운트·오차배지를 넘겨 준다. 구차장 버튼은 감추고 하차벨 버튼을 쓴다
// ================================================================
var _rm = null;   // { frame, timer, micStyle }

// 지금 달려야 할 노선: 202/203의 1회차 특수 운행(202A/203A)은 A 노선을 지도에 보여 주고,
// 시간이 출발·기점·도착 3개인 회차(203A)는 기점(time2) 시간이 지나면 정규 노선(203)으로 바꾼다. 라이브 모달과 같은 규칙(getTodayDutyInfo)
function rmRouteNow() {
  try {
    if (typeof getTodayDutyInfo !== 'function') return '';
    var d = getTodayDutyInfo();
    var r = d && String(d.routeShort || '');
    if (!/^\d{3}A$/.test(r)) return '';
    // 출발·기점·도착 3개가 모두 있을 때만(203A + 203 기점→도착) 기점 이후 정규 노선. 202A처럼 시간이 2개면 1회차 내내 A 노선
    var tt = d.tripTimes || {};
    var t2 = tt.time1 && tt.time3 && /^(\d{1,2}):(\d{2})/.exec(String(tt.time2 || ''));
    if (t2) {
      var n = new Date(), sec = n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds();
      var s2 = +t2[1] * 3600 + +t2[2] * 60;
      if (sec >= s2 && sec - s2 < 6 * 3600) return String(d.baseRoute || r.slice(0, 3));
    }
    return r;
  } catch (e) { return ''; }
}

function openRouteMap() {
  if (_rm) return false;
  var url = 'route_map.html?embed=1';
  try {
    var name = getLoggedInDriverName();
    var d = new Date();
    var today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    var route = '';
    var sched = JSON.parse(localStorage.getItem('jpil_user_' + name + '_sched_' + today) || 'null');
    if (sched && sched.route && sched.route !== '-' && sched.workType !== '휴무') route = String(sched.route);
    if (!route) {
      var el = document.getElementById('bliRouteNum');
      if (el && el.innerText) route = el.innerText;
    }
    var mj = route.match(/^\s*(e음\d+|\d{4})/);   // 지선(2201·e음13 등)
    var m = route.match(/(\d{3})\s*([Aa]?)/);
    if (mj) url += '&route=' + encodeURIComponent(mj[1]);
    else if (m) url += '&route=' + (rmRouteNow() || (m[1] + m[2].toUpperCase()));
  } catch (e) { }

  // 라이브 모달을 밑에 켜 둔다(운행습관·오차 측정용). 실패해도 지도는 연다
  try { if (typeof openLiveModal === 'function') openLiveModal(); } catch (e) { }

  var frame = document.createElement('iframe');
  frame.id = 'routeMapFrame';
  frame.src = url;
  frame.setAttribute('allow', 'geolocation');
  frame.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100%;height:100dvh;border:0;z-index:10001;background:#0f172a;';
  if (window.ybFit && window.ybFit !== 1) frame.style.zoom = 1 / window.ybFit;   // 지도는 줄이지 않는다(손가락 위치가 어긋남)
  document.body.appendChild(frame);

  var widget = document.getElementById('floatingVoiceWidget');
  _rm = { frame: frame, timer: null, widget: widget, micStyle: widget ? widget.getAttribute('style') : null };
  _rm.timer = setInterval(pushRouteMapLive, 1000);
  document.documentElement.classList.add('rm-open');   // 지도에서는 구차장 버튼을 감춘다(css/live2.css, 2026-12-29 사용자 지시)
  window.addEventListener('message', routeMapMessage);
  return false;
}

function closeRouteMap() {
  if (!_rm) return;
  clearInterval(_rm.timer);
  window.removeEventListener('message', routeMapMessage);
  try { _rm.frame.remove(); } catch (e) { }
  _rm = null;
  document.documentElement.classList.remove('rm-open');
  try { if (typeof closeLiveModal === 'function') closeLiveModal(); } catch (e) { }
}

function pushRouteMapLive() {
  if (!_rm || !_rm.frame.contentWindow) return;
  var t = document.getElementById('liveCardTimeLeft'), b = document.getElementById('bisDelayBadge');
  // 오차 배지가 비어 있으면(값을 못 가져온 상태) 모달의 현재 정류장 시간으로 다시 계산해 채운다: 지도를 껐다 켜지 않아도 자동으로 나오게
  try {
    var bt = b ? b.textContent.trim() : '';
    if (b && (bt === '' || bt === '-') && typeof syncLiveDelayBadgeWithTargetTime === 'function') {
      var ct = document.getElementById('trafficStopTimeNext'), cn = document.getElementById('trafficStopNameNext');
      var ctx = ct ? ct.textContent.replace(/\s+/g, '').trim() : '';
      if (/^\d{1,2}:\d{2}/.test(ctx)) syncLiveDelayBadgeWithTargetTime(ctx, cn ? cn.textContent.trim() : '');
    }
  } catch (e) { }
  var msg = { type: 'rm-live', time: t ? t.textContent.trim() : '', delay: '', dc: '', db: '', dbd: '', bell: !!(window.YbStopBell && window.YbStopBell.isOn()) };
  try { var rn = rmRouteNow(); if (rn) msg.route = rn; } catch (e) { }
  if (b) {
    var cs = getComputedStyle(b);
    msg.delay = b.textContent.trim(); msg.dc = cs.color; msg.db = cs.backgroundColor; msg.dbd = cs.borderTopColor;
  }
  // 그래도 비어 있거나 '-'면 라이브 모달의 현재 정류장 표준시간(todayStopSeq)으로 직접 계산해서 보낸다 (모달과 같은 규칙: ±5분 초록, 그 밖 주황)
  try {
    if (!msg.delay || msg.delay === '-') {
      var sq = window.todayStopSeq, qi = window.todayStopNext;
      if (sq && sq.length && typeof qi === 'number') {
        var cur = sq[Math.max(0, qi - 1)], tm = cur && /^(\d{1,2}):(\d{2})/.exec(String(cur.time || ''));
        if (tm) {
          var nw = new Date(), df = nw.getHours() * 3600 + nw.getMinutes() * 60 + nw.getSeconds() - (+tm[1] * 3600 + +tm[2] * 60);
          if (df > 43200) df -= 86400; else if (df < -43200) df += 86400;
          var dm = Math.round(df / 60);
          if (Math.abs(dm) <= 60) {
            var okc = Math.abs(dm) <= 5;
            msg.delay = dm === 0 ? '0' : (dm > 0 ? '+' + dm : '-' + Math.abs(dm));
            msg.dc = '#ffffff'; msg.db = okc ? 'rgba(52,199,89,0.2)' : 'rgba(245,158,11,0.2)'; msg.dbd = okc ? '#34c759' : '#f59e0b';
          }
        }
      }
    }
  } catch (e) { }
  // 앱(라이브 모달)이 받은 GPS도 같이 보내 준다: 지도 쪽 GPS가 멈춰도 내 위치가 멈추지 않게 하는 예비 경로
  // 라이브 모달 거점 시퀀스에서 지금 가리키는(active-target) 거점 이름: 지도 하단 박스의 거점 이름과 똑같이 보이도록 같이 보낸다
  try {
    var tb = document.querySelector('#iosSeqGridContainer .ios-seq-item.active-target .ios-seq-name');
    if (tb && tb.textContent.trim() && tb.textContent.trim() !== '-') msg.anchor = tb.textContent.trim();
    // 지도 아래 작은 카드: 라이브 모달 거점 3개 중 가운데 거점의 이름·시간(시:분) 한 쌍 (가운데 칸이 없으면 가리키는 거점)
    var mb = document.getElementById('seqBoxContainer2');
    var mBox = (mb && mb.style.display !== 'none') ? mb : document.querySelector('#iosSeqGridContainer .ios-seq-item.active-target');
    if (mBox) {
      var mn = mBox.querySelector('.ios-seq-name'), mt = mBox.querySelector('.ios-seq-time');
      var mnT = mn ? mn.textContent.trim() : '', mtM = mt ? mt.textContent.match(/\d{1,2}:\d{2}/) : null;
      if (mnT && mnT !== '-' && mtM) { msg.midName = mnT; msg.midTime = mtM[0]; msg.midOn = mBox.classList.contains('active-target');
        var mc = (mt.style.color || '').replace(/\s+/g, '');   // 모달의 시간 색 규칙: 노랑·빨강·파랑만 그대로, 나머지는 흰색
        msg.midTc = (mc === 'rgb(251,191,36)' || mc === 'rgb(239,68,68)' || mc === 'rgb(56,189,248)') ? mc : ''; }
    }
  } catch (e) { }
  // 지도 맨 위 거점 3칸: 라이브 모달 거점 3개(출발·가운데·도착)의 이름·시간(시:분)·시간 색
  try {
    var anc = [];
    for (var ai = 1; ai <= 3; ai++) {
      var ab = document.getElementById('seqBoxContainer' + ai);
      var an = ab ? ab.querySelector('.ios-seq-name') : null, at = ab ? ab.querySelector('.ios-seq-time') : null;
      var anT = an ? an.textContent.trim() : '', atM = at ? at.textContent.match(/\d{1,2}:\d{2}/) : null;
      var ac = at ? (at.style.color || '').replace(/\s+/g, '') : '';
      anc.push({ n: (anT && anT !== '-') ? anT : '', t: atM ? atM[0] : '', on: !!(ab && ab.classList.contains('active-target')), c: (ac === 'rgb(251,191,36)' || ac === 'rgb(239,68,68)' || ac === 'rgb(56,189,248)') ? ac : '' });
    }
    msg.anc = anc;
  } catch (e) { }
  // 앞차·뒷차 출발 간격: 라이브 모달 박스(yb3Gap)가 계산해 둔 값을 그대로 지도에 넘김 (숨겨져 있으면 안 보냄)
  try {
    var gb = document.getElementById('yb3Gap');
    var gv = function (id) { var e = document.getElementById(id); return e ? e.textContent.trim() : '-'; };
    if (gb && !gb.hidden && (gv('yb3GapFront') !== '-' || gv('yb3GapBack') !== '-')) {   // 칸은 항상 보이므로 값이 있을 때만 지도에 넘김
      var gt = function (id) { var e = document.getElementById(id); return e ? e.textContent.trim() : ''; };
      msg.gap = { bv: gt('yb3GapBack'), bn: gt('yb3GapBackNm'), fv: gt('yb3GapFront'), fn: gt('yb3GapFrontNm') };
    }
  } catch (e) { }
  // 라이브 모달 3번째 카드의 '다음 정류장' 이름: 지도의 다음 정류장도 이것과 똑같이 맞춘다
  try {
    var ne = document.getElementById('trafficStopNameAfter');
    var nt = ne ? ne.textContent.trim() : '';
    if (nt && nt !== '-' && nt !== '다음 정류장') msg.next = nt;
  } catch (e) { }
  var g = window.lastGpsPosition;
  if (g && window._gpsLastFixAt && Date.now() - window._gpsLastFixAt < 5000) msg.gps = { lat: g.lat, lon: g.lon, spd: g.speedKmh, hd: g.heading, at: window._gpsLastFixAt };
  try { _rm.frame.contentWindow.postMessage(msg, location.origin); } catch (e) { }
}

function routeMapMessage(ev) {
  if (!_rm || ev.origin !== location.origin || !ev.data) return;
  var d = ev.data;
  if (d.type === 'rm-close') closeRouteMap();
  if (d.type === 'rm-ready') pushRouteMapLive();   // 지도가 막 열렸으면 1초 기다리지 않고 바로 값을 보내 준다
  if (d.type === 'rm-bell') {   // 지도의 하차벨 버튼 = 라이브 모드의 시간 카운트 원을 누른 것과 똑같다(등록·취소·음성)
    var g = document.getElementById('yb3Gauge');
    if (g) g.click();
    pushRouteMapLive();
  }
}

// 노선지도 버튼: 테스트가 끝날 때까지 관리자(유재필)에게만 보인다 (2026-10-10 재필씨 지시)
function updateRouteMapButtonVisibility() {
  var btn = document.querySelector('.nav-map-btn');
  if (!btn) return;
  var nm = '';
  try { var u = JSON.parse(localStorage.getItem('yeongjong_logged_user') || 'null'); if (u && u.name) nm = u.name; } catch (e) { }
  if (!nm) { try { nm = localStorage.getItem('loggedInUser') || ''; if (nm.charAt(0) === '{') nm = (JSON.parse(nm) || {}).name || ''; } catch (e) { } }
  btn.style.display = String(nm).indexOf('유재필') !== -1 ? '' : 'none';
}
document.addEventListener('DOMContentLoaded', updateRouteMapButtonVisibility);
setInterval(updateRouteMapButtonVisibility, 2000);
