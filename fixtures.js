/* ============================================================
   分校夥伴檢核系統｜示範假資料
   分校名稱與主任為真實名單；夥伴姓名／分數／獎金全部虛構。
   職責項目只是「起手稿」，上線後由各分校主任自己增刪改。
   ============================================================ */

const DEMO_TODAY = '2027-03-18';          // 模擬「今天」，方便展示已累積的歷程
const WEEK_ANCHOR = '2026-12-28';         // 2027-W01 的週一（週界：週一～週日）

/* ---------- 11 間分校與主任（真實名單） ---------- */

const BRANCH_DEFS = [
  { code: 'UP', name: '青埔升大校',   director: '林依屏', kind: '顧問' },
  { code: 'SU', name: '青埔旭日校',   director: '陳映竹', kind: '輔導' },
  { code: 'AR', name: '園中方舟校',   director: '林思誼', kind: '教學' },
  { code: 'ST', name: '大園參天校',   director: '林思誼', kind: '導師' },
  { code: 'DR', name: '中壢心夢想校', director: '黃乙凡', kind: '創客' },
  { code: 'SO', name: '青埔翱翔校',   director: '李安琇', kind: '教學' },
  { code: 'WI', name: '青園展翅校',   director: '黃偉婷', kind: '導師' },
  { code: 'AU', name: '文化極光校',   director: '黃倪睨', kind: '輔導' },
  { code: 'FO', name: '內壢森耀校',   director: '巫珮菱', kind: '教學' },
  { code: 'CL', name: '快樂騰雲校',   director: '蔡玉晴', kind: '導師' },
  { code: 'DA', name: '大園晨光校',   director: '許芳茹', kind: '顧問' },
];

const BRANCHES = BRANCH_DEFS.map(b => b.name);

/* ---------- 職責起手稿（六種角色範本，上線後各校自行改） ----------
   scoreType: light(三燈) | score(0-100) | number(量化，target→100 分、floor→0 分，可反向)
   各週期權重合計必須 100。                                           */

const ARCHETYPES = {
  導師: {
    title: '導師',
    weekly: [
      { category: '教學品質', name: '課堂準備與教案繳交', description: '教案是否於開課前繳交、內容是否可用', scoreType: 'light', weight: 25 },
      { category: '家長溝通', name: '家長訊息回覆時效', description: '當週家長訊息的平均首次回覆時間，愈短愈好', scoreType: 'number', weight: 20, unit: '小時', target: 12, floor: 48 },
      { category: '班級經營', name: '班級秩序與氣氛', description: '巡堂所見的秩序、學生投入程度', scoreType: 'light', weight: 20 },
      { category: '教學品質', name: '教學進度達成', description: '對照課程計畫的進度完成度 0–100', scoreType: 'score', weight: 20 },
      { category: '行政紀律', name: '自身出缺勤紀律', description: '準時到班、請假是否依流程', scoreType: 'light', weight: 15 },
    ],
    monthly: [
      { category: '招生續報', name: '班級續報率', description: '該導師帶班的當月續報比例', scoreType: 'number', weight: 30, unit: '%', target: 92, floor: 72 },
      { category: '教學品質', name: '月度教學目標達成', description: '月初設定的教學目標達成情形 0–100', scoreType: 'score', weight: 25 },
      { category: '家長溝通', name: '家長滿意度回饋', description: '家長反映與問卷綜合評分', scoreType: 'score', weight: 20 },
      { category: '團隊協作', name: '團隊協作與補位', description: '代課、支援活動的配合度', scoreType: 'light', weight: 15, allowNA: true },
      { category: '行政紀律', name: '行政表單準時率', description: '月內各式表單是否準時繳交', scoreType: 'light', weight: 10 },
    ],
  },

  教學: {
    title: '教師',
    weekly: [
      { category: '教學品質', name: '備課資料上傳', description: '備課資料是否上傳共用雲端且版本正確', scoreType: 'light', weight: 20 },
      { category: '班級經營', name: '學生出席率', description: '該師所帶班級當週出席比例', scoreType: 'number', weight: 20, unit: '%', target: 95, floor: 80 },
      { category: '家長溝通', name: '課後回報撰寫', description: '課後回報是否當日發出、內容具體', scoreType: 'light', weight: 20 },
      { category: '班級經營', name: '班級事件處理', description: '衝突、受傷、違規等事件的處理品質 0–100', scoreType: 'score', weight: 20 },
      { category: '自我成長', name: '自主學習時數', description: '當週投入的教學進修時數', scoreType: 'number', weight: 20, unit: '小時', target: 2, floor: 0 },
    ],
    monthly: [
      { category: '招生續報', name: '科次成長貢獻', description: '當月新增科次（加科／轉介）', scoreType: 'number', weight: 30, unit: '科', target: 6, floor: 0 },
      { category: '招生續報', name: '續報維持率', description: '當月應續報學生實際續報比例', scoreType: 'number', weight: 25, unit: '%', target: 90, floor: 70 },
      { category: '教學品質', name: '教學觀摩評分', description: '主任或同儕觀課評分 0–100', scoreType: 'score', weight: 25 },
      { category: '自我成長', name: '內訓參與', description: '內部訓練出席與產出', scoreType: 'light', weight: 20, allowNA: true },
    ],
  },

  輔導: {
    title: '教師',
    weekly: [
      { category: '教學品質', name: '每日小考批改時效', description: '小考是否隔日前批改完畢並訂正', scoreType: 'light', weight: 22 },
      { category: '學生輔導', name: '弱科學生追蹤紀錄', description: '需追蹤名單是否有實際紀錄與動作', scoreType: 'light', weight: 22 },
      { category: '家長溝通', name: '家長聯繫通數', description: '當週主動聯繫家長的次數', scoreType: 'number', weight: 18, unit: '通', target: 5, floor: 1 },
      { category: '自我成長', name: '課堂錄影自評', description: '自評表的完成度與反省深度 0–100', scoreType: 'score', weight: 18 },
      { category: '環境', name: '教室環境與器材', description: '器材歸位、環境狀態', scoreType: 'light', weight: 20 },
    ],
    monthly: [
      { category: '教學品質', name: '班級平均進步分', description: '月考相較前次的班平均進步', scoreType: 'number', weight: 28, unit: '分', target: 8, floor: 0 },
      { category: '招生續報', name: '退班防守成效', description: '面對退班徵兆的處理與挽回 0–100', scoreType: 'score', weight: 22 },
      { category: '家長溝通', name: '月度家長滿意度', description: '問卷滿意比例', scoreType: 'number', weight: 25, unit: '%', target: 95, floor: 80 },
      { category: '團隊協作', name: '跨校支援配合', description: '支援他校課務或活動的配合度', scoreType: 'light', weight: 25, allowNA: true },
    ],
  },

  顧問: {
    title: '課程顧問',
    weekly: [
      { category: '招生續報', name: '招生電訪通數', description: '當週有效電訪數', scoreType: 'number', weight: 25, unit: '通', target: 20, floor: 8 },
      { category: '招生續報', name: '試聽轉化處理', description: '試聽後的追蹤是否在 48 小時內完成', scoreType: 'light', weight: 20 },
      { category: '行政紀律', name: '課務排程正確性', description: '排課、教室、師資安排有無出錯', scoreType: 'light', weight: 20 },
      { category: '學生輔導', name: '學生學習狀況回報', description: '回報的即時性與具體度 0–100', scoreType: 'score', weight: 20 },
      { category: '團隊協作', name: '週會參與與分享', description: '週會出席與案例分享', scoreType: 'light', weight: 15 },
    ],
    monthly: [
      { category: '招生續報', name: '新生報到人數', description: '當月經手報到的新生數', scoreType: 'number', weight: 30, unit: '人', target: 8, floor: 2 },
      { category: '招生續報', name: '續報率', description: '負責名單的當月續報比例', scoreType: 'number', weight: 25, unit: '%', target: 88, floor: 68 },
      { category: '行政紀律', name: '顧問紀錄完整度', description: 'CRM／紀錄表的完整程度 0–100', scoreType: 'score', weight: 20 },
      { category: '團隊協作', name: '團隊目標共識', description: '對月目標的投入與互相補位', scoreType: 'light', weight: 25 },
    ],
  },

  創客: {
    title: '教師',
    weekly: [
      { category: '教學品質', name: '課程設計創意度', description: '當週課程設計的新意與可執行性 0–100', scoreType: 'score', weight: 20 },
      { category: '教學品質', name: '學生作品產出件數', description: '當週完成並可展示的學生作品', scoreType: 'number', weight: 20, unit: '件', target: 4, floor: 1 },
      { category: '家長溝通', name: '家長溝通紀錄', description: '溝通是否留下紀錄、是否主動', scoreType: 'light', weight: 20 },
      { category: '環境', name: '課堂安全檢查', description: '工具、材料的安全檢查是否落實', scoreType: 'light', weight: 20 },
      { category: '環境', name: '教具整備', description: '教具備齊、耗材補充', scoreType: 'light', weight: 20 },
    ],
    monthly: [
      { category: '教學品質', name: '成果展準備進度', description: '對照成果展時程的準備度 0–100', scoreType: 'score', weight: 30 },
      { category: '招生續報', name: '滿班率', description: '負責班級的平均滿班比例', scoreType: 'number', weight: 25, unit: '%', target: 95, floor: 75 },
      { category: '招生續報', name: '口碑推薦轉介', description: '當月家長推薦而來的名單數', scoreType: 'number', weight: 20, unit: '人', target: 3, floor: 0 },
      { category: '團隊協作', name: '跨齡班協作', description: '跨齡／跨班合作的配合度', scoreType: 'light', weight: 25 },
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
  '大園晨光校': { split: [30, 70], rename: { '週會參與與分享': '週會出席與戰況分享' } },
  '內壢森耀校': { split: [45, 55], rename: { '備課資料上傳': '共備資料上傳與版本檢查' } },
  '快樂騰雲校': { split: [35, 65] },
  '文化極光校': { split: [45, 55] },
  '青園展翅校': { rename: { '班級秩序與氣氛': '班級秩序與學生投入' } },
  '青埔翱翔校': { rename: { '自主學習時數': '每週精進時數' } },
};

/* ---------- 由上述定義展開成模板與項目 ---------- */

const TEMPLATES = [];
const ITEMS = [];

/* 每校的職責模板：教學端一份（各校不同）＋ 行政一份（每校都有櫃檯行政）。
   順序固定，模板編號 T-XX-1／T-XX-2 由這個順序決定，別調換。 */
const kindsOf = b => [b.kind, '行政'];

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
    { name: '石柏丞', demo: { base: 0.79, slope: 0.005, miss: 0.07, vol: 0.08 } },
    { name: '盧映彤', demo: { base: 0.73, slope: 0.009, miss: 0.06, vol: 0.09 } },
  ],
  '青園展翅校': [
    { name: '方筱喬', demo: { base: 0.84, slope: 0.002, miss: 0.05, vol: 0.06 } },
    { name: '鍾立凱', demo: { base: 0.76, slope: 0.006, miss: 0.09, vol: 0.09 } },
  ],
  '文化極光校': [
    { name: '翁詩涵', demo: { base: 0.81, slope: 0.004, miss: 0.05, vol: 0.07 } },
    { name: '鄧家瑋', demo: { base: 0.70, slope: 0.011, miss: 0.08, vol: 0.10 } },
    { name: '康郁婷', demo: { base: 0.65, slope: -0.005, miss: 0.10, vol: 0.11 } },
  ],
  '內壢森耀校': [
    { name: '莊承叡', demo: { base: 0.86, slope: 0.001, miss: 0.04, vol: 0.05 } },
    { name: '鄭于萱', demo: { base: 0.77, slope: 0.007, miss: 0.06, vol: 0.08 } },
    { name: '柯昱辰', demo: { base: 0.68, slope: 0.013, miss: 0.09, vol: 0.11 } },
  ],
  '快樂騰雲校': [
    { name: '葉宜蓁', demo: { base: 0.90, slope: 0.001, miss: 0.03, vol: 0.04 } },
    { name: '白承恩', demo: { base: 0.75, slope: 0.008, miss: 0.07, vol: 0.09 } },
    { name: '阮芷瑜', demo: { base: 0.62, slope: 0.016, miss: 0.11, vol: 0.12 } },
  ],
  '大園晨光校': [
    { name: '江柏諺', demo: { base: 0.83, slope: 0.003, miss: 0.05, vol: 0.07 } },
    { name: '辛佩璇', demo: { base: 0.71, slope: 0.009, miss: 0.08, vol: 0.10 } },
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
    const kind = r.kind || b.kind;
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

const BONUS_BASE = { '導師': 6000, '教師': 6000, '行政': 4000, '課程顧問': 8000 };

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
