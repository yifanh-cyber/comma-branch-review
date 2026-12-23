/* ============================================================
   分校夥伴檢核系統｜模擬伺服器層
   正式版這整層會搬到 Apps Script 的 Code.gs，
   前端改用 google.script.run 呼叫，介面與回傳格式不變。
   權限過濾一律在這層做（等同伺服器端），前端拿不到越權資料。
   ============================================================ */

const API = (() => {

  /* ---------------- 期間工具：週界為週一～週日 ---------------- */

  const DAY = 86400000;
  const toDate = s => new Date(s + 'T00:00:00');
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = (d, n) => new Date(d.getTime() + n * DAY);

  const ANCHOR = toDate(WEEK_ANCHOR);
  const TODAY = toDate(DEMO_TODAY);

  /** 產生 2027 年度的週期間清單 */
  function weekPeriods() {
    const out = [];
    for (let i = 0; i < 52; i++) {
      const start = addDays(ANCHOR, i * 7);
      const end = addDays(start, 6);
      out.push({
        period: 'weekly',
        periodKey: `2027-W${String(i + 1).padStart(2, '0')}`,
        label: `W${String(i + 1).padStart(2, '0')}`,
        periodStart: fmt(start),
        periodEnd: fmt(end),
        // 期間結束後才算「應填」；尚未結束＝進行中，未到＝未開始
        state: end < TODAY ? 'due' : (start <= TODAY ? 'current' : 'future'),
      });
    }
    return out;
  }

  /** 產生 2027 年度的月期間清單 */
  function monthPeriods() {
    const out = [];
    for (let m = 1; m <= 12; m++) {
      const start = new Date(2027, m - 1, 1);
      const end = new Date(2027, m, 0);
      out.push({
        period: 'monthly',
        periodKey: `2027-${String(m).padStart(2, '0')}`,
        label: `${m}月`,
        periodStart: fmt(start),
        periodEnd: fmt(end),
        state: end < TODAY ? 'due' : (start <= TODAY ? 'current' : 'future'),
      });
    }
    return out;
  }

  const PERIODS = { weekly: weekPeriods(), monthly: monthPeriods() };
  const periodOf = (period, key) => PERIODS[period].find(p => p.periodKey === key);

  /* ---------------- 計分：三種評分方式一律正規化到 0–100 ---------------- */

  function normalize(item, rawInput) {
    if (rawInput === null || rawInput === undefined || rawInput === '') return null;
    if (item.scoreType === 'light') {
      return SETTINGS.lightScore[rawInput] ?? null;
    }
    if (item.scoreType === 'score') {
      return Math.max(0, Math.min(100, Number(rawInput)));
    }
    // number：target→100、floor→0，target < floor 時自然成為「越小越好」
    const { target, floor } = item;
    const pct = ((Number(rawInput) - floor) / (target - floor)) * 100;
    return Math.max(0, Math.min(100, pct));
  }

  function itemLight(n) {
    if (n === null) return 'gray';
    if (n >= SETTINGS.itemGreenMin) return 'green';
    if (n >= SETTINGS.itemYellowMin) return 'yellow';
    return 'red';
  }

  function periodLight(score) {
    if (score === null || score === undefined) return 'gray';
    if (score >= SETTINGS.lightGreenMin) return 'green';
    if (score >= SETTINGS.lightYellowMin) return 'yellow';
    return 'red';
  }

  /** 加權總分：不適用(NA)的項目從分母剔除，其餘按比例重新分攤 */
  function weightedScore(items, scores) {
    let sum = 0, wsum = 0;
    items.forEach(it => {
      const s = scores[it.itemId];
      if (!s || s.isNA) return;
      const n = normalize(it, s.rawInput);
      if (n === null) return;
      sum += n * it.weight;
      wsum += it.weight;
    });
    if (!wsum) return null;
    return Math.round((sum / wsum) * 10) / 10;
  }

  /* ---------------- 假歷程產生（正式版不存在） ---------------- */

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

  const REVIEWS = {};   // key: partnerId|period|periodKey
  const rkey = (p, per, k) => `${p}|${per}|${k}`;

  /** 這個期間該不該要求填寫 —— 到職前與離職後都不算，否則新人與離職者會留下一整排假漏填。
      唯一的判斷入口，四個地方（假歷程、儀表板、校準、待辦）都走這裡。 */
  function inService(p, pd) {
    if (p.hireDate && pd.periodEnd < p.hireDate) return false;
    if (p.status === '離職' && p.leftDate && pd.periodStart > p.leftDate) return false;
    return true;
  }

  function fakeInput(item, ability, rnd) {
    const a = Math.max(0.05, Math.min(1, ability + (rnd() - 0.5) * 0.12));
    if (item.scoreType === 'light') {
      const r = rnd();
      if (a > 0.84) return r < 0.85 ? 'green' : 'yellow';
      if (a > 0.72) return r < 0.45 ? 'green' : r < 0.95 ? 'yellow' : 'red';
      if (a > 0.60) return r < 0.10 ? 'green' : r < 0.75 ? 'yellow' : 'red';
      return r < 0.45 ? 'yellow' : 'red';
    }
    if (item.scoreType === 'score') {
      return Math.round(Math.max(35, Math.min(100, a * 100 + (rnd() - 0.5) * 8)));
    }
    const span = item.target - item.floor;
    const v = item.floor + span * a;
    const step = Math.abs(span) >= 20 ? 1 : 0.5;
    return Math.round(v / step) * step;
  }

  const NOTES_GOOD = ['進度穩定，家長回饋正向。', '本期表現達標，維持即可。', '主動補位，團隊評價佳。'];
  const NOTES_MID = ['部分項目待補齊，已當面提醒。', '整體可，家長聯繫節奏可以再緊一點。', '進度略落後，下期追蹤。'];
  const NOTES_BAD = ['多項未達標，已安排一對一輔導。', '連續落後，需提出改善計畫。', '紀律與回報皆有缺漏，列入追蹤。'];

  function seedDemoData() {
    PARTNERS.filter(p => p.role === 'partner').forEach(p => {
      const items = { weekly: itemsOf(p.templateId, 'weekly'), monthly: itemsOf(p.templateId, 'monthly') };
      ['weekly', 'monthly'].forEach(period => {
        PERIODS[period].forEach((pd, idx) => {
          if (pd.state !== 'due') return;
          if (!inService(p, pd)) return;
          const rnd = mulberry32(hash(p.partnerId + period + pd.periodKey));
          rnd();                                                  // 丟掉第一個值，避免相近種子的首輪偏差
          if (rnd() < p._demo.miss) return;                       // 主任漏填 → 灰燈
          const ability = p._demo.base + p._demo.slope * idx + (rnd() - 0.5) * p._demo.vol;
          const scores = {};
          items[period].forEach(it => {
            if (it.allowNA && rnd() < 0.12) { scores[it.itemId] = { rawInput: null, isNA: true, note: '' }; return; }
            scores[it.itemId] = { rawInput: fakeInput(it, ability, rnd), isNA: false, note: '' };
          });
          const raw = weightedScore(items[period], scores);
          const light = periodLight(raw);
          const pool = light === 'green' ? NOTES_GOOD : light === 'yellow' ? NOTES_MID : NOTES_BAD;
          REVIEWS[rkey(p.partnerId, period, pd.periodKey)] = {
            reviewId: `R-${p.partnerId}-${pd.periodKey}`,
            partnerId: p.partnerId, period, periodKey: pd.periodKey,
            periodStart: pd.periodStart, periodEnd: pd.periodEnd,
            reviewerEmail: byId(p.managerId).email,
            submittedAt: pd.periodEnd + ' 18:30',
            status: 'submitted',
            rawScore: raw, light,
            internalNote: light === 'red' ? '留意出勤與回報，必要時提報人資。' : '',
            feedbackToPartner: pool[Math.floor(rnd() * pool.length)],
            publishedAt: pd.periodEnd + ' 18:30',
            scores,
          };
        });
      });
    });
  }

  /* ---------------- 查詢小工具 ---------------- */

  const byId = id => PARTNERS.find(p => p.partnerId === id) || {};
  const byEmail = em => PARTNERS.find(p => p.email === em);
  /** 目前生效的項目（停用的職責不再出現在填寫頁與權重檢查） */
  const itemsOf = (templateId, period) => ITEMS.filter(i => i.templateId === templateId && i.period === period && !i.retired);
  /** 含已停用的項目 —— 歷史紀錄要靠它才渲染得出當時填過的欄位 */
  const allItemsOf = (templateId, period) => ITEMS.filter(i => i.templateId === templateId && i.period === period);
  const templateOf = id => TEMPLATES.find(t => t.templateId === id);
  /** 分校的部別（國小／國中／高中）。畢業年級與開幾份職責都看它 */
  const divisionOf = branch => BRANCH_DEFS.find(b => b.name === branch)?.division || '';

  /* ---------------- 身分與權限 ---------------- */

  let CURRENT = 'chair@demo.test';
  const me = () => byEmail(CURRENT);

  /** 這個身分管的分校 —— 一位主任可以帶多間（目前是林思誼帶兩間） */
  const myBranches = u => u.branches && u.branches.length ? u.branches : (u.branch ? [u.branch] : []);
  /** 唯一的跨分校判斷入口，所有權限檢查都走這裡，避免又出現 p.branch === u.branch 這種單校假設 */
  const inMyBranches = (u, branch) => myBranches(u).includes(branch);

  /** 這個身分看得到哪些夥伴 —— 分校之間完全隔離 */
  function visiblePartners() {
    const u = me();
    if (u.role === 'owner') return PARTNERS.filter(p => p.role === 'partner');
    if (u.role === 'director') return PARTNERS.filter(p => p.role === 'partner' && inMyBranches(u, p.branch));
    return PARTNERS.filter(p => p.partnerId === u.partnerId);
  }

  function canSeePartner(partnerId) {
    return visiblePartners().some(p => p.partnerId === partnerId);
  }

  /** 依角色剝掉不該看的欄位 */
  function sanitize(review) {
    if (!review) return null;
    const u = me();
    if (u.role !== 'partner') return review;
    if (!review.publishedAt) return null;                  // 未發布，夥伴看不到
    const { internalNote, scores, ...rest } = review;       // 對內備註與逐項分數一律剝除
    return { ...rest, scoresHidden: true };
  }

  /* ---------------- 對外 API ---------------- */

  function getIdentity() {
    const u = me();
    const branches = myBranches(u);
    return {
      partnerId: u.partnerId, name: u.name, branch: u.branch, branches, title: u.title, role: u.role,
      division: divisionOf(u.branch),
      divisions: branches.map(divisionOf),
      // 帶兩間分校的主任看得到自己的兩校，但仍看不到別人的 —— 這不是「分校切換器」，是他本來就管的範圍
      multiBranch: u.role === 'director' && branches.length > 1,
      views: u.role === 'owner' ? ['dashboard', 'calibration', 'settlement', 'items', 'people']
        : u.role === 'director' ? ['dashboard', 'fill', 'items', 'people']
          : ['mine'],
    };
  }

  function setIdentity(email) { if (byEmail(email)) CURRENT = email; }

  const PREVIEW_PARTNERS = ['P-ST2', 'P-UP3'];        // 示範用：只開兩個夥伴身分，免得下拉太長

  function identityOptions() {
    return PARTNERS
      .filter(p => p.role !== 'partner' || PREVIEW_PARTNERS.includes(p.partnerId))
      .map(p => {
        // 部別只在各校一致時掛在前面；總部沒有部別
        const divs = [...new Set(myBranches(p).map(divisionOf))].filter(Boolean);
        const tag = divs.length === 1 ? `${divs[0]}部 ` : '';
        return {
          email: p.email,
          label: `${tag}${myBranches(p).join('＋') || p.branch}｜${p.name}（${p.title}）`,
          role: p.role,
        };
      });
  }

  /** 儀表板矩陣 */
  function getDashboard(period) {
    const periods = PERIODS[period];
    const rows = visiblePartners().map(p => {
      const cells = periods.map(pd => {
        const r = REVIEWS[rkey(p.partnerId, period, pd.periodKey)];
        if (!inService(p, pd)) return { periodKey: pd.periodKey, state: 'na' };
        if (pd.state === 'future') return { periodKey: pd.periodKey, state: 'future' };
        if (pd.state === 'current') return { periodKey: pd.periodKey, state: r ? 'filled' : 'current', light: r?.light, score: r?.rawScore };
        if (!r) return { periodKey: pd.periodKey, state: 'missing', light: 'gray' };
        return { periodKey: pd.periodKey, state: 'filled', light: r.light, score: r.rawScore };
      });
      const done = cells.filter(c => c.state === 'filled');
      const dueCount = cells.filter(c => ['filled', 'missing'].includes(c.state)).length;
      const avg = done.length ? Math.round(done.reduce((s, c) => s + c.score, 0) / done.length * 10) / 10 : null;
      const recent = done.slice(-2);
      const alert = recent.length === SETTINGS.alertConsecutiveRed && recent.every(c => c.light === 'red');
      // 趨勢：近 3 期平均 － 前 3 期平均（比「最後一期減三期前」穩定，不會被單期噪音帶著跑）
      const scores = done.map(c => c.score);
      const avgOf = a => a.reduce((s, v) => s + v, 0) / a.length;
      const trend = scores.length < 4 ? 0
        : Math.round((avgOf(scores.slice(-3)) - avgOf(scores.slice(-6, -3))) * 10) / 10;
      return {
        partnerId: p.partnerId, name: p.name, branch: p.branch, division: divisionOf(p.branch),
        title: p.title, status: p.status,
        cells, avg, alert, trend,
        completion: dueCount ? Math.round(done.length / dueCount * 100) : 100,
        latestLight: done.length ? done[done.length - 1].light : 'gray',
      };
    });
    return { periods, rows, period };
  }

  /** 單筆檢核明細 */
  function getReview(partnerId, period, periodKey) {
    if (!canSeePartner(partnerId)) return { error: 'FORBIDDEN' };
    const p = byId(partnerId);
    const r = REVIEWS[rkey(partnerId, period, periodKey)];
    const pd = periodOf(period, periodKey);
    // 已停用的職責，若這期當時有填過就仍要顯示，否則歷史明細會缺一塊
    const defs = r
      ? allItemsOf(p.templateId, period).filter(it => !it.retired || r.scores?.[it.itemId])
      : itemsOf(p.templateId, period);
    const items = defs.map(it => ({
      ...it,
      value: r?.scores?.[it.itemId]?.rawInput ?? null,
      isNA: r?.scores?.[it.itemId]?.isNA ?? false,
      note: r?.scores?.[it.itemId]?.note ?? '',
      normalized: r ? normalize(it, r.scores?.[it.itemId]?.rawInput) : null,
      light: r ? (r.scores?.[it.itemId]?.isNA ? 'na' : itemLight(normalize(it, r.scores?.[it.itemId]?.rawInput))) : 'gray',
    }));
    return {
      partner: { partnerId: p.partnerId, name: p.name, branch: p.branch, title: p.title },
      template: templateOf(p.templateId),
      periodInfo: pd,
      review: sanitize(r),
      items: visibleItems(r, items),
      weightSum: items.reduce((s, i) => s + i.weight, 0),
    };
  }

  /** 夥伴看得到自己的逐項分數（2026-12-23 改）。被評的人要知道自己哪一項好哪一項差，
      才可能針對它改善；只給一個總分等於要他猜。但有兩個前提：
      1. 只有主任送出（publishedAt）之後才看得到 —— 草稿是主任還在想的過程，不該先給被評的人看。
      2. 逐項備註仍然剝掉 —— 要給夥伴看的話寫在「給夥伴的回饋」，那一欄才是對外的。 */
  function visibleItems(r, items) {
    if (me().role !== 'partner') return items;
    if (!r?.publishedAt) return [];
    return items.map(({ note, ...rest }) => rest);
  }

  /** 送出／暫存檢核 */
  function saveReview({ partnerId, period, periodKey, values, internalNote, feedbackToPartner, status }) {
    const u = me();
    const p = byId(partnerId);
    if (u.role !== 'director' || !inMyBranches(u, p.branch)) return { error: 'FORBIDDEN' };
    const existing = REVIEWS[rkey(partnerId, period, periodKey)];
    if (existing && ['locked', 'settled'].includes(existing.status)) return { error: 'LOCKED' };

    const items = itemsOf(p.templateId, period);
    const scores = {};
    items.forEach(it => {
      const v = values[it.itemId];
      scores[it.itemId] = {
        rawInput: v?.isNA ? null : v?.rawInput ?? null,
        isNA: !!v?.isNA,
        note: v?.note || '',
        weightSnapshot: it.weight,              // 歷史不受日後改權重影響
        greenMinSnapshot: SETTINGS.itemGreenMin,
      };
    });
    const raw = weightedScore(items, scores);
    const pd = periodOf(period, periodKey);
    REVIEWS[rkey(partnerId, period, periodKey)] = {
      reviewId: existing?.reviewId || `R-${partnerId}-${periodKey}`,
      partnerId, period, periodKey,
      periodStart: pd.periodStart, periodEnd: pd.periodEnd,
      reviewerEmail: u.email,
      submittedAt: status === 'submitted' ? DEMO_TODAY + ' ' + new Date().toTimeString().slice(0, 5) : null,
      status, rawScore: raw, light: periodLight(raw),
      internalNote: internalNote || '', feedbackToPartner: feedbackToPartner || '',
      publishedAt: status === 'submitted' ? DEMO_TODAY : null,
      scores,
    };
    AUDIT.push({ at: new Date().toISOString(), who: u.email, action: status === 'submitted' ? '送出檢核' : '暫存草稿', target: `${p.name} / ${periodKey}`, after: raw });
    return { ok: true, rawScore: raw, light: periodLight(raw) };
  }

  /** 個人歷程 */
  function getHistory(partnerId) {
    if (!canSeePartner(partnerId)) return { error: 'FORBIDDEN' };
    const p = byId(partnerId);
    const pick = period => PERIODS[period]
      .filter(pd => pd.state === 'due')
      .map(pd => {
        const r = REVIEWS[rkey(partnerId, period, pd.periodKey)];
        return { period, periodKey: pd.periodKey, label: pd.label, score: r?.rawScore ?? null, light: r?.light ?? 'gray', feedback: r?.feedbackToPartner || '', internalNote: me().role === 'partner' ? '' : (r?.internalNote || '') };
      });
    return { partner: p, weekly: pick('weekly'), monthly: pick('monthly'), template: templateOf(p.templateId) };
  }

  /** 月績效 ＝ 當月各週平均 × 週權重 ＋ 月檢核 × 月權重 */
  function monthlyPerformance(partnerId, monthKey) {
    const p = byId(partnerId);
    const tpl = templateOf(p.templateId);
    const weeks = PERIODS.weekly.filter(pd => {
      const mid = addDays(toDate(pd.periodStart), 3);          // 以週四歸屬月份
      if (fmt(mid).slice(0, 7) !== monthKey) return false;
      return inService(p, pd);                                 // 到職前／離職後的週不算應填，否則會誤判資料不足
    });
    const wScores = weeks.map(pd => REVIEWS[rkey(partnerId, 'weekly', pd.periodKey)]?.rawScore).filter(v => v != null);
    const weeklyAvg = wScores.length ? wScores.reduce((a, b) => a + b, 0) / wScores.length : null;
    const monthly = REVIEWS[rkey(partnerId, 'monthly', monthKey)]?.rawScore ?? null;

    let final = null;
    if (weeklyAvg != null && monthly != null) final = weeklyAvg * tpl.weeklyWeight / 100 + monthly * tpl.monthlyWeight / 100;
    else if (weeklyAvg != null) final = weeklyAvg;            // 缺期不以 0 分計
    else if (monthly != null) final = monthly;

    return {
      weeklyAvg: weeklyAvg == null ? null : Math.round(weeklyAvg * 10) / 10,
      weeklyCount: wScores.length, weeklyDue: weeks.length,
      monthly, final: final == null ? null : Math.round(final * 10) / 10,
      light: periodLight(final),
      weeklyWeight: tpl.weeklyWeight, monthlyWeight: tpl.monthlyWeight,
    };
  }

  /** 月結算與獎金（總部限定） */
  function getSettlement(monthKey) {
    if (me().role !== 'owner') return { error: 'FORBIDDEN' };
    const rows = PARTNERS.filter(p => p.role === 'partner').map(p => {
      const perf = monthlyPerformance(p.partnerId, monthKey);
      // 當月完全不在職（到職前／離職後）就不該出現在結算表上
      if (!perf.weeklyDue && perf.final == null) return null;
      const base = BONUS_BASE[p.title] || 0;
      const tier = perf.final == null ? null : BONUS_TIERS.find(t => perf.final >= t.min);
      const factor = SETTINGS.branchFactor[p.branch] ?? 1;
      return {
        ...p, ...perf,
        baseBonus: base,
        tier: tier?.label ?? '—',
        bonus: tier ? Math.round(base * tier.rate * factor) : 0,
      };
    }).filter(Boolean);
    return { monthKey, rows, total: rows.reduce((s, r) => s + r.bonus, 0) };
  }

  /** 寬鬆度校準（總部限定）：看各校給分是不是明顯放水或過嚴 */
  function getCalibration(period) {
    if (me().role !== 'owner') return { error: 'FORBIDDEN' };
    const out = BRANCHES.map(b => {
      const ps = PARTNERS.filter(p => p.role === 'partner' && p.branch === b);
      const all = [];
      let due = 0, filled = 0;
      ps.forEach(p => PERIODS[period].filter(pd => pd.state === 'due').forEach(pd => {
        if (!inService(p, pd)) return;
        due++;
        const r = REVIEWS[rkey(p.partnerId, period, pd.periodKey)];
        if (r) { filled++; all.push(r.rawScore); }
      }));
      const avg = all.length ? all.reduce((a, c) => a + c, 0) / all.length : 0;
      const dist = { green: 0, yellow: 0, red: 0 };
      all.forEach(s => dist[periodLight(s)]++);
      return {
        branch: b, headcount: ps.length,
        avg: Math.round(avg * 10) / 10,
        completion: due ? Math.round(filled / due * 100) : 0,
        dist, n: all.length,
        greenRate: all.length ? Math.round(dist.green / all.length * 100) : 0,
        factor: SETTINGS.branchFactor[b] ?? 1,
      };
    });
    const mean = out.reduce((s, o) => s + o.avg, 0) / out.length;
    out.forEach(o => o.gap = Math.round((o.avg - mean) * 10) / 10);
    return { period, rows: out, mean: Math.round(mean * 10) / 10 };
  }

  /** 職責與檢核項目（主任只看自己分校的模板，也只能改自己分校的） */
  function getItems() {
    const u = me();
    const tpls = u.role === 'owner' ? TEMPLATES : TEMPLATES.filter(t => inMyBranches(u, t.branch));
    return tpls.map(t => ({
      ...t,
      weekly: itemsOf(t.templateId, 'weekly'),
      monthly: itemsOf(t.templateId, 'monthly'),
      weeklySum: itemsOf(t.templateId, 'weekly').reduce((s, i) => s + i.weight, 0),
      monthlySum: itemsOf(t.templateId, 'monthly').reduce((s, i) => s + i.weight, 0),
      headcount: PARTNERS.filter(p => p.templateId === t.templateId).length,
      editable: canEditTemplate(t.templateId),
      retired: allItemsOf(t.templateId, 'weekly').concat(allItemsOf(t.templateId, 'monthly')).filter(i => i.retired),
    }));
  }

  /** 職責只有該分校主任能改；總部只能看，避免總部越俎代庖定各校的項目 */
  function canEditTemplate(templateId) {
    const u = me();
    const t = templateOf(templateId);
    return !!t && u.role === 'director' && inMyBranches(u, t.branch);
  }

  /** 某項目是否已經有人被打過分 —— 有的話只能停用，不能真的刪掉 */
  const itemHasHistory = itemId =>
    Object.values(REVIEWS).some(r => r.scores && r.scores[itemId] !== undefined);

  /**
   * 主任自訂職責：整組取代該模板該週期的項目。
   * rows 由前端送來，每列 { itemId?, category, name, description, scoreType, weight, unit?, target?, floor?, allowNA }
   */
  function saveItems(templateId, period, rows) {
    const u = me();
    if (!canEditTemplate(templateId)) return { error: 'FORBIDDEN' };

    const clean = rows.map((r, idx) => ({
      itemId: r.itemId || `I-${templateId.replace(/^T-/, '').replace('-', '')}-${period === 'weekly' ? 'W' : 'M'}${Date.now().toString(36).slice(-4)}${idx}`,
      templateId, period,
      category: String(r.category || '未分類').trim(),
      name: String(r.name || '').trim(),
      description: String(r.description || '').trim(),
      scoreType: r.scoreType,
      weight: Number(r.weight) || 0,
      unit: r.scoreType === 'number' ? String(r.unit || '').trim() : undefined,
      target: r.scoreType === 'number' ? Number(r.target) : undefined,
      floor: r.scoreType === 'number' ? Number(r.floor) : undefined,
      allowNA: !!r.allowNA,
    }));

    if (!clean.length) return { error: 'EMPTY' };
    if (clean.some(i => !i.name)) return { error: 'NAME_REQUIRED' };
    if (clean.some(i => i.scoreType === 'number' && (!Number.isFinite(i.target) || !Number.isFinite(i.floor) || i.target === i.floor)))
      return { error: 'RANGE_REQUIRED' };
    const sum = clean.reduce((s, i) => s + i.weight, 0);
    if (Math.round(sum * 10) / 10 !== 100) return { error: 'WEIGHT_SUM', sum: Math.round(sum * 10) / 10 };

    const before = itemsOf(templateId, period);
    const keep = new Set(clean.map(i => i.itemId));

    // 被移除的項目：有歷史分數就只停用（保留歷史渲染），沒有就真的刪掉
    let retiredCount = 0, removedCount = 0;
    before.forEach(old => {
      if (keep.has(old.itemId)) return;
      if (itemHasHistory(old.itemId)) { old.retired = true; retiredCount++; }
      else { ITEMS.splice(ITEMS.indexOf(old), 1); removedCount++; }
    });

    // 其餘就地更新或新增（物件以 itemId 為準，歷史分數靠 weightSnapshot 不受影響）
    clean.forEach(c => {
      const ex = ITEMS.find(i => i.itemId === c.itemId);
      if (ex) Object.assign(ex, c, { retired: false });
      else ITEMS.push(c);
    });

    AUDIT.push({
      at: new Date().toISOString(), who: u.email, action: '修改職責與權重',
      target: `${templateOf(templateId).name} / ${period === 'weekly' ? '週檢核' : '月檢核'}`,
      before: `${before.length} 項`, after: `${clean.length} 項`,
    });
    return { ok: true, count: clean.length, retired: retiredCount, removed: removedCount };
  }

  /** 新增職務時可選的分校與可複製的來源 */
  function getTemplateOptions() {
    const u = me();
    if (u.role !== 'director') return { branches: [], copyFrom: [] };
    const branches = myBranches(u);
    return {
      branches,
      copyFrom: TEMPLATES.filter(t => branches.includes(t.branch))
        .map(t => ({ templateId: t.templateId, branch: t.branch, name: t.name })),
    };
  }

  function nextTemplateId(branch) {
    const code = BRANCH_DEFS.find(b => b.name === branch).code;
    for (let n = 1; n < 100; n++) {
      const id = `T-${code}-${n}`;
      if (!TEMPLATES.some(t => t.templateId === id)) return id;
    }
  }

  /**
   * 主任自己開一份新職務。
   * 空白起步會先放一個權重 100 的待填項目 —— 權重合計必須是 100 是系統鐵則，
   * 開一份合計 0 的職務會讓這份職務一出生就處於無法送出的狀態。
   */
  function createTemplate({ branch, name, copyFrom }) {
    const u = me();
    if (u.role !== 'director') return { error: 'FORBIDDEN' };
    if (!myBranches(u).includes(branch)) return { error: 'FORBIDDEN_BRANCH' };
    const label = String(name || '').trim();
    if (!label) return { error: 'NAME_REQUIRED' };
    const fullName = `${branch}｜${label}`;
    if (TEMPLATES.some(t => t.branch === branch && t.name === fullName)) return { error: 'NAME_TAKEN' };

    const src = copyFrom ? templateOf(copyFrom) : null;
    if (copyFrom && (!src || src.branch !== branch)) return { error: 'TEMPLATE_MISMATCH' };

    const templateId = nextTemplateId(branch);
    TEMPLATES.push({
      templateId, branch, name: fullName,
      weeklyWeight: src ? src.weeklyWeight : 40,
      monthlyWeight: src ? src.monthlyWeight : 60,
    });
    ['weekly', 'monthly'].forEach(period => {
      const base = src ? itemsOf(src.templateId, period)
        : [{ category: '未分類', name: '待填項目', description: '', scoreType: 'light', weight: 100 }];
      base.forEach((it, i) => ITEMS.push({
        ...it, templateId, period,
        itemId: `I-${templateId.replace(/^T-/, '').replace('-', '')}-${period === 'weekly' ? 'W' : 'M'}${i + 1}`,
        retired: false,
      }));
    });

    AUDIT.push({ at: new Date().toISOString(), who: u.email, action: '新增職務', target: fullName, before: '', after: src ? `複製自 ${src.name}` : '空白起步' });
    return { ok: true, templateId };
  }

  /** 只有還沒有人適用、也還沒被打過分的職務可以刪 —— 否則歷史紀錄會失去對照 */
  function deleteTemplate(templateId) {
    const u = me();
    if (!canEditTemplate(templateId)) return { error: 'FORBIDDEN' };
    if (PARTNERS.some(p => p.templateId === templateId)) return { error: 'IN_USE' };
    const ids = new Set(allItemsOf(templateId, 'weekly').concat(allItemsOf(templateId, 'monthly')).map(i => i.itemId));
    if ([...ids].some(itemHasHistory)) return { error: 'HAS_HISTORY' };

    const t = templateOf(templateId);
    TEMPLATES.splice(TEMPLATES.indexOf(t), 1);
    for (let i = ITEMS.length - 1; i >= 0; i--) if (ITEMS[i].templateId === templateId) ITEMS.splice(i, 1);
    AUDIT.push({ at: new Date().toISOString(), who: u.email, action: '刪除職務', target: t.name, before: `${ids.size} 項`, after: '' });
    return { ok: true };
  }

  /** 月績效中週／月檢核的佔比，兩者相加必須 100 */
  function saveTemplateWeights(templateId, weeklyWeight, monthlyWeight) {
    if (!canEditTemplate(templateId)) return { error: 'FORBIDDEN' };
    const w = Number(weeklyWeight), m = Number(monthlyWeight);
    if (w + m !== 100) return { error: 'SPLIT_SUM', sum: w + m };
    const t = templateOf(templateId);
    AUDIT.push({ at: new Date().toISOString(), who: me().email, action: '修改週月佔比', target: t.name, before: `${t.weeklyWeight}/${t.monthlyWeight}`, after: `${w}/${m}` });
    t.weeklyWeight = w; t.monthlyWeight = m;
    return { ok: true };
  }

  /* ---------------- 人員維護 ---------------- */

  /** 可以把人加到哪些分校 —— 總部全部，主任只有自己負責的 */
  function manageableBranches() {
    const u = me();
    if (u.role === 'owner') return BRANCHES.slice();
    if (u.role === 'director') return myBranches(u);
    return [];
  }

  /** 人員維護頁的資料：名單 ＋ 可選的分校與模板 */
  function getPeople() {
    const u = me();
    const branches = manageableBranches();
    if (!branches.length) return { error: 'FORBIDDEN' };
    const rows = PARTNERS
      .filter(p => p.role === 'partner' && branches.includes(p.branch))
      .map(p => ({
        ...p,
        division: divisionOf(p.branch),
        templateName: templateOf(p.templateId)?.name || '（模板不存在）',
        managerName: byId(p.managerId)?.name || '',
        reviewCount: Object.values(REVIEWS).filter(r => r.partnerId === p.partnerId).length,
      }));
    return {
      rows, branches,
      templates: TEMPLATES.filter(t => branches.includes(t.branch)).map(t => ({
        templateId: t.templateId, branch: t.branch, name: t.name,
        // 同模板的人職稱通常一樣，拿來當新增時的預設值
        defaultTitle: PARTNERS.find(p => p.templateId === t.templateId)?.title || '',
      })),
      titles: Object.keys(BONUS_BASE),      // 職稱決定獎金基數，不在這份名單裡就算不出獎金
      multiBranch: branches.length > 1,
    };
  }

  /** 下一個沒被用過的正式夥伴編號 —— P1xx，避開總部 P00x、主任 P9xx 與示範的 P-XX */
  function nextPartnerId() {
    const used = new Set(PARTNERS.map(p => p.partnerId));
    for (let n = 101; n < 1000; n++) {
      const id = `P${n}`;
      if (!used.has(id)) return id;
    }
    return `P${Date.now().toString(36)}`;
  }

  /**
   * 新增或修改夥伴。不帶 partnerId 就是新增。
   * data: { partnerId?, name, email, title, branch, templateId, hireDate, status, leftDate? }
   */
  function savePartner(data) {
    const u = me();
    const allowed = manageableBranches();
    if (!allowed.length) return { error: 'FORBIDDEN' };

    const branch = String(data.branch || '').trim();
    if (!allowed.includes(branch)) return { error: 'FORBIDDEN_BRANCH' };

    const name = String(data.name || '').trim();
    const email = String(data.email || '').trim().toLowerCase();
    const title = String(data.title || '').trim();
    const hireDate = String(data.hireDate || '').trim();
    const status = data.status || '在職';
    const leftDate = String(data.leftDate || '').trim();
    const templateId = String(data.templateId || '').trim();

    if (!name) return { error: 'NAME_REQUIRED' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'EMAIL_INVALID' };
    if (PARTNERS.some(p => p.email.toLowerCase() === email && p.partnerId !== data.partnerId))
      return { error: 'EMAIL_TAKEN' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hireDate)) return { error: 'HIREDATE_REQUIRED' };

    // 模板必須是該分校的 —— 否則這個人會被用別校的職責打分
    const tpl = templateOf(templateId);
    if (!tpl || tpl.branch !== branch) return { error: 'TEMPLATE_MISMATCH' };
    if (status === '離職' && !/^\d{4}-\d{2}-\d{2}$/.test(leftDate)) return { error: 'LEFTDATE_REQUIRED' };
    if (status === '離職' && leftDate < hireDate) return { error: 'LEFTDATE_BEFORE_HIRE' };

    // 主任是跟著分校走的，不讓前端指定，免得指到別校的人
    const director = PARTNERS.find(p => p.role === 'director' && inMyBranches(p, branch));

    const next = {
      email, branch, name, title: title || '教師', role: 'partner',
      managerId: director ? director.partnerId : '',
      templateId, hireDate, status,
      leftDate: status === '離職' ? leftDate : '',
    };

    const ex = data.partnerId ? byId(data.partnerId) : null;
    if (data.partnerId && (!ex || ex.role !== 'partner' || !allowed.includes(ex.branch)))
      return { error: 'FORBIDDEN' };

    if (ex) {
      const before = `${ex.name}／${ex.branch}／${templateOf(ex.templateId)?.name || ex.templateId}／${ex.status}`;
      Object.assign(ex, next);
      AUDIT.push({
        at: new Date().toISOString(), who: u.email, action: '修改夥伴資料',
        target: `${ex.branch} ${ex.name}`, before, after: `${name}／${branch}／${tpl.name}／${status}`,
      });
      return { ok: true, partnerId: ex.partnerId, mode: 'update' };
    }

    const created = { partnerId: nextPartnerId(), ...next };
    PARTNERS.push(created);
    AUDIT.push({
      at: new Date().toISOString(), who: u.email, action: '新增夥伴',
      target: `${branch} ${name}`, before: '—',
      after: `${tpl.name}／到職 ${hireDate}`,
    });
    return { ok: true, partnerId: created.partnerId, mode: 'create' };
  }

  /** 主任的填寫待辦 */
  function getTodo() {
    const u = me();
    if (u.role !== 'director') return [];
    const out = [];
    visiblePartners().forEach(p => {
      ['weekly', 'monthly'].forEach(period => {
        PERIODS[period].filter(pd => pd.state === 'due').forEach(pd => {
          if (!inService(p, pd)) return;
          if (!REVIEWS[rkey(p.partnerId, period, pd.periodKey)]) {
            out.push({ partnerId: p.partnerId, name: p.name, branch: p.branch, period, periodKey: pd.periodKey, label: pd.label, periodEnd: pd.periodEnd });
          }
        });
      });
    });
    return out.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  }

  const AUDIT = [];
  const getAudit = () => AUDIT.slice(-30).reverse();

  seedDemoData();

  return {
    getIdentity, setIdentity, identityOptions,
    getDashboard, getReview, saveReview, getHistory,
    monthlyPerformance, getSettlement, getCalibration,
    getItems, saveItems, saveTemplateWeights,
    getTemplateOptions, createTemplate, deleteTemplate,
    getTodo, getAudit,
    getPeople, savePartner,
    periods: PERIODS, settings: SETTINGS, normalize, itemLight, periodLight, weightedScore,
    today: DEMO_TODAY,
  };
})();
