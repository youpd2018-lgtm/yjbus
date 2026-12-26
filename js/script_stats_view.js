    // ================================================================
    // 🔀 [통합 노선 정렬 규칙]
    // 1. 노선번호 낮은 순 (숫자 오름차순)
    // 2. 평일 우선, 휴일/주말 뒤
    // 3. 방학 노선은 무조건 맨 아래 배치
    // ================================================================
    function sortRouteList(keys) {
        if (!keys || !Array.isArray(keys)) return [];

        function parseRouteInfo(str) {
            let s = String(str || '').trim();
            let isVac = s.includes('방학');

            // 1. 차량 대수 정보 제거 (예: "16대", "(12대)")
            let clean = s.replace(/\(?\s*\d+\s*대\s*\)?/g, '').trim();

            // 2. 요일/근무형태 분류 (1: 평일, 2: 토요일, 3: 휴일/주말/일요일, 4: 기타)
            let dayType = 4;
            if (clean.includes('평일') || clean.includes('평')) {
                dayType = 1;
            } else if (clean.includes('토요일') || clean.includes('토')) {
                dayType = 2;
            } else if (clean.includes('휴일') || clean.includes('휴') || clean.includes('주말') || clean.includes('일요일') || clean.includes('일') || clean.includes('공휴일')) {
                dayType = 3;
            }

            // 3. 접두어 및 노선 번호 추출 (예: "202평일" -> prefix: "", routeNum: 202 / "중구1평일" -> prefix: "중구", routeNum: 1)
            let match = clean.match(/^([^\d]*)(\d+)/);
            let prefix = match ? match[1].trim() : '';
            let routeNum = match ? parseInt(match[2], 10) : 999999;

            return {
                raw: s,
                isVac: isVac,
                prefix: prefix,
                routeNum: routeNum,
                dayType: dayType
            };
        }

        return keys.slice().sort((a, b) => {
            let infoA = parseRouteInfo(a);
            let infoB = parseRouteInfo(b);

            // 1. 방학 노선은 무조건 맨 아래
            if (infoA.isVac !== infoB.isVac) {
                return infoA.isVac ? 1 : -1;
            }

            // 2. 접두어 비교 (일반 번호 노선 우선, 특수 접두어는 가나다순)
            if (infoA.prefix !== infoB.prefix) {
                if (infoA.prefix === '') return -1;
                if (infoB.prefix === '') return 1;
                let pCmp = infoA.prefix.localeCompare(infoB.prefix, 'ko');
                if (pCmp !== 0) return pCmp;
            }

            // 3. 노선번호 낮은 순 (숫자 오름차순: 202 -> 203 -> 221 ...)
            if (infoA.routeNum !== infoB.routeNum) {
                return infoA.routeNum - infoB.routeNum;
            }

            // 4. 평일 우선 (평일=1 -> 토=2 -> 휴일=3)
            if (infoA.dayType !== infoB.dayType) {
                return infoA.dayType - infoB.dayType;
            }

            // 5. 기타 보조 문자열 정렬
            return String(a).localeCompare(String(b), 'ko');
        });
    }

    // ================================================================
    // 📊 [근무정보 서브 뷰 제어] 4대 액션 버튼 (노선시간표/주간일정/모든사용자/통계)
    // ================================================================
    window.currentStatsSubView = 'summary';

    function selectStatsSubView(subViewName) {
        window.currentStatsSubView = subViewName;

        const subViews = ['route', 'weekly', 'allUsers', 'summary', 'notice', 'guest'];
        const viewMap = {
            'route': 'subViewRoute',
            'weekly': 'subViewWeekly',
            'allUsers': 'subViewAllUsers',
            'summary': 'subViewSummary',
            'notice': 'subViewNotice',
            'guest': 'subViewGuest'
        };
        const btnMap = {
            'route': 'btnStatsRoute',
            'weekly': 'btnStatsWeekly',
            'allUsers': 'btnStatsAllUsers',
            'summary': 'btnStatsSummary',
            'notice': 'btnStatsNotice',
            'guest': 'btnStatsGuest'
        };

        subViews.forEach(v => {
            const vEl = document.getElementById(viewMap[v]);
            if (vEl) vEl.style.display = 'none';

            const bEl = document.getElementById(btnMap[v]);
            if (bEl) bEl.classList.remove('active');
        });

        const activeView = document.getElementById(viewMap[subViewName]);
        if (activeView) activeView.style.display = 'block';

        const activeBtn = document.getElementById(btnMap[subViewName]);
        if (activeBtn) activeBtn.classList.add('active');

        // 서브 뷰별 데이터 로드 및 초기화
        if (subViewName === 'route') {
            if (typeof initAllRouteTimetableUI === 'function') initAllRouteTimetableUI();
        } else if (subViewName === 'weekly') {
            if (typeof renderWeeklySchedule === 'function') renderWeeklySchedule();
        } else if (subViewName === 'allUsers') {
            window.allUsersLine = null;   // 새로 열면 다시 내 쪽부터
            if (typeof renderStatsAllUsersTable === 'function') renderStatsAllUsersTable();
        } else if (subViewName === 'notice') {
            if (typeof renderNoticeBoard === 'function') renderNoticeBoard();
        } else if (subViewName === 'guest') {
            if (typeof renderGuestReport === 'function') renderGuestReport();
        } else if (subViewName === 'summary') {
            if (typeof renderMonthlyStatsSummary === 'function') renderMonthlyStatsSummary();
        }
    }

    // ================================================================
    // 🏆 [통계 화면 렌더러] 1단: 나의 발자취 / 2단: 최고 기록 트로피
    // ================================================================
    window.statSummaryCurrentDate = window.statSummaryCurrentDate || new Date();

    function moveStatMonth(delta) {
        if (!window.statSummaryCurrentDate) window.statSummaryCurrentDate = new Date();
        window.statSummaryCurrentDate.setMonth(window.statSummaryCurrentDate.getMonth() + delta);
        renderMonthlyStatsSummary();
    }

    function renderMonthlyStatsSummary() {
        if (!window.statSummaryCurrentDate) window.statSummaryCurrentDate = new Date();
        const d = window.statSummaryCurrentDate;
        const year = d.getFullYear();
        const month = d.getMonth() + 1;
        const daysInMonth = new Date(year, month, 0).getDate();

        safeSetText('statSummaryMonthDisplay', `${year}년 ${month}월`);

        let normalCount = 0, restCount = 0;
        let totalDist = 0, totalSecs = 0;
        let routeMap = {};
        let weekdayAm = 0, weekdayPm = 0, holidayAm = 0, holidayPm = 0;
        let currentStreak = 0;
        let myMaxStreak = 0;

        // 1단: 본인 데이터 집계
        for (let day = 1; day <= daysInMonth; day++) {
            let mStr = String(month).padStart(2, '0');
            let dStr = `${year}-${mStr}-${String(day).padStart(2, '0')}`;
            let key = typeof getDriverKey === 'function' ? getDriverKey(`sched_${dStr}`) : `sched_${dStr}`;
            let saved = localStorage.getItem(key);

            if (saved) {
                try {
                    let data = JSON.parse(saved);
                    let workType = data.workType ? String(data.workType).trim() : '';
                    if (workType === '휴무') {
                        restCount++;
                        currentStreak = 0;
                    } else if (workType === '정상' || workType === '대타') {
                        currentStreak++;
                        if (currentStreak > myMaxStreak) myMaxStreak = currentStreak;
                        normalCount++;
                        let isHoliday = (new Date(year, month - 1, day).getDay() === 0 || new Date(year, month - 1, day).getDay() === 6);
                        let workTime = data.time ? data.time.trim() : '';
                        if (isHoliday) {
                            if (workTime.includes('오전')) holidayAm++;
                            else holidayPm++;
                        } else {
                            if (workTime.includes('오전')) weekdayAm++;
                            else weekdayPm++;
                        }
                        if (data.route) {
                            let match = data.route.match(/\d+/);
                            let cleanR = match ? match[0] + '번' : data.route;
                            routeMap[cleanR] = (routeMap[cleanR] || 0) + 1;
                        }
                        if (typeof customGetItem === 'function' && typeof calculateWorkSummary === 'function') {
                            let list = customGetItem(data.route, data.seq);
                            if (list && list.length > 0) {
                                let summary = calculateWorkSummary(list, data.time, data.route, data.seq);
                                if (summary) {
                                    totalDist += Number(summary.distance) || 0;
                                    totalSecs += Number(summary.totalSecs) || 0;
                                }
                            }
                        }
                    } else if (workType === '휴일' || workType === '연차' || workType === '공가' || workType === '병가') {
                        currentStreak = 0;
                    }
                } catch (e) { }
            } else {
                currentStreak = 0;
            }
        }

        let h = Math.floor(totalSecs / 3600);
        let m = Math.round((totalSecs % 3600) / 60);
        if (m === 60) { h += 1; m = 0; }

        // 4박스 연동
        safeSetText('statMyDaysSummary', `${normalCount}일 / ${restCount}일`);
        safeSetText('statMyAmPm', `오전 ${weekdayAm + holidayAm}회 / 오후 ${weekdayPm + holidayPm}회`);
        let totalInfoEl = document.getElementById('statMyTotalInfo');
        if (totalInfoEl) {
            totalInfoEl.innerHTML = `${h}시간 ${m}분<br>${totalDist.toFixed(1)}KM`;
        }

        // 2단: 나의 운행 상태 (오늘 근무는 이 폰 값, 이달은 서버 합계 + 아직 못 올린 이 폰 값), 2026-11-01
        const dg = window.DriveGrade;
        renderDriveGradeDay();
        renderDriveGrade('month', null, true);
        if (dg && dg.fetchMonth) {
            dg.fetchMonth(year, month).then(res => {
                const cd = window.statSummaryCurrentDate;
                if (cd.getFullYear() !== year || cd.getMonth() + 1 !== month) return;   // 그 사이 다른 달로 넘겼으면 무시
                renderDriveGrade('month', res);
            });
        }
    }

    // ---- 나의 운행 상태 (운전대 색 4단계: 0~5 금색, 6~10 녹색, 11~15 주황, 16+ 빨강) ----
    function dgWheel(g, size) {   // 색·빛은 css/style.css .yb-wheel (B 메달 그라데이션)
        return `<span class="yb-wheel" data-g="${g || 0}" style="font-size:${size}px;"><i></i></span>`;
    }
    function dgItems(v) {
        const items = [['급가속', v.acc, 'mdi:arrow-up-bold'], ['급정거', v.brk, 'mdi:arrow-down-bold'], ['급회전', v.turn, 'mdi:rotate-right'], ['시간 준수', v.dly, 'mdi:clock-alert-outline']];
        return '<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:14px;">' + items.map(([n, p, ic]) =>
            `<div style="display:flex; align-items:center; justify-content:space-between; gap:6px; padding:10px 12px; border-radius:10px; background:#1e293b; font-weight:900;">` +
            `<span style="display:flex; align-items:center; gap:6px; font-size:19px; color:#cbd5e1;"><iconify-icon icon="${ic}" style="font-size:20px; color:#94a3b8;"></iconify-icon>${n}</span>` +
            `<span style="font-size:24px; color:${p > 0 ? '#f87171' : '#4ade80'};">${p > 0 ? '+' + p : '0'}</span></div>`).join('') + '</div>';
    }
    function dgParts(d) {
        const a = [];
        if (d.acc > 0) a.push('급가속 ' + d.acc); if (d.brk > 0) a.push('급정거 ' + d.brk); if (d.turn > 0) a.push('급회전 ' + d.turn); if (d.dly > 0) a.push('시간 준수 ' + d.dly);
        return a.length ? a.join(' · ') : '깨끗';
    }
    // 색의 뜻·점수 규칙 설명은 화면에 쓰지 않음 (2026-11-01 사용자 지시)

    // 첫 페이지 = 근무정보에서 고른 날짜(#searchDate)의 기록. 오늘이면 이 폰의 실시간 값, 지난 날이면 서버+폰 기록 (2026-11-01 사용자 지시)
    let dgMonthCache = {};
    function dgDayStr() {
        const el = document.getElementById('searchDate');
        const dg = window.DriveGrade;
        return (el && el.value) || (dg ? dg.today() : '');
    }
    function renderDriveGradeDay() {
        const dg = window.DriveGrade;
        if (!dg) return;
        const day = dgDayStr(), today = dg.today();
        const label = day === today ? '오늘' : day.slice(5).replace('-', '/');
        if (day === today) { renderDriveGrade('cur', dg.getToday(), false, label); return; }
        renderDriveGrade('cur', null, true);
        const ym = day.slice(0, 7);
        if (!dgMonthCache[ym] || Date.now() - dgMonthCache[ym].at > 60000) dgMonthCache[ym] = { at: Date.now(), p: dg.fetchMonth(+day.slice(0, 4), +day.slice(5, 7)) };
        dgMonthCache[ym].p.then(res => {
            if (dgDayStr() !== day) return;   // 그 사이 날짜를 또 옮겼으면 무시
            const v = res && res.list ? res.list.find(x => x.date === day) : null;
            renderDriveGrade('cur', v, false, label);
        });
    }
    window.refreshDriveGradeDay = renderDriveGradeDay;
    // 근무정보 날짜를 옮기는 함수가 여러 곳에 있어서, 카드가 보이는 동안 1초마다 날짜가 바뀌었는지 보고 다시 그림 (오늘이면 30초마다 새 값)
    let dgShownDay = '', dgShownAt = 0;
    setInterval(() => {
        const card = document.getElementById('habitCard');
        if (!card || card.style.display === 'none' || !card.offsetParent || !window.DriveGrade) return;
        const day = dgDayStr();
        if (day !== dgShownDay || (day === window.DriveGrade.today() && Date.now() - dgShownAt > 30000)) {
            dgShownDay = day; dgShownAt = Date.now();
            renderDriveGradeDay();
        }
    }, 1000);

    function renderDriveGrade(scope, v, loading, label) {
        const el = document.getElementById('habitList_' + scope);
        if (!el) return;
        const gray = 'font-weight:bold; color:#94a3b8;';
        if (loading) { el.innerHTML = `<div style="font-size:24px; ${gray}">불러오는 중...</div>`; return; }
        if (scope === 'cur') {
            if (!v || (!v.min && !v.score)) {
                el.innerHTML = `<div style="display:flex; align-items:center; gap:14px;">${dgWheel(1, 64)}<div style="font-size:26px; line-height:1.4; ${gray}">${label || '오늘'} 기록 없음<br><span style="font-size:19px; color:#cbd5e1;">LIVE 모드를 켜고 운행할 때만 측정됩니다</span></div></div>`;
                return;
            }
            // 회차별 목록은 삭제 (2026-11-01 사용자 지시: 하루 누적만)
            el.innerHTML = `<div style="display:flex; align-items:center; gap:16px;">${dgWheel(v.grade, 76)}` +
                `<div style="font-size:22px; font-weight:800; color:#cbd5e1;">${label || '오늘'} 측정 ${v.min}분</div></div>` +
                dgItems(v);
            return;
        }
        // 월별
        if (!v || !v.days) { el.innerHTML = `<div style="font-size:30px; ${gray}">기록 없음</div>` ; return; }
        const h = Math.floor(v.min / 60), m = v.min % 60;
        const colors = [1, 2, 3, 4].map(g => `<div style="display:flex; flex-direction:column; align-items:center; gap:2px; font-weight:900;">${dgWheel(g, 34)}<span style="font-size:20px; color:#e2e8f0;">${v.colors[g]}일</span></div>`).join('');
        el.innerHTML = `<div style="display:flex; align-items:center; gap:16px;">${dgWheel(v.avgGrade, 76)}` +
            `<div style="font-size:22px; font-weight:800; color:#cbd5e1; line-height:1.4;">이달 평균<br>근무 ${v.days}일 · 측정 ${h ? h + '시간 ' : ''}${m}분</div></div>` +
            `<div style="display:flex; justify-content:space-around; margin-top:14px; padding:10px 0; background:#1e293b; border-radius:10px;">${colors}</div>` +
            `<div style="font-size:18px; font-weight:900; color:#cbd5e1; margin-top:12px;">이달 합계</div>` + dgItems(v);
    }

    // 나의 운행 상태 2페이지 전환 (오늘 근무 / 월별 누적)
    function setHabitPage(which) {
        // 2026-11-01: 탭 없이 하루·월별을 위아래로 함께 보여 줌 (전환 단추 삭제)
        ['cur', 'month'].forEach(k => {
            const list = document.getElementById('habitList_' + k);
            if (list) list.style.display = 'block';
        });
        window._habitPage = which;
        // 버튼 글자는 "눌렀을 때 바뀔 쪽"
        const btn = document.getElementById('habitSwitchBtn');
        if (btn) btn.textContent = which === 'cur' ? '월별누적' : '하루';
    }
    function switchHabitPage() { setHabitPage(window._habitPage === 'month' ? 'cur' : 'month'); }
    window.switchHabitPage = switchHabitPage;
    window.setHabitPage = setHabitPage;

    // 근무통계 아래 [정류장 운행 습관] 단추: 누르면 펼치고 다시 누르면 숨김
    function toggleHabitCard() {
        const card = document.getElementById('habitCard');
        const btn = document.getElementById('habitToggleBtn');
        const arrow = document.getElementById('habitToggleArrow');
        if (!card) return;
        const open = card.style.display === 'none';
        card.style.display = open ? 'block' : 'none';
        if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (arrow) arrow.textContent = open ? '▲' : '▼';
    }
    window.toggleHabitCard = toggleHabitCard;

    // 페이지를 나갈 때 접고, 다시 들어오면 이번 회차부터 (접힌 상태)
    function collapseHabitCard() {
        const card = document.getElementById('habitCard');
        const btn = document.getElementById('habitToggleBtn');
        const arrow = document.getElementById('habitToggleArrow');
        if (card) card.style.display = 'none';
        if (btn) btn.setAttribute('aria-expanded', 'false');
        if (arrow) arrow.textContent = '▼';
        setHabitPage('cur');
    }
    window.collapseHabitCard = collapseHabitCard;

    // ================================================================
    // 📅 [모든사용자 날짜 좌우 이동]
    // ================================================================
    window.allUsersSelectedDate = window.allUsersSelectedDate || new Date();

    function moveAllUsersDate(delta) {
        if (!window.allUsersSelectedDate) window.allUsersSelectedDate = new Date();
        window.allUsersSelectedDate.setDate(window.allUsersSelectedDate.getDate() + delta);
        renderStatsAllUsersTable();
    }

    // ================================================================
    // ⚙️ [근무설정 등록 날짜 좌우 이동]
    // ================================================================
    function moveSettingsDate(delta) {
        const regDateInput = document.getElementById('regDate');
        if (!regDateInput) return;
        let curDate = regDateInput.value ? new Date(regDateInput.value) : new Date();
        curDate.setDate(curDate.getDate() + delta);
        regDateInput.value = getFormattedDate(curDate);
        if (typeof loadScheduleForEdit === 'function') {
            loadScheduleForEdit();
        }
    }

    // ================================================================
    // ⚙️ [설정 화면] 근무설정 / 연락처수정 / 알림받기 / 새로고침 / 로그아웃
    // ================================================================
    // 근무일정등록 박스: 누르면 펼쳐지고 다시 누르면 접힘
    function toggleScheduleBox() {
        const body = document.getElementById('scheduleBody');
        const head = document.getElementById('schedHeadBtn');
        if (!body || !head) return;
        const open = body.style.display === 'none';
        body.style.display = open ? 'block' : 'none';
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    window.toggleScheduleBox = toggleScheduleBox;

    // 내 근무 정보 감추기: 켜면 다른 사람의 '모든사용자' 화면에서 내 근무가 '비공개'로 보인다 (서버 사용자 기록에 표시)
    function myUserRecord() {
        try { return (typeof getUsersList === 'function' ? getUsersList() : []).find(u => u.name === window.currentDriver) || null; } catch (e) { return null; }
    }
    function updateHideWorkUI() {
        const me = myUserRecord();
        const on = !!(me && me.hideWork);
        const sw = document.getElementById('hideWorkSwitch');
        if (sw) sw.checked = on;
        const txt = document.getElementById('hideWorkStateText');
        if (txt) txt.innerText = on ? '켜짐 · 지금은 내 근무 정보가 다른 사용자에게 보이지 않는 상태예요' : '꺼짐 · 지금은 내 근무 정보가 다른 사용자에게 보이는 상태예요';
    }
    function setHideWork(on) {
        const sw = document.getElementById('hideWorkSwitch');
        fetch(window.GAS_WEB_APP_URL + '?action=set_hide_work&on=' + (on ? '1' : '0'))
            .then(r => r.json())
            .then(res => {
                if (!res || !res.success) { alert((res && res.message) || '저장하지 못했습니다. 잠시 뒤 다시 해 주세요.'); if (sw) sw.checked = !on; return; }
                try {
                    const list = JSON.parse(localStorage.getItem('yeongjong_users_db') || '[]');
                    const me = list.find(u => u.name === window.currentDriver);
                    if (me) { if (on) me.hideWork = true; else delete me.hideWork; localStorage.setItem('yeongjong_users_db', JSON.stringify(list)); }
                } catch (e) { }
                updateHideWorkUI();
            })
            .catch(() => { alert('서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.'); if (sw) sw.checked = !on; });
    }
    window.setHideWork = setHideWork;
    window.updateHideWorkUI = updateHideWorkUI;
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#tabSettings')) setTimeout(updateHideWorkUI, 50); });
    setTimeout(updateHideWorkUI, 2000);

    // 사용자 정보 삭제: 이름을 직접 써야 지워진다. 서버 사용자 목록에서 빠지고 이 폰의 로그인 정보도 지운다.
    function deleteMyAccount() {
        const me = window.currentDriver;
        if (!me) { alert('로그인 후에 사용할 수 있습니다.'); return; }
        if (me === '유재필') { alert('관리자 계정은 삭제할 수 없습니다.'); return; }
        if (!confirm('사용자 정보를 삭제할까요?\n\n삭제하면 이 앱에 다시 로그인할 수 없고,\n다시 쓰려면 새로 가입해서 승인을 받아야 합니다.\n\n메모와 운행 기록 등 남은 자료는 30일 안에 모두 지워집니다.')) return;
        const typed = prompt('삭제하려면 내 이름 "' + me + '" 을(를) 똑같이 입력하세요.');
        if (typed === null) return;
        if (String(typed).trim() !== me) { alert('이름이 달라서 삭제하지 않았습니다.'); return; }
        const btn = document.getElementById('btnDeleteMe');
        if (btn) btn.disabled = true;
        fetch(window.GAS_WEB_APP_URL + '?action=delete_my_account')
            .then(r => r.json())
            .then(res => {
                if (!res || !res.success) { if (btn) btn.disabled = false; alert((res && res.message) || '삭제하지 못했습니다. 잠시 뒤 다시 해 주세요.'); return; }
                ['autoLoginPin', 'loggedInUser', 'yeongjong_logged_user'].forEach(k => localStorage.removeItem(k));
                alert('사용자 정보를 삭제했습니다. 그동안 사용해 주셔서 감사합니다.');
                location.replace(location.pathname + '?logout=1');
            })
            .catch(() => { if (btn) btn.disabled = false; alert('서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.'); });
    }
    window.deleteMyAccount = deleteMyAccount;

    function selectSettingsView(name) {
        // 설정 화면은 근무일정등록이 맨 위에 항상 보이고, 아래에 기타 설정(알림·효과음·연락처·새로고침)이 이어진다
        // 등록 날짜에 맞는 저장된 근무기록을 자동으로 불러옴 (날짜가 비어 있으면 오늘)
        const regDateInput = document.getElementById('regDate');
        if (regDateInput && !regDateInput.value && typeof getFormattedDate === 'function') regDateInput.value = getFormattedDate(new Date());
        if (typeof loadScheduleForEdit === 'function') loadScheduleForEdit();
        updatePushSettingsUI();
        if (typeof window.updateSfxSettingsUI === 'function') window.updateSfxSettingsUI();
        if (typeof window.updateSeniorSettingsUI === 'function') window.updateSeniorSettingsUI();
    }

    // 알림받기 화면: 현재 상태 표시
    function updatePushSettingsUI() {
        const on = typeof window.isPushOn === 'function' && window.isPushOn();
        const sw = document.getElementById('pushSwitch');
        if (sw) sw.checked = on;
        const txt = document.getElementById('pushStateText');
        if (txt) txt.innerText = on ? '지금 이 기기는 알림을 받고 있어요' : '지금 이 기기는 알림이 꺼져 있어요';
    }
    window.onPushStateChanged = updatePushSettingsUI;

    async function setPushNotify(turnOn) {
        try {
            if (turnOn && typeof window.enablePushNotifications === 'function') await window.enablePushNotifications();
            else if (!turnOn && typeof window.disablePushNotifications === 'function') await window.disablePushNotifications();
        } catch (e) { console.warn('알림 설정 오류:', e); }
        updatePushSettingsUI();
    }

    // 사용자 정보 수정 팝업: 간선/지선 단추 + 연락처, 저장
    function openMyInfoEdit() {
        const name = window.currentDriver || '';
        const list = (typeof getUsersList === 'function') ? getUsersList() : [];
        const me = list.find(u => u.name === name);
        if (!me) { alert('사용자 정보를 찾지 못했습니다.'); return; }
        if (me.userType === 'family') { alert('가족 사용자는 사용할 수 없습니다.'); return; }
        if (typeof Swal === 'undefined') { alert('화면을 불러오지 못했습니다. 새로고침 후 다시 해 주세요.'); return; }
        let line = me.line === 'jiseon' ? 'jiseon' : 'ganseon';
        Swal.fire({
            title: '사용자 정보 수정',
            html: '<div style="text-align:left;font-size:14px;color:#94a3b8;font-weight:bold;margin-bottom:4px;">소속</div>' +
                '<div class="myinfo-seg" id="myInfoSeg">' +
                '<button type="button" data-line="ganseon" class="' + (line === 'ganseon' ? 'on' : '') + '">간선</button>' +
                '<button type="button" data-line="jiseon" class="' + (line === 'jiseon' ? 'on' : '') + '">지선</button></div>' +
                '<div style="text-align:left;font-size:14px;color:#94a3b8;font-weight:bold;margin-bottom:4px;">연락처 (숫자만)</div>' +
                '<input id="myInfoPhone" type="tel" inputmode="numeric" maxlength="13" placeholder="예: 01012345678" value="' + String(me.phone || '').replace(/[^0-9]/g, '') + '" ' +
                'style="width:100%;height:46px;box-sizing:border-box;font-size:17px;font-weight:bold;text-align:center;border:2px solid #475569;border-radius:8px;background:#0f172a;color:#fff;">',
            didOpen: () => {
                document.querySelectorAll('#myInfoSeg button').forEach(btn => btn.addEventListener('click', () => {
                    line = btn.getAttribute('data-line');
                    document.querySelectorAll('#myInfoSeg button').forEach(x => x.classList.toggle('on', x === btn));
                }));
            },
            showCancelButton: true,
            confirmButtonText: '저장',
            cancelButtonText: '취소',
            confirmButtonColor: '#10b981',
            background: '#1e293b',
            color: '#fff',
            preConfirm: () => {
                const digits = String(document.getElementById('myInfoPhone').value || '').replace(/[^0-9]/g, '');
                if (!/^\d{10,11}$/.test(digits)) { Swal.showValidationMessage('전화번호를 숫자 10~11자리로 입력해주세요'); return false; }
                return { phone: digits, line: line };
            }
        }).then(r => {
            if (!r.isConfirmed) return;
            if (typeof google === 'undefined' || !google.script || !google.script.run) { alert('서버에 연결하지 못했습니다.'); return; }
            google.script.run
                .withSuccessHandler(function (res) {
                    if (!res || !res.success) { alert((res && res.message) || '저장하지 못했습니다.'); return; }
                    me.phone = r.value.phone; me.line = r.value.line;
                    if (typeof saveUsersList === 'function') saveUsersList(list);
                    try { if (typeof renderName === 'function') renderName(); window.dispatchEvent(new Event('yb-userinfo')); } catch (e) {}
                    Swal.fire({ icon: 'success', title: '저장했어요', timer: 1200, showConfirmButton: false, background: '#1e293b', color: '#fff' });
                })
                .withFailureHandler(function () { alert('서버에 연결하지 못했습니다.'); })
                .updateMyInfo(r.value.phone, r.value.line);
        });
    }
    window.openMyInfoEdit = openMyInfoEdit;

    // 강력한 새로고침: 서비스 워커·저장된 파일 캐시·노선 캐시를 지우고 다시 불러옴 (로그인과 근무기록은 그대로)
    async function hardRefreshApp() {
        if (!confirm('저장된 캐시를 모두 지우고 새로 불러올까요?\n(로그인과 내 근무기록은 지워지지 않아요)')) return;
        try {
            if ('serviceWorker' in navigator) {
                const regs = await navigator.serviceWorker.getRegistrations();
                await Promise.all(regs.map(r => r.unregister()));
            }
            if (window.caches) {
                const keys = await caches.keys();
                await Promise.all(keys.map(k => caches.delete(k)));
            }
            const del = [];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && (k.indexOf('yb_route_v1_') === 0 || k.indexOf('yb_route_v2_') === 0)) del.push(k);
            }
            del.forEach(k => localStorage.removeItem(k));
            sessionStorage.clear();
        } catch (e) { console.warn('캐시 삭제 중 오류:', e); }
        location.href = location.pathname + '?r=' + Date.now();
    }

    // 서브 탭 전환 및 데이터 연동
window.switchAdminSubTab = function(subTab) {
  const tabs = ['user']; // 시간표·노선 수정 메뉴는 삭제됨(데이터는 GitHub에서 관리)
  
  tabs.forEach(tab => {
    const btn = document.getElementById('tabBtn' + tab.charAt(0).toUpperCase() + tab.slice(1));
    const page = document.getElementById('subPage' + tab.charAt(0).toUpperCase() + tab.slice(1));
    const isActive = (tab === subTab);

    if (page) {
      if (isActive) {
        page.classList.add('active');
        page.style.display = 'block';
      } else {
        page.classList.remove('active');
        page.style.display = 'none';
      }
    }
    if (btn) {
      btn.style.background = isActive ? '#f97316' : 'transparent';
      btn.style.color = isActive ? '#ffffff' : '#94a3b8';
      if (isActive) btn.classList.add('active');
      else btn.classList.remove('active');
    }
  });

  if (subTab === 'user') {
    if (typeof window.selectAdminMenu === 'function') window.selectAdminMenu('user');   // 공지·문의 화면이 열려 있었으면 닫는다
    if (typeof renderAdminUserManageList === 'function') { renderAdminUserManageList(); refreshAdminUsersFromServer(); }
  }
};

// 노선 설정 편집용 노선 목록 옵션 렌더링
function renderEditRouteOptions() {
  const editRouteSelect = document.getElementById('editRouteSelect');
  if (!editRouteSelect) return;
  let keys = (typeof window.ytTimetableRoutes === 'function') ? window.ytTimetableRoutes() : [];
  if (!keys.length) keys = Object.keys(window.routeDataMap || (typeof routeDataMap !== 'undefined' ? routeDataMap : {}));
        if (typeof window.ybLineRoutes === 'function') keys = window.ybLineRoutes(keys);   // 간선/지선 나눠 보기
  if (keys.length === 0) {
    editRouteSelect.innerHTML = '<option value="">등록된 노선 없음</option>';
  } else {
    keys = sortRouteList(keys);
    let curVal = editRouteSelect.value;
    editRouteSelect.innerHTML = keys.map(r => `<option value="${r}">${r}</option>`).join('');
    if (curVal && keys.includes(curVal)) {
      editRouteSelect.value = curVal;
    }
  }
  if (typeof onEditRouteSelectionChange === 'function') {
    onEditRouteSelectionChange();
  }
}

    function switchSettingsSubPage(pageId) {
        if (typeof checkAdminRouteEditAuth === 'function') {
            checkAdminRouteEditAuth();
        }

        document.querySelectorAll('.settings-sub-page').forEach(p => p.classList.remove('active'));
        document.querySelectorAll('.settings-sub-tab').forEach(t => t.classList.remove('active'));

        let targetPage = document.getElementById(pageId);
        if (targetPage) {
            targetPage.classList.add('active');
        }

        if (pageId === 'regPage') {
            let subTab = document.getElementById('subTabReg');
            if (subTab) subTab.classList.add('active');
            if (typeof disableScheduleEditMode === 'function') disableScheduleEditMode();
        } else if (pageId === 'routePage') {
            let subTab = document.getElementById('subTabRoute');
            if (subTab) subTab.classList.add('active');
            if (typeof renderEditRouteOptions === 'function') renderEditRouteOptions();
            if (typeof cancelTimeEditMode === 'function') cancelTimeEditMode();
        } else if (pageId === 'userAdminPage') {
            renderAdminUserManageList();
            refreshAdminUsersFromServer();
        } else if (pageId === 'routeAdminPage') {
            if (typeof populateRouteActionSelect === 'function') {
                populateRouteActionSelect();
            }
        }
    }

    // ================================================================
    // 🚌 [근무정보 탭] 노선별 전체 시간표 셀렉트박스 초기화 및 렌더링 연동
    // ================================================================
    function initAllRouteTimetableUI() {
        const viewRouteSelect = document.getElementById('viewRouteSelect');
        const editRouteSelect = document.getElementById('editRouteSelect');

        // GitHub 시간표의 노선 이름을 우선 사용 (새 컴퓨터처럼 폰 저장값이 없어도 나옴), 없으면 기존 목록
        let keys = (typeof window.ytTimetableRoutes === 'function') ? window.ytTimetableRoutes() : [];
        if (!keys.length) keys = Object.keys(window.routeDataMap || (typeof routeDataMap !== 'undefined' ? routeDataMap : {}));
        if (typeof window.ybLineRoutes === 'function') keys = window.ybLineRoutes(keys);   // 간선/지선 나눠 보기
        let prevRoute = viewRouteSelect ? viewRouteSelect.value : '';
        let optionsHtml = '';
        if (keys.length === 0) {
            optionsHtml = '<option value="">등록된 노선 없음</option>';
        } else {
            keys = sortRouteList(keys);
            optionsHtml = keys.map(r => `<option value="${r}">${r}</option>`).join('');
        }

        if (viewRouteSelect) {
            viewRouteSelect.innerHTML = optionsHtml;
            if (prevRoute && keys.indexOf(prevRoute) >= 0) viewRouteSelect.value = prevRoute;
            onViewRouteSelectionChange();
        }
        if (editRouteSelect) {
            editRouteSelect.innerHTML = optionsHtml;
            onEditRouteSelectionChange();
        }
    }

    function onViewRouteSelectionChange() {
        const routeSelect = document.getElementById('viewRouteSelect');
        const seqSelect = document.getElementById('viewSeqSelect');
        if (!routeSelect || !seqSelect) return;

        const route = routeSelect.value;
        seqSelect.innerHTML = '';
        let count = 4;
        let match = String(route).match(/(\d+)\s*대/);
        if (match) count = parseInt(match[1], 10);
        if (typeof window.ytTimetableSeqCount === 'function' && window.ytTimetableSeqCount(route) > 0) count = window.ytTimetableSeqCount(route);

        for (let i = 1; i <= count; i++) {
            seqSelect.innerHTML += `<option value="${i}순번">${i}순번</option>`;
        }
        onViewSelectionChange();
    }

    function onViewSelectionChange() {
        const routeSelect = document.getElementById('viewRouteSelect');
        const seqSelect = document.getElementById('viewSeqSelect');
        const displayArea = document.getElementById('routeTimetableDisplayArea');
        if (!routeSelect || !seqSelect || !displayArea) return;

        const route = routeSelect.value;
        const seq = seqSelect.value;

        if (!route || !seq) {
            displayArea.innerHTML = '<p style="font-size:12px; color:var(--sub-text, #94a3b8); text-align:center; padding:10px;">노선과 순번을 선택해주세요.</p>';
            return;
        }

        let list = customGetItem(route, seq) || [];
        let commonHeaders = getHeaderArray(route, seq) || [];
        let firstHeaderInfo = getFirstTripHeaderArray(route, seq) || { enabled: false, headers: [] };

        if (list.length === 0) {
            displayArea.innerHTML = '<p style="font-size:12px; color:var(--sub-text, #94a3b8); text-align:center; padding:10px;">저장된 시간표 데이터가 없습니다.</p>';
            return;
        }

        let html = `<table class="schedule-table tt-main cols-${commonHeaders.length}"><thead>`;
        if (firstHeaderInfo.enabled && firstHeaderInfo.headers && firstHeaderInfo.headers.length > 0) {
            html += `<tr style="background:var(--header-bg); color:var(--primary);"><th>회</th>`;
            firstHeaderInfo.headers.forEach(h => html += `<th>${h || '-'}</th>`);
            html += `</tr>`;
        } else {
            html += `<tr style="background:var(--header-bg);"><th>회</th>`;
            commonHeaders.forEach(h => html += `<th>${h || '-'}</th>`);
            html += `</tr>`;
        }
        html += `</thead><tbody>`;

        list.forEach((r, rIdx) => {
            if (rIdx === 1 && firstHeaderInfo.enabled) {
                html += `<tr style="background:var(--header-bg); font-weight:bold;"><th>회</th>`;
                commonHeaders.forEach(h => html += `<th>${h || '-'}</th>`);
                html += `</tr>`;
            }
            html += `<tr><td><strong>${rIdx + 1}</strong></td>`;
            for (let cIdx = 1; cIdx <= commonHeaders.length; cIdx++) {
                let tVal = r[`time${cIdx}`] || '';
                let cVal = r[`c${cIdx}`] || 'black';
                html += `<td><span class="effect-${cVal}">${tVal || '-'}</span></td>`;
            }
            html += `</tr>`;
        });

        html += `</tbody></table>`;
        displayArea.innerHTML = html;
    }

    // 노선 선택 변경 시 대수(예: 16대)에 맞춰 순번 셀렉트박스(1순번 ~ N순번) 자동 생성
    function onEditRouteSelectionChange() {
        const routeSelect = document.getElementById('editRouteSelect');
        const seqSelect = document.getElementById('editSeqSelect');
        if (!routeSelect || !seqSelect) return;

        const route = routeSelect.value;
        seqSelect.innerHTML = '';

        let count = 4; // 기본값
        let match = String(route).match(/(\d+)\s*대/);
        if (match) {
            count = parseInt(match[1], 10);
        }
        if (typeof window.ytTimetableSeqCount === 'function' && window.ytTimetableSeqCount(route) > 0) count = window.ytTimetableSeqCount(route);

        for (let i = 1; i <= count; i++) {
            seqSelect.innerHTML += `<option value="${i}순번">${i}순번</option>`;
        }
        onEditSelectionChange();
    }

    // 순번 선택 변경 시 해당 순번의 전체 시간표 표를 화면에 렌더링
    function onEditSelectionChange() {
        const routeSelect = document.getElementById('editRouteSelect');
        const seqSelect = document.getElementById('editSeqSelect');

        // Admin UI renders directly into timeEditContainer via renderEditableTimetable
        if (typeof renderEditableTimetable === 'function') renderEditableTimetable();
    }

    // ================================================================
    // 👥 [모든 사용자 근무 현황] 우선순위 정렬 및 렌더링 (본인 > 근무 > 휴무 > 미등록)
    // ================================================================
    window.toggleFavorite = function (name) {
        let favs = JSON.parse(localStorage.getItem('user_favorites') || '[]');
        if (favs.includes(name)) {
            favs = favs.filter(n => n !== name);
        } else {
            favs.push(name);
        }
        localStorage.setItem('user_favorites', JSON.stringify(favs));
        if (typeof renderStatsAllUsersTable === 'function') renderStatsAllUsersTable();
    };

    // [모든 사용자] 간선/지선 단추
    window.pickAllUsersLine = function (line) {
        window.allUsersLine = line;
        renderStatsAllUsersTable();
    };

    function renderStatsAllUsersTable() {
        let targetDate = window.allUsersSelectedDate || (document.getElementById('searchDate')?.value ? new Date(document.getElementById('searchDate').value) : new Date());
        window.allUsersSelectedDate = targetDate;
        const targetDateStr = typeof getFormattedDate === 'function' ? getFormattedDate(targetDate) : targetDate.toISOString().split('T')[0];

        const days = ['일', '월', '화', '수', '목', '금', '토'];
        const dayLabel = days[targetDate.getDay()];

        const dateDisplays = document.querySelectorAll('#allUsersModalDate');
        dateDisplays.forEach(el => el.innerText = `${targetDateStr} (${dayLabel})`);

        let rawUsers = typeof getUsersList === 'function' ? getUsersList().filter(u => u.userType !== 'family') : [];
        // 간선/지선 고르기: 누르기 전에는 내 쪽, 누르면 고른 쪽 (2026-12-26 사용자 지시)
        const viewLine = window.allUsersLine || (typeof window.ybMyLine === 'function' ? window.ybMyLine() : 'ganseon');
        document.querySelectorAll('#allUsersLineSeg button').forEach(b => b.classList.toggle('on', b.getAttribute('data-line') === viewLine));
        rawUsers = rawUsers.filter(u => (u.line === 'jiseon' ? 'jiseon' : 'ganseon') === viewLine);
        const containers = document.querySelectorAll('#allUsersCardsContainer');

        if (rawUsers.length === 0) {
            containers.forEach(c => c.innerHTML = '<div style="text-align:center; padding:15px; color:#94a3b8;">등록된 기사님이 없습니다.</div>');
            return;
        }

        let favs = JSON.parse(localStorage.getItem('user_favorites') || '[]');

        let usersWithStatus = rawUsers.map(u => {
            let saved = localStorage.getItem(`jpil_user_${u.name}_sched_${targetDateStr}`);
            let statusRank = 3;
            let schedData = null;

            if (saved) {
                try {
                    schedData = JSON.parse(saved);
                    let offWorkTypes = ['휴무', '휴일', '연차', '공가', '병가'];
                    if (offWorkTypes.includes(schedData.workType)) {
                        statusRank = 2;
                    } else {
                        statusRank = 1;
                    }
                } catch (e) { }
            }

            if (favs.includes(u.name)) {
                statusRank = 0.5;
            }
            if (u.name === window.currentDriver) {
                statusRank = 0;
            }

            return { user: u, statusRank: statusRank, schedData: schedData };
        });

        usersWithStatus.sort((a, b) => {
            if (a.statusRank !== b.statusRank) {
                return a.statusRank - b.statusRank;
            }
            return a.user.name.localeCompare(b.user.name, 'ko');
        });

        containers.forEach(c => c.innerHTML = '');

        usersWithStatus.forEach(item => {
            let u = item.user;
            let data = item.schedData;
            let route = '-', seqTime = '-', startEnd = '-', busNo = '-';

            if (data) {
                let offWorkTypes = ['휴무', '휴일', '연차', '공가', '병가'];
                if (offWorkTypes.includes(data.workType)) {
                    route = data.workType;
                    seqTime = '☕';
                } else {
                    route = data.route || '-';
                    seqTime = `${data.seq || ''} (${data.time || ''})`;
                    busNo = data.busNo || '-';
                    if (typeof calculateStartAndHandoverTime === 'function') {
                        let timing = calculateStartAndHandoverTime(data.route, data.seq, data.time);
                        startEnd = timing ? timing.startEndDisplay : '-';
                    }
                }
            } else {
                route = '미등록';
            }

            let isMe = (window.currentDriver === u.name);
            let isFav = favs.includes(u.name);
            let starIcon = isFav ? 'mdi:star' : 'mdi:star-outline';
            let starColor = isFav ? '#fbbf24' : '#64748b';

            let offWorkTypes = ['휴무', '휴일', '연차', '공가', '병가'];
            let isOffWork = offWorkTypes.includes(route) || route === '미등록';
            const hiddenWork = !!u.hideWork && !isMe;
            if (hiddenWork) { isOffWork = true; route = '비공개'; }

            let card = document.createElement('div');
            card.style.display = 'flex';
            card.style.alignItems = 'stretch';
            card.style.borderBottom = '1px solid #475569';
            card.style.background = isMe ? 'rgba(34, 197, 94, 0.10)' : 'transparent';

            let infoHtml = '';
            if (isOffWork) {
                infoHtml = `
                    ${route === '비공개' ? '<div style="width: 90%; border-top: 2px dashed #64748b; margin: 4px 8px;"></div>' : `<span style="color: #94a3b8; font-size: 18px; padding: 4px 8px;">${route} ${route === '미등록' ? '❓' : '☕'}</span>`}
                `;
            } else {
                infoHtml = `
                    <div style="display:flex; gap:2px 12px; align-items:baseline; white-space:nowrap;">
                        <span style="color: #38bdf8; font-size: 18px; font-weight: 900;">${route}</span>
                        <span style="color: #fbbf24; font-size: 18px; font-weight: bold;">${busNo}</span>
                    </div>
                    <div style="display:flex; gap:2px 8px; align-items:baseline; white-space:nowrap; letter-spacing:-0.3px;">
                        <span style="color: #22c55e; font-size: 18px; font-weight: bold;">${seqTime}</span>
                        <span style="color: #cbd5e1; font-size: 16px;">${String(startEnd).replace(/\s*\/\s*/g, '/')}</span>
                    </div>
                `;
            }

            // 전화걸기 버튼: 연락처가 있는 다른 기사님만 활성 (내 이름은 표시하지 않음)
            let phoneDigits = u.phone ? String(u.phone).replace(/[^0-9]/g, '') : '';
            let callBtnHtml = '';
            if (!isMe) {
                callBtnHtml = phoneDigits
                    ? `<a href="tel:${phoneDigits}" onclick="event.stopPropagation();" style="flex-shrink: 0; align-self: center; margin: 0 8px; width: 38px; height: 38px; border-radius: 50%; background: #16a34a; color: #fff; display: flex; align-items: center; justify-content: center; text-decoration: none; box-shadow: 0 2px 6px rgba(22,163,74,0.4);" title="${u.name} 전화걸기"><iconify-icon icon="mdi:phone" style="font-size: 20px;"></iconify-icon></a>`
                    : `<span style="flex-shrink: 0; align-self: center; margin: 0 8px; width: 38px; height: 38px; border-radius: 50%; background: #1e293b; color: #475569; display: flex; align-items: center; justify-content: center;" title="연락처 없음"><iconify-icon icon="mdi:phone-off" style="font-size: 18px;"></iconify-icon></span>`;
            }

            let nameColor = isMe ? '#22c55e' : '#cbd5e1';
            let nameDisplay = u.name;

            card.innerHTML = `
                <div style="width: 104px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; padding: 10px 0; gap: 4px;">
                    <iconify-icon icon="${starIcon}" style="font-size: 24px; color: ${starColor};" onclick="event.stopPropagation(); window.toggleFavorite('${u.name}')"></iconify-icon>
                    <span style="font-size: 18px; font-weight: bold; color: ${nameColor};">${nameDisplay}</span>
                </div>
                <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 2px; padding: 8px 6px;">
                    ${infoHtml}
                </div>
                ${callBtnHtml}
            `;

            containers.forEach(c => c.appendChild(card.cloneNode(true)));
        });

        // 표가 렌더링된 후 스크롤을 맨 위로 강제 이동
        setTimeout(() => {
            containers.forEach(c => {
                let scrollContainer = c.closest('.accordion-content') || c.closest('.live-modal-content') || c.parentElement;
                if (scrollContainer) {
                    scrollContainer.scrollTop = 0;
                }
            });
        }, 50);
    }

    // 기존의 길었던 openAllUsersModal 함수를 싹 지우고 아래 코드로 교체하세요!
    function openAllUsersModal() {
        // 1. 위에서 만든 강력한 통합 정렬/렌더링 함수를 호출
        renderStatsAllUsersTable();

        // 2. 모달창 띄우기
        let modal = document.getElementById('allUsersModal');
        if (modal) {
            modal.classList.add('active');
        }
    }

    /**
     * ◀️▶️ [날짜 네비게이터] 이전 / 다음 날짜 이동 버튼 클릭 처리
     * @param {number} days - 이동할 일수 (-1: 이전날, 1: 다음날)
     */
    function moveDate(days) {
        let dateInput = document.getElementById('searchDate');
        if (!dateInput || !dateInput.value) return;

        // YYYY-MM-DD 포맷 안전 파싱 (시차로 인한 날짜 꼬임 방지)
        let parts = dateInput.value.split('-');
        let currentDate = new Date(parts[0], parts[1] - 1, parts[2]);
        currentDate.setDate(currentDate.getDate() + days);

        let y = currentDate.getFullYear();
        let m = String(currentDate.getMonth() + 1).padStart(2, '0');
        let d = String(currentDate.getDate()).padStart(2, '0');

        dateInput.value = `${y}-${m}-${d}`;

        if (typeof onDateInputChange === 'function') {
            onDateInputChange();
        }
    }

    function onDateInputChange() {
        if (typeof searchSchedule === 'function') {
            searchSchedule();
        }
        if (typeof window.refreshDriveGradeDay === 'function') window.refreshDriveGradeDay();   // 나의 운행 상태도 그 날짜로
    }

    let currentTripMasterCache = []; // 시트 마스터 데이터 캐시


    function openWeeklyModal() {
        let searchDateVal = document.getElementById('searchDate')?.value;
        let cur = searchDateVal ? new Date(searchDateVal) : new Date();
        let day = cur.getDay();
        let diffToMon = (day === 0 ? -6 : 1 - day);
        currentWeeklyStartDate = new Date(cur.setDate(cur.getDate() + diffToMon));

        renderWeeklySchedule();
        let modal = document.getElementById('weeklyModal');
        if (modal) modal.classList.add('active');
    }

    function closeWeeklyModal() {
        let modal = document.getElementById('weeklyModal');
        if (modal) modal.classList.remove('active');
    }

    function openRouteDetailModal() {
        let modal = document.getElementById('routeDetailModal');
        if (modal) modal.classList.add('active');
    }

    function closeRouteDetailModal() {
        let modal = document.getElementById('routeDetailModal');
        if (modal) modal.classList.remove('active');
    }

    function moveWeek(dir) {
        currentWeeklyStartDate.setDate(currentWeeklyStartDate.getDate() + (dir * 7));
        renderWeeklySchedule();
    }

    function renderWeeklySchedule() {
        let start = new Date(currentWeeklyStartDate);

        // 💡 [핵심 버그 수정] 시작 날짜를 해당 주의 '월요일'로 정확하게 기준 보정
        let dayOfWeek = start.getDay(); // 0(일) ~ 6(토)
        let diffToMon = (dayOfWeek === 0 ? -6 : 1) - dayOfWeek;
        start.setDate(start.getDate() + diffToMon);

        let month = String(start.getMonth() + 1).padStart(2, '0');
        let firstDayOfMonth = new Date(start.getFullYear(), start.getMonth(), 1);
        let pastDaysOfMonth = (start - firstDayOfMonth) / 86400000;
        let weekNum = Math.ceil((pastDaysOfMonth + firstDayOfMonth.getDay() + 1) / 7);

        safeSetText('weeklyTitleText', `${start.getFullYear()}년 ${month}월 ${String(weekNum).padStart(2, '0')}주`);

        let container = document.getElementById('weeklyCardsContainer');
        if (!container) return;
        container.innerHTML = '';

        const weekDayLabels = ['일', '월', '화', '수', '목', '금', '토'];
        const todayStr = getFormattedDate(new Date());

        for (let i = 0; i < 7; i++) {
            let d = new Date(start);
            d.setDate(d.getDate() + i);
            let dateStr = getFormattedDate(d);
            let dayOfWeek = d.getDay();
            let dayLabel = `${d.getDate()}일(${weekDayLabels[dayOfWeek]})`;

            // 토요일, 일요일은 기본 빨간색 (공휴일 판별 로직 추가 가능)
            let isRedDay = (dayOfWeek === 0 || dayOfWeek === 6);

            let saved = localStorage.getItem(getDriverKey(`sched_${dateStr}`));
            let route = '-', seqTime = '-', busNo = '-', startEnd = '-';

            if (saved) {
                let data = JSON.parse(saved);
                if (data.workType === '휴무' || data.workType === '휴일' || data.workType === '연차' || data.workType === '공가' || data.workType === '병가') {
                    route = data.workType;
                    seqTime = '☕';
                    busNo = '-';
                    startEnd = '-';
                } else {
                    route = data.route || '-';
                    seqTime = `${data.seq || ''} (${data.time || ''})`;
                    busNo = data.busNo || '-';
                    if (typeof calculateStartAndHandoverTime === 'function') {
                        let timing = calculateStartAndHandoverTime(data.route, data.seq, data.time);
                        if (timing) {
                            startEnd = timing.startEndDisplay || '-';
                        }
                    }
                }
            }

            let card = document.createElement('div');

            // 한눈에 들어오는 컴팩트 박스 디자인 (오늘 강조 제거, 휴대폰 공간 최적화)
            card.style.display = 'flex';
            card.style.alignItems = 'stretch';
            card.style.borderBottom = '1px solid #475569';
            card.style.background = 'transparent';

            // 요일/날짜 색상 (휴일 빨간색 처리만)
            let dateColor = isRedDay ? '#ef4444' : '#cbd5e1';

            // 근무 유무 확인 (정확한 단어 일치만 휴무로 간주)
            let offWorkTypes = ['휴무', '휴일', '연차', '공가', '병가'];
            let isOffWork = offWorkTypes.includes(route);

            let infoHtml = '';
            if (isOffWork) {
                infoHtml = `
                    <span style="color: #94a3b8; font-size: 18px; padding: 4px 8px;">${route} ☕</span>
                `;
            } else {
                // 4개의 정보 각각 분리된 묶음(배지) 디자인 (크기 20% 업그레이드)
                infoHtml = `
                    <div style="display:flex; gap:2px 12px; align-items:baseline; white-space:nowrap;">
                        <span style="color: #38bdf8; font-size: 18px; font-weight: 900;">${route}</span>
                        <span style="color: #fbbf24; font-size: 18px; font-weight: bold;">${busNo}</span>
                    </div>
                    <div style="display:flex; gap:2px 8px; align-items:baseline; white-space:nowrap; letter-spacing:-0.3px;">
                        <span style="color: #22c55e; font-size: 18px; font-weight: bold;">${seqTime}</span>
                        <span style="color: #cbd5e1; font-size: 16px;">${String(startEnd).replace(/\s*\/\s*/g, '/')}</span>
                    </div>
                `;
            }

            // 좌측 날짜 영역과 우측 정보 영역 완벽히 분리 (크기 20% 업그레이드)
            card.innerHTML = `
                <div style="width: 104px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; padding: 10px 0;">
                    <span style="font-size: 18px; font-weight: bold; color: ${dateColor};">${dayLabel}</span>
                </div>
                <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 2px; padding: 8px 6px;">
                    ${infoHtml}
                </div>
            `;

            container.appendChild(card);
        }
    }

    function toggleInputs() {
        const workType = document.getElementById('workType')?.value;
        const busSection = document.getElementById('busNoSection');
        const routeSection = document.getElementById('schedRouteSection');
        if (!busSection || !routeSection) return;

        if (workType === '휴무') {
            busSection.style.display = 'none';
            routeSection.style.display = 'none';
        } else {
            busSection.style.display = 'block';
            routeSection.style.display = 'block';
        }
    }


// 👤 사용자 관리 화면을 열 때 서버에서 최신 사용자 목록(승인 대기 포함)을 다시 받아 자동으로 갱신한다
function refreshAdminUsersFromServer() {
  try {
    if (typeof window.loadDataFromGAS !== 'function') return;
    Promise.resolve(window.loadDataFromGAS()).then(function () {
      if (typeof renderAdminUserManageList === 'function') renderAdminUserManageList();
    }).catch(function () { });
  } catch (e) { }
}
