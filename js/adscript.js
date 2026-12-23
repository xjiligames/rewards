/* ============================================================
   C.I.A. ADMIN — adscript.js v8.1 (LAZ/STVN Name Selection)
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

/* ============================================================
   STATE
   ============================================================ */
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
let pendingDeployName = null;        // ✅ NEW: 'LAZ' | 'STVN' | null
let currentDeployedUrl = '';
let deviceCache = {};
let v1VerificationListener = null;
let v1TimerInterval = null;
let firewallListener = null;
let versionListener = null;
let banProtocolListener = null;
let linksDetailListener = null;
let lastRenderHash = '';

/* ============================================================
   UTILITIES
   ============================================================ */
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
function formatDate(ts) { if (!ts) return '---'; const d = new Date(ts); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
function escapeHtml(text) { if (!text) return ''; const div = document.createElement('div'); div.textContent = text; return div.innerHTML; }
function formatVerificationTime(timestamp) {
    if (!timestamp) return '---';
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    if (minutes < 1) return seconds + 's ago';
    if (minutes < 60) return minutes + 'm ago';
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + 'h ago';
    const date = new Date(timestamp);
    let h = date.getHours(), m = date.getMinutes().toString().padStart(2, '0'), ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + m + ' ' + ampm;
}
function showToast(message, type) {
    const old = document.getElementById('toast'); if (old) old.remove();
    const toast = document.createElement('div'); toast.id = 'toast';
    const color = type === 'success' ? 'var(--success)' : 'var(--danger)';
    const soft = type === 'success' ? 'var(--success-soft)' : 'var(--danger-soft)';
    toast.style.cssText = 'position:fixed;top:20px;right:20px;padding:12px 18px;background:' + soft + ';border:1px solid ' + color + ';border-radius:10px;color:' + color + ';font-family:var(--font-mono);font-size:11px;font-weight:700;z-index:99999;box-shadow:0 8px 24px rgba(0,0,0,0.3);animation:slideDown 0.3s ease;';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}
function copyToClipboard(text, btn) {
    const done = () => { const original = btn.innerHTML; btn.innerHTML = '<svg class="icon icon-xs"><use href="#i-check"/></svg>'; btn.classList.add('copied'); setTimeout(() => { btn.innerHTML = original; btn.classList.remove('copied'); }, 1200); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done)); } else { fallbackCopy(text, done); }
}
function fallbackCopy(text, done) { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} document.body.removeChild(ta); }

/* ✅ Assigned name badge helper */
function buildAssignedBadge(name) {
    if (!name) return '';
    const cls = name === 'LAZ' ? 'laz' : (name === 'STVN' ? 'stvn' : '');
    if (!cls) return '';
    return '<span class="assigned-badge ' + cls + '">' + escapeHtml(name) + '</span>';
}

/* ============================================================
   THEME & FIREWALL (REALTIME)
   ============================================================ */
function applyTheme(day) {
    document.body.setAttribute('data-theme', day ? 'day' : 'night');
    const indicator = document.getElementById('themeIndicator');
    if (indicator) indicator.innerHTML = day ? '<svg class="icon"><use href="#i-sun"/></svg><span>DAY</span>' : '<svg class="icon"><use href="#i-moon"/></svg><span>NIGHT</span>';
}
function startFirewallListener() {
    if (firewallListener) db.ref('admin/globalFirewall').off('value', firewallListener);
    firewallListener = db.ref('admin/globalFirewall').on('value', function(snap) {
        const data = snap.val();
        globalFirewallActive = !!(data && data.active === true);
        applyTheme(globalFirewallActive);
        updateFirewallUI();
    });
}
function updateFirewallUI() {
    const btn = document.getElementById('firewallToggleBtn'); const statusMsg = document.getElementById('firewallStatusMsg'); if (!btn) return;
    if (globalFirewallActive) {
        btn.className = 'firewall-btn firewall-on';
        btn.innerHTML = '<svg class="icon icon-xs"><use href="#i-sun"/></svg><span>FIREWALL ON</span>';
        if (statusMsg) statusMsg.textContent = '☀️ Day mode — verification required';
    } else {
        btn.className = 'firewall-btn firewall-off';
        btn.innerHTML = '<svg class="icon icon-xs"><use href="#i-moon"/></svg><span>FIREWALL OFF</span>';
        if (statusMsg) statusMsg.textContent = '🌙 Night mode — normal claiming';
    }
}
async function toggleFirewall() {
    if (!globalFirewallActive) {
        if (!confirm('🔥 ACTIVATE GLOBAL FIREWALL?')) return;
        await db.ref('admin/globalFirewall').set({ active: true, timestamp: Date.now() });
        showToast('🔥 FIREWALL ACTIVATED', 'success');
    } else {
        if (!confirm('🌙 DEACTIVATE GLOBAL FIREWALL?')) return;
        await db.ref('admin/globalFirewall').set({ active: false, timestamp: Date.now() });
        showToast('🌙 FIREWALL DEACTIVATED', 'success');
    }
}

/* ============================================================
   VERSION (REALTIME)
   ============================================================ */
function startVersionListener() {
    if (versionListener) db.ref('admin/systemVersion').off('value', versionListener);
    versionListener = db.ref('admin/systemVersion').on('value', function(snap) {
        const data = snap.val();
        let v = 1; if (data) v = typeof data === 'number' ? data : (data.version || 1);
        SYSTEM_VERSION = (v === 2) ? 2 : 1;
        applyVersionUI();
    });
}
function applyVersionUI() {
    const b1 = document.getElementById('versionBtn1'), b2 = document.getElementById('versionBtn2');
    if (b1) b1.classList.toggle('is-active', SYSTEM_VERSION === 1);
    if (b2) b2.classList.toggle('is-active', SYSTEM_VERSION === 2);
    const msg = document.getElementById('versionStatusMsg');
    if (msg) msg.textContent = SYSTEM_VERSION === 2 ? '⚙️ Version II — Shared link' : '⚙️ Version I — First-come, first-served';
    const stackSection = document.getElementById('linkStackSection');
    if (stackSection) stackSection.style.display = (SYSTEM_VERSION === 2) ? 'block' : 'none';
    renderLinkMonitorHeader();
    renderLinkMonitorBody();
    renderLinkStack();
}
async function setSystemVersion(v) {
    if (v === SYSTEM_VERSION) return;
    SYSTEM_VERSION = v; applyVersionUI();
    try {
        await db.ref('admin/systemVersion').set({ version: v, updatedAt: Date.now() });
        showToast('✅ Switched to Version ' + (v === 1 ? 'I' : 'II'), 'success');
        if (v === 2) { syncActiveLinkNumber(); } else { db.ref('admin/activeLinkNumber').remove().catch(() => {}); }
    } catch (e) { showToast('❌ Failed', 'error'); }
}

/* ============================================================
   BAN PROTOCOL (REALTIME)
   ============================================================ */
function startBanProtocolListener() {
    if (banProtocolListener) db.ref('admin/banProtocolEnabled').off('value', banProtocolListener);
    banProtocolListener = db.ref('admin/banProtocolEnabled').on('value', function(snap) {
        const data = snap.val();
        banProtocolEnabled = !!(data && data.enabled === true);
        const banToggle = document.getElementById('banToggle');
        if (banToggle) { banToggle.checked = banProtocolEnabled; updateToggleText(banToggle, banProtocolEnabled); }
        updateBanStatusBanner(banProtocolEnabled);
    });
}
function updateToggleText(input, enabled) { const label = input.parentElement.querySelector('.toggle-text'); if (label) label.textContent = enabled ? 'ON' : 'OFF'; }
function updateBanStatusBanner(enabled) { const banner = document.getElementById('banStatusBanner'); const text = document.getElementById('banStatusText'); if (!banner || !text) return; if (enabled) { banner.classList.remove('is-off'); banner.classList.add('is-on'); text.textContent = 'Ban system is ENABLED'; } else { banner.classList.remove('is-on'); banner.classList.add('is-off'); text.textContent = 'Ban system is DISABLED'; } }

/* ============================================================
   SYNC ACTIVE LINK
   ============================================================ */
async function syncActiveLinkNumber() {
    try {
        const snap = await db.ref('links').once('value');
        const links = snap.val() || {};
        const entries = Object.entries(links).filter(([k, v]) => v && v.url && v.status !== 'error_link').sort((a, b) => {
            if (a[1].isPinned && !b[1].isPinned) return -1;
            if (!a[1].isPinned && b[1].isPinned) return 1;
            return (a[1].createdAt || 0) - (b[1].createdAt || 0);
        });
        if (entries.length === 0) { await db.ref('admin/activeLinkNumber').remove(); return; }
        const first = entries[0];
        await db.ref('admin/activeLinkNumber').set({ linkNumber: first[1].linkNumber || 0, version: 2, key: first[0], updatedAt: Date.now() });
    } catch (e) {}
}

/* ============================================================
   DEPLOY
   ============================================================ */
async function deploy() {
    const input = document.getElementById('links');
    const v = input.value.trim();
    if (!v) { alert('⚠️ Enter at least one link'); return; }
    const links = v.split('\n').map(u => u.trim()).filter(Boolean);
    if (!links.length) return;
    if (SYSTEM_VERSION === 2) { openDeployNumPopup(links); }
    else {
        links.forEach(url => { db.ref('links').push({ url: url, status: 'available', user: 'NONE', createdAt: Date.now(), linkNumber: 0, version: 1, claimedAt: null, claimedBy: null }); });
        input.value = '';
        showToast('✅ ' + links.length + ' link(s) deployed (V1)', 'success');
    }
}

async function openDeployNumPopup(links) {
    pendingDeployLinks = links;
    pendingDeployName = null;

    let usedNumbers = new Set();
    try {
        const snap = await db.ref('links').once('value');
        Object.values(snap.val() || {}).forEach(d => { if (d && typeof d.linkNumber === 'number' && d.linkNumber > 0) usedNumbers.add(d.linkNumber); });
    } catch (e) {}

    let nextAvailable = 1; while (usedNumbers.has(nextAvailable)) nextAvailable++;

    const input = document.getElementById('deployNumInput');
    input.value = ''; input.placeholder = nextAvailable;

    const errEl = document.getElementById('deployNumError');
    if (errEl) errEl.classList.remove('show');

    resetDeployNameChoices();
    updateDeployNumPreview();

    document.getElementById('deployNumPopup').style.display = 'flex';
    setTimeout(() => input.focus(), 100);
    input.oninput = updateDeployNumPreview;
    input.onkeypress = (e) => { if (e.key === 'Enter') { e.preventDefault(); confirmDeployWithNumber(); } };
}

function closeDeployNumPopup() {
    document.getElementById('deployNumPopup').style.display = 'none';
    pendingDeployLinks = [];
    pendingDeployName = null;
    resetDeployNameChoices();
}

/* ✅ NAME SELECTION */
function resetDeployNameChoices() {
    pendingDeployName = null;
    document.querySelectorAll('#deployNameChoices .ln-name-choice').forEach(btn => btn.classList.remove('is-selected'));
    const err = document.getElementById('deployNameError');
    if (err) { err.textContent = ''; err.classList.remove('show'); }
}
function selectDeployName(name) {
    if (name !== 'LAZ' && name !== 'STVN') return;
    pendingDeployName = name;
    document.querySelectorAll('#deployNameChoices .ln-name-choice').forEach(btn => {
        btn.classList.toggle('is-selected', btn.dataset.name === name);
    });
    const err = document.getElementById('deployNameError');
    if (err) { err.textContent = ''; err.classList.remove('show'); }
}

function updateDeployNumPreview() {
    const input = document.getElementById('deployNumInput');
    const preview = document.getElementById('deployNumPreview');
    const errEl = document.getElementById('deployNumError');
    if (!preview) return;
    const raw = input.value.trim();
    let startNum = 0;
    if (raw !== '') {
        const parsed = parseInt(raw, 10);
        if (isNaN(parsed) || parsed <= 0) { preview.innerHTML = ''; errEl.textContent = 'Invalid number.'; errEl.classList.add('show'); return; }
        startNum = parsed;
    } else {
        const used = new Set(); Object.values(linkMonitorData || {}).forEach(d => { if (d && d.linkNumber > 0) used.add(d.linkNumber); });
        let next = 1; while (used.has(next)) next++; startNum = next;
    }
    const usedNumbers = new Set();
    Object.values(linkMonitorData || {}).forEach(d => { if (d && d.linkNumber > 0) usedNumbers.add(d.linkNumber); });
    let html = '', hasConflict = false;
    for (let i = 0; i < pendingDeployLinks.length; i++) {
        const num = startNum + i; const conflict = usedNumbers.has(num);
        if (conflict) hasConflict = true;
        html += '<span class="ln-chip' + (conflict ? ' is-conflict' : '') + '">#' + num + (conflict ? ' ⚠' : '') + '</span>';
    }
    preview.innerHTML = html;
    if (hasConflict) { errEl.textContent = '⚠️ Some numbers are already in use.'; errEl.classList.add('show'); }
    else { errEl.classList.remove('show'); }
}

async function confirmDeployWithNumber() {
    const input = document.getElementById('deployNumInput');
    const raw = input.value.trim();
    const errEl = document.getElementById('deployNumError');
    const nameErrEl = document.getElementById('deployNameError');

    // ✅ Validate name selection
    if (!pendingDeployName) {
        if (nameErrEl) { nameErrEl.textContent = '⚠️ Select LAZ or STVN first.'; nameErrEl.classList.add('show'); }
        return;
    }

    let startNum = 0;
    if (raw !== '') {
        const parsed = parseInt(raw, 10);
        if (isNaN(parsed) || parsed <= 0) { errEl.textContent = '⚠️ Invalid.'; errEl.classList.add('show'); return; }
        startNum = parsed;
    }

    const usedNumbers = new Set();
    Object.values(linkMonitorData || {}).forEach(d => { if (d && d.linkNumber > 0) usedNumbers.add(d.linkNumber); });

    if (startNum > 0) {
        const conflicts = [];
        for (let i = 0; i < pendingDeployLinks.length; i++) { if (usedNumbers.has(startNum + i)) conflicts.push(startNum + i); }
        if (conflicts.length) { errEl.textContent = '⚠️ Used: ' + conflicts.join(', '); errEl.classList.add('show'); return; }
    }

    let nextNum = startNum > 0 ? startNum : 1; while (usedNumbers.has(nextNum)) nextNum++;

    const assignedName = pendingDeployName;   // ✅ capture bago mag-reset
    const deployed = [];
    for (const url of pendingDeployLinks) {
        while (usedNumbers.has(nextNum)) nextNum++;
        const num = nextNum; nextNum++; usedNumbers.add(num);
        const newRef = db.ref('links').push();
        await newRef.set({
            url: url,
            status: 'available',
            user: 'NONE',
            createdAt: Date.now(),
            linkNumber: num,
            version: 2,
            users: {},
            assignedTo: assignedName   // ✅ LAZ | STVN
        });
        deployed.push({ linkNumber: num, url: url, key: newRef.key, assignedTo: assignedName });
    }

    document.getElementById('links').value = '';
    closeDeployNumPopup();
    showToast('✅ ' + deployed.length + ' link(s) deployed to ' + assignedName, 'success');
    if (SYSTEM_VERSION === 2) { syncActiveLinkNumber(); }
}

/* ============================================================
   LINK MONITOR
   ============================================================ */
function renderLinkMonitorHeader() {
    const head = document.getElementById('linkMonitorHead'); if (!head) return;
    if (SYSTEM_VERSION === 2) {
        head.innerHTML = '<th style="text-align:center;width:70px;">LINK#</th><th>USER</th><th class="action-col" style="width:56px;">ACTION</th>';
        head.classList.add('link-monitor-v2');
    } else {
        head.innerHTML = '<th>STATUS</th><th>USER</th><th class="action-col">ACTIONS</th>';
        head.classList.remove('link-monitor-v2');
    }
}
function renderLinkMonitorBody() {
    const tbody = document.getElementById('linkData'); if (!tbody) return;
    const links = linkMonitorData || {};
    if (Object.keys(links).length === 0) { tbody.innerHTML = '<tr><td colspan="3" class="empty-hint">No links deployed yet</td></tr>'; return; }
    if (SYSTEM_VERSION === 2) renderLinkMonitorBodyV2(tbody, links); else renderLinkMonitorBodyV1(tbody, links);
}
function renderLinkMonitorBodyV1(tbody, links) {
    tbody.innerHTML = '';
    const arr = Object.entries(links).filter(([k, v]) => v && v.version === 1).sort((a, b) => (a[1].createdAt || 0) - (b[1].createdAt || 0));
    if (arr.length === 0) { tbody.innerHTML = '<tr><td colspan="3" class="empty-hint">No V1 links deployed</td></tr>'; return; }
    arr.forEach(([key, data]) => {
        const isAvail = data.status === 'available'; const isClaimed = data.status === 'claimed';
        let statusClass = 'available'; let statusLabel = 'AVAILABLE';
        if (isClaimed) { statusClass = 'used'; statusLabel = 'CLAIMED'; }
        const userDisplay = (data.user === 'NONE' || !data.user) ? '---' : data.user;
        const actionButtons = '<div class="link-actions"><button class="btn-icon" onclick="reuseLink(\'' + key + '\')" title="Reuse"><svg class="icon icon-xs"><use href="#i-clock"/></svg></button><button class="btn-icon btn-icon-danger" onclick="deleteLink(\'' + key + '\')" title="Delete"><svg class="icon icon-xs"><use href="#i-trash"/></svg></button></div>';
        tbody.innerHTML += '<tr><td><span class="link-status ' + statusClass + '"><span class="dot"></span>' + statusLabel + '</span></td><td class="cell-phone">' + userDisplay + '</td><td class="action-col">' + actionButtons + '</td></tr>';
    });
}
function renderLinkMonitorBodyV2(tbody, links) {
    const arr = Object.entries(links).filter(([k, v]) => v && v.version === 2).map(([k, v]) => ({ key: k, data: v, createdAt: v.createdAt || 0, isPinned: v.isPinned })).sort((a, b) => { if (a.isPinned && !b.isPinned) return -1; if (!a.isPinned && b.isPinned) return 1; return a.createdAt - b.createdAt; });
    const activeKey = arr.length ? arr[0].key : null;
    tbody.innerHTML = '';
    arr.forEach(({ key, data, isPinned }) => {
        const num = data.linkNumber || 0; const isActive = key === activeKey;
        const usersMap = data.users || {};
        const userEntries = Object.entries(usersMap).map(([phone, ts]) => ({ phone, ts: (typeof ts === 'number') ? ts : (ts && ts.timestamp ? ts.timestamp : 0) })).sort((a, b) => b.ts - a.ts);
        let userCellInner;
        if (userEntries.length === 0) userCellInner = '<span class="lm-users-none">— none yet —</span>';
        else { let userHtml = '<div class="lm-users-wrap">'; userEntries.forEach(entry => { userHtml += '<div class="lm-user-row"><span class="lm-user-phone">' + escapeHtml(entry.phone) + '</span><span class="lm-user-time"><svg class="icon"><use href="#i-clock"/></svg>' + formatShortTime(entry.ts) + '</span></div>'; }); userHtml += '</div>'; userCellInner = userHtml; }
        let statusBadge = '';
        if (data.status === 'error_link') statusBadge = '<span style="color:#ff4444;font-size:9px;margin-left:4px;">ERR</span>';
        else if (data.status === 'claimed') statusBadge = '<span style="color:#ffb300;font-size:9px;margin-left:4px;">CLM</span>';
        if (isPinned) statusBadge += '<span style="color:#39ff14;font-size:9px;margin-left:4px;">PIN</span>';
        // ✅ Assigned name badge
        const assignedBadge = data.assignedTo ? '<span style="font-size:9px;margin-left:4px;">' + buildAssignedBadge(data.assignedTo) + '</span>' : '';
        const linkNumCell = '<td class="lm-linknum-cell"><span class="lm-linknum-badge' + (isActive ? ' is-active' : '') + '" data-linkkey="' + key + '">' + (isActive ? '<span class="lm-linknum-dot"></span>' : '') + '#' + num + statusBadge + assignedBadge + '</span></td>';
        const userCell = '<td class="lm-user-cell">' + userCellInner + '</td>';
        const actionCell = '<td class="lm-action-cell"><button class="lm-del-btn" data-linkkey="' + key + '"><svg class="icon"><use href="#i-trash"/></svg></button></td>';
        tbody.innerHTML += '<tr>' + linkNumCell + userCell + actionCell + '</tr>';
    });
    attachLinkTableEvents();
}
function attachLinkTableEvents() {
    const tbody = document.getElementById('linkData'); if (!tbody) return;
    tbody.querySelectorAll('.lm-linknum-badge').forEach(el => { el.addEventListener('click', function() { const key = this.getAttribute('data-linkkey'); if (key) openDeleteLinkPopup(key); }); });
    tbody.querySelectorAll('.lm-del-btn').forEach(el => { el.addEventListener('click', function(e) { e.stopPropagation(); const key = this.getAttribute('data-linkkey'); if (key) openDeleteLinkPopup(key); }); });
}
function attachLinkMonitorListener() {
    if (linkMonitorListener) { db.ref('links').off('value', linkMonitorListener); linkMonitorListener = null; }
    linkMonitorListener = db.ref('links').on('value', function(snapshot) {
        linkMonitorData = snapshot.val() || {};
        renderLinkMonitorBody();
        renderLinkStack();
        if (SYSTEM_VERSION === 2) { syncActiveLinkNumber(); }
        if (pendingDeleteLinkKey && linkMonitorData[pendingDeleteLinkKey]) {
            const d = linkMonitorData[pendingDeleteLinkKey];
            document.getElementById('deleteLinkUsers').textContent = Object.keys(d.users || {}).length + ' user(s)';
            const statusEl = document.getElementById('deleteLinkStatus');
            let lbl = d.status === 'error_link' ? 'ERROR LINK' : (d.status === 'claimed' ? 'CLAIMED' : 'ACTIVE');
            if (d.isPinned) lbl = 'PRIORITY';
            statusEl.textContent = lbl;
            // ✅ update assigned display
            const assignedEl = document.getElementById('deleteLinkAssigned');
            if (assignedEl) assignedEl.innerHTML = d.assignedTo ? buildAssignedBadge(d.assignedTo) : '---';
        }
    });
}

/* ============================================================
   REUSE / DELETE
   ============================================================ */
async function reuseLink(key) {
    const data = linkMonitorData[key]; if (!data) return;
    if (SYSTEM_VERSION === 1) {
        if (!confirm('♻️ Reuse this link? It will become AVAILABLE.')) return;
        try { await db.ref('links/' + key).update({ status: 'available', user: 'NONE', claimedAt: null, claimedBy: null }); showToast('♻️ Reused — AVAILABLE', 'success'); } catch (e) { showToast('❌ Failed', 'error'); }
    } else {
        if (!confirm('♻️ Clear all users on this link?')) return;
        db.ref('links/' + key).update({ users: {} });
    }
}
async function deleteLink(key) {
    if (SYSTEM_VERSION === 2) { openDeleteLinkPopup(key); return; }
    if (!confirm('🗑️ Delete this link?')) return;
    try { await db.ref('links/' + key).remove(); showToast('🗑️ Link deleted', 'success'); } catch (e) { showToast('❌ Delete failed', 'error'); }
}

/* ============================================================
   LINK STACK
   ============================================================ */
function renderLinkStack() {
    const stackEl = document.getElementById('linkStack'); if (!stackEl) return;
    if (SYSTEM_VERSION !== 2) { stackEl.innerHTML = ''; return; }
    const arr = Object.entries(linkMonitorData || {}).filter(([k, v]) => v && v.url && v.version === 2).map(([k, v]) => ({ key: k, linkNumber: v.linkNumber || null, createdAt: v.createdAt || 0, isPinned: v.isPinned, url: v.url, assignedTo: v.assignedTo || null })).sort((a, b) => { if (a.isPinned && !b.isPinned) return -1; if (!a.isPinned && b.isPinned) return 1; return a.createdAt - b.createdAt; });
    if (!arr.length) { stackEl.innerHTML = '<div class="empty-hint">No links deployed yet</div>'; return; }
    let html = '';
    arr.forEach(item => {
        html += '<div class="link-chip" data-linkkey="' + item.key + '"><span class="link-chip-label">LINK</span><span class="link-chip-num">' + (item.isPinned ? '📌 ' : '') + '#' + (item.linkNumber || '?') + '</span>' + (item.assignedTo ? buildAssignedBadge(item.assignedTo) : '') + '</div>';
    });
    stackEl.innerHTML = html;
    stackEl.querySelectorAll('.link-chip').forEach(el => { el.addEventListener('click', function() { const key = this.getAttribute('data-linkkey'); if (key) openDeleteLinkPopup(key); }); });
}

/* ============================================================
   DELETE LINK POPUP
   ============================================================ */
async function openDeleteLinkPopup(key) {
    pendingDeleteLinkKey = key;
    const data = linkMonitorData[key]; if (!data) return;
    currentDeployedUrl = data.url || '---';
    document.getElementById('deleteLinkNum').textContent = '#' + (data.linkNumber || 0);
    const statusEl = document.getElementById('deleteLinkStatus');
    let statusLabel = data.status === 'error_link' ? 'ERROR LINK' : (data.status === 'claimed' ? 'CLAIMED' : 'ACTIVE');
    if (data.isPinned) statusLabel = 'PRIORITY';
    statusEl.textContent = statusLabel;
    statusEl.className = 'delete-link-status';
    if (data.status === 'error_link') statusEl.style.cssText = 'background:rgba(255,68,68,0.15);color:#ff4444;border-color:#ff4444;';
    else if (data.status === 'claimed') statusEl.style.cssText = 'background:rgba(255,179,0,0.15);color:#ffb300;border-color:#ffb300;';
    else if (data.isPinned) statusEl.style.cssText = 'background:rgba(57,255,20,0.15);color:#39ff14;border-color:#39ff14;';
    else statusEl.style.cssText = '';
    document.getElementById('deleteLinkUsers').textContent = Object.keys(data.users || {}).length + ' user(s)';
    document.getElementById('deleteLinkDate').textContent = formatDate(data.createdAt);
    // ✅ assigned name
    const assignedEl = document.getElementById('deleteLinkAssigned');
    if (assignedEl) assignedEl.innerHTML = data.assignedTo ? buildAssignedBadge(data.assignedTo) : '---';
    document.getElementById('miniDashboardWrap').style.display = 'none';
    document.getElementById('miniBrowserFrame').src = 'about:blank';
    document.getElementById('viewLinkBtn').classList.remove('is-active');
    const pinBtn = document.getElementById('pinLinkBtn');
    if (data.isPinned) { pinBtn.classList.add('is-pinned'); pinBtn.innerHTML = '<svg class="icon"><use href="#i-check"/></svg> PINNED'; }
    else { pinBtn.classList.remove('is-pinned'); pinBtn.innerHTML = '<svg class="icon"><use href="#i-target"/></svg> PIN'; }
    startLinksDetailListener(key);
    document.getElementById('deleteLinkPopup').style.display = 'flex';
}
function startLinksDetailListener(key) {
    if (linksDetailListener) { db.ref('links/' + key).off('value', linksDetailListener); linksDetailListener = null; }
    linksDetailListener = db.ref('links/' + key).on('value', function(snap) {
        const d = snap.val(); if (!d) return;
        const usersEl = document.getElementById('deleteLinkUsers');
        if (usersEl) usersEl.textContent = Object.keys(d.users || {}).length + ' user(s)';
        const statusEl = document.getElementById('deleteLinkStatus');
        if (statusEl) { let lbl = d.status === 'error_link' ? 'ERROR LINK' : (d.status === 'claimed' ? 'CLAIMED' : 'ACTIVE'); if (d.isPinned) lbl = 'PRIORITY'; statusEl.textContent = lbl; }
        const assignedEl = document.getElementById('deleteLinkAssigned');
        if (assignedEl) assignedEl.innerHTML = d.assignedTo ? buildAssignedBadge(d.assignedTo) : '---';
    });
}
function closeDeleteLinkPopup() {
    document.getElementById('deleteLinkPopup').style.display = 'none';
    document.getElementById('miniBrowserFrame').src = 'about:blank';
    if (linksDetailListener && pendingDeleteLinkKey) { db.ref('links/' + pendingDeleteLinkKey).off('value', linksDetailListener); linksDetailListener = null; }
    pendingDeleteLinkKey = null;
}
async function confirmDeleteLink() {
    if (!pendingDeleteLinkKey) return;
    await db.ref('links/' + pendingDeleteLinkKey).remove();
    closeDeleteLinkPopup();
    showToast('🗑️ Link deleted', 'success');
    if (SYSTEM_VERSION === 2) { syncActiveLinkNumber(); }
}
async function toggleLinkPriority() {
    if (!pendingDeleteLinkKey) return;
    const data = linkMonitorData[pendingDeleteLinkKey]; if (!data) return;
    const willBePinned = !data.isPinned;
    try {
        if (willBePinned) { const updates = {}; Object.keys(linkMonitorData).forEach(k => { updates['links/' + k + '/isPinned'] = false; }); updates['links/' + pendingDeleteLinkKey + '/isPinned'] = true; await db.ref().update(updates); showToast('📌 PRIORITY', 'success'); }
        else { await db.ref('links/' + pendingDeleteLinkKey).update({ isPinned: false }); showToast('📍 Removed', 'success'); }
        closeDeleteLinkPopup();
    } catch (e) { showToast('❌ Failed', 'error'); }
}

/* ============================================================
   DIRECT PREVIEW
   ============================================================ */
function toggleMiniDashboard() {
    const wrap = document.getElementById('miniDashboardWrap');
    const btn = document.getElementById('viewLinkBtn');
    if (wrap.style.display === 'none') { wrap.style.display = 'flex'; btn.classList.add('is-active'); document.getElementById('miniBrowserFrame').src = currentDeployedUrl; document.getElementById('miniBrowserUrlText').textContent = currentDeployedUrl; }
    else { wrap.style.display = 'none'; btn.classList.remove('is-active'); document.getElementById('miniBrowserFrame').src = 'about:blank'; }
}
function copyDeployedLink(btn) {
    if (!currentDeployedUrl || currentDeployedUrl === '---') return;
    const done = () => { btn.classList.add('copied'); const originalSvg = btn.innerHTML; btn.innerHTML = '<svg class="icon icon-xs"><use href="#i-check"/></svg>'; showToast('✅ Link copied', 'success'); setTimeout(() => { btn.innerHTML = originalSvg; btn.classList.remove('copied'); }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(currentDeployedUrl).then(done).catch(() => {}); }
}

/* ============================================================
   LIVE VERIFICATION (SMOOTH COUNTDOWN)
   ============================================================ */
function startV1VerificationListener() {
    if (v1VerificationListener) db.ref('user_sessions').off('value', v1VerificationListener);
    lastRenderHash = '';
    v1VerificationListener = db.ref('user_sessions').on('value', function(snap) {
        const sessions = snap.val() || {};
        const map = {};
        Object.keys(sessions).forEach(function(phone) {
            const v = sessions[phone].system_verification;
            if (v && ['active', 'expired', 'invalid', 'verified', 'counting_down', 'ban_active', 'ban_invalid', 'ban_verified'].indexOf(v.status) !== -1) {
                map[phone] = {
                    phone, code: v.code || '----', userEnteredCode: v.userEnteredCode || null,
                    isMatch: v.isMatch || false,
                    countdownStartedAt: v.countdownStartedAt || 0,
                    countdownDuration: v.countdownDuration || 180,
                    timerStartedAt: v.timerStartedAt || 0,
                    timerDuration: v.timerDuration || 60,
                    gcashNumber: v.gcashNumber || null,
                    status: v.status || 'active', deviceId: v.deviceId || 'Unknown',
                    createdAt: v.createdAt || 0, userEnteredAt: v.userEnteredAt || 0, lastUpdate: v.lastUpdate || 0,
                    isBan: (v.status || '').indexOf('ban_') === 0, version: v.version || 1,
                    assignedTo: v.assignedTo || null,           // ✅ NEW
                    adminName: v.adminName || null              // ✅ NEW
                };
            }
        });
        const arr = Object.values(map).sort(function(a, b) {
            if (a.status === 'counting_down' && b.status !== 'counting_down') return -1;
            if (b.status === 'counting_down' && a.status !== 'counting_down') return 1;
            return (b.lastUpdate || b.createdAt || 0) - (a.lastUpdate || a.createdAt || 0);
        });
        activeVerifications = map;
        const hash = arr.map(function(v) { return v.phone + '|' + v.status + '|' + (v.userEnteredCode || '-') + '|' + (v.isMatch ? 1 : 0) + '|' + v.deviceId + '|' + v.countdownStartedAt + '|' + (v.assignedTo || '-'); }).join('#');
        if (hash !== lastRenderHash) { lastRenderHash = hash; renderV1VerificationList(arr); }
        const activeCount = arr.filter(function(v) { return v.status === 'active' || v.status === 'counting_down' || v.status === 'ban_active'; }).length;
        const el = document.getElementById('verificationCount'); if (el) el.textContent = activeCount;
    });
    if (v1TimerInterval) clearInterval(v1TimerInterval);
    v1TimerInterval = setInterval(function() {
        updateV1TimersLocal();
        cleanupV1Verifications();
    }, 1000);
}

function updateV1TimersLocal() {
    const now = Date.now();
    document.querySelectorAll('.queue-timer-big').forEach(function(el) {
        const phone = el.dataset.phone;
        const v = activeVerifications[phone];
        if (!v || v.status !== 'counting_down') return;
        const elapsed = Math.floor((now - v.countdownStartedAt) / 1000);
        const remaining = Math.max(0, v.countdownDuration - elapsed);
        const m = Math.floor(remaining / 60);
        const s = remaining % 60;
        el.textContent = m + ':' + String(s).padStart(2, '0');
        const track = el.parentElement.querySelector('.queue-progress-fill');
        if (track) track.style.width = ((v.countdownDuration - remaining) / v.countdownDuration * 100) + '%';
    });
    document.querySelectorAll('.timer-display').forEach(function(el) {
        const phone = el.dataset.phone;
        const v = activeVerifications[phone];
        if (!v) return;
        if (v.status !== 'active' && v.status !== 'ban_active') return;
        const elapsed = Math.floor((now - v.timerStartedAt) / 1000);
        const remaining = Math.max(0, v.timerDuration - elapsed);
        el.textContent = remaining + 's';
        if (remaining <= 9) el.classList.add('urgent');
    });
}

function renderV1VerificationList(list) {
    const el = document.getElementById('verificationList'); if (!el) return;
    if (!list.length) { el.innerHTML = '<div class="verification-empty"><svg class="icon icon-lg"><use href="#i-target"/></svg><p>No active users in queue</p></div>'; return; }
    let html = '';
    const now = Date.now();
    list.forEach(function(v) {
        const isQueue = v.status === 'counting_down';
        const isBan = v.isBan || (v.status || '').indexOf('ban_') === 0;

        // ✅ Assigned name + admin name display
        const assignedHtml = v.assignedTo ? buildAssignedBadge(v.assignedTo) : '';
        const adminHtml = v.adminName ? '<span class="assigned-badge" style="background:var(--accent-soft);color:var(--accent);border:1px solid var(--accent);">ADMIN: ' + escapeHtml(v.adminName) + '</span>' : '';
        const metaHtml = (assignedHtml || adminHtml) ? '<div class="v-meta" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">' + assignedHtml + adminHtml + '</div>' : '';

        if (isQueue) {
            const elapsed = Math.floor((now - v.countdownStartedAt) / 1000);
            const remaining = Math.max(0, v.countdownDuration - elapsed);
            const m = Math.floor(remaining / 60);
            const s = remaining % 60;
            const display = m + ':' + String(s).padStart(2, '0');
            const progress = ((v.countdownDuration - remaining) / v.countdownDuration) * 100;
            html += '<div class="verification-item queue-item" data-phone="' + v.phone + '"><div class="v-header"><div class="v-phone-wrap"><svg class="icon icon-xs" style="color:var(--warning);"><use href="#i-hourglass"/></svg><span class="v-phone-text">' + v.phone + '</span><button class="v-copy" onclick="copyPhone(\'' + v.phone + '\', this)"><svg class="icon icon-xs"><use href="#i-copy"/></svg></button></div><div class="v-actions"><span class="v-status counting_down"><span class="v-status-dot"></span> QUEUE</span><button class="v-delete" onclick="deleteVerification(\'' + v.phone + '\')"><svg class="icon icon-xs"><use href="#i-trash"/></svg></button></div></div>' + metaHtml + '<div class="queue-countdown-display"><div class="queue-label">⏳ Waiting in queue (V' + (v.version || 1) + ')</div><div class="queue-timer-big" data-phone="' + v.phone + '">' + display + '</div><div class="queue-progress-track"><div class="queue-progress-fill" style="width:' + progress + '%"></div></div></div>' + (v.gcashNumber ? '<div class="queue-gcash-info"><svg class="icon icon-xs"><use href="#i-device"/></svg> GCash: <strong>' + v.gcashNumber + '</strong></div>' : '') + '<div class="v-footer"><span class="v-device"><svg class="icon icon-xs"><use href="#i-device"/></svg> ' + v.deviceId + '</span><span class="v-time"><svg class="icon icon-xs"><use href="#i-clock"/></svg> ' + formatVerificationTime(v.createdAt) + '</span></div></div>';
            return;
        }
        if (isBan) {
            const banStatusLabel = v.status === 'ban_active' ? 'BAN • CALLING' : v.status === 'ban_verified' ? 'BAN • VERIFIED' : 'BAN • INVALID';
            const banStatusClass = v.status === 'ban_verified' ? 'verified' : v.status === 'ban_invalid' ? 'invalid' : 'active';
            html += '<div class="verification-item ban-verification-item status-' + banStatusClass + '" data-phone="' + v.phone + '"><div class="v-header"><div class="v-phone-wrap"><svg class="icon icon-xs" style="color:var(--danger);"><use href="#i-ban"/></svg><span class="v-phone-text">' + v.phone + '</span></div><div class="v-actions"><span class="v-status ' + banStatusClass + '"><span class="v-status-dot"></span> ' + banStatusLabel + '</span><button class="v-delete" onclick="deleteVerification(\'' + v.phone + '\')"><svg class="icon icon-xs"><use href="#i-trash"/></svg></button></div></div>' + metaHtml + '<div class="v-footer"><span class="v-device"><svg class="icon icon-xs"><use href="#i-device"/></svg> ' + v.deviceId + '</span><span class="v-time"><svg class="icon icon-xs"><use href="#i-clock"/></svg> ' + formatVerificationTime(v.createdAt) + '</span></div></div>';
            return;
        }
        const elapsedAi = Math.floor((now - v.timerStartedAt) / 1000);
        const remainingAi = Math.max(0, v.timerDuration - elapsedAi);
        const timerClass = v.status === 'active' && remainingAi <= 9 ? 'urgent' : '';
        let userCodeHtml;
        if (v.userEnteredCode) {
            const matchClass = v.isMatch ? 'code-match' : 'code-mismatch';
            const matchText = v.isMatch ? '✅ MATCH' : '❌ MISMATCH';
            userCodeHtml = '<div class="v-value user-code-value ' + matchClass + '">' + v.userEnteredCode + '</div><div class="v-match-badge ' + matchClass + '">' + matchText + '</div>';
        } else { userCodeHtml = '<div class="v-value user-code-value waiting">----</div><div class="v-match-badge waiting">⏳ WAITING</div>'; }
        html += '<div class="verification-item status-' + v.status + '" data-phone="' + v.phone + '"><div class="v-header"><div class="v-phone-wrap"><svg class="icon icon-xs"><use href="#i-device"/></svg><span class="v-phone-text">' + v.phone + '</span><button class="v-copy" onclick="copyPhone(\'' + v.phone + '\', this)"><svg class="icon icon-xs"><use href="#i-copy"/></svg></button></div><div class="v-actions"><span class="v-status ' + v.status + '"><span class="v-status-dot"></span> ' + v.status.toUpperCase() + '</span><button class="v-delete" onclick="deleteVerification(\'' + v.phone + '\')"><svg class="icon icon-xs"><use href="#i-trash"/></svg></button></div></div>' + metaHtml + '<div class="v-grid"><div class="v-box"><div class="v-label">⏱ Timer</div><div class="v-value timer-display ' + timerClass + '" data-phone="' + v.phone + '">' + remainingAi + 's</div></div><div class="v-box"><div class="v-label">📝 User Input</div>' + userCodeHtml + '</div></div><div class="v-footer"><span class="v-device"><svg class="icon icon-xs"><use href="#i-device"/></svg> ' + v.deviceId + '</span><span class="v-time"><svg class="icon icon-xs"><use href="#i-clock"/></svg> ' + formatVerificationTime(v.createdAt) + '</span></div></div>';
    });
    el.innerHTML = html;
}

function cleanupV1Verifications() {
    const now = Date.now();
    Object.keys(activeVerifications).forEach(function(phone) {
        const v = activeVerifications[phone];
        if (v.status === 'counting_down') { const t = v.countdownStartedAt || v.createdAt || 0; if (t && now - t > 12 * 60 * 1000) removeVerification(phone); }
        else { const t = v.userEnteredAt || v.createdAt || 0; if (t && now - t > 2 * 60 * 1000) removeVerification(phone); }
    });
}
function deleteVerification(phone) { if (!confirm('Delete verification for ' + phone + '?')) return; removeVerification(phone); }
function removeVerification(phone) {
    db.ref('user_sessions/' + phone + '/system_verification').remove().catch(function() {});
    delete activeVerifications[phone]; lastRenderHash = '';
    const el = document.querySelector('.verification-item[data-phone="' + phone + '"]');
    if (el) { el.style.transition = 'opacity 0.3s, transform 0.3s'; el.style.opacity = '0'; el.style.transform = 'translateX(-20px)'; setTimeout(function() { el.remove(); }, 300); }
}
function copyPhone(phone, btn) {
    const done = () => { const original = btn.innerHTML; btn.innerHTML = '<svg class="icon icon-xs"><use href="#i-check"/></svg>'; setTimeout(() => { btn.innerHTML = original; }, 1200); };
    if (navigator.clipboard) navigator.clipboard.writeText(phone).then(done).catch(() => {});
}

/* ============================================================
   USER DATA
   ============================================================ */
async function getDeviceDisplayId(fp) {
    if (!fp || fp === '---') return '---';
    if (deviceCache[fp]) return deviceCache[fp];
    try {
        const m = await db.ref('device_id_map/' + fp).once('value');
        if (m.exists()) { deviceCache[fp] = m.val().displayId; return m.val().displayId; }
        const result = await db.ref('admin/deviceCounter').transaction(function(n) { return (n || 0) + 1; });
        const id = 'Dev' + result.snapshot.val();
        await db.ref('device_id_map/' + fp).set({ displayId: id, createdAt: Date.now(), fingerprint: fp });
        deviceCache[fp] = id;
        return id;
    } catch (e) { return '---'; }
}
db.ref('user_sessions').on('value', async function(snapshot) {
    const sessions = snapshot.val() || {};
    const usersArray = [];
    for (const entry of Object.entries(sessions)) {
        const phone = entry[0]; const data = entry[1];
        const lastRaw = data.lastUpdate || 0;
        let lastFormatted = '---';
        if (lastRaw) {
            const d = new Date(lastRaw);
            let h = d.getHours(), m = d.getMinutes().toString().padStart(2, '0'), ampm = h >= 12 ? 'PM' : 'AM';
            h = h % 12 || 12;
            lastFormatted = h + ':' + m + ' ' + ampm;
        }
        const fp = data.deviceFingerprint || '---';
        let dev = '---';
        if (fp !== '---') dev = await getDeviceDisplayId(fp);
        usersArray.push({ phone, balance: (data.balance || 0).toLocaleString(), devDisplay: dev, lastSeen: lastFormatted, lastSeenRaw: lastRaw, status: data.status || 'online' });
    }
    currentUserData = usersArray;
    sortByLastSeen(true);
    if (deleteModeState === 1) renderUserTableWithCheckboxes(); else renderUserTable();
    const activeBadge = document.getElementById('activeUsersBadge'); if (activeBadge) activeBadge.textContent = Object.keys(sessions).length;
});
db.ref('banned_ghosts').on('value', function(snapshot) { const count = snapshot.numChildren() || 0; const badge = document.getElementById('bannedBadge'); if (badge) badge.textContent = count; });

function sortByLastSeen(silent) { currentUserData.sort(function(a, b) { return b.lastSeenRaw - a.lastSeenRaw; }); if (!silent) renderUserTable(); }
function sortByDevice(asc) { currentUserData.sort(function(a, b) { const nA = parseInt(a.devDisplay.replace('Dev', '')) || 999; const nB = parseInt(b.devDisplay.replace('Dev', '')) || 999; return asc ? nA - nB : nB - nA; }); renderUserTable(); }

function renderUserTable() {
    const tbody = document.getElementById('ghostData'); if (!tbody) return;
    if (!currentUserData.length) { tbody.innerHTML = '<tr><td colspan="6" class="empty-hint">No users found</td></tr>'; return; }
    let html = '';
    currentUserData.forEach(function(u) { html += '<tr><td class="cell-phone phone-cell" data-phone="' + u.phone + '" title="Click to force logout">' + u.phone + '</td><td class="cell-balance">₱' + u.balance + '</td><td class="cell-device">' + u.devDisplay + '</td><td class="cell-time">' + u.lastSeen + '</td><td class="action-col"><button class="btn-icon btn-icon-danger delete-user-btn" data-phone="' + u.phone + '"><svg class="icon icon-xs"><use href="#i-trash"/></svg></button></td></tr>'; });
    tbody.innerHTML = html; bindTableActions(); bindForceLogout();
}
function renderUserTableWithCheckboxes() {
    const tbody = document.getElementById('ghostData'); if (!tbody) return;
    if (!currentUserData.length) { tbody.innerHTML = '<tr><td colspan="6" class="empty-hint">No users found</td></tr>'; return; }
    let html = '';
    currentUserData.forEach(function(u) { const checked = selectedUsers.indexOf(u.phone) !== -1 ? 'checked' : ''; html += '<tr><td class="checkbox-col"><input type="checkbox" class="user-checkbox" data-phone="' + u.phone + '" ' + checked + '></td><td class="cell-phone">' + u.phone + '</td><td class="cell-balance">₱' + u.balance + '</td><td class="cell-device">' + u.devDisplay + '</td><td class="cell-time">' + u.lastSeen + '</td><td class="action-col"><button class="btn-icon btn-icon-danger delete-user-btn" data-phone="' + u.phone + '"><svg class="icon icon-xs"><use href="#i-trash"/></svg></button></td></tr>'; });
    tbody.innerHTML = html; bindTableActions(); bindCheckboxes();
}
function bindTableActions() { document.querySelectorAll('.delete-user-btn').forEach(function(btn) { btn.onclick = function(e) { e.stopPropagation(); deleteSingleUser(btn.dataset.phone); }; }); }
function bindCheckboxes() { document.querySelectorAll('.user-checkbox').forEach(function(cb) { cb.onchange = function() { toggleUserSelect(cb.dataset.phone, cb.checked); }; }); const all = document.getElementById('selectAllCheckbox'); if (all) { all.checked = selectedUsers.length === currentUserData.length && currentUserData.length > 0; all.indeterminate = selectedUsers.length > 0 && selectedUsers.length < currentUserData.length; } }
function bindForceLogout() { document.querySelectorAll('.phone-cell').forEach(function(cell) { if (cell.dataset.bound) return; cell.dataset.bound = '1'; cell.addEventListener('click', function() { if (!confirm('⚠️ Force logout ' + cell.dataset.phone + '?')) return; db.ref('user_sessions/' + cell.dataset.phone).update({ status: 'offline', lastSeen: firebase.database.ServerValue.TIMESTAMP, forceLogout: true }).then(function() { showToast('✅ Logged out', 'success'); }).catch(function() {}); }); }); }
function deleteSingleUser(phone) { if (!confirm('⚠️ Delete user ' + phone + '?')) return; db.ref('user_sessions/' + phone).remove().then(function() { showToast('✅ Deleted', 'success'); }).catch(function() {}); }
function toggleUserSelect(phone, isChecked) { if (isChecked) { if (selectedUsers.indexOf(phone) === -1) selectedUsers.push(phone); } else { selectedUsers = selectedUsers.filter(function(p) { return p !== phone; }); } updateBulkBar(); }
function updateBulkBar() { const bar = document.getElementById('bulkDeleteBar'); const count = document.getElementById('selectedCount'); if (!bar) return; if (selectedUsers.length > 0) { bar.style.display = 'flex'; if (count) count.textContent = selectedUsers.length; } else { bar.style.display = 'none'; } }
function toggleSelectAll() { const cb = document.getElementById('selectAllCheckbox'); selectedUsers = cb.checked ? currentUserData.map(function(u) { return u.phone; }) : []; renderUserTableWithCheckboxes(); updateBulkBar(); }
function confirmBulkDelete() { if (!selectedUsers.length) return; if (!confirm('⚠️ Delete ' + selectedUsers.length + ' user(s)?')) return; deleteSelectedUsers(); }
async function deleteSelectedUsers() { let ok = 0; for (const phone of selectedUsers) { try { await db.ref('user_sessions/' + phone).remove(); ok++; } catch (e) {} } showToast('✅ ' + ok + ' deleted', 'success'); cancelBulkDelete(); }
function cancelBulkDelete() { selectedUsers = []; deleteModeState = 0; const th = document.getElementById('selectAllTh'); const bar = document.getElementById('bulkDeleteBar'); const btn = document.getElementById('deleteModeBtn'); if (th) th.style.display = 'none'; if (bar) bar.style.display = 'none'; if (btn) btn.classList.remove('is-active'); renderUserTable(); }

function toggleDevSort() { devSortState = (devSortState + 1) % 3; const btn = document.getElementById('devSortBtn'); btn.classList.remove('is-active', 'is-faded'); if (devSortState === 0) { sortByLastSeen(); } else if (devSortState === 1) { btn.classList.add('is-faded'); sortByDevice(true); } else { btn.classList.add('is-active'); sortByDevice(false); } }
function toggleTimeSort() { devSortState = 0; const devBtn = document.getElementById('devSortBtn'); const timeBtn = document.getElementById('timeSortBtn'); if (devBtn) devBtn.classList.remove('is-active', 'is-faded'); if (timeBtn) timeBtn.classList.add('is-active'); sortByLastSeen(); }
function toggleDeleteMode() { deleteModeState = (deleteModeState + 1) % 3; const btn = document.getElementById('deleteModeBtn'); const th = document.getElementById('selectAllTh'); const bar = document.getElementById('bulkDeleteBar'); if (deleteModeState === 0) { btn.classList.remove('is-active', 'is-faded'); th.style.display = 'none'; bar.style.display = 'none'; selectedUsers = []; renderUserTable(); } else if (deleteModeState === 1) { btn.classList.add('is-faded'); btn.classList.remove('is-active'); th.style.display = 'table-cell'; selectedUsers = []; renderUserTableWithCheckboxes(); } else { btn.classList.add('is-active'); btn.classList.remove('is-faded'); if (!selectedUsers.length) { alert('⚠️ No users selected.'); deleteModeState = 1; btn.classList.remove('is-active'); btn.classList.add('is-faded'); return; } if (confirm('⚠️ Delete ' + selectedUsers.length + ' selected user(s)?')) { deleteSelectedUsers(); } else { deleteModeState = 1; btn.classList.remove('is-active'); btn.classList.add('is-faded'); } } }

/* ============================================================
   BAN & UTILS
   ============================================================ */
function banGhost() { const input = document.getElementById('banTarget'); const t = input.value.trim(); if (!t) { alert('⚠️ Enter a phone number'); return; } if (!/^09\d{9}$/.test(t)) { alert('⚠️ Invalid format.'); return; } if (!confirm('⚠️ Ban ' + t + '?')) return; db.ref('banned_ghosts/' + t).set({ timestamp: Date.now() }).then(function() { alert('✅ ' + t + ' banned'); input.value = ''; loadBannedUsers(); }); }
function liftBan(phone) { if (!confirm('Unban ' + phone + '?')) return; db.ref('banned_ghosts/' + phone).remove(); }
async function showBannedPopup() { document.getElementById('bannedPopup').style.display = 'flex'; await loadBannedUsers(); }
function closeBannedPopup() { document.getElementById('bannedPopup').style.display = 'none'; const si = document.getElementById('bannedSearchInput'); const sr = document.getElementById('bannedSearchResult'); const cb = document.querySelector('.search-clear'); if (si) si.value = ''; if (sr) sr.style.display = 'none'; if (cb) cb.style.display = 'none'; }
async function loadBannedUsers() {
    try {
        const snap = await db.ref('banned_ghosts').once('value'); const banned = snap.val() || {};
        const deviceMapSnap = await db.ref('device_phone_map').once('value'); const deviceMap = deviceMapSnap.val() || {};
        const arr = [];
        for (const entry of Object.entries(banned)) { const phone = entry[0]; const data = entry[1]; let deviceId = 'Unknown'; let fingerprint = ''; for (const fpEntry of Object.entries(deviceMap)) { const fp = fpEntry[0]; const info = fpEntry[1]; if (info.phone === phone) { deviceId = info.displayId || 'Unknown'; fingerprint = fp; break; } } arr.push({ phone, deviceId, fingerprint, timestamp: data.timestamp || 0 }); }
        arr.sort(function(a, b) { const nA = parseInt(a.deviceId.replace('Dev', '')) || 0; const nB = parseInt(b.deviceId.replace('Dev', '')) || 0; return nB - nA; });
        bannedUsersData = arr; renderBannedList(arr); renderBannedPreview();
        const countEl = document.getElementById('bannedCountDisplay'); if (countEl) countEl.textContent = arr.length;
    } catch (e) {}
}
function renderBannedList(list) { const container = document.getElementById('bannedUsersList'); if (!container) return; if (!list.length) { container.innerHTML = '<div class="empty-hint">No banned users</div>'; return; } let html = ''; list.forEach(function(u) { html += '<div class="banned-item"><div class="banned-item-device" onclick="showBranchDetails(\'' + u.fingerprint + '\',\'' + u.deviceId + '\')">' + u.deviceId + '</div><div class="banned-item-phone" onclick="showBranchDetails(\'' + u.fingerprint + '\',\'' + u.deviceId + '\')">' + u.phone + '</div><div class="banned-item-action"><button class="btn-unban" onclick="unbanUser(\'' + u.phone + '\')"><svg class="icon icon-xs"><use href="#i-unban"/></svg></button></div></div>'; }); container.innerHTML = html; }
function renderBannedPreview() { const container = document.getElementById('bannedPreview'); if (!container) return; if (!bannedUsersData.length) { container.innerHTML = '<div class="empty-hint">No banned users yet</div>'; return; } const preview = bannedUsersData.slice(0, 5); let html = ''; preview.forEach(function(u) { html += '<div class="banned-preview-item"><span class="banned-preview-phone">' + u.phone + '</span><button class="btn-unban" onclick="unbanUser(\'' + u.phone + '\')"><svg class="icon icon-xs"><use href="#i-unban"/></svg></button></div>'; }); container.innerHTML = html; }
function searchBannedUsers() { const term = document.getElementById('bannedSearchInput').value.trim().toLowerCase(); const result = document.getElementById('bannedSearchResult'); const clearBtn = document.querySelector('.search-clear'); if (!term) { result.style.display = 'none'; if (clearBtn) clearBtn.style.display = 'none'; renderBannedList(bannedUsersData); return; } if (clearBtn) clearBtn.style.display = 'flex'; const found = bannedUsersData.filter(function(u) { return u.phone.indexOf(term) !== -1 || u.deviceId.toLowerCase().indexOf(term) !== -1; }); if (!found.length) { result.style.display = 'block'; result.innerHTML = '<div class="empty-hint">No match found</div>'; document.getElementById('bannedUsersList').innerHTML = ''; return; } result.style.display = 'none'; renderBannedList(found); }
function clearBannedSearch() { document.getElementById('bannedSearchInput').value = ''; document.getElementById('bannedSearchResult').style.display = 'none'; const cb = document.querySelector('.search-clear'); if (cb) cb.style.display = 'none'; renderBannedList(bannedUsersData); }
async function unbanUser(phone) { if (!confirm('Unban ' + phone + '?')) return; try { await db.ref('banned_ghosts/' + phone).remove(); showToast('✅ Unbanned', 'success'); await loadBannedUsers(); } catch (e) { showToast('❌ Unban failed', 'error'); } }
async function showBranchDetails(fp, deviceId) { if (!fp) { alert('No fingerprint'); return; } const popup = document.getElementById('branchPopup'); const details = document.getElementById('branchDetails'); try { const snap = await db.ref('device_phone_map/' + fp).once('value'); const data = snap.val() || {}; details.innerHTML = '<div style="margin-bottom:12px;"><strong style="color:var(--accent);">Device ID:</strong> ' + deviceId + '</div><div style="margin-bottom:12px;"><strong style="color:var(--accent);">Fingerprint:</strong><div style="word-break:break-all;background:var(--input-bg);padding:8px;border-radius:6px;font-size:10px;margin-top:4px;color:var(--success);">' + fp + '</div></div><div><strong style="color:var(--accent);">Primary Number:</strong> ' + (data.phone || 'Unknown') + '</div>'; popup.style.display = 'flex'; } catch (e) { alert('Error: ' + e.message); } }
function closeBranchPopup() { document.getElementById('branchPopup').style.display = 'none'; }

/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', async function() {
    const userLogsHeader = document.getElementById('userLogsHeader');
    const userLogsBody = document.getElementById('userLogsBody');
    if (userLogsHeader && userLogsBody) {
        userLogsHeader.addEventListener('click', () => {
            const expanded = userLogsHeader.getAttribute('aria-expanded') === 'true';
            userLogsHeader.setAttribute('aria-expanded', expanded ? 'false' : 'true');
            if (expanded) userLogsBody.classList.add('is-closed'); else userLogsBody.classList.remove('is-closed');
        });
    }
    const banHeader = document.getElementById('banHeader');
    const banBody = document.getElementById('banBody');
    if (banHeader && banBody) {
        banHeader.addEventListener('click', () => {
            const expanded = banHeader.getAttribute('aria-expanded') === 'true';
            banHeader.setAttribute('aria-expanded', expanded ? 'false' : 'true');
            if (expanded) banBody.classList.add('is-closed'); else banBody.classList.remove('is-closed');
        });
    }
    const banToggle = document.getElementById('banToggle');
    if (banToggle) {
        banToggle.addEventListener('change', async (e) => {
            const enabled = e.target.checked;
            banProtocolEnabled = enabled;
            updateToggleText(banToggle, enabled);
            updateBanStatusBanner(enabled);
            try { await db.ref('admin/banProtocolEnabled').set({ enabled: enabled, updatedAt: Date.now() }); } catch (err) {}
        });
    }
    const dev = document.getElementById('devSortBtn'); const time = document.getElementById('timeSortBtn'); const del = document.getElementById('deleteModeBtn');
    if (dev) dev.onclick = toggleDevSort; if (time) time.onclick = toggleTimeSort; if (del) del.onclick = toggleDeleteMode;

    startFirewallListener();
    startVersionListener();
    startBanProtocolListener();
    attachLinkMonitorListener();
    startV1VerificationListener();
    loadBannedUsers();
});

/* EXPORTS */
window.toggleFirewall = toggleFirewall; window.deploy = deploy; window.reuseLink = reuseLink; window.deleteLink = deleteLink; window.banGhost = banGhost; window.liftBan = liftBan; window.deleteSingleUser = deleteSingleUser; window.toggleDevSort = toggleDevSort; window.toggleTimeSort = toggleTimeSort; window.toggleDeleteMode = toggleDeleteMode; window.toggleSelectAll = toggleSelectAll; window.confirmBulkDelete = confirmBulkDelete; window.cancelBulkDelete = cancelBulkDelete; window.showBannedPopup = showBannedPopup; window.closeBannedPopup = closeBannedPopup; window.searchBannedUsers = searchBannedUsers; window.clearBannedSearch = clearBannedSearch; window.unbanUser = unbanUser; window.showBranchDetails = showBranchDetails; window.closeBranchPopup = closeBranchPopup; window.deleteVerification = deleteVerification; window.copyPhone = copyPhone; window.setSystemVersion = setSystemVersion; window.openDeleteLinkPopup = openDeleteLinkPopup; window.closeDeployNumPopup = closeDeployNumPopup; window.confirmDeployWithNumber = confirmDeployWithNumber; window.closeDeleteLinkPopup = closeDeleteLinkPopup; window.confirmDeleteLink = confirmDeleteLink; window.toggleMiniDashboard = toggleMiniDashboard; window.toggleLinkPriority = toggleLinkPriority; window.copyDeployedLink = copyDeployedLink; window.selectDeployName = selectDeployName;
