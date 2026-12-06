/* ============================================================
   TACTICAL AGENT SCRIPT — v6.0
   ============================================================ */
const firebaseConfig = {
    apiKey: "AIzaSyCjTn-hyUdZGiDHsy5_ijYu6KQCYMElsTI",
    authDomain: "casinorewards-95502.firebaseapp.com",
    databaseURL: "https://casinorewards-95502-default-rtdb.firebaseio.com",
    projectId: "casinorewards-95502",
    storageBucket: "casinorewards-95502.firebasestorage.app",
    messagingSenderId: "768311187647",
    appId: "1:768311187647:web:e26e8a5134a003ef634e0a"
};

if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let globalFirewallActive = false;
let banProtocolEnabled = false;
let currentUserData = [];
let bannedUsersData = [];
let activeVerifications = {};
let deleteModeState = 0;
let selectedUsers = [];
let devSortState = 0;
let SYSTEM_VERSION = 1;
let linkMonitorData = {};
let linkMonitorListener = null;
let pendingDeleteLinkKey = null;
let pendingDeployLinks = [];
let currentDeployedUrl = '';
let scanTimeout = null;
let deviceCache = {};

/* UTILS */
function formatShortTime(ts) {
    if (!ts) return '---';
    const d = new Date(ts);
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    let h = d.getHours(), m = d.getMinutes().toString().padStart(2, '0'), ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    if (sameDay) return h + ':' + m + ' ' + ampm;
    return String(d.getMonth()+1).padStart(2,'0') + '/' + String(d.getDate()).padStart(2,'0') + ' ' + h + ':' + m;
}

function showToast(message, type) {
    const old = document.getElementById('toast');
    if (old) old.remove();
    const toast = document.createElement('div');
    toast.id = 'toast';
    const color = type === 'success' ? 'var(--accent-green)' : 'var(--accent-red)';
    toast.style.cssText = 'position:fixed;top:20px;right:20px;padding:12px 18px;background:#0a0f17;border:1px solid ' + color + ';border-radius:4px;color:' + color + ';font-family:var(--font-mono);font-size:12px;z-index:99999;box-shadow:0 8px 24px rgba(0,0,0,0.5);';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

/* THEME & FIREWALL */
function applyTheme(day) {
    document.body.setAttribute('data-theme', day ? 'day' : 'night');
    const indicator = document.getElementById('themeIndicator');
    if (indicator) {
        indicator.innerHTML = day ? '<svg class="icon"><use href="#i-sun"/></svg><span>DAY</span>' : '<svg class="icon"><use href="#i-moon"/></svg><span>NIGHT</span>';
    }
}

async function toggleFirewall() {
    if (!globalFirewallActive) {
        if (!confirm('🔥 ACTIVATE GLOBAL FIREWALL?')) return;
        await db.ref('admin/globalFirewall').set({ active: true, timestamp: Date.now() });
        globalFirewallActive = true; applyTheme(true); updateFirewallUI();
    } else {
        if (!confirm('🌙 DEACTIVATE GLOBAL FIREWALL?')) return;
        await db.ref('admin/globalFirewall').set({ active: false, timestamp: Date.now() });
        globalFirewallActive = false; applyTheme(false); updateFirewallUI();
    }
}

function updateFirewallUI() {
    const btn = document.getElementById('firewallToggleBtn');
    const statusMsg = document.getElementById('firewallStatusMsg');
    if (!btn) return;
    if (globalFirewallActive) {
        btn.className = 'firewall-btn firewall-on';
        btn.innerHTML = '<svg class="icon"><use href="#i-sun"/></svg><span>FIREWALL ON</span>';
        if (statusMsg) statusMsg.textContent = '☀️ Day mode — verification required';
    } else {
        btn.className = 'firewall-btn firewall-off';
        btn.innerHTML = '<svg class="icon"><use href="#i-moon"/></svg><span>FIREWALL OFF</span>';
        if (statusMsg) statusMsg.textContent = '🌙 Night mode — normal claiming';
    }
}

async function checkGlobalFirewallStatus() {
    try {
        const snap = await db.ref('admin/globalFirewall').once('value');
        globalFirewallActive = !!(snap.val() && snap.val().active === true);
        applyTheme(globalFirewallActive); updateFirewallUI();
    } catch (e) {}
}

/* SYSTEM VERSION */
async function checkSystemVersion() {
    try {
        const snap = await db.ref('admin/systemVersion').once('value');
        let v = 1; const data = snap.val();
        if (data) v = typeof data === 'number' ? data : (data.version || 1);
        SYSTEM_VERSION = (v === 2) ? 2 : 1;
    } catch (e) { SYSTEM_VERSION = 1; }
    applyVersionUI();
}

function applyVersionUI() {
    const b1 = document.getElementById('versionBtn1'), b2 = document.getElementById('versionBtn2');
    if (b1) b1.classList.toggle('is-active', SYSTEM_VERSION === 1);
    if (b2) b2.classList.toggle('is-active', SYSTEM_VERSION === 2);
    
    const msg = document.getElementById('versionStatusMsg');
    if (msg) msg.textContent = SYSTEM_VERSION === 2 ? '⚙️ Version II — Shared link' : '⚙️ Version I — First-come, first-served';
    
    renderLinkMonitorBody();
}

async function setSystemVersion(v) {
    if (v === SYSTEM_VERSION) return;
    SYSTEM_VERSION = v; applyVersionUI();
    await db.ref('admin/systemVersion').set({ version: v, updatedAt: Date.now() });
}

/* DEPLOY */
async function deploy() {
    const input = document.getElementById('links');
    const v = input.value.trim();
    if (!v) { alert('⚠️ Enter at least one link'); return; }
    const links = v.split('\n').map(u => u.trim()).filter(Boolean);
    if (!links.length) return;

    if (SYSTEM_VERSION === 2) {
        openDeployNumPopup(links);
    } else {
        links.forEach(url => db.ref('links').push({ url: url, status: 'available', user: 'NONE', createdAt: Date.now(), linkNumber: 0, version: 1 }));
        input.value = '';
        alert('✅ Link(s) deployed (Version I)');
    }
}

async function openDeployNumPopup(links) {
    pendingDeployLinks = links;
    let usedNumbers = new Set();
    try {
        const snap = await db.ref('links').once('value');
        Object.values(snap.val() || {}).forEach(d => { if (d && d.linkNumber > 0) usedNumbers.add(d.linkNumber); });
    } catch (e) {}

    let nextAvailable = 1;
    while (usedNumbers.has(nextAvailable)) nextAvailable++;

    const input = document.getElementById('deployNumInput');
    input.value = '';
    input.placeholder = 'Enter number (e.g. ' + nextAvailable + ')';
    document.getElementById('deployNumError').textContent = '';
    document.getElementById('deployNumPreview').innerHTML = '';
    document.getElementById('deployNumPopup').style.display = 'flex';
    setTimeout(() => input.focus(), 100);
}

function closeDeployNumPopup() {
    document.getElementById('deployNumPopup').style.display = 'none';
    pendingDeployLinks = [];
}

async function confirmDeployWithNumber() {
    const input = document.getElementById('deployNumInput');
    const startNum = parseInt(input.value.trim(), 10);
    if (isNaN(startNum) || startNum <= 0) { document.getElementById('deployNumError').textContent = 'Invalid number'; return; }

    let nextNum = startNum;
    for (const url of pendingDeployLinks) {
        const newRef = db.ref('links').push();
        await newRef.set({ url: url, status: 'available', user: 'NONE', createdAt: Date.now(), linkNumber: nextNum, version: 2, users: {} });
        nextNum++;
    }
    document.getElementById('links').value = '';
    closeDeployNumPopup();
    showToast('✅ ' + pendingDeployLinks.length + ' link(s) deployed', 'success');
}

/* LINK MONITOR */
function renderLinkMonitorBody() {
    const tbody = document.getElementById('linkData'); if (!tbody) return;
    if (SYSTEM_VERSION === 1) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-hint">V1 MODE ACTIVE</td></tr>'; return;
    }
    const arr = Object.entries(linkMonitorData).map(([k, v]) => ({ key: k, data: v, createdAt: v.createdAt || 0, isPinned: v.isPinned })).sort((a, b) => { if (a.isPinned && !b.isPinned) return -1; if (!a.isPinned && b.isPinned) return 1; return a.createdAt - b.createdAt; });
    const activeKey = arr.length ? arr[0].key : null;
    tbody.innerHTML = '';
    arr.forEach(({ key, data, isPinned }) => {
        const num = data.linkNumber || 0; const isActive = key === activeKey;
        const usersMap = data.users || {};
        let userCellInner = Object.keys(usersMap).length === 0 ? '<span class="lm-users-none">— NONE —</span>' : '<div class="lm-users-wrap">' + Object.entries(usersMap).sort((a,b)=>b[1]-a[1]).map(([phone, ts]) => '<div class="lm-user-row"><span class="lm-user-phone">' + phone + '</span><span class="lm-user-time"><svg class="icon"><use href="#i-clock"/></svg>' + formatShortTime(ts) + '</span></div>').join('') + '</div>';
        let statusBadge = data.status === 'error_link' ? '<span style="color:var(--accent-red);font-size:10px;margin-left:4px;">[ERR]</span>' : (data.status === 'claimed' ? '<span style="color:var(--accent-amber);font-size:10px;margin-left:4px;">[CLM]</span>' : '');
        if (isPinned) statusBadge += '<span style="color:var(--accent-green);font-size:10px;margin-left:4px;">[PIN]</span>';
        tbody.innerHTML += '<tr><td class="lm-linknum-cell"><span class="lm-linknum-badge' + (isActive ? ' is-active' : '') + '" data-linkkey="' + key + '">' + (isActive ? '<span class="lm-linknum-dot"></span>' : '') + '#' + num + ' ' + statusBadge + '</span></td><td class="lm-user-cell">' + userCellInner + '</td><td class="lm-action-cell"><button class="lm-del-btn" data-linkkey="' + key + '"><svg class="icon"><use href="#i-trash"/></svg></button></td></tr>';
    });
    tbody.querySelectorAll('.lm-linknum-badge, .lm-del-btn').forEach(el => el.addEventListener('click', function() { const k = this.getAttribute('data-linkkey'); if (k) openDeleteLinkPopup(k); }));
}

function attachLinkMonitorListener() {
    if (linkMonitorListener) db.ref('links').off('value', linkMonitorListener);
    linkMonitorListener = db.ref('links').on('value', snap => {
        linkMonitorData = snap.val() || {};
        renderLinkMonitorBody();
    });
}

/* DELETE LINK POPUP & MINI BROWSER */
async function openDeleteLinkPopup(key) {
    pendingDeleteLinkKey = key;
    const data = linkMonitorData[key]; if (!data) return;
    currentDeployedUrl = data.url || '---';
    document.getElementById('deleteLinkNum').textContent = '#' + (data.linkNumber || 0);
    document.getElementById('deleteLinkStatus').textContent = data.status === 'error_link' ? 'ERROR LINK' : (data.status === 'claimed' ? 'CLAIMED' : 'ACTIVE');
    document.getElementById('deleteLinkUsers').textContent = Object.keys(data.users || {}).length;
    
    document.getElementById('miniDashboardWrap').style.display = 'none';
    document.getElementById('miniBrowserFrame').src = 'about:blank';
    document.getElementById('viewLinkBtn').classList.remove('is-active');
    document.getElementById('pinLinkBtn').classList.toggle('is-pinned', !!data.isPinned);
    
    document.getElementById('deleteLinkPopup').style.display = 'flex';
}

function closeDeleteLinkPopup() {
    document.getElementById('deleteLinkPopup').style.display = 'none';
    document.getElementById('miniBrowserFrame').src = 'about:blank';
    if (scanTimeout) clearTimeout(scanTimeout);
    pendingDeleteLinkKey = null;
}

async function confirmDeleteLink() {
    if (!pendingDeleteLinkKey) return;
    await db.ref('links/' + pendingDeleteLinkKey).remove();
    closeDeleteLinkPopup();
}

async function toggleLinkPriority() {
    if (!pendingDeleteLinkKey) return;
    const isPinned = !linkMonitorData[pendingDeleteLinkKey].isPinned;
    await db.ref('links/' + pendingDeleteLinkKey).update({ isPinned: isPinned });
    document.getElementById('pinLinkBtn').classList.toggle('is-pinned', isPinned);
}

/* DIRECT PREVIEW & AUTO-SCANNER (FIXED REGEX LOGIC) */
function toggleMiniDashboard() {
    const wrap = document.getElementById('miniDashboardWrap');
    if (wrap.style.display === 'none') {
        wrap.style.display = 'flex';
        startAutoScan();
    } else {
        wrap.style.display = 'none';
        document.getElementById('miniBrowserFrame').src = 'about:blank';
        if (scanTimeout) clearTimeout(scanTimeout);
    }
}

function startAutoScan() {
    const frame = document.getElementById('miniBrowserFrame');
    const statusBar = document.getElementById('scanStatusText');
    const progressBar = document.getElementById('scanProgressBar');
    const urlText = document.getElementById('miniBrowserUrlText');
    
    if (!currentDeployedUrl || currentDeployedUrl === '---') return;

    urlText.textContent = currentDeployedUrl;
    statusBar.className = 'scan-status-text';
    statusBar.innerHTML = '<svg class="icon icon-xs"><use href="#i-clock"/></svg> INITIATING DEEP SCAN...';
    progressBar.className = 'scan-progress-bar';
    progressBar.style.width = '0%';

    // Direct load agad
    frame.src = currentDeployedUrl;
    
    let timeLeft = 60;
    
    const interval = setInterval(() => {
        timeLeft--;
        progressBar.style.width = (((60 - timeLeft) / 60) * 100) + '%';
        const mins = Math.floor(timeLeft / 60);
        const secs = timeLeft % 60;
        statusBar.innerHTML = `<svg class="icon icon-xs"><use href="#i-clock"/></svg> ANALYZING TARGET [ ${mins}:${String(secs).padStart(2, '0')} ]`;

        if (timeLeft <= 0) {
            clearInterval(interval);
            try {
                const frameDoc = frame.contentDocument || frame.contentWindow.document;
                if (!frameDoc) throw new Error('Access Denied');
                
                // ✅ REGEX LOGIC (Case-Insensitive at kahit may space breaks)
                const bodyText = frameDoc.body ? frameDoc.body.textContent.toLowerCase() : '';
                const targetWord = "qr with the qr scanner"; 
                const isFound = new RegExp(targetWord.replace(/\s+/g, '\\s+'), 'i').test(bodyText);

                if (isFound) {
                    statusBar.className = 'scan-status-text success';
                    statusBar.innerHTML = '<svg class="icon icon-xs"><use href="#i-check"/></svg> TARGET MATCH FOUND: CLAIMED';
                    progressBar.className = 'scan-progress-bar success';
                    progressBar.style.width = '100%';
                    db.ref('links/' + pendingDeleteLinkKey).update({ status: 'claimed', scannedAt: Date.now() });
                    document.getElementById('deleteLinkStatus').textContent = 'CLAIMED';
                } else {
                    throw new Error('Word not found');
                }
            } catch (error) {
                statusBar.className = 'scan-status-text error';
                statusBar.innerHTML = '<svg class="icon icon-xs"><use href="#i-warn"/></svg> SCAN FAILED: ERROR LINK';
                progressBar.className = 'scan-progress-bar error';
                progressBar.style.width = '100%';
                db.ref('links/' + pendingDeleteLinkKey).update({ status: 'error_link', scannedAt: Date.now() });
                document.getElementById('deleteLinkStatus').textContent = 'ERROR LINK';
            }
        }
    }, 1000);
}

function copyDeployedLink(btn) {
    if (!currentDeployedUrl || currentDeployedUrl === '---') return;
    const done = () => {
        btn.classList.add('copied');
        const originalSvg = btn.innerHTML;
        btn.innerHTML = '<svg class="icon icon-xs"><use href="#i-check"/></svg>';
        setTimeout(() => { btn.innerHTML = originalSvg; btn.classList.remove('copied'); }, 1500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(currentDeployedUrl).then(done).catch(() => {});
    }
}

/* INIT */
document.addEventListener('DOMContentLoaded', async function() {
    await checkSystemVersion();
    attachLinkMonitorListener();
    checkGlobalFirewallStatus();
});
