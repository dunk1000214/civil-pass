import { CardType, SubjectDef, SubjectId } from '../types';

export const SUBJECTS: SubjectDef[] = [
  {
    id: 'struct_analysis',
    name: '結構分析',
    short: '結分',
    desc: '材料力學 ＋ 結構學',
    accentHex: '#2563eb',
    chapters: [
      '靜定結構與影響線',
      '梁撓度分析（材力 CH8）',
      '虛功法與單位力法',
      '傾角變位法（無／有側移）',
      '彎矩分配法與側移代數法',
      '矩陣位移法與柱挫屈'
    ]
  },
  {
    id: 'struct_design',
    name: '結構設計',
    short: '結設',
    desc: '鋼筋混凝土 (RC 401-112) ＋ 鋼結構',
    accentHex: '#0891b2',
    chapters: [
      'RC 單筋／雙筋／T型梁撓曲',
      'RC 剪力與扭力設計（401-112）',
      'RC 柱軸力彎矩互制與細長柱',
      'RC 伸展長度與耐震特別規定',
      '鋼構受拉／受壓構件挫屈檢核',
      '鋼構梁柱互制與螺栓銲接接合'
    ]
  },
  {
    id: 'geotech',
    name: '大地工程學',
    short: '大地',
    desc: '土壤力學 ＋ 基礎工程 ＋ 工程地質',
    accentHex: '#d97706',
    chapters: [
      '有效應力、滲流與流網分析',
      '壓密沉陷量與時間因數',
      '剪力強度與三軸試驗（UU/CU/CD）',
      '朗金／庫倫土壓力與擋土牆',
      '淺基礎承載力與深基礎基樁',
      '邊坡穩定與工程地質構造'
    ]
  },
  {
    id: 'surveying',
    name: '工程測量',
    short: '測量',
    desc: '平面測量 ＋ 施工測量 ＋ 誤差平差',
    accentHex: '#059669',
    chapters: [
      '誤差傳播定律與最或是值',
      '水準測量與閉合差平差',
      '導線測量與羅盤儀法則平差',
      '單曲線／緩和曲線與豎曲線',
      '三角高程與交會定位計算',
      'GNSS、攝影測量與遙測'
    ]
  },
  {
    id: 'construction',
    name: '施工法',
    short: '施工',
    desc: '土木施工 ＋ 營建材料',
    accentHex: '#dc2626',
    chapters: [
      '深開挖與連續壁工法',
      '基樁與地盤改良工法',
      '橋梁上部結構工法（懸臂／推進）',
      '隧道開挖（NATM／潛盾）',
      '混凝土品質與裂縫防治',
      '瀝青路面與大地監測系統'
    ]
  },
  {
    id: 'management',
    name: '營建管理',
    short: '營管',
    desc: '工程管理 ＋ 排程網圖 ＋ 營建法規',
    accentHex: '#64748b',
    chapters: [
      'CPM / PERT 網圖與要徑法',
      '資源調度與實獲值管理',
      '政府採購法與招標決標方式',
      '三級品管與職業安全衛生'
    ]
  }
];

export const CARD_TYPE_META: Record<CardType, { label: string; desc: string }> = {
  formula: { label: '必背公式/單位', desc: '公式與參數單位檢核' },
  sop: { label: '題型 SOP', desc: '看題型特徵反射步驟' },
  trap: { label: '考場避雷', desc: '10 秒快刷防扣分' },
  quick_win: { label: '施工/測量搶分', desc: '預載高頻免整理' },
  mistake: { label: 'GoodNotes 錯題', desc: '手寫錯題截圖與錯因' }
};

export const ERROR_TAGS = [
  '公式忘記',
  '規範係數背錯',
  '觀念誤判',
  '單位換算',
  '計算粗心',
  '時間不夠'
];

export function getSubjectById(id: SubjectId): SubjectDef {
  return SUBJECTS.find((s) => s.id === id) || SUBJECTS[0];
}

export const SUB_SUBJECT_OPTIONS: Partial<Record<SubjectId, string[]>> = {
  struct_design: ['RC', '鋼構'],
  struct_analysis: ['結構學', '材料力學'],
  geotech: ['土壤力學', '基礎工程']
};

/**
 * Returns the sub-subject tag (honoring explicit user override `ex.subSubject` first,
 * then auto-detecting RC vs 鋼構, 材料力學 vs 結構學, 土壤力學 vs 基礎工程).
 */
export function detectExampleSubSubject(ex: {
  subjectId: SubjectId;
  subSubject?: string;
  chapter?: string;
  typeTitle?: string;
  hint1Direction?: string;
  hint2Formulas?: string;
  summaryAndAnswer?: string;
}): string | null {
  if (ex.subSubject && ex.subSubject.trim()) {
    return ex.subSubject.trim();
  }

  const blob = [
    ex.chapter || '',
    ex.typeTitle || '',
    ex.hint1Direction || '',
    ex.hint2Formulas || '',
    ex.summaryAndAnswer || ''
  ].join(' ');

  if (ex.subjectId === 'struct_design') {
    const steelHits = (
      blob.match(
        /鋼構|鋼結構|AISC|ASD|LRFD|螺栓|銲接|焊接|焊道|拉力構件|壓力構件|翼板|腹板|側向扭轉挫屈|LTB|H型鋼|寬厚比|有效淨面積|塊狀剪力|靠桿|強柱|萊梅厥|LeMessurier|有效長度係數|側移構架|挫屈載重|雙軸彎矩|柱梁|P-Δ|P-Delta|A36|A572|A992|F_y|F_u|P_n|M_p|Z_x|S_x|r_y|KL\/r/gi
      ) || []
    ).length;
    const rcHits = (
      blob.match(
        /\bRC\b|鋼筋混凝土|混凝土|f_?c'|D29|D25|D22|D19|D16|D13|D10|矩形梁|T型梁|雙筋|單筋|剪力筋|箍筋|保護層|握裹|伸展長度|搭接|柱設計|ACI|β_?1|\\beta_1|ε_?s|ε_?t|V_c|V_s|M_n|A_s/gi
      ) || []
    ).length;
    if (steelHits > rcHits && steelHits >= 1) return '鋼構';
    if (rcHits >= 1) return 'RC';
    return null;
  }

  if (ex.subjectId === 'struct_analysis') {
    const mechHits = (
      blob.match(/材料力學|材力|莫爾圓|主應力|剪應力|扭轉|挫屈|Euler|截面模數|慣性矩|軸向變形|熱應力/gi) ||
      []
    ).length;
    const structHits = (
      blob.match(/結構學|彎矩分配|傾角變位|單位力|虛功|影響線|靜不定|桁架|剛構架|柔度法|勁度法/gi) || []
    ).length;
    if (mechHits > structHits && mechHits >= 1) return '材料力學';
    if (structHits >= 1) return '結構學';
    return null;
  }

  if (ex.subjectId === 'geotech') {
    const foundHits = (
      blob.match(/基礎工程|基工|淺基礎|深基礎|樁基礎|群樁|擋土牆|開挖|承載力|Terzaghi|Meyerhof|側向土壓力|Rankine|Coulomb/gi) ||
      []
    ).length;
    const soilHits = (
      blob.match(/土壤力學|土力|壓密|滲流|流網|剪力強度|三軸|直接剪力|液化|統一分類|USCS|有效應力/gi) || []
    ).length;
    if (foundHits > soilHits && foundHits >= 1) return '基礎工程';
    if (soilHits >= 1) return '土壤力學';
    return null;
  }

  return null;
}

/**
 * Returns a clean, concise chapter name (e.g. "CH2", "CH4", "歷屆考題").
 * When the stored chapter is missing or "未命名章節整理", infers CH{N} from exampleLabel or pageRef.
 */
export function resolveDisplayChapter(ex: {
  subjectId: SubjectId;
  subSubject?: string;
  chapter?: string;
  exampleLabel?: string;
  pageRef?: string;
  typeTitle?: string;
  hint1Direction?: string;
  hint2Formulas?: string;
  summaryAndAnswer?: string;
}): string {
  const raw = (ex.chapter || '').trim();
  if (raw && raw !== '未命名章節整理' && raw !== '未命名章節') {
    return raw;
  }
  const label = ex.exampleLabel || '';
  const page = ex.pageRef || '';

  const mLabel =
    label.match(/(?:例題|範例|習題|題)\s*(\d{1,2})\s*[-－—~.]/) ||
    label.match(/(?:CH|Ch|ch|第)\s*(\d{1,2})\s*章?/);
  const mPage = page.match(/(?:p\.?|P\.?)\s*(\d{1,2})\s*[-－—]/);
  const chNum = mLabel?.[1] || mPage?.[1];

  if (chNum) return `CH${chNum}`;
  if (/技師|高考|普考|地特|考題|歷屆/.test(label)) return '歷屆考題';
  return '綜合題型';
}


