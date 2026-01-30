/* ==========================================================================
   1. 초기화 및 전역 변수 (Initialization & Globals)
   ========================================================================== */
let calendarDate = new Date();
let originalDetailMemo = "";
let currentSearchFilters = { site: '', equip: '' };
let currentScheduleTarget = null;
let currentDetailTarget = null;
let selectedSiteFilter = null;
let selectedEquipFilter = null;
let selectedSerialFilter = null;

document.addEventListener('DOMContentLoaded', () => {
    // 초기화 함수 정의
    const initDashboard = () => {
        updateHomeDashboard();
    };

    // UI 이벤트 리스너 등록 (데이터 로드 여부와 무관하게 실행)
    setupCalendar();
    setupScheduleModal();
    setupEventDetailModal();
    setupRegisterScheduleModal();
    setupSearchModal();

    // [수정] 이미 데이터가 로드되었는지 확인 후 실행
    if (window.isDataLoaded) {
        initDashboard();
    } else {
        window.addEventListener('DataLoaded', initDashboard);
    }
});

/* ==========================================================================
   2. 홈 대시보드 로직 (Home Dashboard)
   ========================================================================== */
function showHomeSection(type) {
    const menuContainer = document.querySelector('.home-menu-container');
    const setupSec = document.getElementById('section-setup');
    const maintSec = document.getElementById('section-maint');

    // 메뉴 컨테이너를 컴팩트 모드로 전환 (애니메이션 효과)
    menuContainer.classList.add('compact');

    if (type === 'setup') {
        setupSec.style.display = 'flex';
        maintSec.style.display = 'none';
    } else if (type === 'maint') {
        setupSec.style.display = 'none';
        maintSec.style.display = 'flex';
        renderCalendar();
    }
}

function updateHomeDashboard() {
    // 데이터 로드 (common.js의 storageData가 있다면 사용, 없으면 직접 로드)
    let data = typeof storageData !== 'undefined' ? storageData : JSON.parse(localStorage.getItem('withtech_data')) || {};
    
    let totalEquip = 0;
    const siteStats = [];
    const equipCounts = {};

    if (data) {
        Object.keys(data).forEach(site => {
            const list = data[site];
            const count = list ? list.length : 0;
            if (count > 0) {
                siteStats.push({ name: site, count: count });
                totalEquip += count;
                
                // 장비별 집계
                if (Array.isArray(list)) {
                    list.forEach(item => {
                        const name = item.split('::')[0];
                        equipCounts[name] = (equipCounts[name] || 0) + 1;
                    });
                }
            }
        });
    }

    let todayPmCount = 0;
    let totalPmItems = 0;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // 상세 데이터 순회
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith('details_')) {
            const detailData = JSON.parse(localStorage.getItem(key));
            if (detailData && detailData.maint) {
                let hasUpcoming = false;
                detailData.maint.forEach(item => {
                    if (item.type === 'PM') {
                        totalPmItems++;
                        if (item.date && item.period) {
                            const [y, m, d] = item.date.split('-').map(Number);
                            const targetDate = new Date(y, m - 1, d);
                            targetDate.setDate(targetDate.getDate() + parseInt(item.period));
                            
                            // 오늘 날짜와 비교 (시간 제외)
                            const targetTime = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()).getTime();
                            
                            if (targetTime === today.getTime()) {
                                todayPmCount++;
                            }
                        }
                    }
                });
            }
        }
    }

    // 도넛 차트 및 리스트 렌더링
    const equipStats = Object.keys(equipCounts).map(key => ({ name: key, count: equipCounts[key] }));
    
    renderSiteStatus(siteStats, totalEquip, data);
    renderEquipChart(equipStats, totalEquip, data);
    renderEquipDetailList(data);
    
    // 점검 임박 리스트 업데이트
    renderUpcomingList(data);
}

function renderSiteStatus(siteStats, totalEquip, allData) {
    const chartEl = document.getElementById('site-status-chart');
    const listEl = document.getElementById('site-status-list');
    const centerText = document.getElementById('site-chart-center');
    
    if (!chartEl || !listEl) return;

    listEl.innerHTML = '';
    
    if (totalEquip === 0) {
        chartEl.style.background = ''; // CSS 기본값 사용
        if(centerText) centerText.innerHTML = `<div class="chart-center-label">Site</div><div class="chart-center-value">0</div>`;
        listEl.innerHTML = '<li class="list-empty-msg">데이터 없음</li>';
        return;
    }

    // 색상 팔레트
    const colors = ['#1f6feb', '#238636', '#d29922', '#8957e5', '#da3633', '#f0883e', '#3fb950', '#a371f7'];
    
    let gradientStr = '';
    let currentDeg = 0;

    // 장비 수 많은 순으로 정렬
    siteStats.sort((a, b) => b.count - a.count);

    // 전체 항목 추가
    const allLi = document.createElement('li');
    allLi.className = 'status-list-item';
    if (selectedSiteFilter === null) {
        allLi.classList.add('active');
    }
    allLi.innerHTML = `
        <span class="status-color status-color-all"></span>
        <span class="status-name">전체</span>
        <span class="status-count">${totalEquip}</span>
    `;
    allLi.onclick = () => {
        selectedSiteFilter = null;
        selectedEquipFilter = null; // 사이트 전체 선택 시 장비 필터도 초기화
        selectedSerialFilter = null;
        renderSiteStatus(siteStats, totalEquip, allData);
        updateEquipChartBasedOnFilter(allData);
        renderEquipDetailList(allData);
        renderUpcomingList(allData); // 점검 임박 리스트 갱신
    };
    listEl.appendChild(allLi);

    siteStats.forEach((site, index) => {
        const color = colors[index % colors.length];
        const deg = (site.count / totalEquip) * 360;
        
        gradientStr += `${color} ${currentDeg}deg ${currentDeg + deg}deg, `;
        currentDeg += deg;

        // 리스트 아이템 생성
        const li = document.createElement('li');
        li.className = 'status-list-item';
        if (selectedSiteFilter === site.name) {
            li.classList.add('active');
        }
        
        li.innerHTML = `
            <span class="status-color" style="background-color: ${color};"></span>
            <span class="status-name" title="${site.name}">${site.name}</span>
            <span class="status-count">${site.count}</span>
        `;
        
        li.onclick = () => {
            if (selectedSiteFilter === site.name) {
                selectedSiteFilter = null; // 이미 선택된 경우 해제
            } else {
                selectedSiteFilter = site.name; // 선택
            }
            selectedEquipFilter = null; // 사이트 변경 시 장비 필터 초기화
            selectedSerialFilter = null;
            // UI 갱신 (리스트 다시 그리기)
            renderSiteStatus(siteStats, totalEquip, allData);
            // 장비 차트 업데이트
            updateEquipChartBasedOnFilter(allData);
            renderEquipDetailList(allData);
            renderUpcomingList(allData); // 점검 임박 리스트 갱신
        };
        listEl.appendChild(li);
    });

    // 차트 적용 (마지막 콤마 제거)
    chartEl.style.background = `conic-gradient(${gradientStr.slice(0, -2)})`;
    if(centerText) centerText.innerHTML = `<div class="chart-center-label">Site</div><div class="chart-center-value">${siteStats.length}</div>`;
}

function updateEquipChartBasedOnFilter(data) {
    const equipCounts = {};
    let totalEquip = 0;

    if (selectedSiteFilter) {
        // 특정 사업장 필터링
        const list = data[selectedSiteFilter];
        if (list && Array.isArray(list)) {
            totalEquip = list.length;
            list.forEach(item => {
                const name = item.split('::')[0];
                equipCounts[name] = (equipCounts[name] || 0) + 1;
            });
        }
    } else {
        // 전체 보기 (필터 없음)
        Object.keys(data).forEach(site => {
            const list = data[site];
            if (list && Array.isArray(list)) {
                totalEquip += list.length;
                list.forEach(item => {
                    const name = item.split('::')[0];
                    equipCounts[name] = (equipCounts[name] || 0) + 1;
                });
            }
        });
    }

    const equipStats = Object.keys(equipCounts).map(key => ({ name: key, count: equipCounts[key] }));
    renderEquipChart(equipStats, totalEquip, data);
}

function renderEquipChart(equipStats, totalEquip, allData) {
    const chartEl = document.getElementById('equip-status-chart');
    const listEl = document.getElementById('equip-status-list');
    const centerText = document.getElementById('equip-chart-center');
    
    if (!chartEl) return;

    if (listEl) listEl.innerHTML = '';

    if (totalEquip === 0) {
        chartEl.style.background = ''; // CSS 기본값 사용
        if(centerText) centerText.innerHTML = `<div class="chart-center-label">Equip</div><div class="chart-center-value">0</div>`;
        if(listEl) listEl.innerHTML = '<li class="list-empty-msg">데이터 없음</li>';
        return;
    }

    // 색상 팔레트 (다른 톤 사용)
    const colors = ['#a371f7', '#f0883e', '#3fb950', '#da3633', '#8957e5', '#d29922', '#238636', '#1f6feb'];
    
    let gradientStr = '';
    let currentDeg = 0;

    // 장비 수 많은 순으로 정렬
    equipStats.sort((a, b) => b.count - a.count);

    // 전체 항목 추가
    if (listEl) {
        const allLi = document.createElement('li');
        allLi.className = 'status-list-item';
        if (selectedEquipFilter === null) {
            allLi.classList.add('active');
        }
        allLi.innerHTML = `
            <span class="status-color status-color-all"></span>
            <span class="status-name">전체</span>
            <span class="status-count">${totalEquip}</span>
        `;
        allLi.onclick = () => {
            selectedEquipFilter = null;
            selectedSerialFilter = null;
            renderEquipChart(equipStats, totalEquip, allData);
            renderEquipDetailList(allData);
            renderUpcomingList(allData);
        };
        listEl.appendChild(allLi);
    }

    equipStats.forEach((equip, index) => {
        const color = colors[index % colors.length];
        const deg = (equip.count / totalEquip) * 360;
        
        gradientStr += `${color} ${currentDeg}deg ${currentDeg + deg}deg, `;
        currentDeg += deg;

        if (listEl) {
            const li = document.createElement('li');
            li.className = 'status-list-item';
            if (selectedEquipFilter === equip.name) {
                li.classList.add('active');
            }
            li.innerHTML = `
                <span class="status-color" style="background-color: ${color};"></span>
                <span class="status-name" title="${equip.name}">${equip.name}</span>
                <span class="status-count">${equip.count}</span>
            `;
            li.onclick = () => {
                if (selectedEquipFilter === equip.name) {
                    selectedEquipFilter = null;
                } else {
                    selectedEquipFilter = equip.name;
                }
                selectedSerialFilter = null; // 장비 종류 변경 시 개별 장비 필터 초기화
                renderEquipChart(equipStats, totalEquip, allData);
                renderEquipDetailList(allData);
                renderUpcomingList(allData);
            };
            listEl.appendChild(li);
        }
    });

    chartEl.style.background = `conic-gradient(${gradientStr.slice(0, -2)})`;
    if(centerText) centerText.innerHTML = `<div class="chart-center-label">Equip</div><div class="chart-center-value">${totalEquip}</div>`;
}

function renderEquipDetailList(data) {
    const listEl = document.getElementById('equip-detail-list');
    if (!listEl) return;

    listEl.innerHTML = '';
    let items = [];

    if (data) {
        Object.keys(data).forEach(site => {
            if (selectedSiteFilter && site !== selectedSiteFilter) return;

            if (data[site]) {
                data[site].forEach(equip => {
                    const parts = equip.split('::');
                    const name = parts[0];
                    const serial = parts.length > 1 ? parts[1] : '';

                    if (selectedEquipFilter && name !== selectedEquipFilter) return;

                    items.push({ site, equip, name, serial });
                });
            }
        });
    }

    if (items.length === 0) {
        listEl.innerHTML = '<li class="list-empty-msg">데이터 없음</li>';
        return;
    }

    items.forEach(item => {
        const li = document.createElement('li');
        li.className = 'status-list-item';
        if (selectedSerialFilter === item.equip) {
            li.classList.add('active');
        }
        li.innerHTML = `
            <span class="status-name" style="margin-right:0;">${item.site} > ${item.name} ${item.serial ? `(${item.serial})` : ''}</span>
        `;
        li.onclick = () => {
            if (selectedSerialFilter === item.equip) {
                selectedSerialFilter = null;
            } else {
                selectedSerialFilter = item.equip;
            }
            renderEquipDetailList(data); // Highlight 갱신
            renderUpcomingList(data); // 점검 임박 리스트 필터링
        };
        listEl.appendChild(li);
    });
}

function renderUpcomingList(data) {
    const upcomingListEl = document.getElementById('dash-upcoming-list');
    const upcomingContainer = document.getElementById('dash-upcoming-container');
    
    if (!upcomingListEl || !upcomingContainer) return;

    upcomingListEl.innerHTML = '';
    const upcomingItems = [];
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (data) {
        Object.keys(data).forEach(site => {
            // 사이트 필터 적용
            if (selectedSiteFilter && site !== selectedSiteFilter) return;

            if (data[site]) {
                data[site].forEach(equip => {
                    // 장비 필터 적용
                    const equipName = equip.split('::')[0];
                    if (selectedEquipFilter && equipName !== selectedEquipFilter) return;

                    // 시리얼(개별 장비) 필터 적용
                    if (selectedSerialFilter && equip !== selectedSerialFilter) return;

                    const key = `details_${site}_${equip}`;
                    const detailData = JSON.parse(localStorage.getItem(key));
                    if (detailData && detailData.maint) {
                        detailData.maint.forEach(item => {
                            if (item.type === 'PM' && item.date && item.period) {
                                const [y, m, d] = item.date.split('-').map(Number);
                                const targetDate = new Date(y, m - 1, d);
                                targetDate.setDate(targetDate.getDate() + parseInt(item.period));
                                const diffDays = Math.round((targetDate - today) / (1000 * 60 * 60 * 24));
                                
                                if (diffDays <= 30) {
                                    upcomingItems.push({
                                        diffDays: diffDays,
                                        site: site,
                                        equip: equip,
                                        item: item
                                    });
                                }
                            }
                        });
                    }
                });
            }
        });
    }

    // 남은 일수 오름차순 정렬 (지연된 항목이 가장 위로)
    upcomingItems.sort((a, b) => a.diffDays - b.diffDays);

    upcomingItems.forEach(obj => {
        const { diffDays, site, equip, item } = obj;
        const parts = equip.split('::');
        const name = parts[0];
        const serial = parts.length > 1 ? parts[1] : '';

        const div = document.createElement('div');
        div.className = 'upcoming-item';
        div.onclick = () => openScheduleModal(site, equip, item.id);
        div.title = "클릭하여 작업 예정일 설정";

        // D-Day 뱃지 색상 및 텍스트
        let badgeClass = 'safe';
        let dDayText = `D-${diffDays}`;
        if (diffDays < 0) {
            badgeClass = 'danger';
            dDayText = `+${Math.abs(diffDays)}`;
        } else if (diffDays === 0) {
            badgeClass = 'warning';
            dDayText = 'D-Day';
        } else if (diffDays <= 3) {
            badgeClass = 'warning';
        }

        div.innerHTML = `
            <div style="flex: 1;">
                <div class="upcoming-info-site">${site} > ${name} ${serial ? `<span class="upcoming-info-sn">(${serial})</span>` : ''}</div>
                <div class="upcoming-info-content">${item.content}</div>
            </div>
            <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 5px; margin-left: 10px;">
                <div class="d-day-badge ${badgeClass}">
                    ${dDayText}
                </div>
                <button class="btn-shortcut">이동</button>
            </div>
        `;

        const btn = div.querySelector('.btn-shortcut');
        if (btn) {
            btn.onclick = (e) => {
                e.stopPropagation();
                location.href = `maintenance.html?site=${encodeURIComponent(site)}&equip=${encodeURIComponent(equip)}`;
            };
        }

        upcomingListEl.appendChild(div);
    });

    // 항상 표시하되 내용이 없으면 메시지 출력
    upcomingContainer.style.display = 'flex';
    if (upcomingItems.length === 0) {
        upcomingListEl.innerHTML = '<div class="upcoming-empty-msg">예정된 점검이 없습니다.</div>';
    }
}

/* ==========================================================================
   3. 캘린더 로직 (Calendar System)
   ========================================================================== */
function setupCalendar() {
    const prevBtn = document.getElementById('prev-month');
    const nextBtn = document.getElementById('next-month');
    const closePopupBtn = document.getElementById('btn-close-calendar-popup');
    const popup = document.getElementById('calendar-popup');
    const searchInput = document.getElementById('calendar-search');
    const filterBtn = document.getElementById('btn-search-filter');

    if (prevBtn) {
        prevBtn.onclick = () => {
            calendarDate.setMonth(calendarDate.getMonth() - 1);
            renderCalendar();
        };
    }
    if (nextBtn) {
        nextBtn.onclick = () => {
            calendarDate.setMonth(calendarDate.getMonth() + 1);
            renderCalendar();
        };
    }
    if (closePopupBtn && popup) {
        closePopupBtn.onclick = () => popup.style.display = 'none';
        popup.onclick = (e) => { if (e.target === popup) popup.style.display = 'none'; };
    }
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            renderCalendar();
        });
    }
    if (filterBtn) {
        filterBtn.onclick = () => openSearchModal();
    }
}

function renderCalendar() {
    // Render Month 1
    renderMonthGrid(calendarDate.getFullYear(), calendarDate.getMonth(), 'calendar-title-1', 'calendar-dates-1');

    // Render Month 2
    const nextMonthDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1);
    renderMonthGrid(nextMonthDate.getFullYear(), nextMonthDate.getMonth(), 'calendar-title-2', 'calendar-dates-2');
}

function renderMonthGrid(year, month, titleId, gridId) {
    const titleEl = document.getElementById(titleId);
    const gridEl = document.getElementById(gridId);
    if (!titleEl || !gridEl) return;

    const searchInput = document.getElementById('calendar-search');
    const keyword = searchInput ? searchInput.value.trim().toLowerCase() : '';
    
    const pmEvents = getPmScheduleForCalendar();
    // CSS 스타일이 우선 적용되도록 인라인 스타일 초기화
    titleEl.style.color = '';
    titleEl.textContent = `${year}년 ${month + 1}월`;
    gridEl.innerHTML = '';

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();
    const prevLastDate = new Date(year, month, 0).getDate();

    // Previous month's dates
    for (let i = firstDay; i > 0; i--) {
        const cell = document.createElement('div');
        cell.className = 'date-cell other-month';
        cell.innerHTML = `<span class="date-num">${prevLastDate - i + 1}</span>`;
        gridEl.appendChild(cell);
    }

    // Current month's dates
    const today = new Date();
    for (let i = 1; i <= lastDate; i++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
        let isToday = (i === today.getDate() && month === today.getMonth() && year === today.getFullYear()) ? 'today' : '';
        
        const currentDay = new Date(year, month, i);
        const dayOfWeek = currentDay.getDay(); // 0: 일, 6: 토
        
        let eventsHtml = '';
        let dayEvents = [];
        let displayCount = 0;

        if (pmEvents[dateStr]) {
            dayEvents = pmEvents[dateStr];
            
            if (keyword || currentSearchFilters.site || currentSearchFilters.equip) {
                dayEvents = dayEvents.filter(event => {
                    const matchKeyword = !keyword || (
                        (event.site && event.site.toLowerCase().includes(keyword)) ||
                        (event.equip && event.equip.toLowerCase().includes(keyword)) ||
                        (event.content && event.content.toLowerCase().includes(keyword))
                    );
                    
                    const matchSite = !currentSearchFilters.site || event.site === currentSearchFilters.site;
                    const matchEquip = !currentSearchFilters.equip || event.equip === currentSearchFilters.equip;

                    return matchKeyword && matchSite && matchEquip;
                });
            }

            // [수정] 그룹화 로직: 같은 장비, 같은 완료 상태끼리 묶어서 하나로 표시
            const groupedEvents = {};
            dayEvents.forEach(event => {
                const key = `${event.site}::${event.equip}::${event.isCompleted}::${event.type}`;
                if (!groupedEvents[key]) {
                    groupedEvents[key] = {
                        site: event.site,
                        equip: event.equip,
                        isCompleted: event.isCompleted,
                        type: event.type
                    };
                }
            });

            const groups = Object.values(groupedEvents);
            displayCount = groups.length;

            groups.forEach(group => {
                const equipName = group.equip.split('::')[0];
                const typeClass = group.type === 'PM' ? 'type-pm' : 'type-bm';
                
                const completedClass = group.isCompleted ? 'completed' : '';
                
                eventsHtml += `<div class="calendar-event-item ${completedClass}">
                    ${group.site} ${equipName} <span class="event-type-text ${typeClass}">${group.type}</span>
                </div>`;
            });
        }

        // 공휴일 및 요일 체크
        const holidayName = getHolidayName(year, month, i);
        let dayClass = '';
        
        if (holidayName || dayOfWeek === 0) dayClass = 'sunday holiday'; // 일요일 또는 공휴일 -> 빨강
        else if (dayOfWeek === 6) dayClass = 'saturday'; // 토요일 -> 파랑

        // 날짜 숫자 표시 (공휴일이면 이름도 작게 표시)
        const countHtml = displayCount > 0 ? `<span class="event-count">(${displayCount})</span>` : '';
        const dateContent = `<span class="date-num">${i}</span>${holidayName ? ` <span class="holiday-name">${holidayName}</span>` : ''}${countHtml}`;
        const dateHeader = `<div class="date-header">${dateContent}</div>`;

        const cell = document.createElement('div');
        cell.className = `date-cell ${isToday} ${dayClass}`;
        cell.innerHTML = `${dateHeader}<div class="events-container">${eventsHtml}</div>`;
        cell.onclick = () => openCalendarPopup(dateStr, dayEvents);
        gridEl.appendChild(cell);
    }

    // Next month's dates
    const nextDays = 42 - (firstDay + lastDate); // 6 rows * 7 days
    for (let i = 1; i <= nextDays; i++) {
        const cell = document.createElement('div');
        cell.className = 'date-cell other-month';
        cell.innerHTML = `<span class="date-num">${i}</span>`;
        gridEl.appendChild(cell);
    }
}

/* ==========================================================================
   4. 캘린더 팝업 (Calendar Popup)
   ========================================================================== */
function openCalendarPopup(dateStr, events) {
    const popup = document.getElementById('calendar-popup');
    const title = document.getElementById('popup-date-title');
    const list = document.getElementById('popup-event-list');
    const registerBtn = document.getElementById('btn-open-register-modal');
    
    if (!popup || !title || !list) return;

    title.textContent = dateStr;
    list.innerHTML = '';

    if (!events || events.length === 0) {
        list.innerHTML = '<li class="list-empty-msg">예정된 일정이 없습니다.</li>';
    } else {
        // 그룹화 로직: 같은 장비, 같은 완료 상태끼리 묶음
        const groupedEvents = {};
        events.forEach(event => {
            const key = `${event.site}::${event.equip}::${event.isCompleted}::${event.type}`;
            if (!groupedEvents[key]) {
                groupedEvents[key] = {
                    site: event.site,
                    equip: event.equip,
                    isCompleted: event.isCompleted,
                    type: event.type,
                    items: []
                };
            }
            groupedEvents[key].items.push(event);
        });

        const groupedList = Object.values(groupedEvents);
        // 완료된 항목을 리스트 아래로 정렬
        groupedList.sort((a, b) => (a.isCompleted === b.isCompleted) ? 0 : a.isCompleted ? 1 : -1);

        groupedList.forEach(group => {
            const li = document.createElement('li');
            li.style.cursor = 'pointer';
            li.style.display = 'flex';
            li.style.justifyContent = 'space-between';
            li.style.alignItems = 'center';
            
            const textClass = group.isCompleted ? 'completed' : '';
            
            const parts = group.equip.split('::');
            const equipName = parts[0];
            const serialNo = parts.length > 1 ? parts[1] : '';
            const displayEquip = serialNo ? `${equipName} (${serialNo})` : equipName;
            
            const typeClass = group.type === 'PM' ? 'type-pm' : 'type-bm';
            const typeBadge = `<span class="popup-type-badge ${typeClass}">[${group.type}]</span>`;

            const wrapper = document.createElement('div');
            wrapper.className = 'item-wrapper';
            wrapper.innerHTML = `
                <span class="item-text popup-item-text ${textClass}">${typeBadge} ${group.site} > ${displayEquip}</span>
            `;
            li.appendChild(wrapper);

            if (group.isCompleted) {
                const completedSpan = document.createElement('span');
                completedSpan.textContent = '<완료>';
                completedSpan.className = 'popup-completed-badge';
                li.appendChild(completedSpan);
            }

            if (!group.isCompleted) {
                const delBtn = document.createElement('button');
                delBtn.className = 'btn-calendar-del';
                delBtn.textContent = '✕';
                delBtn.title = '일정 삭제';
                delBtn.onclick = (e) => {
                    e.stopPropagation();
                    if (confirm('이 작업 예정일을 삭제하시겠습니까?')) {
                        // 그룹 내 모든 아이템 삭제
                        group.items.forEach(item => {
                            setScheduleDate(item.site, item.equip, item.id, '', true);
                        });
                        popup.style.display = 'none';
                    }
                };
                li.appendChild(delBtn);
            }

            li.onclick = () => {
                 // 대표 아이템(첫 번째)의 ID를 넘기지만, 내부에서 같은 날짜/장비 항목을 모두 찾음
                 openEventDetailModal(group.site, group.equip, group.items[0].id, group.isCompleted);
            };
            list.appendChild(li);
        });
    }

    if (registerBtn) {
        registerBtn.onclick = () => openRegisterScheduleModal(dateStr);
    }
    popup.style.display = 'flex';
}

function getHolidayName(year, month, day) {
    // 양력 공휴일 (월은 0부터 시작하므로 +1 필요, 여기서는 입력받은 month가 0-based라고 가정하고 처리)
    const solarHolidays = {
        "01-01": "신정", "03-01": "삼일절", "05-05": "어린이날",
        "06-06": "현충일", "08-15": "광복절", "10-03": "개천절",
        "10-09": "한글날", "12-25": "성탄절"
    };
    
    // 주요 음력/변동 공휴일 (2024~2026년 하드코딩)
    const variableHolidays = {
        "2024-02-09": "설날", "2024-02-10": "설날", "2024-02-11": "설날", "2024-02-12": "대체공휴일",
        "2024-04-10": "선거일", "2024-05-06": "대체공휴일", "2024-05-15": "부처님오신날",
        "2024-09-16": "추석", "2024-09-17": "추석", "2024-09-18": "추석",
        "2025-01-28": "설날", "2025-01-29": "설날", "2025-01-30": "설날", "2025-03-03": "대체공휴일",
        "2025-05-05": "부처님오신날", "2025-05-06": "대체공휴일", "2025-10-03": "개천절/추석",
        "2025-10-05": "추석", "2025-10-06": "추석", "2025-10-07": "추석", "2025-10-08": "대체공휴일"
    };

    const mm = String(month + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const solarKey = `${mm}-${dd}`;
    const fullKey = `${year}-${mm}-${dd}`;

    return solarHolidays[solarKey] || variableHolidays[fullKey] || null;
}

function getPmScheduleForCalendar() {
    const events = {};

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith('details_')) {
            const parts = key.split('_');
            if (parts.length < 3) continue;
            const site = parts[1];
            const equip = parts[2];

            try {
                const data = JSON.parse(localStorage.getItem(key));
                if (data.maint) {
                    data.maint.forEach(item => {
                        let targetDateStr = '';

                        if (item.scheduledDate) {
                            targetDateStr = item.scheduledDate;
                        }

                        if (targetDateStr) {
                            if (!events[targetDateStr]) events[targetDateStr] = [];
                            events[targetDateStr].push({ site, equip, type: item.type || 'PM', content: item.content, id: item.id });
                        }
                    });
                }

                // 완료된 작업(로그) 추가
                if (data.logs) {
                    data.logs.forEach(log => {
                        if (log.date) {
                            if (!events[log.date]) events[log.date] = [];
                            events[log.date].push({ 
                                site, 
                                equip, 
                                type: log.type || 'PM', 
                                content: log.memo || '내용 없음', 
                                id: log.id,
                                isCompleted: true 
                            });
                        }
                    });
                }
            } catch (e) { console.error(`Error parsing data for key ${key}:`, e); }
        }
    }
    return events;
}

/* ==========================================================================
   5. 검색 모달 (Search Modal)
   ========================================================================== */
function setupSearchModal() {
    const modal = document.getElementById('calendar-search-modal');
    const closeBtn = document.getElementById('btn-close-search-modal');
    const siteSelect = document.getElementById('search-site-select');
    const equipSelect = document.getElementById('search-equip-select');
    const applyBtn = document.getElementById('btn-apply-search-filter');
    const resetBtn = document.getElementById('btn-reset-search-filter');

    if (!modal) return;

    if (closeBtn) closeBtn.onclick = () => modal.style.display = 'none';
    modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };

    if (siteSelect) {
        siteSelect.onchange = () => {
            const site = siteSelect.value;
            updateSearchEquipList(site);
        };
    }

    if (applyBtn) {
        applyBtn.onclick = () => {
            currentSearchFilters.site = siteSelect.value;
            currentSearchFilters.equip = equipSelect.value;
            
            const statusEl = document.getElementById('search-filter-status');
            if (statusEl) {
                if (currentSearchFilters.site) {
                    let text = `<${currentSearchFilters.site}`;
                    if (currentSearchFilters.equip) {
                        const parts = currentSearchFilters.equip.split('::');
                        const equipName = parts[0];
                        const serialNo = parts.length > 1 ? parts[1] : '';
                        text += `, ${equipName}`;
                        if (serialNo) text += ` (${serialNo})`;
                    }
                    statusEl.textContent = text + '>';
                } else {
                    statusEl.textContent = '';
                }
            }

            renderCalendar();
            modal.style.display = 'none';
        };
    }

    if (resetBtn) {
        resetBtn.onclick = () => {
            siteSelect.value = '';
            updateSearchEquipList('');
            currentSearchFilters = { site: '', equip: '' };
            
            const statusEl = document.getElementById('search-filter-status');
            if (statusEl) statusEl.textContent = '';

            renderCalendar();
            modal.style.display = 'none';
        };
    }
}

function openSearchModal() {
    const modal = document.getElementById('calendar-search-modal');
    const siteSelect = document.getElementById('search-site-select');
    
    if (!modal || !siteSelect) return;

    // Load Sites
    const data = JSON.parse(localStorage.getItem('withtech_data')) || {};
    siteSelect.innerHTML = '<option value="">전체</option>';
    Object.keys(data).forEach(site => {
        const option = document.createElement('option');
        option.value = site;
        option.textContent = site;
        siteSelect.appendChild(option);
    });

    // Restore current selection
    siteSelect.value = currentSearchFilters.site;
    updateSearchEquipList(currentSearchFilters.site);
    const equipSelect = document.getElementById('search-equip-select');
    if (equipSelect) equipSelect.value = currentSearchFilters.equip;

    modal.style.display = 'flex';
}

function updateSearchEquipList(site) {
    const equipSelect = document.getElementById('search-equip-select');
    equipSelect.innerHTML = '<option value="">전체</option>';
    equipSelect.disabled = !site;

    if (!site) return;

    const data = JSON.parse(localStorage.getItem('withtech_data')) || {};
    const equips = data[site] || [];
    equips.forEach(equip => {
        const option = document.createElement('option');
        option.value = equip;
        const parts = equip.split('::');
        const name = parts[0];
        const serial = parts.length > 1 ? parts[1] : '';
        option.textContent = serial ? `${name} (${serial})` : name;
        equipSelect.appendChild(option);
    });
}

/* ==========================================================================
   6. 작업 예정일 설정 모달 (Schedule Setting Modal)
   ========================================================================== */
function setupScheduleModal() {
    const modal = document.getElementById('schedule-modal');
    const closeBtn = document.getElementById('btn-close-schedule-modal');
    const saveBtn = document.getElementById('btn-save-schedule');
    const deleteBtn = document.getElementById('btn-delete-schedule');
    const dateInput = document.getElementById('schedule-date-input');
    const calendarBtn = document.getElementById('btn-schedule-calendar');

    if (!modal) return;

    if (closeBtn) closeBtn.onclick = () => modal.style.display = 'none';
    modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };

    if (calendarBtn && dateInput) {
        calendarBtn.onclick = () => {
            if (typeof dateInput.showPicker === 'function') {
                dateInput.showPicker(); // 최신 브라우저용 달력 열기
            } else {
                dateInput.focus();
                dateInput.click(); // 호환성 처리
            }
        };
    }

    if (saveBtn) {
        saveBtn.onclick = () => {
            if (currentScheduleTarget) {
                const date = dateInput.value;
                if (!date) {
                    alert("날짜를 선택해주세요.");
                    return;
                }
                setScheduleDate(currentScheduleTarget.site, currentScheduleTarget.equip, currentScheduleTarget.itemId, date);
                modal.style.display = 'none';
            }
        };
    }

    if (deleteBtn) {
        deleteBtn.onclick = () => {
            if (currentScheduleTarget) {
                if (confirm("작업 예정일을 삭제하시겠습니까?")) {
                    setScheduleDate(currentScheduleTarget.site, currentScheduleTarget.equip, currentScheduleTarget.itemId, '');
                    modal.style.display = 'none';
                }
            }
        };
    }
}

function openScheduleModal(site, equip, itemId) {
    const key = `details_${site}_${equip}`;
    const data = JSON.parse(localStorage.getItem(key));
    let defaultDate = '';
    
    if (data && data.maint) {
        const item = data.maint.find(i => i.id === itemId);
        if (item && item.scheduledDate) {
            defaultDate = item.scheduledDate;
        }
    }

    const modal = document.getElementById('schedule-modal');
    const dateInput = document.getElementById('schedule-date-input');
    
    if (modal && dateInput) {
        currentScheduleTarget = { site, equip, itemId };
        dateInput.value = defaultDate;
        modal.style.display = 'flex';
    }
}

function setScheduleDate(site, equip, itemId, date, silent = false) {
    const key = `details_${site}_${equip}`;
    const data = JSON.parse(localStorage.getItem(key));
    if (data && data.maint) {
        const item = data.maint.find(i => i.id === itemId);
        if (item) {
            item.scheduledDate = date;
            localStorage.setItem(key, JSON.stringify(data));
            updateHomeDashboard();
            renderCalendar();
            
            if (!silent) {
                if (date) alert("작업 예정일이 설정되었습니다.");
                else alert("작업 예정일이 해제되었습니다.");
            }
        }
    }
}

/* ==========================================================================
   7. 작업 예정일 등록 모달 (Register Schedule Modal)
   ========================================================================== */
function setupRegisterScheduleModal() {
    const modal = document.getElementById('register-schedule-modal');
    const closeBtn = document.getElementById('btn-close-register-modal');
    const siteSelect = document.getElementById('register-site-select');
    const equipSelect = document.getElementById('register-equip-select');
    const confirmBtn = document.getElementById('btn-confirm-register-schedule');

    if (!modal) return;

    if (closeBtn) closeBtn.onclick = () => modal.style.display = 'none';
    modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };

    if (siteSelect) {
        siteSelect.onchange = () => {
            const site = siteSelect.value;
            updateRegisterEquipList(site);
        };
    }

    if (equipSelect) {
        equipSelect.onchange = () => {
            const site = siteSelect.value;
            const equip = equipSelect.value;
            updateRegisterItemList(site, equip);
        };
    }

    if (confirmBtn) {
        confirmBtn.onclick = () => {
            const date = document.getElementById('register-date-display').value;
            const site = siteSelect.value;
            const equip = equipSelect.value;
            const checkedBoxes = document.querySelectorAll('.register-item-checkbox:checked');

            if (!site || !equip || checkedBoxes.length === 0) {
                alert("모든 항목을 선택해주세요.");
                return;
            }

            checkedBoxes.forEach(box => {
                setScheduleDate(site, equip, parseInt(box.value), date, true);
            });
            
            alert("작업 예정일이 등록되었습니다.");
            modal.style.display = 'none';
            document.getElementById('calendar-popup').style.display = 'none';
        };
    }
}

function openRegisterScheduleModal(dateStr) {
    const modal = document.getElementById('register-schedule-modal');
    const dateDisplay = document.getElementById('register-date-display');
    const siteSelect = document.getElementById('register-site-select');
    
    if (!modal || !dateDisplay || !siteSelect) return;

    dateDisplay.value = dateStr;
    
    // Load Sites
    const data = JSON.parse(localStorage.getItem('withtech_data')) || {};
    siteSelect.innerHTML = '<option value="">사업장 선택</option>';
    Object.keys(data).forEach(site => {
        const option = document.createElement('option');
        option.value = site;
        option.textContent = site;
        siteSelect.appendChild(option);
    });

    // Reset other selects
    updateRegisterEquipList('');
    modal.style.display = 'flex';
}

function updateRegisterEquipList(site) {
    const equipSelect = document.getElementById('register-equip-select');
    equipSelect.innerHTML = '<option value="">장비 선택</option>';
    equipSelect.disabled = !site;
    
    updateRegisterItemList(site, '');

    if (!site) return;

    const data = JSON.parse(localStorage.getItem('withtech_data')) || {};
    const equips = data[site] || [];
    equips.forEach(equip => {
        const option = document.createElement('option');
        option.value = equip;
        const parts = equip.split('::');
        const name = parts[0];
        const serial = parts.length > 1 ? parts[1] : '';
        option.textContent = serial ? `${name} (${serial})` : name;
        equipSelect.appendChild(option);
    });
}

function updateRegisterItemList(site, equip) {
    const listContainer = document.getElementById('register-item-list');
    if (!listContainer) return;
    
    listContainer.innerHTML = '';

    if (!equip) {
        listContainer.innerHTML = '<div style="color:#8b949e; font-size:12px; padding:5px;">장비를 먼저 선택해주세요.</div>';
        return;
    }

    const key = `details_${site}_${equip}`;
    const detailData = JSON.parse(localStorage.getItem(key));
    
    if (detailData && detailData.maint && detailData.maint.length > 0) {
        detailData.maint.forEach(item => {
            const div = document.createElement('div');
            div.className = 'checkbox-item';
            div.innerHTML = `
                <div class="checkbox-col-left">
                    <input type="checkbox" id="chk-${item.id}" value="${item.id}" class="register-item-checkbox">
                </div>
                <div class="checkbox-col-right">
                    <label for="chk-${item.id}">[${item.type || 'PM'}] ${item.content}</label>
                </div>
            `;
            listContainer.appendChild(div);
        });
    } else {
        listContainer.innerHTML = '<div style="color:#8b949e; font-size:12px; padding:5px;">등록된 항목이 없습니다.</div>';
    }
}

/* ==========================================================================
   8. 상세 정보 및 작업 완료 (Event Detail & Completion)
   ========================================================================== */
function setupEventDetailModal() {
    const modal = document.getElementById('event-detail-modal');
    const closeBtn = document.getElementById('btn-close-detail-modal');
    const footerCloseBtn = document.getElementById('btn-close-detail-footer');
    const completeBtn = document.getElementById('btn-complete-work');
    const saveBtn = document.getElementById('btn-save-detail-memo');
    const moveBtn = document.getElementById('btn-move-to-equip');
    const memoInput = document.getElementById('detail-work-memo');

    if (!modal) return;

    const checkAndClose = () => {
        if (memoInput && memoInput.value !== originalDetailMemo) {
            if (!confirm("저장되지 않은 변경사항이 있습니다. 정말 닫으시겠습니까?")) {
                return;
            }
        }
        modal.style.display = 'none';
    };

    if (closeBtn) closeBtn.onclick = checkAndClose;
    if (footerCloseBtn) footerCloseBtn.onclick = checkAndClose;
    modal.onclick = (e) => { if (e.target === modal) checkAndClose(); };

    if (saveBtn) {
        saveBtn.onclick = () => {
            if (currentDetailTarget) {
                saveDetailMemo(currentDetailTarget.site, currentDetailTarget.equip, currentDetailTarget.itemId);
            }
        };
    }

    if (memoInput) {
        memoInput.addEventListener('input', () => {
            if (saveBtn) {
                if (memoInput.value !== originalDetailMemo) {
                    saveBtn.classList.remove('btn-blue');
                    saveBtn.classList.add('btn-orange');
                } else {
                    saveBtn.classList.remove('btn-orange');
                    saveBtn.classList.add('btn-blue');
                }
            }
        });
    }

    if (completeBtn) {
        completeBtn.onclick = () => {
            if (currentDetailTarget) {
                const workerInput = document.getElementById('detail-worker');
                if (workerInput && !workerInput.value.trim()) {
                    alert("작업자 이름을 입력해주세요.");
                    return;
                }

                if (confirm("작업을 완료하시겠습니까?\n현재 날짜(오늘)를 기준으로 점검 주기가 갱신됩니다.")) {
                    completeWork(currentDetailTarget.site, currentDetailTarget.equip, currentDetailTarget.itemId);
                    modal.style.display = 'none';
                    const calendarPopup = document.getElementById('calendar-popup');
                    if (calendarPopup) calendarPopup.style.display = 'none';
                }
            }
        };
    }

    if (moveBtn) {
        moveBtn.onclick = () => {
            if (memoInput && memoInput.value !== originalDetailMemo) {
                if (!confirm("저장되지 않은 변경사항이 있습니다. 이동하시겠습니까?")) {
                    return;
                }
            }
            if (currentDetailTarget) {
                const { site, equip } = currentDetailTarget;
                location.href = `maintenance.html?site=${encodeURIComponent(site)}&equip=${encodeURIComponent(equip)}`;
            }
        };
    }
}

function openEventDetailModal(site, equip, itemId, isCompleted = false) {
    const key = `details_${site}_${equip}`;
    const data = JSON.parse(localStorage.getItem(key));
    if (!data) return;

    let targetItems = [];
    let contentText = '';
    let memoText = '';
    let workerText = '';
    let typeText = '';

    if (isCompleted) {
        if (data.logs) {
            const baseItem = data.logs.find(l => l.id === itemId);
            if (baseItem) {
                // [수정] 같은 날짜, 같은 타입의 로그를 모두 찾아서 묶음
                targetItems = data.logs.filter(l => l.date === baseItem.date && (l.type || 'PM') === (baseItem.type || 'PM'));
                
                // 항목 내용 합치기
                contentText = targetItems.map(i => `- ${i.maintItem || i.memo}`).join('\n');
                
                // 대표 정보 설정
                memoText = baseItem.memo || '';
                workerText = baseItem.worker || '';
                typeText = baseItem.type || 'PM';
            }
        }
    } else {
        if (data.maint) {
            const baseItem = data.maint.find(i => i.id === itemId);
            if (baseItem && baseItem.scheduledDate) {
                // 같은 예정일, 같은 타입을 가진 모든 항목 찾기
                targetItems = data.maint.filter(i => i.scheduledDate === baseItem.scheduledDate && (i.type || 'PM') === (baseItem.type || 'PM'));
                
                // 항목 내용 합치기
                contentText = targetItems.map(i => `- ${i.content}`).join('\n');
                typeText = baseItem.type || 'PM'; // 대표 타입
            }
        }
    }

    if (targetItems.length === 0) return;

    const modal = document.getElementById('event-detail-modal');
    const equipInfoEl = document.getElementById('detail-equip-info');
    const serialEl = document.getElementById('detail-serial-no');
    const typeEl = document.getElementById('detail-type');
    const contentEl = document.getElementById('detail-content');
    const completeBtn = document.getElementById('btn-complete-work');
    const saveBtn = document.getElementById('btn-save-detail-memo');
    const memoInput = document.getElementById('detail-work-memo');
    const workerInput = document.getElementById('detail-worker');

    if (modal) {
        const parts = equip.split('::');
        const equipName = parts[0];
        const serialNo = parts.length > 1 ? parts[1] : '-';

        if (equipInfoEl) equipInfoEl.textContent = `${site} > ${equipName}`;
        if (serialEl) serialEl.textContent = serialNo;
        if (typeEl) {
            typeEl.textContent = typeText;
            typeEl.className = ''; // 기존 클래스 초기화
            typeEl.classList.add(typeText === 'PM' ? 'text-pm' : 'text-bm');
        }
        if (contentEl) contentEl.innerText = contentText; // 줄바꿈 적용을 위해 innerText 사용

        // 작업자 및 메모 입력창 설정 (완료된 항목이면 비활성화)
        if (workerInput) {
            workerInput.value = workerText;
            workerInput.disabled = isCompleted;
        }
        if (memoInput) {
            memoInput.value = memoText;
            originalDetailMemo = memoText;
            memoInput.disabled = false; // 메모는 항상 수정 가능
        }

        // 완료된 항목이면 '작업 완료' 버튼 숨김
        if (completeBtn) {
            completeBtn.style.display = isCompleted ? 'none' : 'block';
        }
        if (saveBtn) {
            saveBtn.style.display = isCompleted ? 'block' : 'none';
            saveBtn.classList.remove('btn-orange');
            saveBtn.classList.add('btn-blue');
        }

        // itemId 대신 targetItems 전체를 넘기거나, 대표 ID를 넘기고 completeWork에서 다시 찾음
        // 여기서는 대표 ID를 넘기고 completeWork에서 같은 날짜 항목을 모두 처리하도록 수정
        currentDetailTarget = { site, equip, itemId, isCompleted, scheduledDate: targetItems[0].scheduledDate };
        modal.style.display = 'flex';
    }
}

function completeWork(site, equip, itemId) {
    const key = `details_${site}_${equip}`;
    const data = JSON.parse(localStorage.getItem(key));
    if (data && data.maint) {
        // 대표 아이템 찾기
        const baseItem = data.maint.find(i => i.id === itemId);
        
        if (baseItem) {
            // 작업일 결정
            const workDate = baseItem.scheduledDate ? baseItem.scheduledDate : new Date().toISOString().split('T')[0];
            
            // 같은 예정일, 같은 타입을 가진 모든 항목 찾기 (일괄 완료 처리)
            const targetItems = baseItem.scheduledDate 
                ? data.maint.filter(i => i.scheduledDate === baseItem.scheduledDate && (i.type || 'PM') === (baseItem.type || 'PM'))
                : [baseItem];
            
            // 입력된 메모 가져오기
            const workerInput = document.getElementById('detail-worker');
            const memoInput = document.getElementById('detail-work-memo');
            const workerName = workerInput ? workerInput.value.trim() : 'System';
            const userMemo = memoInput ? memoInput.value.trim() : '';
            
            targetItems.forEach(item => {
                item.date = workDate; // 기준일 갱신
                item.scheduledDate = ""; // 예정일 초기화
                
                // 로그 기록 추가 (각 항목별로 로그 생성)
                if (!data.logs) data.logs = [];
                data.logs.push({ 
                    id: Date.now() + Math.random(), // 고유 ID 생성
                    date: workDate, 
                    type: item.type || 'PM', 
                    worker: workerName, 
                    memo: userMemo, 
                    maintItem: item.content 
                });
            });

            localStorage.setItem(key, JSON.stringify(data));
            updateHomeDashboard();
            renderCalendar();
            alert("작업이 완료되었습니다.");
        }
    }
}

function saveDetailMemo(site, equip, itemId) {
    const key = `details_${site}_${equip}`;
    const data = JSON.parse(localStorage.getItem(key));
    if (data && data.logs) {
        const baseItem = data.logs.find(l => l.id === itemId);
        if (baseItem) {
            const memoInput = document.getElementById('detail-work-memo');
            const newMemo = memoInput.value;
            
            // 같은 날짜, 같은 타입의 모든 로그 메모 업데이트
            data.logs.forEach(log => {
                if (log.date === baseItem.date && (log.type || 'PM') === (baseItem.type || 'PM')) {
                    log.memo = newMemo;
                }
            });

            localStorage.setItem(key, JSON.stringify(data));
            
            originalDetailMemo = newMemo;
            const saveBtn = document.getElementById('btn-save-detail-memo');
            if (saveBtn) {
                saveBtn.classList.remove('btn-orange');
                saveBtn.classList.add('btn-blue');
            }
            alert("메모가 저장되었습니다.");
        }
    }
}
