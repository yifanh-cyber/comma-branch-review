/* ============================================================
   分校夥伴檢核系統｜前端
   ============================================================ */

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const VIEW_LABEL = {
  dashboard: '檢核儀表板', fill: '填寫檢核', calibration: '寬鬆度校準',
  settlement: '月結算與獎金', items: '職責與檢核項目', people: '夥伴名單', mine: '我的檢核紀錄',
};
const LIGHT_TEXT = { green: '綠燈', yellow: '黃燈', red: '紅燈', gray: '未填', na: '不適用' };

/** 部別標籤。畢業年級（＝算轉換率的年級）跟著部別走，GRAD_GRADE 定義在 fixtures.js */
const divTag = d => d ? `<span class="div-tag div-${d}" title="${d}部${GRAD_GRADE[d] ? `　畢業年級 ${GRAD_GRADE[d]}，算轉換率` : '　無畢業年級，不算轉換率'}">${d}部</span>` : '';

const state = { view: 'dashboard', period: 'weekly', calPeriod: 'weekly', onlyAlert: false, fillPeriod: 'weekly' };

/* ---------------- 身分 ---------------- */

function initIdentity() {
  const sel = $('#identity');
  sel.innerHTML = API.identityOptions()
    .map(o => `<option value="${o.email}">${esc(o.label)}</option>`).join('');
  sel.value = 'chair@demo.test';
  sel.onchange = () => { API.setIdentity(sel.value); boot(); };
}

function buildNav() {
  const id = API.getIdentity();
  $('#roleChip').textContent = { owner: '總部', director: '分校主任', partner: '夥伴' }[id.role];
  $('#roleChip').className = 'role-chip role-' + id.role;
  $('#nav').innerHTML = id.views
    .map(v => `<button data-view="${v}" class="${v === state.view ? 'on' : ''}">${VIEW_LABEL[v]}</button>`).join('');
  $$('#nav button').forEach(b => b.onclick = () => show(b.dataset.view));
  if (!id.views.includes(state.view)) state.view = id.views[0];
}

function show(v) {
  state.view = v;
  $$('.view').forEach(e => e.classList.toggle('on', e.id === 'view-' + v));
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  ({ dashboard: renderDashboard, fill: renderFill, calibration: renderCalibration, settlement: renderSettlement, items: renderItems, people: renderPeople, mine: renderMine }[v] || (() => {}))();
}

/* ---------------- 儀表板 ---------------- */

function renderDashboard() {
  const id = API.getIdentity();
  const d = API.getDashboard(state.period);
  const rows = state.onlyAlert ? d.rows.filter(r => r.alert || r.cells.some(c => c.state === 'missing')) : d.rows;

  $('#dashSub').textContent = (id.role === 'owner'
    ? `全公司 11 校 · ${d.rows.length} 位夥伴`
    : `${id.branches.join('／')} · ${d.rows.length} 位夥伴 · 僅顯示你負責的分校`)
    + ` · 示範今日 ${API.today} · 期間起算 2027-01-01`;

  // KPI
  const filled = d.rows.flatMap(r => r.cells.filter(c => c.state === 'filled'));
  const greens = filled.filter(c => c.light === 'green').length;
  const miss = d.rows.flatMap(r => r.cells.filter(c => c.state === 'missing')).length;
  const alerts = d.rows.filter(r => r.alert).length;
  const comp = d.rows.length ? Math.round(d.rows.reduce((s, r) => s + r.completion, 0) / d.rows.length) : 0;
  $('#dashKpis').innerHTML = `
    ${kpi('夥伴數', d.rows.length, '人')}
    ${kpi('綠燈比例', filled.length ? Math.round(greens / filled.length * 100) : 0, '%')}
    ${kpi('填寫完成率', comp, '%')}
    ${kpi('連紅警示', alerts, '人', alerts > 0)}
    ${kpi('漏填期數', miss, '期', miss > 0)}`;

  // 矩陣
  const cols = d.periods;
  const span = 5 + cols.length;
  let html = `<table class="matrix"><thead><tr>
      <th class="col-name">夥伴</th>
      <th class="col-stat s1">近況</th>
      <th class="col-stat s2">平均</th>
      <th class="col-stat s3">趨勢</th>
      <th class="col-stat s4">完成率</th>
      ${cols.map(p => `<th class="cell" title="${p.periodStart} ~ ${p.periodEnd}">${p.label}</th>`).join('')}
    </tr></thead><tbody>`;

  // 帶兩校的主任也要分段，否則兩校夥伴會混在一起看不出是誰的
  const groupByBranch = id.role === 'owner' || id.multiBranch;
  let lastBranch = null;
  rows.forEach(r => {
    if (groupByBranch && r.branch !== lastBranch) {
      lastBranch = r.branch;
      html += `<tr class="branch-row"><td colspan="${span}"><span style="position:sticky;left:12px">${divTag(r.division)}${esc(r.branch)}</span></td></tr>`;
    }
    html += `<tr>
      <td class="col-name">
        <span class="pname" data-history="${r.partnerId}">
          ${groupByBranch ? '' : divTag(r.division)}<b>${esc(r.name)}</b><span class="t">${esc(r.title)}</span>
          ${r.alert ? '<span class="flag">⚑ 連紅</span>' : ''}
          ${r.status === '離職' ? '<span class="tag-left">已離職</span>' : ''}
        </span>
      </td>
      <td class="col-stat s1"><span class="pill pill-${r.latestLight}">${LIGHT_TEXT[r.latestLight]}</span></td>
      <td class="col-stat s2 mono">${r.avg ?? '—'}</td>
      <td class="col-stat s3">${trendHtml(r.trend)}</td>
      <td class="col-stat s4 mono">${r.completion}%</td>
      ${r.cells.map(c => cellHtml(r.partnerId, c)).join('')}
    </tr>`;
  });
  html += '</tbody></table>';
  $('#matrixWrap').innerHTML = html;

  // 預設捲到「進行中」那一期，而不是年底的空白欄
  const wrap = $('#matrixWrap');
  const curIdx = Math.max(0, cols.findIndex(p => p.state === 'current'));
  const th = wrap.querySelectorAll('thead th.cell')[curIdx];
  if (th) wrap.scrollLeft = Math.max(0, th.offsetLeft + th.offsetWidth - wrap.clientWidth + 8);

  $$('[data-cell]').forEach(e => e.onclick = () => {
    const [pid, period, key] = e.dataset.cell.split('|');
    openReview(pid, period, key);
  });
  $$('[data-history]').forEach(e => e.onclick = () => openHistory(e.dataset.history));
}

const kpi = (k, v, u, alert) =>
  `<div class="kpi ${alert ? 'alert' : ''}"><div class="k">${k}</div><div class="v">${v}<small>${u}</small></div></div>`;

// 近 3 期平均與前 3 期平均差距 3 分以內視為持平，避免噪音被當成趨勢
const trendHtml = t => Math.abs(t) < 3 ? '<span class="trend-flat" title="持平">→</span>'
  : t > 0 ? `<span class="trend-up" title="近3期平均較前3期高 ${t} 分">↗ ${t.toFixed(0)}</span>`
    : `<span class="trend-down" title="近3期平均較前3期低 ${Math.abs(t)} 分">↘ ${t.toFixed(0)}</span>`;

function cellHtml(pid, c) {
  if (c.state === 'future') return `<td class="cell"><i class="lt lt-future"></i></td>`;
  if (c.state === 'na') return `<td class="cell"><i class="lt lt-na"></i></td>`;
  if (c.state === 'current') return `<td class="cell"><i class="lt lt-current" data-cell="${pid}|${c.periodKey.includes('W') ? 'weekly' : 'monthly'}|${c.periodKey}" title="進行中，尚未填寫"></i></td>`;
  const period = c.periodKey.includes('W') ? 'weekly' : 'monthly';
  const title = c.state === 'missing' ? `${c.periodKey}　未填寫` : `${c.periodKey}　${c.score} 分　${LIGHT_TEXT[c.light]}`;
  return `<td class="cell"><i class="lt lt-${c.light}" data-cell="${pid}|${period}|${c.periodKey}" title="${title}"></i></td>`;
}

/* ---------------- Drawer ---------------- */

function openDrawer(title, sub, body, foot) {
  $('#drawerTitle').textContent = title;
  $('#drawerSub').textContent = sub || '';
  $('#drawerBody').innerHTML = body;
  $('#drawerFoot').innerHTML = foot || '';
  $('#drawer').classList.add('on');
  $('#scrim').classList.add('on');
}
function closeDrawer() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); }
$('#drawerClose').onclick = closeDrawer;
$('#scrim').onclick = closeDrawer;

/* ---------------- 檢核明細／填寫 ---------------- */

let FORM = null;

function openReview(partnerId, period, periodKey) {
  const d = API.getReview(partnerId, period, periodKey);
  if (d.error) return openDrawer('無權檢視', '', '<p class="muted">這筆資料不屬於你的分校。</p>');
  const id = API.getIdentity();
  const editable = id.role === 'director' && !['locked', 'settled'].includes(d.review?.status);
  const sub = `${d.periodInfo.periodKey}　${d.periodInfo.periodStart} ~ ${d.periodInfo.periodEnd}　·　${d.template.name}`;

  if (!editable) return openDrawer(`${d.partner.name}｜${period === 'weekly' ? '週檢核' : '月檢核'}`, sub, readonlyBody(d));

  FORM = { partnerId, period, periodKey, items: d.items, values: {} };
  d.items.forEach(it => FORM.values[it.itemId] = { rawInput: it.value, isNA: it.isNA, note: it.note });
  openDrawer(`${d.partner.name}｜${period === 'weekly' ? '週檢核' : '月檢核'}`, sub, formBody(d), `
    <button class="btn" id="btnSubmit">送出檢核</button>
    <button class="btn ghost" id="btnDraft">暫存草稿</button>
    <span class="muted" id="saveMsg"></span>`);
  bindForm();
  $('#btnSubmit').onclick = () => doSave('submitted');
  $('#btnDraft').onclick = () => doSave('draft');
}

function readonlyBody(d) {
  const r = d.review;
  if (!r) return `<p class="muted">本期尚未填寫（灰燈）。漏填不以 0 分計，但會列入主任的填寫完成率。</p>`;
  let h = `<div class="score-head">
      <span class="n">${r.rawScore ?? '—'}</span>
      <span class="pill pill-${r.light}">${LIGHT_TEXT[r.light]}</span>
      <span class="muted">填寫：${esc(r.reviewerEmail || '')}　${esc(r.submittedAt || '')}</span>
    </div>`;
  if (d.items.length) {
    let cat = '';
    byCategory(d.items).forEach(it => {
      if (it.category !== cat) { cat = it.category; h += `<div class="cat">${esc(cat)}</div>`; }
      h += `<div class="itemrow">
        <div><div class="nm">${esc(it.name)}</div>
          <div class="meta">權重 ${it.weight}　${scoreTypeLabel(it)}</div></div>
        <div class="val">${it.isNA ? '<span class="muted">N/A</span>'
          : `${fmtRaw(it, it.value)}　→　<b>${Math.round(it.normalized)}</b>　<span class="pill pill-${it.light}">${LIGHT_TEXT[it.light]}</span>`}</div>
      </div>`;
    });
  }
  h += `<div class="field" style="margin-top:18px"><label>給夥伴的回饋（夥伴看得到）</label><div>${esc(r.feedbackToPartner) || '<span class="muted">—</span>'}</div></div>`;
  if (r.internalNote !== undefined) h += `<div class="field"><label>對內備註（夥伴看不到）</label><div>${esc(r.internalNote) || '<span class="muted">—</span>'}</div></div>`;
  return h;
}

/** 同分類的項目排在一起（分類順序＝第一次出現的順序） */
function byCategory(items) {
  const order = [];
  items.forEach(i => { if (!order.includes(i.category)) order.push(i.category); });
  return [...items].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}

const scoreTypeLabel = it => it.scoreType === 'light' ? '三燈'
  : it.scoreType === 'score' ? '0–100 分'
    : `量化：${it.target}${it.unit} → 100 分、${it.floor}${it.unit} → 0 分`;

const fmtRaw = (it, v) => it.scoreType === 'light' ? LIGHT_TEXT[v] : `${v}${it.unit || (it.scoreType === 'score' ? ' 分' : '')}`;

function formBody(d) {
  let h = '', cat = '';
  byCategory(d.items).forEach(it => {
    if (it.category !== cat) { cat = it.category; h += `<div class="cat">${esc(cat)}</div>`; }
    h += `<div class="itemrow" data-item="${it.itemId}">
      <div><div class="nm">${esc(it.name)}</div>
        ${it.description ? `<div class="meta">${esc(it.description)}</div>` : ''}
        <div class="meta">權重 ${it.weight}　${scoreTypeLabel(it)}</div></div>
      <div class="val">${control(it)}</div>
    </div>`;
  });
  const r = d.review;
  h += `<div class="field" style="margin-top:18px"><label>給夥伴的回饋 <span class="hint">夥伴登入後看得到</span></label>
      <textarea id="fFeedback">${esc(r?.feedbackToPartner || '')}</textarea></div>
    <div class="field"><label>對內備註 <span class="hint">僅主任與總部可見</span></label>
      <textarea id="fInternal">${esc(r?.internalNote || '')}</textarea></div>
    <div class="live"><span class="muted">加權總分</span><span class="big" id="liveScore">—</span>
      <span class="pill pill-gray" id="liveLight">未填</span>
      <span class="muted" id="liveWeight"></span></div>`;
  return h;
}

function control(it) {
  const v = it.value, na = it.isNA;
  if (it.scoreType === 'light') {
    return `<span class="lightpick">
      <button class="g ${v === 'green' && !na ? 'on' : ''}" data-set="${it.itemId}:green">綠</button>
      <button class="y ${v === 'yellow' && !na ? 'on' : ''}" data-set="${it.itemId}:yellow">黃</button>
      <button class="r ${v === 'red' && !na ? 'on' : ''}" data-set="${it.itemId}:red">紅</button>
      ${it.allowNA ? `<button class="n ${na ? 'on' : ''}" data-set="${it.itemId}:na">N/A</button>` : ''}
    </span>`;
  }
  const unit = it.scoreType === 'score' ? '分' : it.unit;
  return `<input type="number" step="${it.scoreType === 'score' ? 1 : 0.5}" value="${na ? '' : (v ?? '')}" data-num="${it.itemId}"> <span class="muted">${unit}</span>
    ${it.allowNA ? `<button class="btn ghost" style="padding:4px 8px;margin-left:6px" data-set="${it.itemId}:na">N/A</button>` : ''}`;
}

function bindForm() {
  $$('[data-set]').forEach(b => b.onclick = () => {
    const [itemId, val] = b.dataset.set.split(':');
    if (val === 'na') FORM.values[itemId] = { rawInput: null, isNA: true };
    else FORM.values[itemId] = { rawInput: val, isNA: false };
    const row = b.closest('.itemrow');
    row.querySelectorAll('.lightpick button').forEach(x => x.classList.toggle('on', x.dataset.set === b.dataset.set));
    const num = row.querySelector('[data-num]');
    if (num && val === 'na') num.value = '';
    live();
  });
  $$('[data-num]').forEach(i => i.oninput = () => {
    FORM.values[i.dataset.num] = { rawInput: i.value === '' ? null : Number(i.value), isNA: false };
    const naBtn = i.closest('.itemrow').querySelector('[data-set$=":na"]');
    if (naBtn) naBtn.classList.remove('on');
    live();
  });
  live();
}

function live() {
  const scores = {};
  Object.entries(FORM.values).forEach(([k, v]) => scores[k] = v);
  const s = API.weightedScore(FORM.items, scores);
  const effective = FORM.items.filter(it => {
    const v = scores[it.itemId];
    return v && !v.isNA && v.rawInput !== null && v.rawInput !== '';
  }).reduce((a, it) => a + it.weight, 0);
  $('#liveScore').textContent = s ?? '—';
  const l = API.periodLight(s);
  $('#liveLight').className = 'pill pill-' + l;
  $('#liveLight').textContent = LIGHT_TEXT[l];
  const naW = FORM.items.filter(it => scores[it.itemId]?.isNA).reduce((a, it) => a + it.weight, 0);
  $('#liveWeight').textContent = `有效權重 ${effective}／100` + (naW ? `（N/A ${naW} 已重新分攤）` : '');
  $('#btnSubmit').disabled = effective + naW < 100;
}

function doSave(status) {
  const res = API.saveReview({
    partnerId: FORM.partnerId, period: FORM.period, periodKey: FORM.periodKey,
    values: FORM.values, status,
    feedbackToPartner: $('#fFeedback').value, internalNote: $('#fInternal').value,
  });
  if (res.error) { $('#saveMsg').textContent = '儲存失敗：' + res.error; return; }
  $('#saveMsg').textContent = `已${status === 'submitted' ? '送出' : '暫存'}：${res.rawScore} 分`;
  renderDashboard();
  if (state.view === 'fill') renderFill();
}

/* ---------------- 個人歷程 ---------------- */

function openHistory(partnerId) {
  const h = API.getHistory(partnerId);
  if (h.error) return openDrawer('無權檢視', '', '<p class="muted">這位夥伴不屬於你的分校。</p>');
  const wk = h.weekly, mo = h.monthly;
  const perf = ['2027-01', '2027-02', '2027-03'].map(m => ({ m, ...API.monthlyPerformance(partnerId, m) }));

  const body = `
    <div class="card" style="margin:0 0 16px">
      <h3>週檢核分數趨勢</h3>
      ${sparkline(wk.map(w => w.score))}
      <div class="timeline">${wk.map(w => `<i class="lt lt-${w.light}" title="${w.periodKey} ${w.score ?? '未填'}"></i>`).join('')}</div>
    </div>
    <div class="card" style="margin:0 0 16px">
      <h3>月績效（週 ${h.template.weeklyWeight}％ ＋ 月 ${h.template.monthlyWeight}％）</h3>
      <table class="data"><thead><tr><th>月份</th><th class="num">週平均</th><th class="num">月檢核</th><th class="num">月績效</th><th>燈號</th></tr></thead><tbody>
      ${perf.map(p => `<tr><td>${p.m}</td>
        <td class="num">${p.weeklyAvg ?? '—'} <span class="muted">(${p.weeklyCount}/${p.weeklyDue})</span></td>
        <td class="num">${p.monthly ?? '—'}</td><td class="num"><b>${p.final ?? '—'}</b></td>
        <td><span class="pill pill-${p.light}">${LIGHT_TEXT[p.light]}</span></td></tr>`).join('')}
      </tbody></table>
    </div>
    <div class="card" style="margin:0">
      <h3>歷次回饋</h3>
      ${[...mo].reverse().filter(m => m.feedback).map(m => `
        <div class="itemrow"><div><div class="nm">${m.periodKey}　<span class="pill pill-${m.light}">${LIGHT_TEXT[m.light]}</span></div>
        <div class="meta">${esc(m.feedback)}</div>
        ${m.internalNote ? `<div class="meta" style="color:var(--red)">內部：${esc(m.internalNote)}</div>` : ''}</div>
        <div class="val mono">${m.score ?? '—'}</div></div>`).join('') || '<p class="muted">尚無月檢核回饋。</p>'}
    </div>`;
  openDrawer(`${h.partner.name}｜個人歷程`, `${h.partner.branch}　${h.partner.title}　到職 ${h.partner.hireDate}`, body);
}

function sparkline(data) {
  const W = 500, H = 120, pad = 18;
  const n = data.length;
  const x = i => pad + i * (W - pad * 2) / Math.max(1, n - 1);
  const y = v => H - pad - (v - 50) / 50 * (H - pad * 2);
  let segs = [], cur = [];
  data.forEach((v, i) => { if (v == null) { if (cur.length > 1) segs.push(cur); cur = []; } else cur.push([x(i), y(v)]); });
  if (cur.length > 1) segs.push(cur);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <line x1="${pad}" x2="${W - pad}" y1="${y(85)}" y2="${y(85)}" stroke="#2A9D8F" stroke-dasharray="3 3" stroke-width="1"/>
    <line x1="${pad}" x2="${W - pad}" y1="${y(70)}" y2="${y(70)}" stroke="#E63946" stroke-dasharray="3 3" stroke-width="1"/>
    ${segs.map(s => `<polyline points="${s.map(p => p.join(',')).join(' ')}" fill="none" stroke="#111" stroke-width="2"/>`).join('')}
    ${data.map((v, i) => v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="2.5" fill="${v >= 85 ? '#2A9D8F' : v >= 70 ? '#E9A23B' : '#E63946'}"/>`).join('')}
    <text x="${pad}" y="${y(85) - 4}" font-size="9" fill="#2A9D8F">85</text>
    <text x="${pad}" y="${y(70) - 4}" font-size="9" fill="#E63946">70</text>
  </svg>`;
}

/* ---------------- 填寫頁 ---------------- */

function renderFill() {
  const id = API.getIdentity();
  const d = API.getDashboard(state.fillPeriod);
  const sel = $('#fillPartner');
  const keep = sel.value;
  // 帶兩校的主任要看得出這個夥伴是哪一校的，不然同名或同職稱會選錯人
  sel.innerHTML = d.rows.map(r => `<option value="${r.partnerId}">${id.multiBranch ? esc(r.branch) + '｜' : ''}${esc(r.name)}（${esc(r.title)}）</option>`).join('');
  if (keep) sel.value = keep;
  const keySel = $('#fillPeriodKey');
  keySel.innerHTML = API.periods[state.fillPeriod].filter(p => p.state !== 'future')
    .reverse().map(p => `<option value="${p.periodKey}">${p.periodKey}　${p.periodStart}~${p.periodEnd}${p.state === 'current' ? '（進行中）' : ''}</option>`).join('');
  $('#fillOpen').onclick = () => openReview(sel.value, state.fillPeriod, keySel.value);

  const todo = API.getTodo();
  const bCol = id.multiBranch ? '<th>分校</th>' : '';
  $('#todoList').innerHTML = todo.length ? `<table class="data"><thead><tr>${bCol}<th>夥伴</th><th>類型</th><th>期間</th><th>截止</th><th></th></tr></thead><tbody>
    ${todo.slice(0, 40).map(t => `<tr>${id.multiBranch ? `<td class="muted">${esc(t.branch)}</td>` : ''}<td>${esc(t.name)}</td><td>${t.period === 'weekly' ? '週檢核' : '月檢核'}</td>
      <td class="mono">${t.periodKey}</td><td class="mono muted">${t.periodEnd}</td>
      <td><button class="btn ghost" style="padding:4px 12px" data-todo="${t.partnerId}|${t.period}|${t.periodKey}">填寫</button></td></tr>`).join('')}
    </tbody></table>${todo.length > 40 ? `<p class="muted">另有 ${todo.length - 40} 筆未顯示。</p>` : ''}`
    : '<p class="muted">沒有待填項目，全部都填完了。</p>';
  $$('[data-todo]').forEach(b => b.onclick = () => openReview(...b.dataset.todo.split('|')));

  const a = API.getAudit();
  $('#auditList').innerHTML = a.length ? `<table class="data"><tbody>${a.map(x =>
    `<tr><td class="muted mono">${x.at.slice(0, 16).replace('T', ' ')}</td><td>${esc(x.who)}</td><td>${esc(x.action)}</td><td>${esc(x.target)}</td><td class="num mono">${x.after ?? ''}</td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">本次工作階段尚無操作。</p>';
}

/* ---------------- 校準 ---------------- */

function renderCalibration() {
  const c = API.getCalibration(state.calPeriod);
  if (c.error) return;
  $('#calTable').innerHTML = `
    <p class="muted">全公司 ${c.rows.length} 校平均 ${c.mean} 分。<b>差距 +5 分以上</b>且綠燈率偏高，通常代表該校門檻偏鬆，而非團隊特別強。</p>
    <table class="data"><thead><tr>
      <th>分校</th><th class="num">人數</th><th class="num">平均分</th><th class="num">與全公司差距</th>
      <th>給分分佈（綠／黃／紅）</th><th class="num">綠燈率</th><th class="num">填寫完成率</th><th class="num">調整係數</th>
    </tr></thead><tbody>
    ${c.rows.map(r => {
      const t = Math.max(1, r.n);
      return `<tr>
        <td><b>${esc(r.branch)}</b></td>
        <td class="num">${r.headcount}</td>
        <td class="num"><b>${r.avg}</b></td>
        <td class="num ${r.gap > 5 ? 'trend-up' : r.gap < -5 ? 'trend-down' : 'muted'}">${r.gap > 0 ? '+' : ''}${r.gap}</td>
        <td><span class="distbar">
          <i style="width:${r.dist.green / t * 100}%;background:var(--green)"></i>
          <i style="width:${r.dist.yellow / t * 100}%;background:var(--amber)"></i>
          <i style="width:${r.dist.red / t * 100}%;background:var(--red)"></i></span>
          <span class="muted mono"> ${r.dist.green}/${r.dist.yellow}/${r.dist.red}</span></td>
        <td class="num">${r.greenRate}%</td>
        <td class="num ${r.completion < 80 ? 'trend-down' : ''}">${r.completion}%</td>
        <td class="num mono">${r.factor.toFixed(2)}</td>
      </tr>`;
    }).join('')}
    </tbody></table>`;
}

/* ---------------- 結算 ---------------- */

/** 檢核資料不足：該月週檢核填不到一半，或月檢核根本沒填 */
const thin = r => r.monthly == null || (r.weeklyDue && r.weeklyCount / r.weeklyDue < .5);

function renderSettlement() {
  const sel = $('#settleMonth');
  if (!sel.options.length) {
    sel.innerHTML = ['2027-01', '2027-02', '2027-03'].map(m => `<option>${m}</option>`).join('');
    sel.value = '2027-02';
    sel.onchange = renderSettlement;
  }
  const s = API.getSettlement(sel.value);
  if (s.error) return;
  const thinCount = s.rows.filter(thin).length;
  $('#settleTotal').textContent = `獎金合計 NT$ ${s.total.toLocaleString()}（示範金額）`;
  $('#settleTable').innerHTML = `
    ${thinCount ? `<div class="notice">有 <b>${thinCount}</b> 位夥伴本月檢核資料不足（⚠），分數是用少數幾期算出來的，代表性不足。
      建議請主任補填後再結算，否則「漏填不以 0 分計」會變成少填反而不吃虧。</div>` : ''}
    <table class="data"><thead><tr>
      <th>分校</th><th>夥伴</th><th>職稱</th><th class="num">週平均</th><th class="num">月檢核</th>
      <th class="num">月績效</th><th>燈號</th><th>級距</th><th class="num">基準</th><th class="num">獎金</th>
    </tr></thead><tbody>
    ${s.rows.map(r => `<tr>
      <td class="muted">${esc(r.branch)}</td><td><b>${esc(r.name)}</b>${r.status === '離職' ? ' <span class="tag-left">已離職</span>' : ''}</td>
      <td class="muted">${esc(r.title)}</td>
      <td class="num ${r.weeklyDue && r.weeklyCount / r.weeklyDue < .5 ? 'trend-down' : ''}">${r.weeklyAvg ?? '—'} <span class="muted">(${r.weeklyCount}/${r.weeklyDue})</span></td>
      <td class="num ${r.monthly == null ? 'trend-down' : ''}">${r.monthly ?? '—'}</td>
      <td class="num"><b>${r.final ?? '—'}</b>${thin(r) ? ' <span class="flag" title="檢核資料不足，建議補填後再結算">⚠</span>' : ''}</td>
      <td><span class="pill pill-${r.light}">${LIGHT_TEXT[r.light]}</span></td>
      <td>${r.tier}</td>
      <td class="num muted">${r.baseBonus.toLocaleString()}</td>
      <td class="num"><b>${r.bonus.toLocaleString()}</b></td>
    </tr>`).join('')}
    </tbody></table>`;
  $('#exportCsv').onclick = () => {
    const head = ['分校', '夥伴', '職稱', '週平均', '月檢核', '月績效', '燈號', '級距', '基準獎金', '獎金'];
    const lines = [head.join(','), ...s.rows.map(r => [r.branch, r.name, r.title, r.weeklyAvg ?? '', r.monthly ?? '', r.final ?? '', LIGHT_TEXT[r.light], r.tier, r.baseBonus, r.bonus].join(','))];
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `績效結算_${s.monthKey}_示範.csv`; a.click();
  };
}

/* ---------------- 檢核項目 ---------------- */

function renderItems() {
  const tpls = API.getItems();
  const editable = tpls.some(t => t.editable);
  $('#itemsSub').innerHTML = editable
    ? '這裡定義你分校老師的職責。項目、分類、評分方式、權重都由你決定，系統只強制「同一週期權重合計 100」。'
    : '各分校主任自訂自己的職責項目。總部只能看，不能代改 —— 項目是各校的事，總部管的是尺度（見寬鬆度校準）。';

  $('#itemsToolbar').hidden = !editable;
  $('#itemsMsg').textContent = '';

  $('#itemsList').innerHTML = tpls.map(t => `
    <div class="card" data-tpl="${t.templateId}">
      <h3>${esc(t.name)}　<span class="muted" style="font-weight:400">${t.headcount} 人適用</span>
        ${t.editable ? '' : '<span class="tag-left" style="margin-left:8px">唯讀</span>'}
        ${t.editable && !t.headcount ? '<button class="x-row" data-deltpl title="刪除這份職務">×</button>' : ''}</h3>
      <div class="split">
        月績效佔比：週檢核
        ${t.editable
          ? `<input type="number" class="w-in" data-split="weekly" value="${t.weeklyWeight}">％／月檢核
             <input type="number" class="w-in" data-split="monthly" value="${t.monthlyWeight}">％
             <button class="btn ghost sm" data-savesplit="1">儲存佔比</button>
             <span class="muted" data-splitmsg></span>`
          : `${t.weeklyWeight}％／月檢核 ${t.monthlyWeight}％`}
      </div>
      ${itemTable('週檢核', 'weekly', t.weekly, t.weeklySum, t.editable)}
      ${itemTable('月檢核', 'monthly', t.monthly, t.monthlySum, t.editable)}
      ${t.retired.length ? `<div class="notice info">已停用 ${t.retired.length} 項（${t.retired.map(r => esc(r.name)).join('、')}）—— 因為有歷史分數，保留以便舊紀錄仍顯示得出來，不再計入權重。</div>` : ''}
    </div>`).join('');

  if (editable) { bindItemEditor(); bindTemplateAdmin(); }
}

const TEMPLATE_ERR = {
  FORBIDDEN: '只有分校主任能開職務',
  FORBIDDEN_BRANCH: '這間分校不在你負責的範圍',
  NAME_REQUIRED: '請填職務名稱',
  NAME_TAKEN: '這間分校已經有同名的職務了',
  TEMPLATE_MISMATCH: '只能複製同一間分校的職務',
  IN_USE: '還有夥伴適用這份職務，先把他們改到別份再刪',
  HAS_HISTORY: '這份職務已經有檢核紀錄，刪掉舊紀錄會對不回來',
};

function bindTemplateAdmin() {
  $('#btnAddTemplate').onclick = openTemplateForm;
  $$('#itemsList [data-deltpl]').forEach(btn => {
    btn.onclick = () => {
      const card = btn.closest('[data-tpl]');
      const name = card.querySelector('h3').textContent.trim();
      if (!confirm(`刪除「${name}」？這份職務還沒有人適用，刪掉不影響任何紀錄。`)) return;
      const res = API.deleteTemplate(card.dataset.tpl);
      if (res.error) { $('#itemsMsg').textContent = TEMPLATE_ERR[res.error] || res.error; return; }
      renderItems();
      $('#itemsMsg').textContent = '已刪除這份職務。';
    };
  });
}

function openTemplateForm() {
  const d = API.getTemplateOptions();
  openDrawer('新增職務', '先取名字，項目開完再慢慢填', `
    <div class="pform">
      ${d.branches.length > 1 ? `<div class="field"><label>分校</label>
        <select class="std" data-t="branch">${d.branches.map(b => `<option>${esc(b)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label>職務名稱</label>
        <input class="std" data-t="name" placeholder="例：自然總導師">
        <div class="meta">顯示為「${esc(d.branches[0] || '')}｜你填的名字」。這只決定檢核項目；獎金基數看的是夥伴的職稱。</div></div>
      <div class="field"><label>項目怎麼來</label>
        <select class="std" data-t="copyFrom">
          <option value="">空白起步（先放一個待填項目）</option>
          ${d.copyFrom.map(t => `<option value="${t.templateId}">複製 ${esc(t.name)}</option>`).join('')}
        </select>
        <div class="meta">複製來的項目可以直接改，不會動到原本那份。</div></div>
      <div class="notice warn" data-terr hidden></div>
    </div>`,
    `<button class="btn" id="btnSaveTemplate">新增</button>
     <button class="btn ghost" id="btnCancelTemplate">取消</button>`);

  $('#btnSaveTemplate').onclick = submitTemplate;
  $('#btnCancelTemplate').onclick = closeDrawer;

  const branchSel = $('#drawerBody [data-t="branch"]');
  if (branchSel) branchSel.onchange = () => {
    // 複製來源只能是同一間分校的職務
    $('#drawerBody [data-t="copyFrom"]').innerHTML =
      '<option value="">空白起步（先放一個待填項目）</option>' +
      d.copyFrom.filter(t => t.branch === branchSel.value)
        .map(t => `<option value="${t.templateId}">複製 ${esc(t.name)}</option>`).join('');
  };
  if (branchSel) branchSel.onchange();
}

function submitTemplate() {
  const get = f => $(`#drawerBody [data-t="${f}"]`)?.value || '';
  const d = API.getTemplateOptions();
  const res = API.createTemplate({
    branch: get('branch') || d.branches[0],
    name: get('name'),
    copyFrom: get('copyFrom'),
  });
  if (res.error) {
    const box = $('#drawerBody [data-terr]');
    box.hidden = false; box.className = 'notice warn';
    box.textContent = TEMPLATE_ERR[res.error] || res.error;
    return;
  }
  closeDrawer();
  renderItems();
  $('#itemsMsg').textContent = '已新增職務，往下捲到最後一份開始填項目。';
}

const SCORE_TYPES = { light: '三燈', score: '0–100 分', number: '量化數值' };
const SCORE_HINT = { light: '綠 100／黃 60／紅 0', score: '直接給 0–100 分', number: '底線→0 分、目標→100 分；目標小於底線即「越小越好」' };

const itemTable = (title, period, items, sum, editable) => `
  <div class="itemblock" data-period="${period}">
    <div class="cat">${title}　權重合計 <b data-sum style="color:${sum === 100 ? 'var(--green)' : 'var(--red)'}">${sum}</b>／100 <span data-sumflag>${sum === 100 ? '✓' : '⚠ 無法送出'}</span></div>
    <table class="data items-tbl"><thead><tr>
      <th style="width:100px">分類</th><th>職責項目</th>${editable ? '<th>評分說明（填寫時看得到）</th>' : ''}
      <th style="width:96px">評分方式</th>${editable ? '<th style="width:160px">量化範圍（底線／目標／單位）</th>' : ''}
      <th class="num" style="width:70px">權重</th><th style="width:60px">可N/A</th>${editable ? '<th style="width:40px"></th>' : ''}
    </tr></thead><tbody data-rows>
    ${byCategory(items).map(i => editable ? itemRowEdit(i) : `
      <tr><td class="muted">${esc(i.category)}</td><td>${esc(i.name)}<div class="meta">${esc(i.description || '')}</div></td>
      <td class="muted">${scoreTypeLabel(i)}</td><td class="num"><b>${i.weight}</b></td>
      <td>${i.allowNA ? '可' : '—'}</td></tr>`).join('')}
    </tbody></table>
    ${editable ? `<div class="toolbar" style="margin:10px 0 0">
      <button class="btn ghost sm" data-addrow>＋ 新增職責</button>
      <button class="btn sm" data-saveitems>儲存這份職責</button>
      <span class="muted" data-itemsmsg></span>
    </div>` : ''}
  </div>`;

const itemRowEdit = (i = {}) => `
  <tr>
    <td><input class="t-in" data-f="category" value="${esc(i.category || '')}" placeholder="教學品質"></td>
    <td><input class="t-in" data-f="name" value="${esc(i.name || '')}" placeholder="職責項目名稱"></td>
    <td><input class="t-in" data-f="description" value="${esc(i.description || '')}" placeholder="怎麼樣算達標"></td>
    <td><select class="t-in" data-f="scoreType" title="${SCORE_HINT[i.scoreType] || ''}">
      ${Object.entries(SCORE_TYPES).map(([k, v]) => `<option value="${k}" ${i.scoreType === k ? 'selected' : ''}>${v}</option>`).join('')}
    </select></td>
    <td class="rangecell">
      <input class="t-in xs" data-f="floor" value="${i.floor ?? ''}" placeholder="底線" title="此值＝0 分">
      <input class="t-in xs" data-f="target" value="${i.target ?? ''}" placeholder="目標" title="此值＝100 分">
      <input class="t-in xs" data-f="unit" value="${esc(i.unit || '')}" placeholder="單位">
    </td>
    <td class="num"><input type="number" class="t-in num" data-f="weight" value="${i.weight ?? ''}"></td>
    <td style="text-align:center"><input type="checkbox" data-f="allowNA" ${i.allowNA ? 'checked' : ''}></td>
    <td><button class="x-row" data-delrow title="刪除這列">×</button></td>
    <input type="hidden" data-f="itemId" value="${esc(i.itemId || '')}">
  </tr>`;

function bindItemEditor() {
  $$('#itemsList .itemblock').forEach(block => {
    const tplId = block.closest('[data-tpl]').dataset.tpl;
    const period = block.dataset.period;
    const rows = () => [...block.querySelectorAll('tbody tr')];

    const readRow = tr => {
      const g = f => tr.querySelector(`[data-f="${f}"]`);
      return {
        itemId: g('itemId').value, category: g('category').value, name: g('name').value,
        description: g('description').value, scoreType: g('scoreType').value,
        weight: g('weight').value, unit: g('unit').value,
        target: g('target').value, floor: g('floor').value,
        allowNA: g('allowNA').checked,
      };
    };

    const refresh = () => {
      const sum = Math.round(rows().reduce((s, tr) => s + (Number(tr.querySelector('[data-f="weight"]').value) || 0), 0) * 10) / 10;
      const ok = sum === 100;
      block.querySelector('[data-sum]').textContent = sum;
      block.querySelector('[data-sum]').style.color = ok ? 'var(--green)' : 'var(--red)';
      block.querySelector('[data-sumflag]').textContent = ok ? '✓' : `⚠ 還差 ${Math.round((100 - sum) * 10) / 10}`;
      // 只有量化型才需要範圍，其餘列把範圍欄位收起來免得誤填
      rows().forEach(tr => tr.querySelector('.rangecell').classList
        .toggle('off', tr.querySelector('[data-f="scoreType"]').value !== 'number'));
    };

    block.addEventListener('input', refresh);
    block.addEventListener('change', refresh);
    block.querySelector('[data-addrow]').onclick = () => {
      block.querySelector('tbody').insertAdjacentHTML('beforeend', itemRowEdit({ scoreType: 'light' }));
      refresh();
    };
    block.addEventListener('click', e => {
      if (!e.target.matches('[data-delrow]')) return;
      e.target.closest('tr').remove();
      refresh();
    });
    block.querySelector('[data-saveitems]').onclick = () => {
      const msg = block.querySelector('[data-itemsmsg]');
      const res = API.saveItems(tplId, period, rows().map(readRow));
      if (res.error) {
        msg.style.color = 'var(--red)';
        msg.textContent = {
          WEIGHT_SUM: `權重合計 ${res.sum}，必須剛好 100`,
          NAME_REQUIRED: '有職責項目沒有填名稱',
          RANGE_REQUIRED: '量化項目要填底線與目標，且兩者不能相同',
          EMPTY: '至少要有一項職責',
          FORBIDDEN: '只有該分校主任能改自己分校的職責',
        }[res.error] || res.error;
        return;
      }
      msg.style.color = 'var(--green)';
      msg.textContent = `已儲存 ${res.count} 項${res.retired ? `，${res.retired} 項因有歷史分數改為停用` : ''}${res.removed ? `，刪除 ${res.removed} 項` : ''}`;
      setTimeout(renderItems, 1200);
    };
    refresh();
  });

  $$('#itemsList [data-savesplit]').forEach(btn => {
    const card = btn.closest('[data-tpl]');
    btn.onclick = () => {
      const w = card.querySelector('[data-split="weekly"]').value;
      const m = card.querySelector('[data-split="monthly"]').value;
      const msg = card.querySelector('[data-splitmsg]');
      const res = API.saveTemplateWeights(card.dataset.tpl, w, m);
      msg.style.color = res.error ? 'var(--red)' : 'var(--green)';
      msg.textContent = res.error === 'SPLIT_SUM' ? `週＋月必須等於 100，目前 ${res.sum}` : res.error ? res.error : '已儲存';
    };
  });
}

/* ---------------- 人員維護 ---------------- */

const STATUSES = ['在職', '留停', '離職'];

function renderPeople() {
  const id = API.getIdentity();
  const d = API.getPeople();
  if (d.error) return;

  $('#peopleSub').textContent = (id.role === 'owner'
    ? `全公司 ${d.branches.length} 校 · ${d.rows.length} 位夥伴`
    : `${d.branches.join('／')} · ${d.rows.length} 位夥伴 · 只能維護你負責的分校`)
    + ' · 新增後從到職日當期開始列入待填，之前的期間不算漏填';

  const rows = d.rows.filter(r => state.showLeft || r.status !== '離職');
  const bCol = d.multiBranch ? '<th style="width:110px">分校</th>' : '';

  $('#peopleTable').innerHTML = `
    <table class="data">
      <thead><tr>${bCol}<th>姓名</th><th style="width:100px">職稱</th><th>帳號（email）</th>
        <th>適用職責</th><th style="width:100px">到職日</th><th style="width:70px">狀態</th>
        <th class="num" style="width:70px">已檢核</th><th style="width:76px"></th></tr></thead>
      <tbody>
        ${rows.length ? rows.map(r => `<tr data-pid="${r.partnerId}">
          ${d.multiBranch ? `<td class="muted">${esc(r.branch)}</td>` : ''}
          <td>${divTag(r.division)}<b>${esc(r.name)}</b></td>
          <td>${esc(r.title)}</td>
          <td class="muted">${esc(r.email)}</td>
          <td class="muted">${esc(r.templateName)}</td>
          <td class="muted">${esc(r.hireDate || '—')}</td>
          <td>${r.status === '在職' ? '在職' : `<span class="tag-left">${esc(r.status)}${r.leftDate ? ' ' + esc(r.leftDate) : ''}</span>`}</td>
          <td class="num muted">${r.reviewCount}</td>
          <td><button class="btn ghost sm" data-edit="${r.partnerId}">編輯</button></td>
        </tr>`).join('')
        : `<tr><td colspan="9" class="muted">還沒有夥伴，點「＋ 新增夥伴」開始建名單。</td></tr>`}
      </tbody>
    </table>`;

  $$('#peopleTable [data-edit]').forEach(b => b.onclick = () => openPartnerForm(d, d.rows.find(r => r.partnerId === b.dataset.edit)));
  $('#btnAddPartner').onclick = () => openPartnerForm(d, null);
  $('#showLeft').checked = !!state.showLeft;
  $('#showLeft').onchange = e => { state.showLeft = e.target.checked; renderPeople(); };
}

const PARTNER_ERR = {
  NAME_REQUIRED: '請填姓名',
  EMAIL_INVALID: 'email 格式不對',
  EMAIL_TAKEN: '這個 email 已經有人在用',
  HIREDATE_REQUIRED: '請填到職日',
  TEMPLATE_MISMATCH: '職責模板必須是該分校的',
  LEFTDATE_REQUIRED: '狀態是離職就要填離職日',
  LEFTDATE_BEFORE_HIRE: '離職日不能早於到職日',
  FORBIDDEN_BRANCH: '只能維護你負責的分校',
  FORBIDDEN: '沒有權限',
};

function openPartnerForm(d, p) {
  const isNew = !p;
  const branch = p?.branch || d.branches[0];

  const body = `
    <div class="pform">
      <div class="field"><label>姓名</label><input class="std" data-p="name" value="${esc(p?.name || '')}" placeholder="王小明"></div>
      <div class="field"><label>帳號（email）</label>
        <input class="std" data-p="email" value="${esc(p?.email || '')}" placeholder="name@company.com">
        <div class="meta">系統以 email 認身分，要填實際可登入的 Google 帳號。</div></div>
      <div class="field"><label>分校</label>
        <select class="std" data-p="branch" ${d.branches.length > 1 ? '' : 'disabled'}>
          ${d.branches.map(b => `<option value="${esc(b)}" ${b === branch ? 'selected' : ''}>${esc(b)}</option>`).join('')}
        </select></div>
      <div class="field"><label>適用職責（模板）</label>
        <select class="std" data-p="templateId"></select>
        <div class="meta">決定這個人要被哪一組職責項目檢核。</div></div>
      <div class="field"><label>職稱</label>
        <select class="std" data-p="title">
          ${d.titles.map(t => `<option value="${esc(t)}" ${p?.title === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        </select>
        <div class="meta">職稱決定獎金基數，所以只能選已設定的這幾種。</div></div>
      <div class="field"><label>到職日</label>
        <input class="std" type="date" data-p="hireDate" value="${esc(p?.hireDate || '')}">
        <div class="meta">這天之前的期間不會要求檢核，也不算主任漏填。</div></div>
      <div class="field"><label>狀態</label>
        <select class="std" data-p="status">
          ${STATUSES.map(s => `<option value="${s}" ${(p?.status || '在職') === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select></div>
      <div class="field" data-leftwrap><label>離職日</label>
        <input class="std" type="date" data-p="leftDate" value="${esc(p?.leftDate || '')}">
        <div class="meta">離職後的期間不再要求填寫，歷史分數保留。</div></div>
      ${!isNew && p.reviewCount ? `<div class="notice info">已有 ${p.reviewCount} 筆檢核紀錄。改職責模板只影響之後的期間，歷史分數不會跟著變。</div>` : ''}
    </div>`;

  openDrawer(isNew ? '新增夥伴' : `編輯｜${p.name}`,
    isNew ? '建完就會出現在儀表板與待填清單' : `${p.branch}　${p.partnerId}`,
    body,
    `<button class="btn" id="btnSavePartner">${isNew ? '新增' : '儲存'}</button>
     <button class="btn ghost" id="btnCancelPartner">取消</button>
     <span class="muted" id="partnerMsg"></span>`);

  const g = f => $(`[data-p="${f}"]`);

  // 模板清單跟著分校走 —— 不讓人把夥伴指到別校的職責
  const fillTemplates = () => {
    const b = g('branch').value;
    const list = d.templates.filter(t => t.branch === b);
    g('templateId').innerHTML = list.map(t =>
      `<option value="${t.templateId}" ${p?.templateId === t.templateId ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    if (isNew) syncTitle();
  };
  const syncTitle = () => {
    const t = d.templates.find(x => x.templateId === g('templateId').value);
    if (t?.defaultTitle && d.titles.includes(t.defaultTitle)) g('title').value = t.defaultTitle;
  };
  const syncLeft = () => $('[data-leftwrap]').classList.toggle('off', g('status').value !== '離職');

  g('branch').onchange = fillTemplates;
  g('templateId').onchange = () => { if (isNew) syncTitle(); };
  g('status').onchange = syncLeft;
  fillTemplates();
  syncLeft();

  $('#btnCancelPartner').onclick = closeDrawer;
  $('#btnSavePartner').onclick = () => {
    const msg = $('#partnerMsg');
    const res = API.savePartner({
      partnerId: p?.partnerId,
      name: g('name').value, email: g('email').value, branch: g('branch').value,
      templateId: g('templateId').value, title: g('title').value,
      hireDate: g('hireDate').value, status: g('status').value, leftDate: g('leftDate').value,
    });
    if (res.error) {
      msg.style.color = 'var(--red)';
      msg.textContent = PARTNER_ERR[res.error] || res.error;
      return;
    }
    closeDrawer();
    renderPeople();
    $('#peopleMsg').style.color = 'var(--green)';
    $('#peopleMsg').textContent = res.mode === 'create'
      ? `已新增 ${g('name').value}（${res.partnerId}）`
      : `已更新 ${g('name').value}`;
    setTimeout(() => { $('#peopleMsg').textContent = ''; }, 4000);
  };
}

/* ---------------- 夥伴視角 ---------------- */

function renderMine() {
  const id = API.getIdentity();
  const h = API.getHistory(id.partnerId);
  const latest = [...h.weekly].reverse().find(w => w.score != null);
  const latestMo = [...h.monthly].reverse().find(m => m.score != null);
  $('#mineBody').innerHTML = `
    <div class="kpis">
      ${kpi('最新週檢核', latest?.score ?? '—', ' 分')}
      ${kpi('最新月檢核', latestMo?.score ?? '—', ' 分')}
      ${kpi('本年已檢核', h.weekly.filter(w => w.score != null).length, ' 週')}
    </div>
    <div class="card">
      <h3>我的燈號時間軸</h3>
      ${sparkline(h.weekly.map(w => w.score))}
      <div class="timeline">${h.weekly.map(w => `<i class="lt lt-${w.light}" title="${w.periodKey} ${w.score ?? '未填'}"></i>`).join('')}</div>
    </div>
    ${mineItems(id.partnerId, latestMo)}
    <div class="card">
      <h3>主任給我的回饋</h3>
      <p class="muted">點任何一期可以看那一期的逐項分數。</p>
      ${[...h.weekly, ...h.monthly].filter(x => x.feedback).reverse().slice(0, 12).map(x => `
        <div class="itemrow click" data-mine="${x.period}|${x.periodKey}"><div><div class="nm">${x.periodKey}　<span class="pill pill-${x.light}">${LIGHT_TEXT[x.light]}</span></div>
        <div class="meta">${esc(x.feedback)}</div></div><div class="val mono">${x.score ?? '—'}</div></div>`).join('')}
    </div>
    <div class="notice info">逐項分數在主任送出後才會出現；主任的對內備註你看不到，這是伺服器端就剝掉的，不是前端隱藏。</div>`;
  $$('[data-mine]').forEach(el => el.onclick = () => {
    const [period, key] = el.dataset.mine.split('|');
    openReview(id.partnerId, period, key);
  });
}

/** 最近一次月檢核的逐項分數。夥伴最想知道的是「哪一項拖累我」，
    所以直接攤在頁面上，而不是只給一個總分再要他自己去點。 */
function mineItems(partnerId, latestMo) {
  if (!latestMo) return '';
  const d = API.getReview(partnerId, 'monthly', latestMo.periodKey);
  if (!d.items.length) return '';
  let h = '', cat = '';
  byCategory(d.items).forEach(it => {
    if (it.category !== cat) { cat = it.category; h += `<div class="cat">${esc(cat)}</div>`; }
    h += `<div class="itemrow">
      <div><div class="nm">${esc(it.name)}</div>
        <div class="meta">權重 ${it.weight}　${scoreTypeLabel(it)}</div></div>
      <div class="val">${it.isNA ? '<span class="muted">N/A　本期不適用</span>'
        : `${fmtRaw(it, it.value)}　→　<b>${Math.round(it.normalized)}</b>　<span class="pill pill-${it.light}">${LIGHT_TEXT[it.light]}</span>`}</div>
    </div>`;
  });
  return `<div class="card">
    <h3>${latestMo.periodKey} 月檢核的逐項分數</h3>
    <p class="muted">這是 ${esc(d.template.name)} 這份職責的項目與權重，由分校主任訂定。</p>
    ${h}</div>`;
}

/* ---------------- 事件 ---------------- */

$$('#periodSeg button').forEach(b => b.onclick = () => {
  state.period = b.dataset.period;
  $$('#periodSeg button').forEach(x => x.classList.toggle('on', x === b));
  renderDashboard();
});
$$('#calSeg button').forEach(b => b.onclick = () => {
  state.calPeriod = b.dataset.period;
  $$('#calSeg button').forEach(x => x.classList.toggle('on', x === b));
  renderCalibration();
});
$$('#fillPeriodSeg button').forEach(b => b.onclick = () => {
  state.fillPeriod = b.dataset.period;
  $$('#fillPeriodSeg button').forEach(x => x.classList.toggle('on', x === b));
  renderFill();
});
$('#onlyAlert').onchange = e => { state.onlyAlert = e.target.checked; renderDashboard(); };

/* ---------------- 啟動 ---------------- */

function boot() { closeDrawer(); buildNav(); show(state.view); }
initIdentity();
boot();
