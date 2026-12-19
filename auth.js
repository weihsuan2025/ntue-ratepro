// auth.js — 登入／註冊／登出（Supabase Auth）
// 其他頁面用法：
//   await authReady;           // 等登入狀態載入完成
//   getUser()                  // 取得目前使用者（沒登入是 null）
//   window.onAuthChange = fn;  // 登入／登出時重新渲染頁面

let __user = null;
let __lastUserId = null;

function getUser() { return __user; }

// 貢獻等級：每篇評價 +10 點
function levelInfo(points) {
  const p = points || 0;
  const tiers = [
    { lv: 1, label: '新手評課人', min: 0, max: 20 },
    { lv: 2, label: '活躍貢獻者', min: 20, max: 60 },
    { lv: 3, label: '資深評課人', min: 60, max: 120 },
    { lv: 4, label: '評課大師', min: 120, max: 120 }
  ];
  const t = p >= 120 ? tiers[3] : p >= 60 ? tiers[2] : p >= 20 ? tiers[1] : tiers[0];
  const pct = t.lv === 4 ? 100 : Math.round(((p - t.min) / (t.max - t.min)) * 100);
  return { ...t, pct, toNext: t.lv === 4 ? 0 : Math.ceil((t.max - p) / 10) };
}

function mapProfile(row) {
  return {
    id: row.id, email: row.email, name: row.display_name, role: row.role,
    dept: row.dept || '', grade: row.grade || '', entryYear: row.entry_year || null,
    points: row.points || 0, reviewCount: row.review_count || 0,
    level: levelInfo(row.points).lv
  };
}

async function loadProfile(session) {
  if (!session) { __user = null; return null; }
  const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (data) {
    __user = mapProfile(data);
  } else {
    const m = session.user.user_metadata || {};
    __user = {
      id: session.user.id, email: session.user.email,
      name: m.display_name || session.user.email.split('@')[0],
      role: m.role || 'student', dept: m.dept || '', grade: m.grade || '',
      entryYear: m.entry_year ? Number(m.entry_year) : null,
      points: 0, reviewCount: 0, level: 1
    };
  }
  // 以資料庫的判斷為準：只有「已核准課程上的評價」才算數
  try { const { data: ok } = await sb.rpc('can_view_reviews'); __user.unlocked = !!ok; }
  catch (e) { __user.unlocked = false; }
  return __user;
}

async function refreshProfile() {
  const { data: { session } } = await sb.auth.getSession();
  await loadProfile(session);
  updateNavUser();
  return __user;
}

// 「先給予，才能解鎖」：寫過 1 篇評價，或身份是校友／教師
// （真正的把關在資料庫；這裡只是決定畫面要不要顯示鎖頭）
function hasUnlockedResources() {
  const u = __user;
  if (!u) return false;
  return !!u.unlocked;
}

window.authReady = (async () => {
  try {
    const { data: { session } } = await sb.auth.getSession();
    await loadProfile(session);
  } catch (e) { console.error('auth init failed', e); }
  __lastUserId = __user ? __user.id : null;
  updateNavUser();
  if (window.cameFromEmailLink && __user) showToast('信箱驗證成功，歡迎加入！');
})();

// 登入狀態改變（例如在另一個分頁登出）
sb.auth.onAuthStateChange((event, session) => {
  // 不能在 callback 裡直接 await supabase 呼叫，所以用 setTimeout 跳出去
  setTimeout(async () => {
    await window.authReady;
    const uid = session ? session.user.id : null;
    if (uid === __lastUserId) return;
    await loadProfile(session);
    __lastUserId = uid;
    updateNavUser();
    if (window.onAuthChange) window.onAuthChange(__user);
  }, 0);
});

/* ── 錯誤訊息翻譯 ── */
function authErrorMessage(err) {
  const m = (err.message || '').toLowerCase();
  if (m.includes('email not confirmed')) return '信箱尚未驗證，請先到信箱點擊驗證連結（也請檢查垃圾郵件）';
  if (m.includes('invalid login credentials')) return '信箱或密碼錯誤';
  if (m.includes('rate limit') || m.includes('security purposes')) return '操作太頻繁，請稍候一分鐘再試';
  if (m.includes('already registered')) return '此信箱已註冊，請直接登入';
  if (m.includes('database error saving new user')) return '註冊失敗：僅限 @grad.ntue.edu.tw 信箱';
  if (m.includes('password')) return '密碼不符合規定（至少 8 個字元）';
  return '發生錯誤：' + err.message;
}

function showModalError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.display = 'none'; }, 6000);
}

function setBusy(btnId, busy, label) {
  const b = document.getElementById(btnId);
  if (!b) return;
  if (busy) { b.dataset.label = b.textContent; b.textContent = label || '處理中…'; b.disabled = true; }
  else { b.textContent = b.dataset.label || b.textContent; b.disabled = false; }
}

function showToast(msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1a1a2e;color:#fff;padding:10px 18px;border-radius:9px;font-size:14px;z-index:2000;box-shadow:0 6px 20px rgba(0,0,0,.25)';
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 4500);
}

/* ── 登入 ── */
async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim().toLowerCase();
  const pass = document.getElementById('loginPassword').value;
  if (!email.endsWith('@grad.ntue.edu.tw') && email !== 'judge@ratepro.demo') {
    showModalError('loginError', '請使用國北教大校內信箱（@grad.ntue.edu.tw）'); return;
  }
  if (!pass) { showModalError('loginError', '請輸入密碼'); return; }

  setBusy('loginBtn', true, '登入中…');
  const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
  setBusy('loginBtn', false);
  if (error) { showModalError('loginError', authErrorMessage(error)); return; }

  await loadProfile(data.session);
  __lastUserId = data.session.user.id;
  updateNavUser();
  document.getElementById('successTitle').textContent = '登入成功！';
  document.getElementById('successMsg').textContent = '歡迎回來，' + (__user ? __user.name : '') + '！';
  switchModalView('success');
  if (window.onAuthChange) window.onAuthChange(__user);
}

/* ── 註冊（會寄出真正的驗證信）── */
async function doRegister() {
  const email = document.getElementById('regEmail').value.trim().toLowerCase();
  const pass = document.getElementById('regPassword').value;
  const name = document.getElementById('regName').value.trim();
  const role = document.getElementById('regRole').value;
  const dept = document.getElementById('regDept').value;
  const entryYear = document.getElementById('regEntryYear').value;

  if (!email.endsWith('@grad.ntue.edu.tw')) { showModalError('regError', '請使用國北教大校內信箱（@grad.ntue.edu.tw）'); return; }
  if (name.length < 2 || name.length > 12) { showModalError('regError', '請設定暱稱（2–12 個字）'); return; }
  if (/^[a-z]?\d{6,}$/i.test(name) || name.toLowerCase() === email.split('@')[0]) { showModalError('regError', '暱稱不可使用學號或信箱帳號'); return; }
  if (pass.length < 8) { showModalError('regError', '密碼至少需要 8 個字元'); return; }
  if (!role) { showModalError('regError', '請選擇身份'); return; }
  if ((role === 'student' || role === 'alumni') && !dept) { showModalError('regError', '請選擇就讀系所'); return; }
  if ((role === 'student' || role === 'alumni') && !entryYear) { showModalError('regError', '請選擇入學年份'); return; }

  setBusy('registerBtn', true, '送出中…');
  const { data, error } = await sb.auth.signUp({
    email, password: pass,
    options: { emailRedirectTo: SITE_URL, data: { display_name: name, role, dept, entry_year: entryYear } }
  });
  setBusy('registerBtn', false);
  if (error) { showModalError('regError', authErrorMessage(error)); return; }

  // 已註冊過的信箱：Supabase 為了保護隱私不會報錯，而是回傳空的 identities
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    showModalError('regError', '此信箱已註冊，請直接登入'); return;
  }

  document.getElementById('successTitle').textContent = '驗證信已寄出';
  document.getElementById('successMsg').textContent =
    '請到 ' + email + ' 收信，點擊信中的連結完成驗證後再登入。若沒看到信，請檢查垃圾郵件。';
  switchModalView('success');
}

/* ── 登出 ── */
async function doLogout() {
  await sb.auth.signOut();
  __user = null;
  __lastUserId = null;
  updateNavUser();
  if (window.onAuthChange) window.onAuthChange(null);
}

/* ── Modal 控制 ── */
function openModal(view) {
  switchModalView(view || 'login');
  document.getElementById('modalOverlay').classList.add('open');
}
function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
}
function switchModalView(v) {
  ['loginView', 'registerView', 'successView'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  const t = document.getElementById(v + 'View');
  if (t) t.style.display = 'block';
}
function onRoleChange() {
  const role = document.getElementById('regRole').value;
  const need = role === 'student' || role === 'alumni';
  document.getElementById('regDeptRow').style.display = need ? 'block' : 'none';
  document.getElementById('regYearRow').style.display = need ? 'block' : 'none';
}

/* ── 導覽列 ── */
function updateNavUser() {
  const navRight = document.getElementById('navRight');
  if (!navRight) return;
  if (__user) {
    const initial = RP.esc(__user.name.charAt(0).toUpperCase());
    const adminLink = __user.role === 'admin' ? '<a href="admin.html" class="nav-admin">審核</a>' : '';
    navRight.innerHTML = `<div class="nav-user">${adminLink}
      <a href="profile.html" class="nav-avatar" title="個人頁面">${initial}</a>
      <a href="profile.html" class="nav-username">${RP.esc(__user.name)}</a>
      <button class="nav-logout" onclick="doLogout()">登出</button>
    </div>`;
  } else {
    navRight.innerHTML = `<a href="#" class="nav-cta" onclick="openModal('login');return false;">登入</a>`;
  }
}

/* ── 帳號設定：修改暱稱／密碼 ── */
async function changeNickname(name) {
  name = (name || '').trim();
  if (name.length < 2 || name.length > 12) throw new Error('暱稱需為 2–12 個字');
  if (/^[a-z]?\d{6,}$/i.test(name) || name.toLowerCase() === __user.email.split('@')[0].toLowerCase()) throw new Error('暱稱不可使用學號或信箱帳號');
  const { error } = await sb.from('profiles').update({ display_name: name }).eq('id', __user.id);
  if (error) throw error;
  await refreshProfile();
}
async function changePassword(current, next) {
  if (!current) throw new Error('請輸入目前的密碼');
  if (!next || next.length < 8) throw new Error('新密碼至少需要 8 個字元');
  const { error: e1 } = await sb.auth.signInWithPassword({ email: __user.email, password: current });
  if (e1) throw new Error('目前的密碼不正確');
  const { error } = await sb.auth.updateUser({ password: next });
  if (error) throw new Error(/different/i.test(error.message) ? '新密碼不可與目前的密碼相同' : error.message);
}
