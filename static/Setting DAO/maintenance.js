/* ==========================================================================
   maintenance.js
   장비 유지관리 페이지 전용 스크립트
   기능: 유지관리 물품(PM/BM), 점검 이력(Logs), 마스터 정보 수정
   ========================================================================== */

/* ==========================================================================
   1. 초기화 및 이벤트 리스너 (Initialization)
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
    setupMaintenanceEvents();
    setupLogEvents();
    setupMasterInfoEvents();
    setupUIEvents();
    setupPageProtection();
});

function setupMaintenanceEvents() {
    const maintTypeButtons = document.querySelectorAll('#maint-type-toggle button');
    const maintPeriodInput = document.getElementById('maint-period');

    if (maintTypeButtons.length > 0 && maintPeriodInput) {
        maintTypeButtons.forEach(btn => {
            btn.onclick = () => {
                maintTypeButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                // BM일 때 입력창 비활성화
                if (btn.dataset.type === 'BM') {
                    maintPeriodInput.disabled = true;
                    maintPeriodInput.value = '';
                    maintPeriodInput.style.backgroundColor = '#21262d';
                    maintPeriodInput.style.cursor = 'not-allowed';
                    maintPeriodInput.placeholder = 'BM은 주기 없음';
                } else {
                    maintPeriodInput.disabled = false;
                    maintPeriodInput.style.backgroundColor = '#0d1117';
                    maintPeriodInput.style.cursor = 'auto';
                    maintPeriodInput.placeholder = '주기(일)';
                }
            };
        });
    }

    const maintAddBtn = document.getElementById('maint-add-btn') || document.getElementById('maint-reg-btn');
    if (maintAddBtn) maintAddBtn.onclick = addDetailItem;

    const maintDateInput = document.getElementById('maint-date');
    if (maintDateInput) maintDateInput.value = new Date().toISOString().substring(0, 10);
}

function setupLogEvents() {
    const logAddBtn = document.getElementById('log-add-btn') || document.getElementById('log-reg-btn');
    if (logAddBtn) logAddBtn.onclick = addLogItem;

    const memoSaveBtn = document.getElementById('memo-save-btn');
    if (memoSaveBtn) {
        memoSaveBtn.onclick = saveMemo;
    }

    const logTypeBtns = document.querySelectorAll('#log-type-toggle button');
    if (logTypeBtns.length > 0) {
        if (!document.querySelector('#log-type-toggle .active')) {
            logTypeBtns[0].classList.add('active');
        }
        logTypeBtns.forEach(btn => {
            btn.onclick = (e) => {
                e.preventDefault();
                logTypeBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            };
        });
    }

    const logDateInput = document.getElementById('log-date');
    if (logDateInput) logDateInput.value = new Date().toISOString().substring(0, 10);

    const logWorkerInput = document.getElementById('log-worker');
    if (logWorkerInput) logWorkerInput.onkeypress = (e) => { if (e.key === 'Enter') { e.preventDefault(); addLogItem(); } };

    const logSearchInput = document.getElementById('log-search');
    if (logSearchInput) logSearchInput.addEventListener('input', renderLogs);

    // 메모 입력 감지 (버튼 색상 변경)
    const memoInput = document.getElementById('device-memo');
    const memoBtn = document.getElementById('memo-save-btn');

    if (memoInput && memoBtn) {
        memoInput.addEventListener('input', () => {
            if (memoInput.value !== originalMemo) {
                memoBtn.classList.remove('btn-green-sm', 'btn-blue-sm');
                memoBtn.classList.add('btn-orange-sm');
            } else {
                memoBtn.classList.remove('btn-orange-sm', 'btn-blue-sm');
                memoBtn.classList.add('btn-green-sm');
            }
        });
    }
}

function setupMasterInfoEvents() {
    const setupSaveBtn = document.getElementById('setup-save-btn');
    if (setupSaveBtn) setupSaveBtn.addEventListener('click', saveSetupInfo);

    // 연락처 포맷팅
    ['setup-contact', 'setup-cust-contact'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', formatPhoneNumber);
    });

    // 마스터 정보 입력 감지 (버튼 색상 변경)
    setupInputIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', updateSetupSaveBtnState);
    });
}

function setupUIEvents() {
    const logResizer = document.getElementById('log-memo-resizer');

    if (logResizer) {
        const prevSibling = document.getElementById('log-list-wrapper'); // 위쪽: 리스트
        const container = logResizer.parentElement; // .card-body
        let isResizingLog = false;

        logResizer.addEventListener('mousedown', (e) => {
            isResizingLog = true;
            document.body.style.cursor = 'row-resize';
            logResizer.classList.add('resizing');
        });

        document.addEventListener('mousemove', (e) => {
            if (!isResizingLog) return;
            const containerRect = container.getBoundingClientRect();
            // 마우스 Y 위치에서 컨테이너 상단 Y 위치와 상단 패딩(15px)을 뺌
            let newHeight = e.clientY - containerRect.top - 15;

            // 최소 높이 제한 (100px)
            if (newHeight < 200) newHeight = 200;
            if (newHeight > containerRect.height - 300) newHeight = containerRect.height - 300;

            prevSibling.style.height = `${newHeight}px`;
            prevSibling.style.flex = 'none'; // flex 속성 무시하고 height 적용
        });

        document.addEventListener('mouseup', () => {
            if (isResizingLog) {
                isResizingLog = false;
                document.body.style.cursor = 'default';
                logResizer.classList.remove('resizing');
            }
        });
    }

    // 소분류 제목 옆 버튼 클릭 시 장비 정보 토글
    const toggleBtn = document.getElementById('btn-toggle-info');
    const deviceInfoSaveBtn = document.getElementById('DeviceID-save-btn') || document.getElementById('setup-save-btn');

    if (toggleBtn && deviceInfoSaveBtn) {
        toggleBtn.addEventListener('click', () => {
            const card = deviceInfoSaveBtn.closest('.card');
            if (card) {
                const cardBody = card.querySelector('.card-body');
                if (cardBody) {
                    // display가 none이면 flex로, 아니면 none으로 토글
                    const isHidden = cardBody.style.display === 'none';
                    cardBody.style.display = isHidden ? 'flex' : 'none';
                    toggleBtn.textContent = isHidden ? '장비 정보 ▲' : '장비 정보 ▼';
                }
            }
        });
    }
}

function setupPageProtection() {
    window.addEventListener('beforeunload', (e) => {
        if (hasUnsavedSetupChanges() || (selectedLogId !== null && document.getElementById('device-memo').value !== originalMemo)) {
            e.preventDefault();
            e.returnValue = '';
        }
    });
}

/* ==========================================================================
   2. 마스터 정보 관리 (Master Info)
   ========================================================================== */
function saveSetupInfo() {
    if (!currentPath.equip) return alert('장비를 선택해주세요.');

    const key = `details_${currentPath.site}_${currentPath.equip}`;
    let data = JSON.parse(localStorage.getItem(key)) || { maint: [], logs: [], memo: "", setup: {} };
    if (!data.setup) data.setup = {};

    data.setup.custEquipName = document.getElementById('setup-cust-equip-name').value;
    data.setup.building = document.getElementById('setup-building').value;
    data.setup.floor = document.getElementById('setup-floor').value;
    data.setup.detailLoc = document.getElementById('setup-detail-loc').value;
    data.setup.manager = document.getElementById('setup-manager').value;
    data.setup.contact = document.getElementById('setup-contact').value;
    data.setup.email = document.getElementById('setup-email').value;
    data.setup.custManager = document.getElementById('setup-cust-manager').value;
    data.setup.custContact = document.getElementById('setup-cust-contact').value;
    data.setup.custEmail = document.getElementById('setup-cust-email').value;

    localStorage.setItem(key, JSON.stringify(data));

    originalSetupData = getCurrentSetupData(); // 저장 후 원본 갱신
    updateSetupSaveBtnState(); // 버튼 상태 갱신
    addSystemLog('UPDATE_SETUP', currentPath.equip, '마스터 정보 수정');
    alert('장비 정보가 저장되었습니다.');

    // 리스트의 모델명(Serial No.) 업데이트를 위해 리스트 갱신
    const activeSiteLi = document.querySelector('#site-list li.active');
    if (activeSiteLi) {
        const siteName = activeSiteLi.querySelector('.item-text').textContent.trim();
        renderEquips(siteName);
    }
}

function updateSetupSaveBtnState() {
    const btn = document.getElementById('setup-save-btn');
    if (!btn) return;

    if (hasUnsavedSetupChanges()) {
        if (btn.classList.contains('btn-blue')) {
            btn.classList.replace('btn-blue', 'btn-orange');
        } else if (btn.classList.contains('btn-green-sm')) {
            btn.classList.replace('btn-green-sm', 'btn-orange-sm');
        }
    } else {
        if (btn.classList.contains('btn-orange')) {
            btn.classList.replace('btn-orange', 'btn-blue');
        } else if (btn.classList.contains('btn-orange-sm')) {
            btn.classList.replace('btn-orange-sm', 'btn-green-sm');
        }
    }
}

function formatPhoneNumber(e) {
    let val = e.target.value.replace(/\D/g, '');
    if (val.length > 11) val = val.substring(0, 11);

    let formatted = '';
    if (val.startsWith('02')) {
        if (val.length < 3) {
            formatted = val;
        } else if (val.length < 6) {
            formatted = val.substr(0, 2) + '-' + val.substr(2);
        } else if (val.length < 10) {
            formatted = val.substr(0, 2) + '-' + val.substr(2, 3) + '-' + val.substr(5);
        } else {
            formatted = val.substr(0, 2) + '-' + val.substr(2, 4) + '-' + val.substr(6);
        }
    } else {
        if (val.length < 4) {
            formatted = val;
        } else if (val.length < 7) {
            formatted = val.substr(0, 3) + '-' + val.substr(3);
        } else if (val.length < 11) {
            formatted = val.substr(0, 3) + '-' + val.substr(3, 3) + '-' + val.substr(6);
        } else {
            formatted = val.substr(0, 3) + '-' + val.substr(3, 4) + '-' + val.substr(7);
        }
    }
    e.target.value = formatted;
}

/* ==========================================================================
   3. 유지관리 물품 (Maintenance Items: PM/BM)
   ========================================================================== */
function addDetailItem() {
    if (!currentPath.equip) return alert('장비를 선택해주세요.');

    const maintType = document.querySelector('#maint-type-toggle .active').dataset.type;
    const content = document.getElementById('maint-content').value.trim();
    const date = document.getElementById('maint-date').value;
    const period = document.getElementById('maint-period').value;

    // 유효성 검사
    if (maintType === 'PM') {
        if (!content || !date || !period) return alert('PM은 내용, 날짜, 주기를 모두 입력해야 합니다.');
    } else {
        if (!content || !date) return alert('BM은 내용과 날짜를 입력해야 합니다.');
    }

    const key = `details_${currentPath.site}_${currentPath.equip}`;
    let data = JSON.parse(localStorage.getItem(key)) || { maint: [], logs: [], memo: "" };

    const newItem = {
        id: Date.now(),
        type: maintType,
        content: content,
        date: date,
        period: maintType === 'PM' ? period : null
    };

    data.maint.push(newItem);
    localStorage.setItem(key, JSON.stringify(data));
    addSystemLog('ADD_MAINTENANCE', currentPath.equip, `Type: ${maintType}, Content: ${content}`);

    // 입력창 초기화
    document.getElementById('maint-content').value = '';
    if (maintType === 'PM') document.getElementById('maint-period').value = '';

    renderDetails(); // 등록 후 화면 갱신
}

function renderDetails() {
    const key = `details_${currentPath.site}_${currentPath.equip}`;
    const data = JSON.parse(localStorage.getItem(key)) || { maint: [], logs: [], memo: "" };
    const maintBody = document.getElementById('maint-table-body');
    if (!maintBody) return;

    maintBody.innerHTML = '';

    data.maint.forEach(item => {
        const status = calculateStatus(item.type, item.date, item.period);
        const tr = document.createElement('tr');
        tr.id = `row-${item.id}`;
        tr.draggable = true;
        tr.dataset.id = item.id;
        tr.addEventListener('dragstart', () => tr.classList.add('dragging'));
        tr.addEventListener('dragend', () => {
            tr.classList.remove('dragging');
            handleMaintReorder();
        });

        tr.innerHTML = `
            <td><span class="badge ${(item.type || 'PM').toLowerCase()}">${item.type || 'PM'}</span></td>
            <td class="edit-content">${item.content}</td>
            <td class="edit-date">${item.date}</td>
            <td class="edit-period">${item.period ? item.period + '일' : '-'}</td>
            <td class="${status.class}">${status.text}</td>
            <td>
                <div class="manage-btns">
                    <button class="btn-edit" onclick="toggleEditRow(${item.id})">수정</button>
                    <button class="btn-del" onclick="deleteDetailItem(${item.id})">삭제</button>
                </div>
            </td>`;
        maintBody.appendChild(tr);
    });

    document.getElementById('maint-count').textContent = `항목: ${data.maint.length}건`;
}

function calculateStatus(type, start, period) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [y, m, d] = start.split('-').map(Number);
    const startDate = new Date(y, m - 1, d);
    const oneDay = 24 * 60 * 60 * 1000;

    if (type === 'PM') {
        const targetDate = new Date(startDate);
        targetDate.setDate(startDate.getDate() + parseInt(period || 0));
        const diffDays = Math.round((targetDate - today) / oneDay);

        if (diffDays > 7) return { text: `${diffDays}일 남음`, class: 'text-green' };
        if (diffDays > 0) return { text: `${diffDays}일 남음`, class: 'text-orange' };
        if (diffDays === 0) return { text: `오늘 점검일`, class: 'text-blue' };
        return { text: `${Math.abs(diffDays)}일 지남`, class: 'text-red' };
    } else {
        const diffDays = Math.round((today - startDate) / oneDay);
        return { text: `${diffDays < 0 ? 0 : diffDays}일 사용`, class: 'text-blue' };
    }
}

function deleteDetailItem(id) {
    if (!confirm('이 유지관리 내역을 삭제하시겠습니까?')) return;

    // 1. 현재 선택된 장비의 데이터 키 생성
    const key = `details_${currentPath.site}_${currentPath.equip}`;

    // 2. 데이터 가져오기
    let data = JSON.parse(localStorage.getItem(key));

    if (data && data.maint) {
        // 3. 해당 ID를 제외한 나머지 항목만 남김 (필터링)
        data.maint = data.maint.filter(item => item.id !== id);

        // 4. 변경된 데이터 저장
        localStorage.setItem(key, JSON.stringify(data));
        addSystemLog('DELETE_MAINTENANCE', currentPath.equip, `ID: ${id}`);

        // 5. 화면 즉시 갱신
        renderDetails();
    }
}

function toggleEditRow(id) {
    const row = document.getElementById(`row-${id}`);
    const editBtn = row.querySelector('.btn-edit');
    const isEditing = row.classList.contains('editing');

    const contentCell = row.querySelector('.edit-content');
    const dateCell = row.querySelector('.edit-date');
    const periodCell = row.querySelector('.edit-period');

    if (!isEditing) {
        // [수정 모드 시작]
        row.classList.add('editing');
        editBtn.textContent = '저장';
        editBtn.style.backgroundColor = '#238636';

        contentCell.contentEditable = "true";
        if (row.querySelector('.badge').textContent === 'PM') {
            periodCell.contentEditable = "true";
        }

        // 날짜 칸을 달력(Input)과 오늘 버튼으로 교체
        const currentDate = dateCell.textContent.trim();
        dateCell.innerHTML = `
            <div class="date-edit-wrapper">
                <input type="date" id="input-date-${id}" value="${currentDate}">
            </div>
        `;
        contentCell.focus();
    } else {
        // [데이터 저장]
        const newContent = contentCell.textContent.trim();
        const newDate = document.getElementById(`input-date-${id}`).value;
        const newPeriod = periodCell.textContent.replace('일', '').trim();

        if (!newDate) return alert('날짜를 선택해주세요.');

        updateRowData(id, newContent, newDate, newPeriod);

        row.classList.remove('editing');
        editBtn.textContent = '수정';
        editBtn.style.backgroundColor = '';

        renderDetails(); // 화면 갱신 시 다시 텍스트로 복구 및 재계산
    }
}

function updateRowData(id, content, date, period) {
    const key = `details_${currentPath.site}_${currentPath.equip}`;
    let data = JSON.parse(localStorage.getItem(key));
    const idx = data.maint.findIndex(item => item.id === id);

    if (idx > -1) {
        data.maint[idx].content = content;
        data.maint[idx].date = date;
        data.maint[idx].period = data.maint[idx].type === 'PM' ? (parseInt(period) || 0) : null;
        localStorage.setItem(key, JSON.stringify(data));
        addSystemLog('UPDATE_MAINTENANCE', currentPath.equip, `ID: ${id}, Content: ${content}`);
    }
}

function handleMaintReorder() {
    const key = `details_${currentPath.site}_${currentPath.equip}`;
    let data = JSON.parse(localStorage.getItem(key));
    if (!data || !data.maint) return;

    const rows = document.querySelectorAll('#maint-table-body tr');
    const newOrderIds = Array.from(rows).map(row => parseInt(row.dataset.id));

    const maintMap = new Map(data.maint.map(item => [item.id, item]));
    data.maint = newOrderIds.map(id => maintMap.get(id)).filter(item => item);

    localStorage.setItem(key, JSON.stringify(data));
}

/* ==========================================================================
   4. 점검 이력 및 메모 (Inspection Logs & Memo)
   ========================================================================== */
function addLogItem(e) {
    // 버튼이 form 내부에 있을 경우 페이지 리로드 방지
    if (e && typeof e.preventDefault === 'function') {
        e.preventDefault();
    }

    if (!currentPath.equip) return alert('장비를 먼저 선택해주세요.');

    // HTML 요소 안전하게 가져오기
    const dateInput = document.getElementById('log-date');
    const workerInput = document.getElementById('log-worker');

    if (!dateInput || !workerInput) return alert('입력창(ID: log-date 또는 log-worker)을 찾을 수 없습니다.');

    const date = dateInput.value;
    const typeBtn = document.querySelector('#log-type-toggle .active');
    const type = (typeBtn && typeBtn.dataset.type) ? typeBtn.dataset.type : 'PM';
    const worker = workerInput.value.trim();

    if (!date || !worker) return alert('날짜와 작업자를 모두 입력해주세요.');

    const key = `details_${currentPath.site}_${currentPath.equip}`;
    let data = JSON.parse(localStorage.getItem(key)) || { maint: [], logs: [], memo: "" };
    if (!data.logs) data.logs = []; // 기존 데이터 호환성 처리

    // 중복 검사: 동일 날짜에 동일 타입(PM/BM)이 있는지 확인
    if (data.logs.some(log => log.date === date && log.type === type)) {
        return alert(`해당 날짜(${date})에 이미 ${type} 점검 이력이 존재합니다.`);
    }

    // 새 점검 기록 객체 생성
    const newLog = {
        id: Date.now(), // 고유 식별자
        date: date,
        type: type,
        worker: worker,
        memo: "" // 상세 메모 초기값
    };

    data.logs.push(newLog);
    localStorage.setItem(key, JSON.stringify(data));
    addSystemLog('ADD_LOG', currentPath.equip, `Date: ${date}, Worker: ${worker}`);

    // 입력창 초기화 및 리스트 갱신
    workerInput.value = '';
    renderLogs();
    console.log("점검 일지 기록 완료");
}

function renderLogs() {
    const key = `details_${currentPath.site}_${currentPath.equip}`;
    const data = JSON.parse(localStorage.getItem(key)) || { maint: [], logs: [], memo: "" };
    if (!data.logs) data.logs = []; // 기존 데이터 호환성 처리
    const logBody = document.getElementById('log-table-body');

    if (!logBody) {
        console.warn('테이블 본문(ID: log-table-body)을 찾을 수 없습니다.');
        return;
    }

    // 1. 최신순 정렬
    let sortedLogs = data.logs.sort((a, b) => {
        if (b.date !== a.date) {
            return b.date.localeCompare(a.date); // 점검일 기준 내림차순 (최신 날짜 먼저)
        }
        return b.id - a.id; // 날짜가 같으면 등록순
    });

    // 2. 검색 필터 적용
    const searchInput = document.getElementById('log-search');
    if (searchInput) {
        const keyword = searchInput.value.trim().toLowerCase();
        if (keyword) {
            sortedLogs = sortedLogs.filter(log =>
                (log.worker && log.worker.toLowerCase().includes(keyword)) ||
                (log.date && log.date.includes(keyword)) ||
                (log.memo && log.memo.toLowerCase().includes(keyword))
            );
        }
    }

    logBody.innerHTML = sortedLogs.map(log => `
        <tr id="log-row-${log.id}" onclick="selectLog(${log.id})" class="${selectedLogId === log.id ? 'active-log' : ''}">
            <td>${log.date}</td>
            <td><span class="badge ${(log.type || 'PM').toLowerCase()}">${log.type || 'PM'}</span></td>
            <td>${log.worker}</td>
            <td>
                <button class="btn-del-sm" onclick="event.stopPropagation(); deleteLogItem(${log.id});">✕</button>
            </td>
        </tr>
    `).join('');
}

function selectLog(id) {
    // 다른 로그 선택 시 저장되지 않은 메모 확인
    if (selectedLogId !== null) {
        const memoInput = document.getElementById('device-memo');
        if (memoInput && memoInput.value !== originalMemo) {
            return alert('작성 중인 메모가 저장되지 않았습니다. 저장 버튼을 눌러주세요.');
        }
    }

    selectedLogId = id; // 전역 변수에 현재 선택된 ID 저장

    // UI: 선택된 행 강조 스타일 적용
    document.querySelectorAll('#log-table-body tr').forEach(tr => tr.classList.remove('active-log'));
    const targetRow = document.getElementById(`log-row-${id}`);
    if (targetRow) targetRow.classList.add('active-log');

    // 해당 로그의 메모 데이터 불러오기
    const key = `details_${currentPath.site}_${currentPath.equip}`;
    const data = JSON.parse(localStorage.getItem(key));
    const logItem = data.logs.find(l => l.id === id);

    if (logItem) {
        const memo = logItem.memo || "";
        document.getElementById('device-memo').value = memo;
        originalMemo = memo; // 원본 저장

        // 버튼 상태 초기화 (녹색)
        const memoBtn = document.getElementById('memo-save-btn');
        if (memoBtn) {
            memoBtn.classList.remove('btn-orange-sm', 'btn-blue-sm');
            memoBtn.classList.add('btn-green-sm');
        }

        document.getElementById('device-memo').focus();
    }
}

function saveMemo() {
    if (!selectedLogId) return alert('메모를 기록할 항목을 왼쪽 리스트에서 먼저 선택해주세요.');

    const memoContent = document.getElementById('device-memo').value;
    const key = `details_${currentPath.site}_${currentPath.equip}`;
    let data = JSON.parse(localStorage.getItem(key));

    const logIdx = data.logs.findIndex(l => l.id === selectedLogId);
    if (logIdx > -1) {
        data.logs[logIdx].memo = memoContent; // 메모 업데이트
        localStorage.setItem(key, JSON.stringify(data));
        addSystemLog('UPDATE_MEMO', currentPath.equip, `LogID: ${selectedLogId}`);

        originalMemo = memoContent; // 원본 업데이트

        // 버튼 상태 초기화 (녹색)
        const memoBtn = document.getElementById('memo-save-btn');
        if (memoBtn) {
            memoBtn.classList.remove('btn-orange-sm');
            memoBtn.classList.add('btn-green-sm');
        }

    }
}

function deleteLogItem(id) {
    if (!confirm('이 기록을 삭제하시겠습니까?')) return;

    const key = `details_${currentPath.site}_${currentPath.equip}`;
    let data = JSON.parse(localStorage.getItem(key));

    if (!data || !data.logs) return; // 데이터 안전장치
    data.logs = data.logs.filter(l => l.id !== id);
    localStorage.setItem(key, JSON.stringify(data));
    addSystemLog('DELETE_LOG', currentPath.equip, `ID: ${id}`);

    if (selectedLogId === id) {
        selectedLogId = null;
        document.getElementById('device-memo').value = '';
        originalMemo = "";

        const memoBtn = document.getElementById('memo-save-btn');
        if (memoBtn) {
            memoBtn.classList.remove('btn-orange-sm', 'btn-blue-sm');
            memoBtn.classList.add('btn-green-sm');
        }
    }
    renderLogs();
}