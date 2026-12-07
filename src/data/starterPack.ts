import { BlindExample, StudyCard } from '../types';

export function buildStarterQuickWinCards(today: string): StudyCard[] {
  const base = { dueDate: today, interval: 0, ease: 2.5, reps: 0 };
  return [
    // ================= 施工法 高頻必考搶分包 (10 張) =================
    {
      id: 'qw_con_1',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜深開挖】連續壁標準施工 7 大步驟口訣？特密管水下混凝土澆置的關鍵埋深規定？',
      back: '• **口訣「導、挖、清、接、籠、澆、拔」**：\n  1. **導溝構築**（精準定位、防止表土坍塌、承受鋼筋籠重）\n  2. **單元開挖 ＋ 皂土穩定液**（液面須高於地下水位 **1.5～2 m** 以上維持槽壁穩定）\n  3. **槽底淤泥清除 ＋ 穩定液品管**（比重、黏度、含砂量檢驗）\n  4. **接頭鋼板／鎖口管安放**\n  5. **鋼筋籠吊放**（確認保護層墊塊、預留續接器與監測管）\n  6. **特密管水下混凝土澆置**：管底必須恆埋入混凝土面 **2 m 以上**，嚴禁提離液面避免析離與夾泥\n  7. **拔除接頭管並刷除接頭泥餅**（防止開挖後接頭漏水）',
      sourceRef: '預載高頻包｜深開挖工程',
      ...base
    },
    {
      id: 'qw_con_2',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜深開挖】「隆起 (Heave)」、「砂湧 (Boiling)」、「管湧 (Piping)」各自發生在何種土層？如何防治？',
      back: '1. **隆起（Heave）**：發生於**軟弱黏土層**。開挖外側覆土重超過底面黏土承載力，導致開挖底面往上擠起。\n   - 對策：加深擋土壁貫入深度、開挖面下地盤改良（CCP／深層攪拌樁）、分區島式開挖。\n2. **砂湧（Boiling）**：發生於**透水性高之砂土層**。內外水頭差過大，向上水力坡降 $i \\ge i_{cr}$ 使有效應力歸零呈流砂狀。\n   - 對策：加深擋土壁入土深拉長滲流路徑、井點抽水降水、貫入不透水層。\n3. **管湧（Piping）**：局部高流速滲流將細顆粒帶出，逐漸掏空形成管狀通道。\n   - 對策：接頭止水灌漿、開挖面設反濾層壓重。',
      sourceRef: '預載高頻包｜深開挖破壞',
      ...base
    },
    {
      id: 'qw_con_3',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜隧道】「新奧工法 (NATM)」的核心設計哲學與三大初期支撐要素是什麼？',
      back: '• **核心精神**：將「**周圍岩體本身**」作為主要承載結構，容許岩盤適度變形以釋放地壓，並透過現場**即時收斂監測**動態調整支撐。\n• **三大柔性初期支撐**：\n  1. **噴凝土（Shotcrete）**：立即封閉開挖岩面防風化鬆弛，與岩面密接承受局部塊體荷載。\n  2. **岩栓（Rock Bolt）**：將表層鬆弛岩盤錨定至深層穩固岩體，形成「承載岩拱效應」。\n  3. **鋼支保（Steel Rib / 格框支保）**：開挖初期提供立即剛性支撐並控制斷面線形。',
      sourceRef: '預載高頻包｜隧道工程',
      ...base
    },
    {
      id: 'qw_con_4',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜橋梁】「平衡懸臂工法」的施工原理、適用條件與 3 項關鍵施工管控？',
      back: '• **原理**：由橋墩柱頭向左右兩側對稱逐節施作（場鑄工作車或預鑄吊裝）並施加預力，維持兩側彎矩平衡，最後於跨中閉合。\n• **適用條件**：大跨徑（約 60～250 m）、跨越深谷、河川或繁忙交通幹道（無須搭設滿堂支撐架）。\n• **3 大管控重點**：\n  1. **柱頭臨時固定**：設臨時支承與垂直預力鋼棒承受施工不平衡彎矩。\n  2. **高程與預拱控制**：精算各節塊預拱度並量測日照溫差造成的撓度變化。\n  3. **閉合節塊施工**：須先鎖定加勁兩側懸臂端，並選在**夜間溫度穩定時段**澆置混凝土。',
      sourceRef: '預載高頻包｜橋梁上部工法',
      ...base
    },
    {
      id: 'qw_con_5',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜混凝土】大體積混凝土（Mass Concrete）為何會產生溫度裂縫？請列出 4 大溫控防裂對策。',
      back: '• **成因**：水泥水化熱使核心溫度急升、表面散熱較快，內外溫差過大（通常管制 $\\Delta T \\le 20^\\circ\\text{C}$）導致表面受拉開裂。\n• **4 大溫控對策**：\n  1. **低熱材料**：採用低熱／中熱波特蘭水泥（第二、四型），或以**飛灰、水淬高爐石粉**取代部分水泥降低水化熱。\n  2. **預冷降溫**：拌合水加碎冰、粗骨材灑水遮陽，壓低混凝土入模溫度。\n  3. **澆置與養護**：分層分塊澆置、內部埋設**冷卻水管（Cooling Pipe）**、表面覆蓋保溫毯減緩散熱縮小內外溫差。\n  4. **配筋控制**：表層配置足量溫度收縮鋼筋分散裂縫寬度。',
      sourceRef: '預載高頻包｜混凝土材料',
      ...base
    },
    {
      id: 'qw_con_6',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜基樁】「全套管基樁」與「反循環基樁」的核心施工差異與適用地層？',
      back: '• **全套管基樁（搖管／旋挖）**：\n  - 原理：以鋼套管全程保護孔壁、抓斗抓取土石，無須使用大量穩定液。\n  - 適用：**卵礫石層、地下水位變動大、都會區講求環保低泥漿污染**，或鄰近結構物防坍孔。\n• **反循環基樁（RCD）**：\n  - 原理：以鑽頭旋轉切削土石，利用泥水（穩定液）靜水壓護壁，由鑽桿內部抽吸泥水將鑽渣帶回地面沉澱分離。\n  - 適用：**大口徑、超深基樁**（如橋梁基礎），於砂土／黏土層效率高；但遇透水性極強之大卵礫石層易發生嚴重漏漿坍孔。',
      sourceRef: '預載高頻包｜基樁施工',
      ...base
    },
    {
      id: 'qw_con_7',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜大地監測】深開挖工程中常見的 5 種監測儀器，各自量測什麼物理量？',
      back: '1. **傾斜管（Inclinometer）**：量測擋土壁體及周邊土體在不同深度之**水平側向變位**。\n2. **水壓計（Piezometer）**：量測開挖區內外之**孔隙水壓力與地下水位變化**。\n3. **支撐應變計／荷重計**：量測水平鋼支撐或地錨之**軸力（預力損失與受力增長）**。\n4. **建物傾斜計（Tiltmeter）與沉陷點**：監控鄰房之**差異沉陷與傾斜度**。\n5. **隆起桿（Heave Gauge）**：量測開挖底面土層之**垂直回脹與隆起量**。',
      sourceRef: '預載高頻包｜大地監測',
      ...base
    },
    {
      id: 'qw_con_8',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜混凝土】混凝土「塑性收縮裂縫」與「乾縮裂縫」的發生時機與防治重點有何不同？',
      back: '• **塑性收縮裂縫**：\n  - 時機：澆置後**初凝前（數小時內）**，表面水分蒸發速率大於內部泌水速率。\n  - 防治：架設防風遮陽網、噴霧保濕、使用蒸發抑制劑、適時二次粉光閉合裂縫。\n• **乾縮裂縫**：\n  - 時機：**硬化後長期失水收縮**，受鋼筋或支承拘束產生拉應力。\n  - 防治：降低單位用水量與水膠比、提高粗骨材比例、確實濕治養護、設置適當伸縮縫／控制縫並配置收縮鋼筋。',
      sourceRef: '預載高頻包｜混凝土裂縫',
      ...base
    },

    // ================= 工程測量 高頻必考搶分包 (8 張) =================
    {
      id: 'qw_sur_1',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜誤差理論】「誤差傳播定律」遇到角度中誤差（單位：秒 $\\"$）時，最致命的單位換算陷阱？',
      back: '• 獨立觀測量函數 $F(x, y)$ 之誤差傳播定律：\n$$\\sigma_F^2 = \\left(\\frac{\\partial F}{\\partial x}\\right)^2\\sigma_x^2 + \\left(\\frac{\\partial F}{\\partial y}\\right)^2\\sigma_y^2$$\n• **致命陷阱**：偏微分對三角函數（如 $\\tan\\alpha \\to \\sec^2\\alpha$）預設角度單位為**弧度（rad）**！\n• 若題目給 $\\sigma_\\alpha = \\pm 10\\"$，代入前**務必除以 $\\rho\\" = 206265\\"$** 換成 rad，否則算出的中誤差會暴增 20 萬倍！',
      sourceRef: '預載高頻包｜誤差傳播',
      ...base
    },
    {
      id: 'qw_sur_2',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜水準測量】水準測量為何要「前後視距相等」？一次可消除哪 3 種系統誤差？偶數站又有何作用？',
      back: '• 保持前視距 $D_F = D_B$ 可直接抵銷：\n  1. **視準軸不平行水準管軸誤差（i 角誤差）**\n  2. **地球曲率影響**（$c = \\frac{D^2}{2R}$）\n  3. **大氣折光差**（前後視折光條件相近時抵銷）\n• **偶數測站**（使用同一對水準尺交替前後視）：可消除兩支水準尺的**尺底零點誤差**！',
      sourceRef: '預載高頻包｜水準測量',
      ...base
    },
    {
      id: 'qw_sur_3',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜路線測量】單曲線（圓曲線）4 個基本幾何公式（$T, L, E, M$）與終點樁號 $E.C.$ 計算地雷？',
      back: '已知半徑 $R$、偏角（外偏角）$\\Delta$：\n1. **切線長**：$T = R\\tan\\left(\\frac{\\Delta}{2}\\right)$\n2. **曲線長**：$L = R \\cdot \\Delta_{\\text{rad}} = \\frac{\\pi R \\Delta^\\circ}{180^\\circ}$\n3. **外距**：$E = R\\left(\\sec\\frac{\\Delta}{2} - 1\\right)$\n4. **中距**：$M = R\\left(1 - \\cos\\frac{\\Delta}{2}\\right)$\n• **樁號檢核地雷**：$B.C. = I.P. - T$，但 **$E.C. = B.C. + L$（絕對不是 $I.P. + T$！）**',
      sourceRef: '預載高頻包｜單曲線測設',
      ...base
    },
    {
      id: 'qw_sur_4',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜導線測量】閉合導線用「羅盤儀法則 (Bowditch Rule)」平差縱橫距閉合差 $W_N, W_E$ 的公式與精度指標？',
      back: '• 假設測角與測距精度相當，各邊縱橫距改正數與**該邊邊長 $S_i$ 成正比**：\n$$C_{N,i} = -W_N \\cdot \\frac{S_i}{\\sum S}, \\quad C_{E,i} = -W_E \\cdot \\frac{S_i}{\\sum S}$$\n• **導線閉合比數（精度）**：\n$$\\text{精度} = \\frac{\\sqrt{W_N^2 + W_E^2}}{\\sum S} = \\frac{1}{K}$$\n（考題要求化為分子為 $1$ 之分數表示！）',
      sourceRef: '預載高頻包｜導線平差',
      ...base
    },
    {
      id: 'qw_sur_5',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜角度測量】全站儀「正倒鏡觀測」可以消除哪 3 種儀器軸系誤差？哪一種誤差**無法**消除？',
      back: '• **正倒鏡取平均可消除**：\n  1. 視準軸不垂直橫軸誤差（視準軸誤差）\n  2. 橫軸不垂直直立軸誤差（橫軸誤差）\n  3. 水平度盤偏心差與指標差（天頂距）\n• **無法消除**：**直立軸傾斜誤差（整平誤差）**——必須靠觀測前精確整平管水準器來避免！',
      sourceRef: '預載高頻包｜角度觀測',
      ...base
    },
    {
      id: 'qw_sur_6',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜GNSS】RTK-GNSS 定位常見誤差來源有哪些？「雙差分（Double Difference）」可消除哪些誤差？',
      back: '• **主要誤差**：衛星鐘差、接收儀鐘差、星曆誤差、電離層延遲、對流層延遲、多路徑效應（Multipath）、週波未定值。\n• **差分消除原理**：\n  - **一次差分（站間差）**：消除衛星鐘差，大幅削弱星曆與大氣延遲。\n  - **二次差分（站間＋星間雙差）**：進一步消除**接收儀鐘差**（RTK 核心演算法）。\n• **注意**：**多路徑效應**與觀測環境反射有關，無法靠差分消除！',
      sourceRef: '預載高頻包｜衛星定位',
      ...base
    },

    // ================= 計算科後段章節防盲點 (2 張) =================
    {
      id: 'qw_rc_rear',
      subjectId: 'struct_design',
      type: 'trap',
      front: '⚠️ 考場避雷（RC 後段章節防盲點）\n\nRC 柱軸力彎矩互制與「耐震特別規定（401-112）」最常被忽略的 2 個檢核？',
      back: '> [!danger] 柱強度折減係數 $\\phi$ & 強柱弱梁檢核\n> 1. **壓力控制斷面 $\\phi$ 值**：橫箍筋柱為 **$0.65$**；螺旋箍筋柱為 **$0.75$**（最外層拉力筋淨拉應變 $\\varepsilon_t \\ge 0.005$ 時拉力控制才用 $0.90$）。\n> 2. **強柱弱梁檢核**：耐震特別抗彎矩構架梁柱接頭須檢核 $\\sum M_{nc} \\ge 1.2 \\sum M_{nb}$，且計算柱標稱彎矩時應採用對應軸力下之最小彎矩強度！',
      sourceRef: '預載後段提醒｜RC 柱與耐震',
      ...base
    },
    {
      id: 'qw_geo_rear',
      subjectId: 'geotech',
      type: 'trap',
      front: '⚠️ 考場避雷（大地後段章節防盲點）\n\n計算「淺基礎容許承載力」時，地下水位位置與「總容許 vs 淨容許」的致命地雷？',
      back: '> [!danger] 水位分區修正 & 淨極限承載力\n> 1. **水位在基礎底面下 $d < B$**：第一、二項 $q = \\gamma D_f$ 不變，第三項用加權單位重 $\\bar{\\gamma} = \\gamma\' + \\frac{d}{B}(\\gamma - \\gamma\')$。\n> 2. **總容許 vs 淨容許**：$q_{all} = \\frac{q_u}{FS}$，但若題目要求「淨容許承載力」為 $q_{all(\\text{net})} = \\frac{q_u - q}{FS}$（若換回總容許則再 $+ q$），審題必看清！',
      sourceRef: '預載後段提醒｜基礎工程',
      ...base
    }
  ];
}

export function buildStarterRearExamples(): BlindExample[] {
  return [
    {
      id: 'ex_rc_col_1',
      subjectId: 'struct_design',
      chapter: 'RC 柱與耐震設計（後段重點）',
      typeTitle: '柱軸力與單軸彎矩互制（平衡破壞點）',
      typeIndex: 5,
      totalTypes: 6,
      exampleLabel: '【柱互制平衡點精選】',
      pageRef: 'RC 講義後段（柱設計）',
      summaryAndAnswer: '求橫箍筋矩形柱之平衡破壞軸力 $P_b$ 與彎矩 $M_b$，檢核壓力筋是否降伏並乘 $\\phi = 0.65$ 得設計強度。',
      hint1Direction: '由平衡應變條件 $\\varepsilon_c = 0.003$、$\\varepsilon_s = \\varepsilon_y$ 相似三角形直接求出中性軸深度 $c_b$。',
      hint2Formulas: '• $c_b = \\frac{6120}{6120 + f_y} d$（$f_y$ 單位：$\\text{kgf/cm}^2$）\n• $a_b = \\beta_1 c_b$；$C_c = 0.85 f\'_c a_b b$\n• 壓力筋應變 $\\varepsilon\'_s = 0.003 \\frac{c_b - d\'}{c_b}$',
      hint3Sop: '1. 求 $c_b$ 與等值應力塊 $a_b$\n2. 檢核壓力筋是否降伏（與 $\\varepsilon_y = f_y / E_s$ 比較）\n3. $\\sum F = 0$ 得 $P_b$；對塑性中心（對稱斷面即形心）取矩得 $M_b$\n4. 乘上橫箍筋柱折減係數 $\\phi = 0.65$。',
      hint4Trap: '> [!warning] 常見失誤\n> 1. 彎矩 $M_b$ 必須對「斷面塑性中心」取矩，不是對拉力筋取矩！\n> 2. 單位換算：$\\text{kgf}\\cdot\\text{cm} \\to \\text{tf}\\cdot\\text{m}$ 須除以 $10^5$。',
      status: 'untested',
      lastMode: null,
      lastPracticed: null
    },
    {
      id: 'ex_geo_found_1',
      subjectId: 'geotech',
      chapter: '基礎工程：淺基礎承載力（後段重點）',
      typeTitle: 'Terzaghi 淺基礎極限承載力與地下水位修正',
      typeIndex: 5,
      totalTypes: 6,
      exampleLabel: '【淺基礎承載力精選】',
      pageRef: '基礎工程講義（淺基礎）',
      summaryAndAnswer: '方形基礎寬 $B = 2\\text{ m}$、埋深 $D_f = 1.5\\text{ m}$，水位在底面下 $0.8\\text{ m}$，求安全係數 $FS = 3$ 之容許承載力 $q_{all}$。',
      hint1Direction: '先比較水位距底面深度 $d = 0.8\\text{ m}$ 與基礎寬度 $B = 2.0\\text{ m}$：因 $d < B$，僅修正第三項單位重！',
      hint2Formulas: '• 方形基礎 Terzaghi 式：\n$$q_u = 1.3 c N_c + q N_q + 0.4 \\bar{\\gamma} B N_\\gamma$$\n• 加權單位重：$\\bar{\\gamma} = \\gamma\' + \\frac{d}{B}(\\gamma - \\gamma\')$（單位：$\\text{kN/m}^3$ 或 $\\text{tf/m}^3$）',
      hint3Sop: '1. 判別水位分區（$d < B$）\n2. 算上覆壓力 $q = \\gamma D_f$ 與第三項 $\\bar{\\gamma}$\n3. 代入方形基礎公式求 $q_u$\n4. 依題目要求計算 $q_{all} = q_u / FS$ 或淨容許承載力。',
      hint4Trap: '> [!danger] 總容許 vs 淨容許\n> 審題務必確認題目問的是 $q_{all}$ 還是 $q_{all(\\text{net})}$，以及方形基礎形狀因數為 $1.3$ 與 $0.4$（條形為 $1.0$ 與 $0.5$）。',
      status: 'untested',
      lastMode: null,
      lastPracticed: null
    }
  ];
}
