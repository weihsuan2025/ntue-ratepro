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
  diff: { latte: '☕ 拿鐵', americano: '☕☕ 美式', espresso: '☕☕☕ 濃縮' },
  diffColor: { latte: 'teal', americano: 'amber', espresso: 'coral' },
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
    .select('id, stars, body, created_at, school_year, semester, course_id, courses(id, name, teacher)')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

async function dbFindOrCreateCourse({ name, teacher, dept }, userId) {
  const found = await sb.from('courses').select('id').eq('name', name).eq('teacher', teacher).maybeSingle();
  if (found.error) throw found.error;
  if (found.data) return found.data.id;
  const ins = await sb.from('courses').insert({ name, teacher, dept, created_by: userId }).select('id').single();
  if (ins.error) throw ins.error;
  return ins.data.id;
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
