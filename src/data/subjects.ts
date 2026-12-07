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
