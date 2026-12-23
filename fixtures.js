/* ============================================================
   分校夥伴檢核系統｜示範假資料
   分校名稱與主任為真實名單；夥伴姓名／分數／獎金全部虛構。
   職責項目只是「起手稿」，上線後由各分校主任自己增刪改。
   ============================================================ */

const DEMO_TODAY = '2027-03-18';          // 模擬「今天」，方便展示已累積的歷程
const WEEK_ANCHOR = '2026-12-28';         // 2027-W01 的週一（週界：週一～週日）

/* ---------- 11 間分校與主任（真實名單） ---------- */

/* division ＝ 部別（國小 6 校／國中 4 校／高中 1 校）：決定開幾份職責，也決定畢業年級 */
const BRANCH_DEFS = [
  { code: 'UP', name: '青埔升大校',   director: '林依屏', division: '高中' },
  { code: 'SU', name: '青埔旭日校',   director: '陳映竹', division: '國中' },
  { code: 'AR', name: '園中方舟校',   director: '林思誼', division: '國中' },
  { code: 'ST', name: '大園參天校',   director: '林思誼', division: '國中' },
  { code: 'DR', name: '中壢心夢想校', director: '黃乙凡', division: '國中' },
  { code: 'SO', name: '青埔翱翔校',   director: '李安琇', division: '國小' },
  { code: 'WI', name: '青園展翅校',   director: '黃偉婷', division: '國小' },
  { code: 'AU', name: '文化極光校',   director: '黃倪睨', division: '國小' },
  { code: 'FO', name: '內壢森耀校',   director: '巫珮菱', division: '國小' },
  { code: 'CL', name: '快樂騰雲校',   director: '蔡玉晴', division: '國小' },
  { code: 'DA', name: '大園晨光校',   director: '許芳茹', division: '國小' },
];

const BRANCHES = BRANCH_DEFS.map(b => b.name);

/** 畢業年級：該年級離開不算流失，改算轉換率。高中部沒有 —— 高三升大學本來就是要離開的 */
const GRAD_GRADE = { '國小': '小六', '國中': '國三', '高中': null };

/* ---------- 職責起手稿（上線後各校自行增刪改） ----------
   scoreType: light(三燈) | score(0-100) | number(量化，target→100 分、floor→0 分，可反向)
   各週期權重合計必須 100。                                           */

const ARCHETYPES = {
  總導師: {
    title: '總導師',
    weekly: [
      { category: '學生個管', name: '一生一課表維護', description: '新生與異動學生的個人課表是否當週更新到位', scoreType: 'light', weight: 20 },
      { category: '學生個管', name: '輔導紀錄撰寫', description: '需追蹤的學生是否留下具體紀錄與下一步', scoreType: 'light', weight: 20 },
      { category: '親師溝通', name: '家長電訪完成數', description: '當週主動聯繫家長的通數', scoreType: 'number', weight: 20, unit: '通', target: 8, floor: 2 },
      { category: '出缺勤', name: '缺曠聯繫與補課', description: '缺席學生當週完成聯繫並安排補課的比例', scoreType: 'number', weight: 20, unit: '%', target: 100, floor: 80 },
      { category: '班級文化', name: '班級秩序與氛圍', description: '巡堂所見的秩序與學生投入程度', scoreType: 'light', weight: 20 },
    ],
    monthly: [
      { category: '續班轉介', name: '班級續班率', description: '該班當月應續班學生的實際續班比例', scoreType: 'number', weight: 30, unit: '%', target: 92, floor: 72 },
      { category: '續班轉介', name: '舊生轉介名單', description: '當月由舊生家長轉介而來的名單數', scoreType: 'number', weight: 15, unit: '人', target: 3, floor: 0 },
      { category: '學生個管', name: '個管檔案抽查', description: '抽查個管檔案的完整度與更新狀況 0–100', scoreType: 'score', weight: 20 },
      { category: '親師溝通', name: '月報與家長會執行', description: '月報寄送、家長會籌備與出席的執行品質 0–100', scoreType: 'score', weight: 20 },
      { category: '班級文化', name: '班級活動企劃', description: '當月班級活動的企劃與執行', scoreType: 'light', weight: 15, allowNA: true },
    ],
  },

  英文總導師: {
    title: '英文總導師',
    weekly: [
      { category: '教學品質', name: '單字小考訂正完成率', description: '小考未達標的學生當週完成訂正與補考的比例', scoreType: 'number', weight: 25, unit: '%', target: 100, floor: 80 },
      { category: '教學品質', name: '課堂進度與教案繳交', description: '教案是否於開課前繳交、進度是否跟上課程計畫', scoreType: 'light', weight: 20 },
      { category: '學生個管', name: '弱科學生個別指導', description: '需加強名單是否有實際指導紀錄與動作', scoreType: 'light', weight: 20 },
      { category: '親師溝通', name: '學習狀況回報', description: '課後回報是否當日發出、內容具體', scoreType: 'light', weight: 20 },
      { category: '自我成長', name: '共備與觀課參與', description: '共備會出席與觀課後的回饋產出', scoreType: 'light', weight: 15 },
    ],
    monthly: [
      { category: '續班轉介', name: '英文科續班率', description: '負責班級當月英文科的續班比例', scoreType: 'number', weight: 30, unit: '%', target: 90, floor: 70 },
      { category: '教學品質', name: '月考班平均進步分', description: '月考相較前次的班平均進步', scoreType: 'number', weight: 25, unit: '分', target: 8, floor: 0 },
      { category: '教學品質', name: '檢定報考達成率', description: '班上報考英語檢定的學生比例', scoreType: 'number', weight: 20, unit: '%', target: 60, floor: 20 },
      { category: '親師溝通', name: '家長滿意度回饋', description: '家長反映與問卷的綜合評分 0–100', scoreType: 'score', weight: 25 },
    ],
  },

  數學總導師: {
    title: '數學總導師',
    weekly: [
      { category: '教學品質', name: '作業與訂正完成率', description: '當週作業繳交並完成訂正的學生比例', scoreType: 'number', weight: 25, unit: '%', target: 100, floor: 85 },
      { category: '教學品質', name: '課堂進度與教案繳交', description: '教案是否於開課前繳交、進度是否跟上課程計畫', scoreType: 'light', weight: 20 },
      { category: '學生個管', name: '弱科學生個別指導', description: '需加強名單是否有實際指導紀錄與動作', scoreType: 'light', weight: 20 },
      { category: '親師溝通', name: '學習狀況回報', description: '課後回報是否當日發出、內容具體', scoreType: 'light', weight: 20 },
      { category: '自我成長', name: '共備與觀課參與', description: '共備會出席與觀課後的回饋產出', scoreType: 'light', weight: 15 },
    ],
    monthly: [
      { category: '續班轉介', name: '數學科續班率', description: '負責班級當月數學科的續班比例', scoreType: 'number', weight: 30, unit: '%', target: 90, floor: 70 },
      { category: '教學品質', name: '月考班平均進步分', description: '月考相較前次的班平均進步', scoreType: 'number', weight: 25, unit: '分', target: 8, floor: 0 },
      { category: '教學品質', name: '競賽與檢定參與人次', description: '當月參加數學競賽或檢定的人次', scoreType: 'number', weight: 20, unit: '人', target: 5, floor: 0 },
      { category: '親師溝通', name: '家長滿意度回饋', description: '家長反映與問卷的綜合評分 0–100', scoreType: 'score', weight: 25 },
    ],
  },

  行政: {
    title: '行政',
    weekly: [
      { category: '櫃檯服務', name: '櫃檯接待品質', description: '家長／學生第一線接待的態度與處理速度', scoreType: 'light', weight: 25 },
      { category: '帳務', name: '表單與收據正確率', description: '當週開出的收據與表單，無誤的比例', scoreType: 'number', weight: 25, unit: '%', target: 100, floor: 90 },
      { category: '行政紀律', name: '當週待辦清空', description: '指派的行政待辦是否在期限內結案', scoreType: 'light', weight: 25 },
      { category: '環境', name: '教室與公區整潔', description: '上課前後的教室、櫃檯、公共區域狀態', scoreType: 'light', weight: 25 },
    ],
    monthly: [
      { category: '帳務', name: '月結帳務準時', description: '月結資料是否在截止日前送出且不需退回重做', scoreType: 'light', weight: 30 },
      { category: '櫃檯服務', name: '家長來電處理滿意度', description: '抽查來電紀錄，綜合評 0–100', scoreType: 'score', weight: 25 },
      { category: '招生續報', name: '招生資料建檔完整率', description: '新生資料欄位齊全的比例', scoreType: 'number', weight: 25, unit: '%', target: 100, floor: 85 },
      { category: '團隊協作', name: '跨部門配合', description: '支援教學端或其他分校的主動程度', scoreType: 'light', weight: 20, allowNA: true },
    ],
  },
};

/* ---------- 各校對起手稿的調整（證明這只是起點，不是統一模板） ---------- */

const BRANCH_TWEAKS = {
  '青埔旭日校': { split: [50, 50] },
  '青埔升大校': { split: [30, 70] },
  '大園晨光校': { split: [30, 70], rename: { '家長電訪完成數': '家長電訪通數' } },
  '內壢森耀校': { split: [45, 55], rename: { '一生一課表維護': '一生一課表更新與抽查' } },
  '快樂騰雲校': { split: [35, 65] },
  '文化極光校': { split: [45, 55] },
  '青園展翅校': { rename: { '班級秩序與氛圍': '班級秩序與學生投入' } },
  '青埔翱翔校': { rename: { '輔導紀錄撰寫': '個管輔導紀錄' } },
};

/* ---------- 由上述定義展開成模板與項目 ---------- */

const TEMPLATES = [];
const ITEMS = [];

/* 每校先開的職務：總導師 ＋ 行政；國小部另有英文、數學總導師。
   這只是起手稿，主任可以在系統裡自己增刪職務。
   順序固定，模板編號 T-XX-1、T-XX-2… 由這個順序決定，別調換。 */
const kindsOf = b => b.division === '國小'
  ? ['總導師', '英文總導師', '數學總導師', '行政']
  : ['總導師', '行政'];

BRANCH_DEFS.forEach(b => {
  const kinds = kindsOf(b);
  const tweak = BRANCH_TWEAKS[b.name] || {};
  kinds.forEach((kind, ki) => {
    const templateId = `T-${b.code}-${ki + 1}`;
    const [ww, mw] = tweak.split || [40, 60];
    TEMPLATES.push({ templateId, branch: b.name, name: `${b.name}｜${kind}`, weeklyWeight: ww, monthlyWeight: mw });
    ['weekly', 'monthly'].forEach(period => {
      ARCHETYPES[kind][period].forEach((src, i) => {
        ITEMS.push({
          ...src,
          itemId: `I-${b.code}${ki + 1}-${period === 'weekly' ? 'W' : 'M'}${i + 1}`,
          templateId, period,
          name: (tweak.rename && tweak.rename[src.name]) || src.name,
        });
      });
    });
  });
});

/* ---------- 夥伴 ----------
   role: owner（總部）｜director（分校主任，branches 可有多校）｜partner（受檢核夥伴）
   _demo 僅用於產生假歷程，正式系統不存在這欄。                        */

const OWNERS = [
  { partnerId: 'P001', email: 'chair@demo.test', branch: '總部', name: '總部管理者', title: '董事長', role: 'owner' },
  { partnerId: 'P002', email: 'ceo@demo.test',   branch: '總部', name: '總部管理者', title: '總經理', role: 'owner' },
];

/* 10 位主任，其中林思誼帶兩間分校 —— 權限要用 branches 陣列判斷，不能比單一 branch */
const DIRECTORS = [
  { partnerId: 'P901', email: 'd.up@demo.test', name: '林依屏', branches: ['青埔升大校'] },
  { partnerId: 'P902', email: 'd.su@demo.test', name: '陳映竹', branches: ['青埔旭日校'] },
  { partnerId: 'P903', email: 'd.ar@demo.test', name: '林思誼', branches: ['大園參天校', '園中方舟校'] },
  { partnerId: 'P904', email: 'd.dr@demo.test', name: '黃乙凡', branches: ['中壢心夢想校'] },
  { partnerId: 'P905', email: 'd.so@demo.test', name: '李安琇', branches: ['青埔翱翔校'] },
  { partnerId: 'P906', email: 'd.wi@demo.test', name: '黃偉婷', branches: ['青園展翅校'] },
  { partnerId: 'P907', email: 'd.fo@demo.test', name: '巫珮菱', branches: ['內壢森耀校'] },
  { partnerId: 'P908', email: 'd.cl@demo.test', name: '蔡玉晴', branches: ['快樂騰雲校'] },
  { partnerId: 'P909', email: 'd.da@demo.test', name: '許芳茹', branches: ['大園晨光校'] },
  { partnerId: 'P910', email: 'd.au@demo.test', name: '黃倪睨', branches: ['文化極光校'] },
];

/* 假夥伴名單（姓名虛構）。_demo：base 能力、slope 趨勢、miss 主任漏填率、vol 波動 */
const ROSTER = {
  '青埔升大校': [
    { name: '范文萱', demo: { base: 0.80, slope: 0.002, miss: 0.06, vol: 0.07 } },
    { name: '邱柏勳', demo: { base: 0.84, slope: -0.014, miss: 0.05, vol: 0.06 } },   // 退步中
    { name: '簡巧薇', demo: { base: 0.69, slope: 0.008, miss: 0.08, vol: 0.11 } },
  ],
  '青埔旭日校': [                                                                      // 給分偏寬鬆
    { name: '曾柏睿', demo: { base: 0.93, slope: 0.002, miss: 0.02, vol: 0.04 } },
    { name: '洪于晴', demo: { base: 0.90, slope: 0.001, miss: 0.03, vol: 0.04 } },
    { name: '謝明哲', demo: { base: 0.89, slope: 0.003, miss: 0.03, vol: 0.05 } },
    { name: '羅佳穎', demo: { base: 0.86, slope: 0.004, miss: 0.04, vol: 0.05 } },
  ],
  '園中方舟校': [                                                                      // 主任常漏填
    { name: '周思妤', demo: { base: 0.85, slope: 0.003, miss: 0.05, vol: 0.06 } },
    { name: '蔡宗翰', demo: { base: 0.78, slope: -0.002, miss: 0.35, vol: 0.07 } },
    { name: '許庭安', demo: { base: 0.71, slope: 0.006, miss: 0.30, vol: 0.09 } },
  ],
  '大園參天校': [
    { name: '李沛恩', demo: { base: 0.88, slope: 0.004, miss: 0.04, vol: 0.05 } },
    { name: '吳承翰', demo: { base: 0.74, slope: 0.010, miss: 0.06, vol: 0.08 } },
    { name: '張雅筑', kind: '行政', demo: { base: 0.82, slope: 0.000, miss: 0.08, vol: 0.07 } },
    { name: '劉彥廷', demo: { base: 0.66, slope: 0.012, miss: 0.10, vol: 0.10 } },
  ],
  '中壢心夢想校': [                                                                    // 給分偏嚴格
    { name: '馮韋翔', demo: { base: 0.72, slope: 0.015, miss: 0.05, vol: 0.08 } },
    { name: '傅怡安', demo: { base: 0.63, slope: 0.004, miss: 0.07, vol: 0.12 } },
    { name: '游博淵', status: '離職', leftDate: '2027-02-20', demo: { base: 0.58, slope: -0.008, miss: 0.12, vol: 0.10 } },
  ],
  '青埔翱翔校': [
    { name: '潘宥蓁', demo: { base: 0.87, slope: 0.003, miss: 0.04, vol: 0.05 } },
    { name: '石柏丞', kind: '英文總導師', demo: { base: 0.79, slope: 0.005, miss: 0.07, vol: 0.08 } },
    { name: '盧映彤', kind: '數學總導師', demo: { base: 0.73, slope: 0.009, miss: 0.06, vol: 0.09 } },
  ],
  '青園展翅校': [
    { name: '方筱喬', demo: { base: 0.84, slope: 0.002, miss: 0.05, vol: 0.06 } },
    { name: '鍾立凱', kind: '英文總導師', demo: { base: 0.76, slope: 0.006, miss: 0.09, vol: 0.09 } },
  ],
  '文化極光校': [
    { name: '翁詩涵', demo: { base: 0.81, slope: 0.004, miss: 0.05, vol: 0.07 } },
    { name: '鄧家瑋', kind: '英文總導師', demo: { base: 0.70, slope: 0.011, miss: 0.08, vol: 0.10 } },
    { name: '康郁婷', kind: '數學總導師', demo: { base: 0.65, slope: -0.005, miss: 0.10, vol: 0.11 } },
  ],
  '內壢森耀校': [
    { name: '莊承叡', demo: { base: 0.86, slope: 0.001, miss: 0.04, vol: 0.05 } },
    { name: '鄭于萱', kind: '數學總導師', demo: { base: 0.77, slope: 0.007, miss: 0.06, vol: 0.08 } },
    { name: '柯昱辰', kind: '英文總導師', demo: { base: 0.68, slope: 0.013, miss: 0.09, vol: 0.11 } },
  ],
  '快樂騰雲校': [
    { name: '葉宜蓁', demo: { base: 0.90, slope: 0.001, miss: 0.03, vol: 0.04 } },
    { name: '白承恩', kind: '英文總導師', demo: { base: 0.75, slope: 0.008, miss: 0.07, vol: 0.09 } },
    { name: '阮芷瑜', kind: '數學總導師', demo: { base: 0.62, slope: 0.016, miss: 0.11, vol: 0.12 } },
  ],
  '大園晨光校': [
    { name: '江柏諺', demo: { base: 0.83, slope: 0.003, miss: 0.05, vol: 0.07 } },
    { name: '辛佩璇', kind: '數學總導師', demo: { base: 0.71, slope: 0.009, miss: 0.08, vol: 0.10 } },
  ],
};

const PARTNERS = [...OWNERS];

DIRECTORS.forEach(d => PARTNERS.push({
  partnerId: d.partnerId, email: d.email,
  branch: d.branches[0], branches: d.branches,
  name: d.name, title: '分校主任', role: 'director',
  managerId: 'P001', templateId: '', hireDate: '2021-01-01', status: '在職',
}));

BRANCH_DEFS.forEach(b => {
  const director = DIRECTORS.find(d => d.branches.includes(b.name));
  (ROSTER[b.name] || []).forEach((r, ri) => {
    const kind = r.kind || kindsOf(b)[0];
    const ki = kindsOf(b).indexOf(kind);
    PARTNERS.push({
      partnerId: `P-${b.code}${ri + 2}`,
      email: `${b.code.toLowerCase()}${ri + 2}@demo.test`,
      branch: b.name, name: r.name,
      title: ARCHETYPES[kind].title,
      role: 'partner',
      managerId: director.partnerId,
      templateId: `T-${b.code}-${ki + 1}`,
      hireDate: r.hireDate || '2024-08-01',
      status: r.status || '在職',
      ...(r.leftDate ? { leftDate: r.leftDate } : {}),
      _demo: r.demo,
    });
  });
});

/* ---------- 獎金規則（示範數字，實際金額待總部確認） ---------- */

const BONUS_BASE = { '總導師': 6000, '英文總導師': 6000, '數學總導師': 6000, '行政': 4000 };

const BONUS_TIERS = [
  { min: 90, rate: 1.00, label: 'A 全額' },
  { min: 85, rate: 0.80, label: 'B 八成' },
  { min: 75, rate: 0.60, label: 'C 六成' },
  { min: 70, rate: 0.30, label: 'D 三成' },
  { min: 0,  rate: 0.00, label: 'E 不發' },
];

/* ---------- 全域設定 ---------- */

const SETTINGS = {
  lightGreenMin: 85,          // 本期燈：綠
  lightYellowMin: 70,         // 本期燈：黃，其餘為紅
  itemGreenMin: 85,           // 單項燈門檻
  itemYellowMin: 60,
  lightScore: { green: 100, yellow: 60, red: 0 },   // 三燈換算分數
  alertConsecutiveRed: 2,     // 連續幾次紅燈掛警示旗
  branchFactor: Object.fromEntries(BRANCHES.map(b => [b, 1.0])),
};
