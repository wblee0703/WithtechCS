/* ==========================================================================
   1. 전역 변수 및 데이터 관리 (Global State)
   ========================================================================== */
let storageData = JSON.parse(localStorage.getItem('withtech_data')) || {};
let currentPath = { site: '', equip: '' };
let selectedLogId = null;
let originalMemo = "";
let originalSetupData = null;

const setupInputIds = [
    'DeviceID-cust-equip-name', 'DeviceID-building', 'DeviceID-floor', 'DeviceID-detail-loc',
    'DeviceID-manager', 'DeviceID-contact', 'DeviceID-email',
    'DeviceID-cust-manager', 'DeviceID-cust-contact', 'DeviceID-cust-email'
];

// [서버 동기화 로직] localStorage 변경 시 서버로 자동 전송
const originalSetItem = localStorage.setItem;
const originalRemoveItem = localStorage.removeItem;

function saveAllToServer() {
    const allData = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        // 동기화할 키 필터링 (withtech_data, details_*, user_accounts, system_logs)
        if (key === 'withtech_data' || key.startsWith('details_') || key === 'user_accounts' || key === 'system_logs') {
            try {
                allData[key] = JSON.parse(localStorage.getItem(key));
            } catch (e) {
                allData[key] = localStorage.getItem(key);
            }
        }
    }

    fetch('/api/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(allData)
    }).catch(err => console.error('Server sync failed:', err));
}

localStorage.setItem = function(key, value) {
    originalSetItem.call(this, key, value);
    if (key === 'withtech_data' || key.startsWith('details_') || key === 'user_accounts' || key === 'system_logs') {
        saveAllToServer();
    }
};

localStorage.removeItem = function(key) {
    originalRemoveItem.call(this, key);
    if (key === 'withtech_data' || key.startsWith('details_') || key === 'user_accounts' || key === 'system_logs') {
        saveAllToServer();
    }
};

function saveData() {
    localStorage.setItem('withtech_data', JSON.stringify(storageData));
}

/* ==========================================================================
   2. 초기화 및 이벤트 리스너 (Initialization)
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
    // 서버에서 데이터 가져오기
    fetch('/api/data')
        .then(response => {
            if (!response.ok) throw new Error('Network response was not ok');
            return response.json();
        })
        .then(data => {
            // 서버 데이터를 localStorage에 반영
            Object.keys(data).forEach(key => {
                originalSetItem.call(localStorage, key, JSON.stringify(data[key]));
            });
            // 전역 변수 갱신
            storageData = JSON.parse(localStorage.getItem('withtech_data')) || {};
            initializeApp();
        })
        .catch(err => {
            console.error('Failed to load data from server:', err);
            initializeApp(); // 실패 시 로컬 데이터로 진행
        });
});

function initializeApp() {
    // 2-1. 초기 설정
    initAccounts();
    // 2-2. 로그인 및 사용자 관리 이벤트
    setupAuthEvents();
    // 2-3. 페이지별 접근 제어
    if (!handlePageAccess()) return;
    // 2-4. UI 초기화
    checkLoginStatus();
    renderSites();
    setupSidebarEvents();
    setupDataManagementEvents();
    setupResizers();
    // 2-5. URL 파라미터 처리
    restoreLastState();
    // [중요] 데이터 로드 완료 상태 표시
    window.isDataLoaded = true;
    // 데이터 로드 완료 이벤트 발생 (index.js 등에서 감지)
    window.dispatchEvent(new Event('DataLoaded'));
}

function setupAuthEvents() {
    const btnLoginLogout = document.getElementById('btn-login-logout');
    const btnLoginSubmit = document.getElementById('btn-login-submit');
    const loginIdInput = document.getElementById('login-id');
    const loginPwInput = document.getElementById('login-pw');
    const btnUserSettings = document.getElementById('btn-user-settings');
    const btnCloseUserModal = document.getElementById('btn-close-user-modal');
    const userModal = document.getElementById('user-modal');
    const btnAddUser = document.getElementById('btn-add-user');
    const btnChangePw = document.getElementById('btn-change-pw');

    if (btnUserSettings) btnUserSettings.addEventListener('click', openUserModal);
    if (btnCloseUserModal) btnCloseUserModal.addEventListener('click', closeUserModal);
    if (userModal) userModal.addEventListener('click', (e) => { if (e.target === userModal) closeUserModal(); });
    if (btnAddUser) btnAddUser.addEventListener('click', addNewUser);
    if (btnChangePw) btnChangePw.addEventListener('click', changePassword);

    if (btnLoginLogout) btnLoginLogout.addEventListener('click', handleLoginLogoutClick);
    if (btnLoginSubmit) btnLoginSubmit.addEventListener('click', () => attemptLogin(loginIdInput.value, loginPwInput.value, 'Modal'));
    if (loginPwInput) {
        loginPwInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') attemptLogin(loginIdInput.value, loginPwInput.value, 'Modal'); });
    }
}

function handlePageAccess() {
    const isLoggedIn = sessionStorage.getItem('isLoggedIn') === 'true';
    const homeLoginContainer = document.getElementById('home-login-container');

    if (homeLoginContainer) {
        // [HOME 화면]
        if (isLoggedIn) {
            document.getElementById('home-login-container').style.display = 'none';
            document.getElementById('home-welcome-container').style.display = 'flex';
            updateHomeDashboard();
        } else {
            document.getElementById('home-login-container').style.display = 'flex';
            document.getElementById('home-welcome-container').style.display = 'none';
        }

        const homeLoginBtn = document.getElementById('home-login-btn');
        const homeLoginId = document.getElementById('home-login-id');
        const homeLoginPw = document.getElementById('home-login-pw');

        if (homeLoginBtn) homeLoginBtn.addEventListener('click', () => attemptLogin(homeLoginId.value, homeLoginPw.value, 'HOME'));
        const homeLogoutBtn = document.getElementById('home-logout-btn');
        if (homeLogoutBtn) homeLogoutBtn.addEventListener('click', () => {
            if (confirm('로그아웃 하시겠습니까?')) {
                sessionStorage.clear();
                location.reload();
            }
        });
        if (homeLoginPw) homeLoginPw.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') attemptLogin(homeLoginId.value, homeLoginPw.value, 'HOME');
        });

        checkLoginStatus();
        return false; // HOME에서는 여기서 스크립트 종료
    }

    // [그 외 페이지]
    if (!isLoggedIn) {
        alert('로그인이 필요한 서비스입니다.');
        window.location.href = 'index.html';
        return false;
    }
    return true;
}

function setupSidebarEvents() {
    // 사이드바 추가/검색/편집 이벤트
    const siteInput = document.getElementById('site-input');
    const siteAddBtn = document.getElementById('site-add-btn');
    if (siteAddBtn) {
        siteAddBtn.onclick = () => {
            const val = siteInput.value.trim();
            if (val && !storageData[val]) {
                storageData[val] = [];
                saveData();
                addSystemLog('ADD_SITE', val);
                renderSites();
                siteInput.value = '';
            }
        };
        siteInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') siteAddBtn.click(); });
    }

    const siteSettingBtn = document.getElementById('site-setting-btn');
    if (siteSettingBtn) {
        siteSettingBtn.addEventListener('click', () => {
            document.getElementById('site-list').classList.toggle('edit-active');
            siteSettingBtn.classList.toggle('active');
        });
    }

    const equipSettingBtn = document.getElementById('equip-setting-btn');
    if (equipSettingBtn) {
        equipSettingBtn.addEventListener('click', () => {
            document.getElementById('equip-list').classList.toggle('edit-active');
            equipSettingBtn.classList.toggle('active');
        });
    }

    const equipInput = document.getElementById('equip-input');
    const equipModelInput = document.getElementById('equip-model-input');
    const equipAddBtn = document.getElementById('equip-add-btn');

    if (equipAddBtn) {
        equipAddBtn.onclick = () => {
            const activeSiteLi = document.querySelector('#site-list li.active');
            if (!activeSiteLi) return alert('사업장을 먼저 선택해주세요.');

            const siteName = activeSiteLi.querySelector('.item-text').textContent.trim();
            const equipVal = equipInput.value.trim();
            const equipModelVal = equipModelInput ? equipModelInput.value.trim() : '';

            if (equipVal) {
                const fullEquipName = equipModelVal ? `${equipVal}::${equipModelVal}` : equipVal;
                if (!storageData[siteName]) storageData[siteName] = [];
                if (storageData[siteName].includes(fullEquipName)) return alert('이미 존재하는 장비(Serial No.)입니다.');

                storageData[siteName].push(fullEquipName);
                saveData();

                const key = `details_${siteName}_${fullEquipName}`;
                const initData = { maint: [], logs: [], memo: "", setup: { model: equipModelVal } };
                localStorage.setItem(key, JSON.stringify(initData));

                addSystemLog('ADD_EQUIP', fullEquipName, `Site: ${siteName}`);
                renderEquips(siteName);
                equipInput.value = '';
                if (equipModelInput) equipModelInput.value = '';
                equipInput.focus();
            }
        };
        equipInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') equipAddBtn.click(); });
        if (equipModelInput) equipModelInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') equipAddBtn.click(); });
    }

    // 검색 및 드래그 앤 드롭
    const siteSearch = document.getElementById('site-search');
    const equipSearch = document.getElementById('equip-search');
    if (siteSearch) siteSearch.addEventListener('input', (e) => filterList('site-list', e.target.value));
    if (equipSearch) equipSearch.addEventListener('input', (e) => filterList('equip-list', e.target.value));

    const siteListEl = document.getElementById('site-list');
    const equipListEl = document.getElementById('equip-list');
    [siteListEl, equipListEl].forEach(list => {
        if (list) {
            list.addEventListener('dragover', e => {
                e.preventDefault();
                const afterElement = getDragAfterElement(list, e.clientY, 'li:not(.dragging)');
                const draggable = document.querySelector('.dragging');
                if (draggable && afterElement == null) list.appendChild(draggable);
                else if (draggable) list.insertBefore(draggable, afterElement);
            });
        }
    });
}

function setupDataManagementEvents() {
    const btnExport = document.getElementById('btn-export');
    const btnImport = document.getElementById('btn-import');
    const fileImport = document.getElementById('file-import');
    if (btnExport) btnExport.addEventListener('click', exportData);
    if (btnImport) btnImport.addEventListener('click', () => fileImport.click());
    if (fileImport) fileImport.addEventListener('change', importData);

    const btnViewLogs = document.getElementById('btn-view-logs');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const btnClearLogs = document.getElementById('btn-clear-logs');
    const logModal = document.getElementById('log-modal');

    if (btnViewLogs) {
        btnViewLogs.addEventListener('click', (e) => { e.preventDefault(); openLogModal(); });
    }
    if (btnCloseModal) {
        btnCloseModal.addEventListener('click', (e) => { e.preventDefault(); closeLogModal(); });
    }
    if (btnClearLogs) {
        btnClearLogs.addEventListener('click', (e) => { e.preventDefault(); clearSystemLogs(); });
    }
    if (logModal) {
        logModal.addEventListener('click', (e) => { if (e.target === logModal) closeLogModal(); });
    }
}

function setupResizers() {
    const resizer = document.getElementById('sidebar-resizer');
    const sidebar = document.querySelector('.dashboard-sidebar');
    if (resizer && sidebar) {
        let isResizing = false;
        resizer.addEventListener('mousedown', () => { isResizing = true; document.body.style.cursor = 'col-resize'; resizer.classList.add('resizing'); });
        document.addEventListener('mousemove', (e) => {
            if (!isResizing) return;
            const newWidth = e.clientX - sidebar.getBoundingClientRect().left;
            if (newWidth > 300 && newWidth < 600) sidebar.style.width = `${newWidth}px`;
        });
        document.addEventListener('mouseup', () => { isResizing = false; document.body.style.cursor = 'default'; resizer.classList.remove('resizing'); });
    }
}

function restoreLastState() {
    const urlParams = new URLSearchParams(window.location.search);
    let siteToSelect = urlParams.get('site');
    let equipToSelect = urlParams.get('equip');

    // URL 파라미터가 없으면 마지막 저장된 상태 확인
    if (!siteToSelect || !equipToSelect) {
        try {
            const lastState = sessionStorage.getItem('lastSelectedPath');
            if (lastState) {
                const parsed = JSON.parse(lastState);
                siteToSelect = parsed.site;
                equipToSelect = parsed.equip;
            }
        } catch (e) { console.error(e); }
    }

    if (siteToSelect && equipToSelect) {
        setTimeout(() => {
            const siteItems = document.querySelectorAll('#site-list .item-text');
            const targetSiteLi = Array.from(siteItems).find(span => span.textContent.trim() === siteToSelect)?.parentElement;
            if (targetSiteLi) {
                targetSiteLi.click();
                setTimeout(() => {
                    // ID에 특수문자가 있을 수 있으므로 이스케이프 처리
                    const safeId = equipToSelect.replace(/"/g, '\\"');
                    const targetEquipLi = document.querySelector(`#equip-list li[data-id="${safeId}"]`);
                    if (targetEquipLi) targetEquipLi.click();
                }, 100);
            }
        }, 100);
    }
}

/* ==========================================================================
   3. 인증 및 사용자 관리 (Authentication)
   ========================================================================== */
function initAccounts() {
    const accounts = localStorage.getItem('user_accounts');
    if (!accounts) {
        const defaultAccounts = [
            { id: 'admin', pw: '1234', role: 'admin' },
            { id: 'user', pw: '1234', role: 'user' }
        ];
        localStorage.setItem('user_accounts', JSON.stringify(defaultAccounts));
    }
}

function checkLoginStatus() {
    const isLoggedIn = sessionStorage.getItem('isLoggedIn') === 'true';
    const role = sessionStorage.getItem('userRole');
    const userId = sessionStorage.getItem('userId');

    const loginModal = document.getElementById('login-modal');
    const userInfo = document.getElementById('user-info');
    const btnLoginLogout = document.getElementById('btn-login-logout');
    const btnUserSettings = document.getElementById('btn-user-settings');
    const dashboardWrapper = document.querySelector('.dashboard-wrapper');
    const homeLoginContainer = document.getElementById('home-login-container');

    if (isLoggedIn) {
        if (loginModal) loginModal.style.display = 'none';
        if (userInfo) {
            userInfo.textContent = `${userId} (${role === 'admin' ? '관리자' : '일반'})`;
            userInfo.style.display = 'inline';
        }
        if (btnLoginLogout) {
            btnLoginLogout.textContent = '로그아웃';
            btnLoginLogout.classList.replace('btn-blue', 'btn-gray');
        }
        if (btnUserSettings) btnUserSettings.style.display = 'inline-block';
        if (dashboardWrapper) dashboardWrapper.style.filter = 'none';
        document.body.classList.remove('role-admin', 'role-user');
        document.body.classList.add(`role-${role}`);
    } else {
        if (loginModal && !homeLoginContainer) loginModal.style.display = 'flex';
        if (userInfo) userInfo.style.display = 'none';
        if (btnLoginLogout) {
            btnLoginLogout.textContent = '로그인';
            btnLoginLogout.classList.replace('btn-gray', 'btn-blue');
        }
        if (btnUserSettings) btnUserSettings.style.display = 'none';
        document.body.classList.remove('role-admin', 'role-user');
    }
}

function handleLoginLogoutClick() {
    const isLoggedIn = sessionStorage.getItem('isLoggedIn') === 'true';
    if (isLoggedIn) {
        if (confirm('로그아웃 하시겠습니까?')) {
            sessionStorage.clear();
            location.reload();
        }
    } else {
        const homeLoginId = document.getElementById('home-login-id');
        if (homeLoginId) {
            homeLoginId.focus();
        } else {
            checkLoginStatus();
        }
    }
}

function attemptLogin(id, pw, context) {
    const accounts = JSON.parse(localStorage.getItem('user_accounts')) || [];
    const account = accounts.find(acc => acc.id === id && acc.pw === pw);

    if (account) {
        sessionStorage.setItem('isLoggedIn', 'true');
        sessionStorage.setItem('userId', account.id);
        sessionStorage.setItem('userRole', account.role);
        addSystemLog('LOGIN', account.id, `로그인 성공 (${context})`);

        const homeLoginContainer = document.getElementById('home-login-container');
        if (homeLoginContainer) {
            document.getElementById('home-login-container').style.display = 'none';
            document.getElementById('home-welcome-container').style.display = 'flex';
            updateHomeDashboard();
            checkLoginStatus();
        } else {
            location.reload();
        }
    } else {
        alert('아이디 또는 비밀번호가 올바르지 않습니다.');
    }
}

function openUserModal() {
    const modal = document.getElementById('user-modal');
    const adminPanel = document.getElementById('admin-panel');
    const role = sessionStorage.getItem('userRole');

    if (modal) {
        modal.style.display = 'flex';
        if (adminPanel) {
            adminPanel.style.display = (role === 'admin') ? 'block' : 'none';
        }
    }
}

function closeUserModal() {
    const modal = document.getElementById('user-modal');
    if (modal) modal.style.display = 'none';
    ['new-user-id', 'new-user-pw', 'change-pw-current', 'change-pw-new'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
}

function addNewUser() {
    const id = document.getElementById('new-user-id').value.trim();
    const pw = document.getElementById('new-user-pw').value.trim();
    const role = document.getElementById('new-user-role').value;

    if (!id || !pw) return alert('아이디와 비밀번호를 입력해주세요.');
    const accounts = JSON.parse(localStorage.getItem('user_accounts')) || [];
    if (accounts.some(acc => acc.id === id)) return alert('이미 존재하는 아이디입니다.');

    accounts.push({ id, pw, role });
    localStorage.setItem('user_accounts', JSON.stringify(accounts));
    addSystemLog('ADD_USER', id, `Role: ${role}`);
    alert('계정이 추가되었습니다.');
    document.getElementById('new-user-id').value = '';
    document.getElementById('new-user-pw').value = '';
}

function changePassword() {
    const currentPw = document.getElementById('change-pw-current').value;
    const newPw = document.getElementById('change-pw-new').value;
    const userId = sessionStorage.getItem('userId');

    if (!currentPw || !newPw) return alert('현재 비밀번호와 새 비밀번호를 입력해주세요.');
    const accounts = JSON.parse(localStorage.getItem('user_accounts')) || [];
    const idx = accounts.findIndex(acc => acc.id === userId);

    if (idx === -1) return alert('계정 정보를 찾을 수 없습니다.');
    if (accounts[idx].pw !== currentPw) return alert('현재 비밀번호가 일치하지 않습니다.');

    accounts[idx].pw = newPw;
    localStorage.setItem('user_accounts', JSON.stringify(accounts));
    addSystemLog('CHANGE_PW', userId, '비밀번호 변경');
    alert('비밀번호가 변경되었습니다.');
    closeUserModal();
}


/* ==========================================================================
   4. 사이드바 및 리스트 관리 (Sidebar & List)
   ========================================================================== */
function renderSites() {
    const list = document.getElementById('site-list');
    if (!list) return;
    list.innerHTML = '';

    Object.keys(storageData).forEach(name => {
        const li = createListItem(name, name, 'site', (selectedSite) => {
            const equipSection = document.getElementById('equip-section');
            const eInput = document.getElementById('equip-input');
            const eModelInput = document.getElementById('equip-model-input');
            const eBtn = document.getElementById('equip-add-btn');

            equipSection.classList.remove('disabled');
            eInput.disabled = false;
            if (eModelInput) eModelInput.disabled = false;
            eBtn.disabled = false;

            renderEquips(selectedSite);
        });
        list.appendChild(li);
    });

    const searchInput = document.getElementById('site-search');
    if (searchInput && searchInput.value) {
        filterList('site-list', searchInput.value);
    }

    const countEl = document.getElementById('site-count');
    if (countEl) countEl.textContent = Object.keys(storageData).length;
}

function renderEquips(siteName) {
    const list = document.getElementById('equip-list');
    if (!list) return;
    list.innerHTML = '';

    if (storageData[siteName]) {
        storageData[siteName].forEach(name => {
            const key = `details_${siteName}_${name}`;
            const detailData = JSON.parse(localStorage.getItem(key)) || {};
            const custEquipName = (detailData.setup && detailData.setup.custEquipName) ? detailData.setup.custEquipName : '';

            const parts = name.split('::');
            const equipName = parts[0];
            const modelName = parts.length > 1 ? parts[1] : '';
            const displaySubText = modelName ? `/ ${modelName}` : '';

            const li = createListItem(name, equipName, 'equip', (selectedEquip) => {
                onEquipClick(siteName, selectedEquip);
            }, displaySubText);

            li.dataset.custName = custEquipName;
            list.appendChild(li);
        });
    }

    const searchInput = document.getElementById('equip-search');
    if (searchInput && searchInput.value) {
        filterList('equip-list', searchInput.value);
    }

    const countEl = document.getElementById('equip-count');
    if (countEl) {
        countEl.textContent = storageData[siteName] ? storageData[siteName].length : 0;
    }
}

function createListItem(id, text, type, onSelect, subText = '') {
    const li = document.createElement('li');
    li.dataset.id = id;
    li.draggable = true;

    li.addEventListener('dragstart', () => {
        li.classList.add('dragging');
    });
    li.addEventListener('dragend', () => {
        li.classList.remove('dragging');
        handleReorder(type);
    });

    li.innerHTML = `
        <div class="item-wrapper">
            <span class="item-text" contenteditable="false">${text}</span>
            ${subText ? `<span class="item-subtext">${subText}</span>` : ''}
        </div>
        <span class="icons">
            <span class="edit-btn">✏️</span>
            <span class="del-btn">✕</span>
        </span>
    `;

    const textSpan = li.querySelector('.item-text');
    const editBtn = li.querySelector('.edit-btn');

    editBtn.onclick = (e) => {
        e.stopPropagation();
        const isEditing = li.classList.contains('editing-mode');

        if (!isEditing) {
            li.draggable = false;
            editBtn.textContent = '✅';
            li.classList.add('editing-mode');

            if (type === 'equip') {
                const parts = id.split('::');
                const currentName = parts[0];
                const currentModel = parts.length > 1 ? parts[1] : '';

                const wrapper = li.querySelector('.item-wrapper');
                wrapper.innerHTML = `
                    <input type="text" class="edit-name-input" value="${currentName}" style="width: 100px;">
                    <input type="text" class="edit-model-input" value="${currentModel}" placeholder="Serial No." style="width: 80px;">
                `;

                const nameInput = wrapper.querySelector('.edit-name-input');
                const modelInput = wrapper.querySelector('.edit-model-input');

                nameInput.focus();

                [nameInput, modelInput].forEach(input => {
                    input.onclick = (ev) => ev.stopPropagation();
                    input.onkeypress = (ev) => {
                        if (ev.key === 'Enter') finalizeEdit();
                    };
                });
            } else {
                textSpan.contentEditable = true;
                textSpan.focus();
            }
        } else {
            finalizeEdit();
        }
    };

    function finalizeEdit() {
        li.draggable = true;
        editBtn.textContent = '✏️';
        li.classList.remove('editing-mode');

        let newId = id;

        if (type === 'equip') {
            const wrapper = li.querySelector('.item-wrapper');
            const nameInput = wrapper.querySelector('.edit-name-input');
            const modelInput = wrapper.querySelector('.edit-model-input');

            if (nameInput) {
                const newName = nameInput.value.trim();
                const newModel = modelInput.value.trim();
                if (newName) {
                    newId = newModel ? `${newName}::${newModel}` : newName;
                }
            }
        } else {
            textSpan.contentEditable = false;
            const newName = textSpan.textContent.trim();
            if (newName) newId = newName;
        }

        if (newId && newId !== id) {
            handleRename(id, newId, type);
            addSystemLog('RENAME_ITEM', id, `New Name: ${newId}, Type: ${type}`);
        } else {
            if (type === 'equip') {
                const activeSiteLi = document.querySelector('#site-list li.active');
                if (activeSiteLi) {
                    const siteName = activeSiteLi.querySelector('.item-text').textContent.trim();
                    renderEquips(siteName);
                }
            } else {
                textSpan.textContent = text;
            }
        }
    }

    textSpan.onkeypress = (e) => { if (e.key === 'Enter') { e.preventDefault(); finalizeEdit(); } };
    textSpan.onblur = () => { if (textSpan.contentEditable === 'true') finalizeEdit(); };

    li.querySelector('.del-btn').onclick = (e) => {
        e.stopPropagation();
        if (confirm(`'${text}' 항목을 삭제하시겠습니까?`)) {
            if (type === 'site') {
                delete storageData[id];
                addSystemLog('DELETE_SITE', id);
                renderSites();
                document.getElementById('equip-list').innerHTML = '';
            } else {
                const activeSiteLi = document.querySelector('#site-list li.active');
                const siteName = activeSiteLi.querySelector('.item-text').textContent.trim();
                storageData[siteName] = storageData[siteName].filter(i => i !== id);
                addSystemLog('DELETE_EQUIP', id, `Site: ${siteName}`);
                renderEquips(siteName);
            }
            saveData();
        }
    };

    li.onclick = () => {
        if (!checkUnsavedChanges()) return;
        li.parentElement.querySelectorAll('li').forEach(i => i.classList.remove('active'));
        li.classList.add('active');
        onSelect(id);
    };

    return li;
}

function filterList(listId, keyword) {
    const list = document.getElementById(listId);
    if (!list) return;
    const items = list.querySelectorAll('li');
    const key = keyword.toLowerCase();

    items.forEach(item => {
        const text = item.querySelector('.item-text').textContent.toLowerCase();
        const subText = item.querySelector('.item-subtext') ? item.querySelector('.item-subtext').textContent.toLowerCase() : '';
        const custName = item.dataset.custName ? item.dataset.custName.toLowerCase() : '';

        if (text.includes(key) || subText.includes(key) || custName.includes(key)) {
            item.style.display = '';
        } else {
            item.style.display = 'none';
        }
    });
}

function handleRename(oldName, newName, type) {
    if (type === 'site') {
        if (storageData[newName]) {
            alert('이미 존재하는 이름입니다.');
            renderSites();
            return;
        }
        storageData[newName] = storageData[oldName];
        delete storageData[oldName];

        const oldPrefix = `details_${oldName}_`;
        const newPrefix = `details_${newName}_`;

        Object.keys(localStorage).forEach(key => {
            if (key.startsWith(oldPrefix)) {
                const suffix = key.substring(oldPrefix.length);
                const newKey = newPrefix + suffix;
                localStorage.setItem(newKey, localStorage.getItem(key));
                localStorage.removeItem(key);
            }
        });

        saveData();
        renderSites();
    } else if (type === 'equip') {
        const activeSiteLi = document.querySelector('#site-list li.active');
        if (!activeSiteLi) return;
        const siteName = activeSiteLi.querySelector('.item-text').textContent.trim();

        if (storageData[siteName].includes(newName)) {
            alert('이미 존재하는 이름입니다.');
            renderEquips(siteName);
            return;
        }

        const idx = storageData[siteName].indexOf(oldName);
        if (idx !== -1) storageData[siteName][idx] = newName;

        const oldKey = `details_${siteName}_${oldName}`;
        const newKey = `details_${siteName}_${newName}`;
        const data = localStorage.getItem(oldKey);
        if (data) {
            localStorage.setItem(newKey, data);
            const parsedData = JSON.parse(data);
            if (!parsedData.setup) parsedData.setup = {};
            const parts = newName.split('::');
            parsedData.setup.model = parts.length > 1 ? parts[1] : '';
            localStorage.setItem(newKey, JSON.stringify(parsedData));
            localStorage.removeItem(oldKey);
        }

        saveData();
        renderEquips(siteName);

        if (currentPath.site === siteName && currentPath.equip === oldName) {
            onEquipClick(siteName, newName);
        }
    }
}

function getDragAfterElement(container, y, selector) {
    const draggableElements = [...container.querySelectorAll(selector)];

    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset) {
            return { offset: offset, element: child };
        } else {
            return closest;
        }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function handleReorder(type) {
    if (type === 'site') {
        const newOrder = {};
        document.querySelectorAll('#site-list .item-text').forEach(span => {
            const key = span.textContent.trim();
            if (storageData[key]) newOrder[key] = storageData[key];
        });
        storageData = newOrder;
        saveData();
    } else if (type === 'equip') {
        const activeSiteLi = document.querySelector('#site-list li.active');
        if (!activeSiteLi) return;
        const siteName = activeSiteLi.querySelector('.item-text').textContent.trim();

        const newEquips = [];
        document.querySelectorAll('#equip-list .item-text').forEach(span => newEquips.push(span.textContent.trim()));

        if (storageData[siteName]) {
            storageData[siteName] = newEquips;
            saveData();
        }
    }
}

/* ==========================================================================
   4. 상세 화면 오케스트레이션 (Detail View)
   ========================================================================== */
function onEquipClick(site, equip) {
    currentPath = { site, equip };

    // 마지막 선택 상태 저장 (페이지 이동 후 복원용)
    sessionStorage.setItem('lastSelectedPath', JSON.stringify(currentPath));

    const detailWindow = document.getElementById('detail-window');
    detailWindow.classList.remove('disabled');
    detailWindow.querySelector('.placeholder-view').style.display = 'none';
    detailWindow.querySelector('.detail-content').style.display = 'flex';

    const nameParts = equip.split('::');
    const displayEquipName = nameParts[0];
    const displaySerialNo = nameParts.length > 1 ? nameParts[1] : '';

    const pathText = displaySerialNo ? `📍 ${site} > ${displayEquipName} > ${displaySerialNo}` : `📍 ${site} > ${displayEquipName}`;
    document.getElementById('current-path').textContent = pathText;

    // 장비 변경 시 선택된 로그 및 메모 초기화
    selectedLogId = null;
    originalMemo = "";
    const memoInput = document.getElementById('device-memo');
    if (memoInput) memoInput.value = "";
    const memoBtn = document.getElementById('memo-save-btn');
    if (memoBtn) {
        memoBtn.classList.remove('btn-orange-sm', 'btn-blue-sm');
        memoBtn.classList.add('btn-green-sm');
    }

    // 마스터 정보 로드 (공통)
    const EquipNameInput = document.getElementById('DeviceID-equip-name');
    if (EquipNameInput) {
        const key = `details_${site}_${equip}`;
        const data = JSON.parse(localStorage.getItem(key)) || {};
        const setup = data.setup || {};
        const parts = equip.split('::');

        document.getElementById('DeviceID-site-name').value = site || '';
        document.getElementById('DeviceID-equip-name').value = parts[0] || '';
        document.getElementById('DeviceID-serial-no').value = (parts.length > 1 ? parts[1] : '');
        document.getElementById('DeviceID-cust-equip-name').value = setup.custEquipName || '';
        document.getElementById('DeviceID-building').value = setup.building || '';
        document.getElementById('DeviceID-floor').value = setup.floor || '';
        document.getElementById('DeviceID-detail-loc').value = setup.detailLoc || '';
        document.getElementById('DeviceID-manager').value = setup.manager || '';
        document.getElementById('DeviceID-contact').value = setup.contact || '';
        document.getElementById('DeviceID-email').value = setup.email || '';
        document.getElementById('DeviceID-cust-manager').value = setup.custManager || '';
        document.getElementById('DeviceID-cust-contact').value = setup.custContact || '';
        document.getElementById('DeviceID-cust-email').value = setup.custEmail || '';

        originalSetupData = getCurrentSetupData();
        if (typeof updateSetupSaveBtnState === 'function') updateSetupSaveBtnState();
    }

    // 페이지별 렌더링 함수 호출
    if (typeof renderDetails === 'function') renderDetails();
    if (typeof renderLogs === 'function') renderLogs();
    if (typeof renderParts === 'function') renderParts();
}

function getCurrentSetupData() {
    const data = {};
    setupInputIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) data[id] = el.value;
    });
    return data;
}

function hasUnsavedSetupChanges() {
    if (!originalSetupData) return false;
    const currentData = getCurrentSetupData();
    return setupInputIds.some(id => currentData[id] !== originalSetupData[id]);
}

function checkUnsavedChanges() {
    if (hasUnsavedSetupChanges()) {
        return confirm('장비 마스터 정보에 저장되지 않은 변경사항이 있습니다. 저장하지 않고 이동하시겠습니까?');
    }
    return true;
}

/* ==========================================================================
   7. 데이터 관리 및 시스템 로그 (Data & Logs)
   ========================================================================== */
function exportData() {
    const allData = {};
    const mainData = localStorage.getItem('withtech_data');
    if (mainData) allData['withtech_data'] = JSON.parse(mainData);
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith('details_')) allData[key] = JSON.parse(localStorage.getItem(key));
    }
    const blob = new Blob([JSON.stringify(allData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maintenance_backup_${new Date().toISOString().slice(0, 10).replace(/-/g, "")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addSystemLog('BACKUP_EXPORT', 'System', '데이터 백업 저장');
}

function importData(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const importedData = JSON.parse(e.target.result);
            if (!confirm('현재 데이터를 모두 덮어쓰고 백업 파일로 복원하시겠습니까?\n(주의: 복원 후 기존 데이터는 사라집니다.)')) {
                event.target.value = ''; return;
            }
            Object.keys(importedData).forEach(key => {
                if (key === 'withtech_data' || key.startsWith('details_')) localStorage.setItem(key, JSON.stringify(importedData[key]));
            });
            addSystemLog('BACKUP_IMPORT', 'System', '데이터 복원 완료');
            alert('데이터 복원이 완료되었습니다.');
            location.reload();
        } catch (err) { alert('올바르지 않은 백업 파일입니다.'); console.error(err); }
    };
    reader.readAsText(file);
}

function addSystemLog(action, target, details = "") {
    const logs = JSON.parse(localStorage.getItem('system_logs')) || [];
    logs.push({ timestamp: new Date().toISOString(), action: action, target: target, details: details });
    localStorage.setItem('system_logs', JSON.stringify(logs));
}

function openLogModal() {
    const modal = document.getElementById('log-modal');
    if (modal) { modal.style.display = 'flex'; renderSystemLogs(); }
}

function closeLogModal() {
    const modal = document.getElementById('log-modal');
    if (modal) modal.style.display = 'none';
}

function renderSystemLogs() {
    const logs = JSON.parse(localStorage.getItem('system_logs')) || [];
    const tbody = document.getElementById('system-log-body');
    if (!tbody) return;

    if (logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 20px; color: #8b949e;">로그 내역이 없습니다.</td></tr>';
        return;
    }

    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    tbody.innerHTML = logs.map(log => `<tr><td>${new Date(log.timestamp).toLocaleString()}</td><td><span class="badge pm" style="background: #30363d;">${log.action}</span></td><td>${log.target}</td><td>${log.details}</td></tr>`).join('');
}

function clearSystemLogs() {
    if (confirm('모든 시스템 로그를 삭제하시겠습니까?')) {
        localStorage.removeItem('system_logs');
        renderSystemLogs();
    }
}
