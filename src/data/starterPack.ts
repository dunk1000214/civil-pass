import { BlindExample, StudyCard } from '../types';

export function buildStarterQuickWinCards(today: string): StudyCard[] {
  const base = { dueDate: today, interval: 0, ease: 2.5, reps: 0 };
  return [
    // ================= 施工法 高頻必考搶分包 (18 張) =================
    {
      id: 'qw_con_1',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜深開挖】連續壁標準施工 7 大步驟口訣？特密管水下混凝土澆置的關鍵埋深規定？',
      back: '• **口訣「導、挖、清、接、籠、澆、拔」**：\n  1. **導溝構築**（精準定位、防止表土坍塌、承受鋼筋籠重）\n  2. **單元開挖 ＋ 皂土穩定液**（液面須高於地下水位 **1.5～2 m** 以上維持槽壁穩定）\n  3. **槽底淤泥清除 ＋ 穩定液品管**（比重、黏度、含砂量檢驗）\n  4. **接頭鋼板／鎖口管安放**\n  5. **鋼筋籠吊放**（確認保護層墊塊、預留續接器與監測管）\n  6. **特密管水下混凝土澆置**：管底必須恆埋入混凝土面 **2 m 以上**，嚴禁提離液面避免析離與夾泥\n  7. **拔除接頭管並刷除接頭泥餅**（防止開挖後接頭漏水）',
      sourceRef: '內建高頻包｜深開挖工程',
      ...base
    },
    {
      id: 'qw_con_2',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜深開挖】「隆起 (Heave)」、「砂湧 (Boiling)」、「管湧 (Piping)」各自發生在何種土層？如何防治？',
      back: '1. **隆起（Heave）**：發生於**軟弱黏土層**。開挖外側覆土重超過底面黏土承載力，導致開挖底面往上擠起。\n   - 對策：加深擋土壁貫入深度、開挖面下地盤改良（CCP／深層攪拌樁）、分區島式開挖。\n2. **砂湧（Boiling）**：發生於**透水性高之砂土層**。內外水頭差過大，向上水力坡降 $i \\ge i_{cr}$ 使有效應力歸零呈流砂狀。\n   - 對策：加深擋土壁入土深拉長滲流路徑、井點抽水降水、貫入不透水層。\n3. **管湧（Piping）**：局部高流速滲流將細顆粒帶出，逐漸掏空形成管狀通道。\n   - 對策：接頭止水灌漿、開挖面設反濾層壓重。',
      sourceRef: '內建高頻包｜深開挖破壞',
      ...base
    },
    {
      id: 'qw_con_3',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜隧道】「新奧工法 (NATM)」的核心設計哲學與三大初期支撐要素是什麼？',
      back: '• **核心精神**：將「**周圍岩體本身**」作為主要承載結構，容許岩盤適度變形以釋放地壓，並透過現場**即時收斂監測**動態調整支撐。\n• **三大柔性初期支撐**：\n  1. **噴凝土（Shotcrete）**：立即封閉開挖岩面防風化鬆弛，與岩面密接承受局部塊體荷載。\n  2. **岩栓（Rock Bolt）**：將表層鬆弛岩盤錨定至深層穩固岩體，形成「承載岩拱效應」。\n  3. **鋼支保（Steel Rib / 格框支保）**：開挖初期提供立即剛性支撐並控制斷面線形。',
      sourceRef: '內建高頻包｜隧道工程',
      ...base
    },
    {
      id: 'qw_con_4',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜橋梁】「平衡懸臂工法」的施工原理、適用條件與 3 項關鍵施工管控？',
      back: '• **原理**：由橋墩柱頭向左右兩側對稱逐節施作（場鑄工作車或預鑄吊裝）並施加預力，維持兩側彎矩平衡，最後於跨中閉合。\n• **適用條件**：大跨徑（約 60～250 m）、跨越深谷、河川或繁忙交通幹道（無須搭設滿堂支撐架）。\n• **3 大管控重點**：\n  1. **柱頭臨時固定**：設臨時支承與垂直預力鋼棒承受施工不平衡彎矩。\n  2. **高程與預拱控制**：精算各節塊預拱度並量測日照溫差造成的撓度變化。\n  3. **閉合節塊施工**：須先鎖定加勁兩側懸臂端，並選在**夜間溫度穩定時段**澆置混凝土。',
      sourceRef: '內建高頻包｜橋梁上部工法',
      ...base
    },
    {
      id: 'qw_con_5',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜混凝土】大體積混凝土（Mass Concrete）為何會產生溫度裂縫？請列出 4 大溫控防裂對策。',
      back: '• **成因**：水泥水化熱使核心溫度急升、表面散熱較快，內外溫差過大（通常管制 $\\Delta T \\le 20^\\circ\\text{C}$）導致表面受拉開裂。\n• **4 大溫控對策**：\n  1. **低熱材料**：採用低熱／中熱波特蘭水泥（第二、四型），或以**飛灰、水淬高爐石粉**取代部分水泥降低水化熱。\n  2. **預冷降溫**：拌合水加碎冰、粗骨材灑水遮陽，壓低混凝土入模溫度。\n  3. **澆置與養護**：分層分塊澆置、內部埋設**冷卻水管（Cooling Pipe）**、表面覆蓋保溫毯減緩散熱縮小內外溫差。\n  4. **配筋控制**：表層配置足量溫度收縮鋼筋分散裂縫寬度。',
      sourceRef: '內建高頻包｜混凝土材料',
      ...base
    },
    {
      id: 'qw_con_6',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜基樁】「全套管基樁」與「反循環基樁」的核心施工差異與適用地層？',
      back: '• **全套管基樁（搖管／旋挖）**：\n  - 原理：以鋼套管全程保護孔壁、抓斗抓取土石，無須使用大量穩定液。\n  - 適用：**卵礫石層、地下水位變動大、都會區講求環保低泥漿污染**，或鄰近結構物防坍孔。\n• **反循環基樁（RCD）**：\n  - 原理：以鑽頭旋轉切削土石，利用泥水（穩定液）靜水壓護壁，由鑽桿內部抽吸泥水將鑽渣帶回地面沉澱分離。\n  - 適用：**大口徑、超深基樁**（如橋梁基礎），於砂土／黏土層效率高；但遇透水性極強之大卵礫石層易發生嚴重漏漿坍孔。',
      sourceRef: '內建高頻包｜基樁施工',
      ...base
    },
    {
      id: 'qw_con_7',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜大地監測】深開挖工程中常見的 5 種監測儀器，各自量測什麼物理量？',
      back: '1. **傾斜管（Inclinometer）**：量測擋土壁體及周邊土體在不同深度之**水平側向變位**。\n2. **水壓計（Piezometer）**：量測開挖區內外之**孔隙水壓力與地下水位變化**。\n3. **支撐應變計／荷重計**：量測水平鋼支撐或地錨之**軸力（預力損失與受力增長）**。\n4. **建物傾斜計（Tiltmeter）與沉陷點**：監控鄰房之**差異沉陷與傾斜度**。\n5. **隆起桿（Heave Gauge）**：量測開挖底面土層之**垂直回脹與隆起量**。',
      sourceRef: '內建高頻包｜大地監測',
      ...base
    },
    {
      id: 'qw_con_8',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜混凝土】混凝土「塑性收縮裂縫」與「乾縮裂縫」的發生時機與防治重點有何不同？',
      back: '• **塑性收縮裂縫**：\n  - 時機：澆置後**初凝前（數小時內）**，表面水分蒸發速率大於內部泌水速率。\n  - 防治：架設防風遮陽網、噴霧保濕、使用蒸發抑制劑、適時二次粉光閉合裂縫。\n• **乾縮裂縫**：\n  - 時機：**硬化後長期失水收縮**，受鋼筋或支承拘束產生拉應力。\n  - 防治：降低單位用水量與水膠比、提高粗骨材比例、確實濕治養護、設置適當伸縮縫／控制縫並配置收縮鋼筋。',
      sourceRef: '內建高頻包｜混凝土裂縫',
      ...base
    },
    {
      id: 'qw_con_9',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜隧道】「土壓平衡式潛盾機 (EPB)」與「泥水加壓式潛盾機 (Slurry)」如何維持開挖面穩定？適用地層差異？',
      back: '• **土壓平衡式（EPB）**：\n  - 原理：將切削下來的土砂充滿土艙，必要時注入泡沫／高分子加泥材增加塑性與止水性，以土艙內土壓抵抗開挖面水土壓，由螺旋輸送機控制排土量。\n  - 適用：**粉土、軟弱黏土、含細料較高之砂土**（都會區免設大型泥水處理場）。\n• **泥水加壓式（Slurry）**：\n  - 原理：以加壓皂土泥水充滿開挖面形成不透水泥膜平衡水土壓力，土渣隨泥水管送回地面分離處理。\n  - 適用：**高水壓、透水性高之砂礫層、過河／海底隧道**（開挖面壓力控制最精準）。',
      sourceRef: '內建高頻包｜潛盾隧道',
      ...base
    },
    {
      id: 'qw_con_10',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜地盤改良】常見 4 種地盤改良工法（預壓垂直排水、高壓噴射灌漿 CCP/JSP、深層攪拌樁、振動壓密）各自適用土層與原理？',
      back: '1. **預壓＋垂直排水帶（PVD）**：適用**軟弱飽和黏土**；縮短排水路徑加速主壓密沉陷並提高剪力強度。\n2. **高壓噴射灌漿（CCP/JSP/JSG）**：適用**砂土、黏土、卵礫石（止水＋補強）**；利用高壓旋轉噴射切削土體並與水泥漿混合成改良體。\n3. **深層攪拌樁（DCM）**：適用**軟弱黏土與鬆散砂土**；以攪拌翼強制拌合現地土與水泥漿，無震動、低噪音，常用於開挖底面抗隆起。\n4. **振動壓密／砂樁（Vibroflotation / SCP）**：適用**鬆散砂土（防液化）**；靠震動與擠壓增加砂土相對密度。',
      sourceRef: '內建高頻包｜地盤改良',
      ...base
    },
    {
      id: 'qw_con_11',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜預力混凝土】「先拉法 (Pre-tensioning)」與「後拉法 (Post-tensioning)」的施工流程差異與預力損失種類？',
      back: '• **先拉法**：先張拉鋼腱固定於台座 → 澆置混凝土 → 達強度後放鬆鋼腱，靠**握裹力**傳遞預力（適用預鑄廠大批生產 PCI 梁、基樁）。\n• **後拉法**：先預埋套管澆置混凝土 → 達強度後穿入鋼腱張拉錨定 → **套管灌漿**（握裹式）防鏽（適用現地場鑄大跨徑橋梁）。\n• **預力損失分類**：\n  - **即時損失**：錨錠滑動、彈性縮短、套管摩擦（後拉法才有）。\n  - **長期損失**：混凝土乾縮、潛變、鋼腱鬆弛。',
      sourceRef: '內建高頻包｜預力工程',
      ...base
    },
    {
      id: 'qw_con_12',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜橋梁】「支撐先進工法 (MSS)」與「節塊推進工法 (ILM)」的適用條件與特色比較？',
      back: '• **支撐先進工法（MSS）**：\n  - 利用跨越兩橋墩之大型鋼構活動支撐架，**逐跨現地澆置**並施預力，完成一跨即往前推進至下一跨。\n  - 適用：多跨連續高架橋（跨徑 30～60 m）、橋墩高或下方地形不便搭滿堂架。\n• **節塊推進工法（ILM）**：\n  - 在橋台後方固定鑄造場分段澆置箱梁，前端裝設**鋼導梁（鼻梁）**減小懸臂負彎矩，以油壓千斤頂逐節往前推進。\n  - 適用：**直線或等曲率半徑**橋梁（跨徑 30～60 m），下方交通完全不受干擾。',
      sourceRef: '內建高頻包｜橋梁工法比較',
      ...base
    },
    {
      id: 'qw_con_13',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜混凝土】混凝土澆置常見 3 大缺陷：「蜂窩」、「冷縫」、「鹼骨材反應 (ASR)」的成因與預防措施？',
      back: '1. **蜂窩（Honeycomb）**：搗實不足、鋼筋過密、坍度過低或粗骨材析離 → 預防：適當配比與坍度、控制傾落高度（$< 1.5\\text{ m}$）、正確使用振動棒勿觸碰鋼筋模板。\n2. **冷縫（Cold Joint）**：前後兩層澆置間隔過久，下層已初凝未結合 → 預防：妥善排程確保供料連續、加緩凝劑、振動棒須插入下層 **5～10 cm** 再振動。\n3. **鹼骨材反應（ASR）**：水泥高鹼分＋活性二氧化矽骨材＋水分生成膨脹膠體開裂 → 預防：採用低鹼水泥（$\\text{Na}_2\\text{O}_{eq} \\le 0.6\\%$）、摻飛灰／爐石粉、避用活性骨材、做好防水阻絕濕氣。',
      sourceRef: '內建高頻包｜混凝土品管',
      ...base
    },
    {
      id: 'qw_con_14',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜鋼結構】鋼構工地「高強度螺栓鎖固」檢驗方式與「銲接非破壞檢測 (NDT)」常見 4 種方法？',
      back: '• **高強度螺栓（如 F10T / A325 / A490）**：\n  - 鎖固順序：由**接頭剛度大之中央向兩側自由端**對稱施鎖，分「初鎖（約 60～70%）→ 畫線標記 → 終鎖（達設計軸力／扭力控制剪斷梅花頭）」。\n• **銲接非破壞檢測（NDT）4 大方法**：\n  1. **VT 目視檢測**：檢查外觀銲道尺寸、咬邊、表面裂紋。\n  2. **PT 液滲檢測 / MT 磁粉檢測**：檢查**表面與近表面**微小開口裂紋（MT 限鐵磁性材料）。\n  3. **UT 超音波檢測**：檢查**內部**未融合、夾渣、裂紋（厚板與 T 型全滲透銲最常用）。\n  4. **RT 射線檢測（X 光）**：檢查內部氣孔與夾渣，具底片永久紀錄但有輻射管制。',
      sourceRef: '內建高頻包｜鋼構施工',
      ...base
    },
    {
      id: 'qw_con_15',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜鋪面】瀝青混凝土（AC）路面鋪築「三階段滾壓」流程與「車轍 (Rutting)」防治重點？',
      back: '• **三階段滾壓（須掌握滾壓溫度，通常鋪築溫度 120～150°C）**：\n  1. **初壓（鐵輪壓路機）**：緊跟鋪裝機後，由低側往高側滾壓，建立初步密實度與平整度。\n  2. **複壓（膠輪壓路機）**：揉搓壓實、封閉表面孔隙，達到設計壓實度（主壓實階段）。\n  3. **終壓（靜壓鐵輪壓路機）**：於溫度降至約 70～80°C 前消除輪跡，修整平整度。\n• **車轍防治**：採用**改質瀝青（高溫抗剪）**、碎石級配（如 SMA 骨材互鎖）、嚴格控制含油量勿過高、落實底層與路基壓實度。',
      sourceRef: '內建高頻包｜瀝青鋪面',
      ...base
    },
    {
      id: 'qw_con_16',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜地錨工程】永久性／臨時性地錨施工流程與「驗收試驗／適用性試驗」重點？',
      back: '• **標準流程**：鑽孔 → 清孔 → 放入預力鋼絞線（注意**自由段須套雙層防蝕套管隔離握裹**、固定段採間隔器保護層）→ 壓力灌漿 → 達強度後施拉預力鎖定。\n• **地錨試驗 3 種類型**：\n  1. **適用性試驗**：確認設計承載力與極限摩擦阻抗（拉至設計荷重 1.25～1.5 倍）。\n  2. **驗收試驗**：每支地錨皆須檢驗，核對**彈性伸長量**是否落在理論自由段上下限內。\n  3. **潛變試驗**：黏性土層檢查長期預力損失。',
      sourceRef: '內建高頻包｜地錨與邊坡',
      ...base
    },
    {
      id: 'qw_con_17',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜抽水降水】深開挖「點井降水 (Well Point)」與「深井降水 (Deep Well)」的適用深度與鄰房沉陷防範？',
      back: '• **點井降水**：靠地面真空泵抽吸，受大氣壓限制，單階有效降水深度約 **4～6 m**（更深須多階抽水），適用粉細砂層。\n• **深井降水**：井底安裝沉水泵浦，降水深度可達 **15～30 m 以上**，抽水量大，適用透水性高之厚砂礫石層。\n• **鄰房沉陷防範**：抽水會降低地下水位增加有效應力引起壓密沉陷 → 須確保擋土壁（如連續壁）確實止水隔絕外部水位下降，必要時於開挖區外施作**補助回注井（Recharge Well）**並配合水壓計監測。',
      sourceRef: '內建高頻包｜地下水處理',
      ...base
    },
    {
      id: 'qw_con_18',
      subjectId: 'construction',
      type: 'quick_win',
      front: '【施工法｜逆打工法】深開挖「順打工法」與「逆打工法 (Top-Down)」的優缺點與適用情境比較？',
      back: '• **逆打工法原理**：先施作連續壁與中間柱（構台柱），澆置 1F 樓板作為**超高剛性水平支撐**，同時**向上蓋地上結構、向下逐層開挖並澆置地下室樓板**。\n• **優點**：省去大量臨時鋼支撐、樓板剛度極大可**大幅減少擋土壁變位保護鄰房**、上下同步施工縮短總工期、1F 樓板可作都會區施工平台降低噪音粉塵。\n• **缺點**：地下室逆打作業空間受限（出土、通風、照明難度高）、中間柱垂直度精度要求極高、上下接頭（二次澆置）防水與施工縫品管困難。',
      sourceRef: '內建高頻包｜逆打工法',
      ...base
    },

    // ================= 工程測量 高頻必考搶分包 (14 張) =================
    {
      id: 'qw_sur_1',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜誤差理論】「誤差傳播定律」遇到角度中誤差（單位：秒 $\\"$）時，最致命的單位換算陷阱？',
      back: '• 獨立觀測量函數 $F(x, y)$ 之誤差傳播定律：\n$$\\sigma_F^2 = \\left(\\frac{\\partial F}{\\partial x}\\right)^2\\sigma_x^2 + \\left(\\frac{\\partial F}{\\partial y}\\right)^2\\sigma_y^2$$\n• **致命陷阱**：偏微分對三角函數（如 $\\tan\\alpha \\to \\sec^2\\alpha$）預設角度單位為**弧度（rad）**！\n• 若題目給 $\\sigma_\\alpha = \\pm 10\\"$，代入前**務必除以 $\\rho\\" = 206265\\"$** 換成 rad，否則算出的中誤差會暴增 20 萬倍！',
      sourceRef: '內建高頻包｜誤差傳播',
      ...base
    },
    {
      id: 'qw_sur_2',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜水準測量】水準測量為何要「前後視距相等」？一次可消除哪 3 種系統誤差？偶數站又有何作用？',
      back: '• 保持前視距 $D_F = D_B$ 可直接抵銷：\n  1. **視準軸不平行水準管軸誤差（i 角誤差）**\n  2. **地球曲率影響**（$c = \\frac{D^2}{2R}$）\n  3. **大氣折光差**（前後視折光條件相近時抵銷）\n• **偶數測站**（使用同一對水準尺交替前後視）：可消除兩支水準尺的**尺底零點誤差**！',
      sourceRef: '內建高頻包｜水準測量',
      ...base
    },
    {
      id: 'qw_sur_3',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜路線測量】單曲線（圓曲線）4 個基本幾何公式（$T, L, E, M$）與終點樁號 $E.C.$ 計算地雷？',
      back: '已知半徑 $R$、偏角（外偏角）$\\Delta$：\n1. **切線長**：$T = R\\tan\\left(\\frac{\\Delta}{2}\\right)$\n2. **曲線長**：$L = R \\cdot \\Delta_{\\text{rad}} = \\frac{\\pi R \\Delta^\\circ}{180^\\circ}$\n3. **外距**：$E = R\\left(\\sec\\frac{\\Delta}{2} - 1\\right)$\n4. **中距**：$M = R\\left(1 - \\cos\\frac{\\Delta}{2}\\right)$\n• **樁號檢核地雷**：$B.C. = I.P. - T$，但 **$E.C. = B.C. + L$（絕對不是 $I.P. + T$！）**',
      sourceRef: '內建高頻包｜單曲線測設',
      ...base
    },
    {
      id: 'qw_sur_4',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜導線測量】閉合導線用「羅盤儀法則 (Bowditch Rule)」平差縱橫距閉合差 $W_N, W_E$ 的公式與精度指標？',
      back: '• 假設測角與測距精度相當，各邊縱橫距改正數與**該邊邊長 $S_i$ 成正比**：\n$$C_{N,i} = -W_N \\cdot \\frac{S_i}{\\sum S}, \\quad C_{E,i} = -W_E \\cdot \\frac{S_i}{\\sum S}$$\n• **導線閉合比數（精度）**：\n$$\\text{精度} = \\frac{\\sqrt{W_N^2 + W_E^2}}{\\sum S} = \\frac{1}{K}$$\n（考題要求化為分子為 $1$ 之分數表示！）',
      sourceRef: '內建高頻包｜導線平差',
      ...base
    },
    {
      id: 'qw_sur_5',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜角度測量】全站儀「正倒鏡觀測」可以消除哪 3 種儀器軸系誤差？哪一種誤差**無法**消除？',
      back: '• **正倒鏡取平均可消除**：\n  1. 視準軸不垂直橫軸誤差（視準軸誤差）\n  2. 橫軸不垂直直立軸誤差（橫軸誤差）\n  3. 水平度盤偏心差與指標差（天頂距）\n• **無法消除**：**直立軸傾斜誤差（整平誤差）**——必須靠觀測前精確整平管水準器來避免！',
      sourceRef: '內建高頻包｜角度觀測',
      ...base
    },
    {
      id: 'qw_sur_6',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜GNSS】RTK-GNSS 定位常見誤差來源有哪些？「雙差分（Double Difference）」可消除哪些誤差？',
      back: '• **主要誤差**：衛星鐘差、接收儀鐘差、星曆誤差、電離層延遲、對流層延遲、多路徑效應（Multipath）、週波未定值。\n• **差分消除原理**：\n  - **一次差分（站間差）**：消除衛星鐘差，大幅削弱星曆與大氣延遲。\n  - **二次差分（站間＋星間雙差）**：進一步消除**接收儀鐘差**（RTK 核心演算法）。\n• **注意**：**多路徑效應**與觀測環境反射有關，無法靠差分消除！',
      sourceRef: '內建高頻包｜衛星定位',
      ...base
    },
    {
      id: 'qw_sur_7',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜加權平差】不等精度觀測值的「權 (Weight)」與中誤差關係？加權最或是值與中誤差公式？',
      back: '• **權與中誤差平方成反比**：$P_i = \\frac{C}{\\sigma_i^2}$（在水準測量中，路線越長誤差平方越大，故**權與距離成反比 $P_i \\propto \\frac{1}{L_i}$**！）。\n• **加權平均值（最或是值）**：\n$$\\bar{x} = \\frac{\\sum P_i x_i}{\\sum P_i}$$\n• **單位權中誤差** $\\sigma_0 = \\pm\\sqrt{\\frac{\\sum P_i v_i^2}{n - 1}}$；**加權平均之中誤差** $\\sigma_{\\bar{x}} = \\frac{\\sigma_0}{\\sqrt{\\sum P_i}}$。',
      sourceRef: '內建高頻包｜最小二乘加權',
      ...base
    },
    {
      id: 'qw_sur_8',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜三角高程】單向三角高程測量的「球氣差改正（地球曲率＋大氣折光）」公式與對向觀測優勢？',
      back: '• 高差公式（已知平距 $D$、垂直角 $\\alpha$、儀器高 $i$、稜鏡高 $z$）：\n$$\\Delta H_{AB} = D\\tan\\alpha + i - z + \\frac{1 - k}{2R} D^2$$\n• 常用簡化球氣差（取 $R \\approx 6370\\text{ km}$、大氣折光係數 $k \\approx 0.13$）：\n$$C_{cr} = +0.0683 \\cdot D_{\\text{km}}^2 \\text{ (m)}$$\n• **對向觀測取平均**：A 測 B 與 B 測 A 同時對向觀測，可直接**完全消除球氣差**！',
      sourceRef: '內建高頻包｜三角高程',
      ...base
    },
    {
      id: 'qw_sur_9',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜路線測量】「緩和曲線（克羅梭曲線 Clothoid）」的核心幾何方程式與 3 大工程功用？',
      back: '• **核心方程式**：曲率半徑 $r$ 與曲線長度 $l$ 成反比：\n$$r \\cdot l = R \\cdot L_s = A^2$$\n（$A$ 為緩和曲線參數；起點 $l=0$ 時曲率為 0 即直線，終點 $l=L_s$ 時曲率平滑銜接圓曲線 $1/R$）。\n• **3 大功用**：\n  1. 使車輛離心力隨曲線長度漸增，避免急轉不適與翻覆。\n  2. 作為路面**超高漸變段**（由雙坡漸變至單向超高）。\n  3. 作為彎道內側**加寬漸變段**。',
      sourceRef: '內建高頻包｜緩和曲線',
      ...base
    },
    {
      id: 'qw_sur_10',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜路線測量】對稱二次拋物線「豎曲線（Vertical Curve）」的高程計算與最高／最低點位置公式？',
      back: '已知起點 $BVC$ 坡度 $g_1$、終點 $EVC$ 坡度 $g_2$、水平全長 $L$（坡度差 $A = g_2 - g_1$）：\n• 距起點 $BVC$ 水平距離 $x$ 處之高程：\n$$H(x) = H_{BVC} + g_1 x + \\frac{g_2 - g_1}{2L} x^2$$\n• **最高點（凸曲線）或最低點（凹曲線，排水設計關鍵！）**：令 $H\'(x) = 0$：\n$$x_0 = -\\frac{g_1 L}{g_2 - g_1}$$',
      sourceRef: '內建高頻包｜豎曲線計算',
      ...base
    },
    {
      id: 'qw_sur_11',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜控制測量】「後方交會（Resection）」原理是什麼？什麼情況會發生「危險圓（Danger Circle）」無法解算？',
      back: '• **原理**：在**未知待定點 P** 架設全站儀，觀測三個已知控制點 A、B、C 之間的兩個水平夾角 $\\alpha, \\beta$，反求待定點 P 的座標。\n• **危險圓條件**：當**待定點 P 恰好落在通過三已知點 A、B、C 的外接圓圓周上**時，由圓周角定理可知無窮多點皆具相同夾角，解算行列式為零導致**無唯一解（精度極差）**！\n• **改善方法**：加測第 4 個已知點做多餘觀測，或改選三點呈三角形包圍 P 點。',
      sourceRef: '內建高頻包｜交會定位',
      ...base
    },
    {
      id: 'qw_sur_12',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜攝影測量】垂直航空照片「像片比例尺」與「高差移位 (Relief Displacement)」公式？',
      back: '• **平均比例尺**：$S = \\frac{f}{H - h_{\\text{avg}}}$（$f$ 焦距、$H$ 航高、$h$ 地面高程；注意分子分母統一單位！）。\n• **高差移位 $\\Delta r$**（因地形或建物高度 $\\Delta h$ 造成像點由像主點向外放射狀偏移）：\n$$\\Delta r = \\frac{r \\cdot \\Delta h}{H}$$\n（$r$ 為建物頂部像點距像主點之徑向距離；常用於從單張航照反推煙囪／大樓高度 $\\Delta h = \\frac{\\Delta r \\cdot H}{r}$！）。',
      sourceRef: '內建高頻包｜攝影測量',
      ...base
    },
    {
      id: 'qw_sur_13',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜水準測量】閉合水準路線「高程閉合差 $W_h$」檢核、平差分配原則與正負號陷阱？',
      back: '• **閉合差定義**：$W_h = \\sum BS - \\sum FS - (H_{\\text{終}} - H_{\\text{起}})$（閉合回原點時 $H_{\\text{終}} - H_{\\text{起}} = 0$）。\n• **改正數分配**：改正數總和為 $-W_h$（**符號相反！**），依各測段**距離 $L_i$（或測站數 $n_i$）成正比**分配：\n$$C_i = -W_h \\cdot \\frac{L_i}{\\sum L}$$\n• **提醒**：權與距離成反比，所以改正數（誤差累積）反而與距離成**正比**！',
      sourceRef: '內建高頻包｜水準平差',
      ...base
    },
    {
      id: 'qw_sur_14',
      subjectId: 'surveying',
      type: 'quick_win',
      front: '【工程測量｜導線計算】由已知方位角 $\\varphi_{AB}$ 與測站右偏角／內角推算下一邊方位角 $\\varphi_{BC}$ 的防錯 SOP？',
      back: '• **基本公式**：\n  1. 給左折角 $\\beta_L$：$\\varphi_{BC} = \\varphi_{AB} + 180^\\circ + \\beta_L$（或 $\\varphi_{BA} + \\beta_L$）\n  2. 給右折角 $\\beta_R$：$\\varphi_{BC} = \\varphi_{AB} + 180^\\circ - \\beta_R$（或 $\\varphi_{BA} - \\beta_R$）\n  3. 給偏角 $D$（右偏為正、左偏為負）：$\\varphi_{BC} = \\varphi_{AB} \\pm D$\n• **防錯口訣**：算出結果大於 $360^\\circ$ 減 $360^\\circ$，小於 $0^\\circ$ 加 $360^\\circ$；考場務必隨手畫北箭頭草圖檢核象限！',
      sourceRef: '內建高頻包｜方位角推算',
      ...base
    },

    // ================= 計算科後段章節防盲點 (2 張) =================
    {
      id: 'qw_rc_rear',
      subjectId: 'struct_design',
      type: 'trap',
      front: '⚠️ 考場避雷（RC 後段章節防盲點）\n\nRC 柱軸力彎矩互制與「耐震特別規定（401-112）」最常被忽略的 2 個檢核？',
      back: '> [!danger] 柱強度折減係數 $\\phi$ & 強柱弱梁檢核\n> 1. **壓力控制斷面 $\\phi$ 值**：橫箍筋柱為 **$0.65$**；螺旋箍筋柱為 **$0.75$**（最外層拉力筋淨拉應變 $\\varepsilon_t \\ge 0.005$ 時拉力控制才用 $0.90$）。\n> 2. **強柱弱梁檢核**：耐震特別抗彎矩構架梁柱接頭須檢核 $\\sum M_{nc} \\ge 1.2 \\sum M_{nb}$，且計算柱標稱彎矩時應採用對應軸力下之最小彎矩強度！',
      sourceRef: '內建後段提醒｜RC 柱與耐震',
      ...base
    },
    {
      id: 'qw_geo_rear',
      subjectId: 'geotech',
      type: 'trap',
      front: '⚠️ 考場避雷（大地後段章節防盲點）\n\n計算「淺基礎容許承載力」時，地下水位位置與「總容許 vs 淨容許」的致命地雷？',
      back: '> [!danger] 水位分區修正 & 淨極限承載力\n> 1. **水位在基礎底面下 $d < B$**：第一、二項 $q = \\gamma D_f$ 不變，第三項用加權單位重 $\\bar{\\gamma} = \\gamma\' + \\frac{d}{B}(\\gamma - \\gamma\')$。\n> 2. **總容許 vs 淨容許**：$q_{all} = \\frac{q_u}{FS}$，但若題目要求「淨容許承載力」為 $q_{all(\\text{net})} = \\frac{q_u - q}{FS}$（若換回總容許則再 $+ q$），審題必看清！',
      sourceRef: '內建後段提醒｜基礎工程',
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
    },
    {
      id: 'ex_sur_err_1',
      subjectId: 'surveying',
      chapter: '工程測量：誤差傳播計算（核心必考）',
      typeTitle: '三角高程之誤差傳播計算（含角度秒數換算）',
      typeIndex: 4,
      totalTypes: 6,
      exampleLabel: '【測量計算：誤差傳播】',
      pageRef: '測量講義（誤差理論）',
      summaryAndAnswer: '已知平距 $D = 200.00 \\pm 0.02\\text{ m}$、垂直角 $\\alpha = 15^\\circ 00\'00\\" \\pm 20\\"$，求高差 $h = D\\tan\\alpha$ 之中誤差 $\\sigma_h \\approx \\pm 0.021\\text{ m}$。',
      hint1Direction: '對 $h(D, \\alpha) = D\\tan\\alpha$ 分別對 $D$ 與 $\\alpha$ 取偏微分，套獨立觀測量誤差傳播定律。',
      hint2Formulas: '• $\\frac{\\partial h}{\\partial D} = \\tan\\alpha$；$\\frac{\\partial h}{\\partial \\alpha} = D\\sec^2\\alpha = \\frac{D}{\\cos^2\\alpha}$\n• $\\sigma_h = \\sqrt{(\\tan\\alpha \\cdot \\sigma_D)^2 + \\left(\\frac{D}{\\cos^2\\alpha} \\cdot \\frac{\\sigma_\\alpha\\"}{206265\\"}\\right)^2}$',
      hint3Sop: '1. 算 $\\tan 15^\\circ \\approx 0.26795$ 與 $\\cos^2 15^\\circ \\approx 0.93301$\n2. 角度中誤差務必換算成弧度：$20\\" / 206265\\" = 9.696 \\times 10^{-5}\\text{ rad}$\n3. 分別平方相加再開根號得 $\\sigma_h$（約 $\\pm 0.021\\text{ m}$）。',
      hint4Trap: '> [!danger] 206265 秒換算地雷\n> 忘記把 $\\pm 20\\"$ 除以 $206265\\"$ 會直接全題報銷！建議週末用「實算到底」實際按一次計算機。',
      status: 'untested',
      lastMode: null,
      lastPracticed: null
    },
    {
      id: 'ex_sur_curve_1',
      subjectId: 'surveying',
      chapter: '工程測量：路線單曲線測設（核心必考）',
      typeTitle: '單曲線要素、樁號與偏角法測設計算',
      typeIndex: 5,
      totalTypes: 6,
      exampleLabel: '【測量計算：單曲線測設】',
      pageRef: '測量講義（路線測量）',
      summaryAndAnswer: '已知 $I.P.$ 樁號 $1K+250$、半徑 $R = 300\\text{ m}$、右偏角 $\\Delta = 36^\\circ$，求 $T = 97.48\\text{ m}$、$L = 188.50\\text{ m}$、$B.C. = 1K+152.52$、$E.C. = 1K+341.02$ 及首整樁 $1K+160$ 偏角 $0^\\circ 42\'52\\"$。',
      hint1Direction: '先算切線長 $T$ 與曲線長 $L$ → 推出 $B.C.$ 與 $E.C.$ 樁號 → 再用弧長求整樁偏角 $d = \\frac{c}{2R} \\cdot \\rho$。',
      hint2Formulas: '• $T = R\\tan(\\Delta/2)$；$L = R \\cdot \\Delta_{\\text{rad}}$\n• $B.C. = I.P. - T$；$E.C. = B.C. + L$\n• 偏角公式：$d = \\frac{l}{2R} \\times \\frac{180^\\circ}{\\pi}$（$l$ 為距 $B.C.$ 之弧長）',
      hint3Sop: '1. 算 $T = 300\\tan 18^\\circ = 97.48\\text{ m}$、$L = 300 \\times 36 \\times \\pi / 180 = 188.50\\text{ m}$\n2. 算 $B.C. = 1250 - 97.48 = 1K+152.52$\n3. 算 $E.C. = 1152.52 + 188.50 = 1K+341.02$\n4. 首整樁弧長 $l_1 = 1160 - 1152.52 = 7.48\\text{ m}$，代入求偏角 $d_1$。',
      hint4Trap: '> [!warning] E.C. 樁號陷阱\n> $E.C.$ 永遠等於 **$B.C. + L$**，絕對不能算成 $I.P. + T$！',
      status: 'untested',
      lastMode: null,
      lastPracticed: null
    }
  ];
}
