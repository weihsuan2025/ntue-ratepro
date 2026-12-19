// db.js — 資料存取層：所有和 Supabase 資料表溝通的函式都放這裡

const RP = {
  dept: {
    edm: '教育經營與管理學系', edu: '教育學系', ceac: '課程與教學傳播科技研究所',
    ece: '幼兒與家庭教育學系', sped: '特殊教育學系', psy: '心理與諮商學系',
    social: '社會與區域發展學系', law: '文教法律研究所',
    art: '藝術與造形設計學系', cci: '文化創意產業經營學系', lang: '語文與創作學系',
    eng: '兒童英語教育學系', tlc: '台灣語言與文化學系', music: '音樂學系',
    sci: '自然科學教育學系', math: '數學暨資訊教育學系', cs: '數位科技設計學系',
    cis: '資訊科學系', pe: '體育學系'
  },
  deptShort: {
    edm: '教育經營', edu: '教育系', ceac: '課傳所', ece: '幼家系', sped: '特教系', psy: '心諮系',
    social: '社發系', law: '文教法律所', art: '藝設系', cci: '文創系', lang: '語創系',
    eng: '兒英系', tlc: '台文系', music: '音樂系', sci: '自然科教', math: '數資系',
    cs: '數位科技', cis: '資科系', pe: '體育系'
  },
  diff: { espresso: '☕☕☕ 濃縮', americano: '☕☕ 美式', latte: '☕ 拿鐵', cocoa: '🍫 可可' },
  diffDesc: { espresso: '極有挑戰', americano: '有挑戰', latte: '平衡', cocoa: '輕鬆' },
  diffColor: { espresso: 'coral', americano: 'amber', latte: 'teal', cocoa: 'brown' },
  level: { ug: '大學部', grad: '研究所', inservice: '在職專班' },
  type: { required: '必修', elective: '選修' },
  rc: r => (r >= 4 ? '#1D9E75' : r >= 3 ? '#BA7517' : '#D85A30'),
  // 所有使用者輸入的文字顯示前都要跳脫，避免別人在評論裡塞入惡意程式碼（XSS）
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
};

function dbMergeCourse(co, st) {
  st = st || {};
  const n = st.review_count || 0;
  const num = v => (v === null || v === undefined ? null : Number(v));
  return {
    id: co.id, name: co.name, teacher: co.teacher, dept: co.dept, credit: co.credit,
    demo: !!co.is_demo,
    status: co.status || 'approved',
    term: co.term || null,
    schedule: Array.isArray(co.schedule) ? co.schedule : [],
    reviews: n,
    rating: n ? num(st.rating) : null,
    challenge: n ? num(st.challenge) : null,
    content: n ? num(st.content) : null,
    attend: n ? num(st.attend) : null,
    harvest: n ? num(st.harvest) : null,
    hours: n ? num(st.hours) : null,
    diff: st.diff || null,
    exams: st.exams || [],
    tags: [RP.level[co.level], RP.type[co.course_type]].filter(Boolean)
  };
}

async function dbFetchCourses() {
  const [c, s] = await Promise.all([
    sb.from('courses').select('*'),
    sb.from('course_stats').select('*')
  ]);
  if (c.error) throw c.error;
  if (s.error) throw s.error;
  const stats = new Map((s.data || []).map(x => [x.course_id, x]));
  return (c.data || []).map(co => dbMergeCourse(co, stats.get(co.id)));
}

async function dbFetchCourse(id) {
  if (!id) return null;
  const [c, s] = await Promise.all([
    sb.from('courses').select('*').eq('id', id).maybeSingle(),
    sb.from('course_stats').select('*').eq('course_id', id).maybeSingle()
  ]);
  if (c.error) throw c.error;
  if (!c.data) return null;
  return dbMergeCourse(c.data, s.data);
}

async function dbFetchSiteStats() {
  const { data, error } = await sb.from('course_stats').select('review_count');
  if (error) throw error;
  return { courses: data.length, reviews: data.reduce((a, x) => a + (x.review_count || 0), 0) };
}

// 讀取某門課的評論：資料庫會依「是否解鎖」決定回傳幾筆
async function dbFetchReviews(courseId) {
  const { data, error } = await sb.from('reviews').select('*')
    .eq('course_id', courseId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

async function dbMyReviews(userId) {
  const { data, error } = await sb.from('reviews')
    .select('id, stars, body, created_at, school_year, semester, course_id, rating, challenge, content, attend, harvest, hours, diff, display_name, courses(id, name, teacher)')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

// 由資料庫統一做「正規化比對」：全半形、空白、「老師／教授」稱謂都視為相同；新課程會進入待審核
async function dbFindOrCreateCourse({ name, teacher, dept, term, schedule, credit }) {
  const { data, error } = await sb.rpc('find_or_create_course', { p_name: name, p_teacher: teacher, p_dept: dept, p_term: term || null, p_schedule: schedule || [], p_credit: credit || null });
  if (error) throw error;
  const r = Array.isArray(data) ? data[0] : data;
  return { id: r.out_course_id, status: r.out_status, created: r.out_created };
}

async function dbInsertReview(row) {
  return sb.from('reviews').insert(row);
}

async function dbIsSaved(courseId, userId) {
  const { data } = await sb.from('saved_courses').select('course_id')
    .eq('course_id', courseId).eq('user_id', userId).maybeSingle();
  return !!data;
}

async function dbSetSaved(courseId, userId, saved) {
  if (saved) return sb.from('saved_courses').insert({ course_id: courseId, user_id: userId });
  return sb.from('saved_courses').delete().eq('course_id', courseId).eq('user_id', userId);
}

async function dbMySaved(userId) {
  const { data, error } = await sb.from('saved_courses')
    .select('course_id, courses(id, name, teacher, dept)').eq('user_id', userId);
  if (error) throw error;
  return data || [];
}

// ── 系所下拉選單（依學院分組）與入學年份選單 ──
RP.deptGroups = [
  { label: '教育學院', codes: ['edm', 'edu', 'ceac', 'ece', 'sped', 'psy', 'social', 'law'] },
  { label: '人文藝術學院', codes: ['art', 'cci', 'lang', 'eng', 'tlc', 'music'] },
  { label: '理學院', codes: ['sci', 'math', 'cs', 'cis', 'pe'] }
];
RP.deptOptionsHtml = (placeholder = '請選擇系所') =>
  `<option value="">${placeholder}</option>` +
  RP.deptGroups.map(g => `<optgroup label="${g.label}">` +
    g.codes.map(k => `<option value="${k}">${RP.dept[k]}</option>`).join('') + '</optgroup>').join('');
RP.yearOptionsHtml = () => {
  let h = '<option value="">請選擇入學年份</option>';
  for (let y = 2026; y >= 1990; y--) h += `<option value="${y}">${y} 年入學</option>`;
  return h;
};

// ── 評論關鍵字統計（資料庫計算：每個關鍵字有幾則評論提到）──
async function dbKeywordCounts(courseId) {
  const { data, error } = await sb.rpc('review_keyword_counts', { p_course_id: courseId });
  if (error) return [];
  return data || [];
}

// ── 相似課程偵測（前端提示用；真正的比對在資料庫）──
RP.norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s·・.\-–—_()（）\[\]【】]+/g, '');
RP.normTeacher = s => RP.norm(s).replace(/(副教授|助理教授|教授|老師|博士|講師)$/, '');
RP.lev = (a, b) => {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
};
RP.similar = (a, b) => {
  if (!a || !b) return false;
  if (a === b) return true;
  const m = Math.max(a.length, b.length);
  if (m < 2) return false;
  if (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return true;
  return RP.lev(a, b) <= Math.max(1, Math.floor(m * 0.25));
};
RP.findSimilarCourses = (list, name, teacher) => {
  const nk = RP.norm(name), tk = RP.normTeacher(teacher);
  if (!nk) return [];
  return list.filter(c => {
    const sameName = RP.similar(nk, RP.norm(c.name));
    if (!sameName) return false;
    return !tk || RP.similar(tk, RP.normTeacher(c.teacher));
  }).slice(0, 5);
};

// ── 管理員 ──
async function dbAdminPending() {
  const { data, error } = await sb.from('courses').select('*').eq('status', 'pending').order('created_at');
  if (error) throw error;
  const ids = [...new Set((data || []).map(c => c.created_by).filter(Boolean))];
  let people = {};
  if (ids.length) {
    const p = await sb.from('profiles').select('id, email, display_name').in('id', ids);
    (p.data || []).forEach(x => { people[x.id] = x; });
  }
  return (data || []).map(c => ({ ...c, creator: people[c.created_by] || null }));
}
async function dbAdminAllCourses() {
  const { data, error } = await sb.from('courses').select('id, name, teacher, dept, status, term, schedule, credit').order('name');
  if (error) throw error;
  return data || [];
}
const dbAdminUpdate = (id, name, teacher, dept, term, schedule, credit) => sb.rpc('admin_update_course', { p_id: id, p_name: name, p_teacher: teacher, p_dept: dept, p_term: term || null, p_schedule: schedule || [], p_credit: credit || null });
const dbAdminReview = (id, action) => sb.rpc('admin_review_course', { p_id: id, p_action: action });
const dbAdminMerge = (from, to) => sb.rpc('admin_merge_course', { p_from: from, p_to: to });

// ── 學習資源（共筆／考古題／課本轉讓）──
RP.resType = { notes: '共筆整理', exam: '考古題', book: '課本轉讓' };
RP.safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : null);

async function dbListResources(courseId) {
  const { data, error } = await sb.from('resources').select('*').eq('course_id', courseId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}
async function dbMyResources(userId) {
  const { data, error } = await sb.from('resources').select('*, courses(id, name, teacher)').eq('uploader_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}
const dbAddResource = row => sb.from('resources').insert(row);
const dbDeleteResource = id => sb.from('resources').delete().eq('id', id);

// ── 開課時間／學期 ──
RP.days = ['', '週一', '週二', '週三', '週四', '週五', '週六'];
RP.fmtSchedule = s => (s && s.length) ? s.map(x => `${RP.days[x.day]} ${x.start === x.end ? '第' + x.start : '第' + x.start + '–' + x.end} 節`).join('、') : '上課時間未定';
RP.termLabel = t => (t ? t.replace(/^(\d+)-(\d)$/, '$1 學年度第 $2 學期') : '學期未定');
RP.conflict = (a, b) => (a || []).some(x => (b || []).some(y => x.day === y.day && x.start <= y.end && y.start <= x.end));
RP.scheduleFromInputs = (day, start, end) => (day ? [{ day: +day, start: +start, end: Math.max(+start, +end) }] : []);
RP.termOptionsHtml = (blank = '學期未定') => `<option value="">${blank}</option>` + ['115-2', '115-1', '114-2', '114-1'].map(t => `<option value="${t}">${RP.termLabel(t)}</option>`).join('');
RP.dayOptionsHtml = () => '<option value="">時間未定</option>' + [1, 2, 3, 4, 5, 6].map(d => `<option value="${d}">${RP.days[d]}</option>`).join('');
RP.periodOptionsHtml = () => Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">第 ${i + 1} 節</option>`).join('');

// ── 收藏（愛心）與預選課表 ──
async function dbSavedIds(userId) {
  const { data } = await sb.from('saved_courses').select('course_id').eq('user_id', userId);
  return (data || []).map(r => r.course_id);
}
async function dbPlannerIds(userId) {
  const { data, error } = await sb.from('planner_courses').select('course_id').eq('user_id', userId);
  if (error) throw error;
  return (data || []).map(r => r.course_id);
}
const dbPlannerAdd = (userId, courseId) => sb.from('planner_courses').insert({ user_id: userId, course_id: courseId });
const dbPlannerRemove = (userId, courseId) => sb.from('planner_courses').delete().eq('user_id', userId).eq('course_id', courseId);

// ── 評價：修改／刪除 ──
const dbUpdateReview = (id, patch) => sb.from('reviews').update(patch).eq('id', id);
const dbDeleteReview = id => sb.from('reviews').delete().eq('id', id);
