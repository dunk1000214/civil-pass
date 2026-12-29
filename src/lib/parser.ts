import { BlindExample, StudyCard, SubjectId } from '../types';
import { todayISO } from './date';

export interface ParsedNotebookResult {
  cleanMd: string;
  chapterTitle: string;
  subjectId: SubjectId;
  formulaCards: Omit<StudyCard, 'id' | 'dueDate' | 'interval' | 'ease' | 'reps'>[];
  sopCards: Omit<StudyCard, 'id' | 'dueDate' | 'interval' | 'ease' | 'reps'>[];
  trapCards: Omit<StudyCard, 'id' | 'dueDate' | 'interval' | 'ease' | 'reps'>[];
  examples: BlindExample[];
}

export function stripNotebookCitations(input: string): string {
  let text = String(input || '');
  // 1. Strip Gemini / NotebookLM [cite: 78, 88, 93], [cite_start], [cite_end], ［cite: ...］
  text = text.replace(
    /[ \t]*[\[［]\s*cite(?:_start|_end|\s*[:：][^\n\]］]*)?\s*[\]］]/gi,
    ''
  );
  // 2. Strip numeric citations like [1], [11-14], [3, 13, 17] without touching \sqrt[3]{...} or links
  text = text.replace(
    /(?<!\\sqrt)(?<!\\)[ \t]*[\[［]\s*\d+(?:\s*[-–—,，]\s*\d+)*\s*[\]］](?!\()/g,
    ''
  );
  // Clean up any leftover blank lines or trailing spaces before Chinese punctuation
  text = text
    .replace(/[ \t]+([。，、；：！？）)])/g, '$1')
    .replace(/\n{3,}/g, '\n\n');
  return text;
}

export function convertRawToObsidianMd(rawText: string): string {
  let text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return '';

  const firstH1 = text.search(/^#\s+/m);
  if (firstH1 > 0) {
    const before = text.slice(0, firstH1);
    if (before.includes('這份') || before.includes('為您') || before.includes('***')) {
      text = text.slice(firstH1);
    }
  }

  text = text.replace(/\n\*{3,}\s*\n+💡[\s\S]*$/m, '').trim();

  text = text.replace(/\\\\?\[([\s\S]*?)\\\\?\]/g, (_, inner: string) => {
    return `\n$$\n${inner.trim()}\n$$\n`;
  });

  text = text.replace(/\\\\?\(([\s\S]*?)\\\\?\)/g, (_, inner: string) => {
    return `$${inner.trim()}$`;
  });

  text = stripNotebookCitations(text);

  return text.replace(/\n{3,}/g, '\n\n').trim();
}

export function detectSubjectFromText(text: string): SubjectId {
  const h1Line = (text.match(/^#\s+(.+)$/m)?.[1] || '').trim();
  const firstLines = (text || '').slice(0, 120);
  const titleZone = `${h1Line} ${firstLines}`;

  // 1. High-confidence match on chapter title / opening subject name
  if (/鋼筋混凝土|\bRC\b|401-|鋼結構|鋼構/.test(titleZone)) return 'struct_design';
  if (/土壤力學|土力|基礎工程|大地工程|工程地質/.test(titleZone)) return 'geotech';
  if (/工程測量|測量學|平面測量|路線測量/.test(titleZone)) return 'surveying';
  if (/施工法|土木施工|營建材料|施工學/.test(titleZone)) return 'construction';
  if (/營建管理|工程管理|政府採購法/.test(titleZone)) return 'management';
  if (/材料力學|材力|結構學|結構分析/.test(titleZone)) return 'struct_analysis';

  // 2. Fallback keyword scan on first 600 chars (ordered from most specific to general)
  const sample = (text || '').slice(0, 600);
  if (/鋼筋混凝土|\bRC\b|401-|鋼結構|鋼構|剪力筋|箍筋|握裹|伸展長度|螺栓|銲接/.test(sample)) {
    return 'struct_design';
  }
  if (/土壤力學|基礎工程|大地|壓密|土壓力|邊坡|承載力|三軸|流網|工程地質|有效應力/.test(sample)) {
    return 'geotech';
  }
  if (/測量|誤差傳播|導線|水準|單曲線|緩和曲線|豎曲線|GNSS|平差|全站儀|方位角/.test(sample)) {
    return 'surveying';
  }
  if (/施工法|連續壁|懸臂工法|隧道|NATM|潛盾|大體積混凝土|瀝青|地盤改良|特密管/.test(sample)) {
    return 'construction';
  }
  if (/營建管理|PERT|CPM|要徑|採購法|三級品管/.test(sample)) {
    return 'management';
  }
  if (/材料力學|結構學|彎矩分配|傾角變位|撓度|影響線|虛功|矩陣位移/.test(sample)) {
    return 'struct_analysis';
  }
  return 'struct_analysis';
}

export function parseNotebookLMDocument(
  rawText: string,
  overrideSubjectId?: SubjectId | null
): ParsedNotebookResult {
  const cleanMd = convertRawToObsidianMd(rawText);
  if (!cleanMd) {
    return {
      cleanMd: '',
      chapterTitle: '',
      subjectId: 'struct_analysis',
      formulaCards: [],
      sopCards: [],
      trapCards: [],
      examples: []
    };
  }

  const subjectId = overrideSubjectId || detectSubjectFromText(cleanMd);
  const h1Match = cleanMd.match(/^#\s+(.+)$/m);
  const inferredChMatch =
    !h1Match &&
    (cleanMd.match(/(?:CH|Ch|ch)\s*(\d{1,2})\b/) ||
      cleanMd.match(/第\s*(\d{1,2})\s*章/) ||
      cleanMd.match(/例題\s*(\d{1,2})\s*[-－—]/));
  const chapterTitle = h1Match
    ? h1Match[1].trim()
    : inferredChMatch
      ? `CH${inferredChMatch[1]}`
      : '未命名章節整理';
  const shortChapter = chapterTitle.split('：')[0];

  const formulaCards: ParsedNotebookResult['formulaCards'] = [];
  const sopCards: ParsedNotebookResult['sopCards'] = [];
  const trapCards: ParsedNotebookResult['trapCards'] = [];
  const examples: BlindExample[] = [];

  const h2Blocks = cleanMd.split(/(?=^##\s+)/m).filter((b) => /^##\s+/.test(b.trim()));

  h2Blocks.forEach((block, bIdx) => {
    const lines = block.trim().split('\n');
    const typeTitle = lines[0].replace(/^##\s+/, '').trim();
    const shortType = typeTitle.split('：')[0];
    const body = lines.slice(1).join('\n');

    const getSub = (regex: RegExp): string => {
      const parts = body.split(/(?=^###\s+)/m);
      const found = parts.find((p) => regex.test(p.split('\n')[0] || ''));
      if (!found) return '';
      return found.split('\n').slice(1).join('\n').trim();
    };

    const feature = getSub(/特徵|條件|適用/);
    const formulas = getSub(/必背公式|參數|單位/);
    const idea = getSub(/思路|原理/);
    const sop = getSub(/步驟|SOP|流程|口訣/i);
    const defects = getSub(/缺失|防治|對策|破壞/);
    const trap = getSub(/混淆|易錯|地雷|注意|重點|比較/);
    const exSection = getSub(/例題|參考|考古/);

    if (formulas) {
      formulaCards.push({
        subjectId,
        type: 'formula',
        front: `📐 必背公式與單位檢核\n**${typeTitle}**\n\n請默背本題型的核心公式，並說明各參數意義與**單位換算注意點**：`,
        back: formulas,
        sourceRef: `${shortChapter}｜${shortType}`
      });
    }

    if (idea || sop || defects) {
      const isEssayStyle = !!defects && !formulas && !exSection;
      const front = isEssayStyle
        ? `【${shortChapter}】\n**${typeTitle}**\n\n${
            feature
              ? `請依據以下條件，默背「標準施工步驟／口訣」與「常見缺失防治對策」：\n${feature}`
              : '請默背此考點的標準施工步驟、口訣與常見缺失防治對策：'
          }`
        : `【${shortChapter}】\n**${typeTitle}**\n\n${
            feature
              ? `看到以下題型特徵，請立刻反射解題步驟 (SOP)：\n${feature}`
              : '請默背此題型的標準解題步驟 (SOP)：'
          }`;

      const backParts: string[] = [];
      if (idea) backParts.push(`**【核心思路】**\n${idea}`);
      if (sop) backParts.push(`**【標準步驟 / 口訣】**\n${sop}`);
      if (defects) backParts.push(`**【常見缺失與防治對策】**\n${defects}`);
      if (formulas) backParts.push(`**【必背公式與參數單位】**\n${formulas}`);

      sopCards.push({
        subjectId,
        type: 'sop',
        front,
        back: backParts.join('\n\n'),
        sourceRef: `${shortChapter}｜${shortType}`
      });
    }

    if (trap) {
      const calloutHeader = trap.match(/^>\s*\[!\w+\]\s*(.+)$/m);
      const trapTitle = calloutHeader ? calloutHeader[1].trim() : `${typeTitle} 易錯地雷`;
      trapCards.push({
        subjectId,
        type: 'trap',
        front: `⚠️ 考場避雷（${shortType}）\n\n關於「**${trapTitle}**」，最常失分或混淆的重點是什麼？`,
        back: trap,
        sourceRef: `${shortChapter}｜${shortType}`
      });
    }

    if (exSection) {
      const exLines = exSection.split('\n').filter((l) => /【.+?】/.test(l));
      exLines.forEach((line, eIdx) => {
        const titleMatch = line.match(/【([^】]+)】/);
        const pageMatch = line.match(/\((p\.[^)]+)\)/i);
        const cleanedSummary = line
          .replace(/^[-*•]\s*/, '')
          .replace(/\*\*【[^】]+】\*\*\s*/, '')
          .replace(/【[^】]+】\s*/, '')
          .replace(/\(p\.[^)]+\)[：:]?\s*/i, '')
          .trim();

        let questionText: string | undefined;
        let summaryAndAnswer = cleanedSummary;
        const stemAnsMatch = cleanedSummary.match(
          /(?:【題幹】|題幹[：:])\s*([\s\S]*?)\s*[｜|]\s*(?:【答案】|答案[：:])\s*([\s\S]+)/
        );
        if (stemAnsMatch) {
          questionText = stemAnsMatch[1].trim();
          summaryAndAnswer = `**【最終答案】** ${stemAnsMatch[2].trim()}`;
        }

        examples.push({
          id: `ex_${Date.now()}_${bIdx}_${eIdx}_${Math.random().toString(36).slice(2, 6)}`,
          subjectId,
          chapter: chapterTitle,
          typeTitle,
          typeIndex: bIdx + 1,
          totalTypes: h2Blocks.length,
          exampleLabel: titleMatch ? `【${titleMatch[1]}】` : `例題 ${eIdx + 1}`,
          pageRef: pageMatch ? pageMatch[1] : '講義對應頁',
          questionText,
          summaryAndAnswer,
          hint1Direction: `**所屬題型**：${typeTitle}\n\n${idea || feature || '先確認結構靜定／靜不定與自由度。'}`,
          hint2Formulas: formulas || '請從題型核心方程式列出所有參數與單位。',
          hint3Sop: sop || '依題型標準平衡與相容步驟列式。',
          hint4Trap: trap || '檢查正負號、規範係數與單位一致性。',
          status: 'untested',
          lastMode: null,
          lastPracticed: null
        });
      });
    }
  });

  if (formulaCards.length === 0 && sopCards.length === 0 && examples.length === 0) {
    if (/^Q[:：]/m.test(cleanMd)) {
      const blocks = cleanMd.split(/(?=^Q[:：])/m).map((b) => b.trim()).filter(Boolean);
      blocks.forEach((b) => {
        const m = b.match(/^Q[:：]\s*([\s\S]*?)\nA[:：]\s*([\s\S]*)$/);
        if (m) {
          sopCards.push({
            subjectId,
            type: 'sop',
            front: m[1].trim(),
            back: m[2].trim(),
            sourceRef: shortChapter
          });
        }
      });
    } else if (h2Blocks.length > 0) {
      h2Blocks.forEach((block) => {
        const lines = block.trim().split('\n');
        const heading = lines[0].replace(/^##\s+/, '').trim();
        const body = lines.slice(1).join('\n').trim();
        if (heading && body) {
          sopCards.push({
            subjectId,
            type: 'sop',
            front: heading,
            back: body,
            sourceRef: shortChapter
          });
        }
      });
    }
  }

  return { cleanMd, chapterTitle, subjectId, formulaCards, sopCards, trapCards, examples };
}

export function materializeCards(
  parsed: ParsedNotebookResult,
  prefix = 'imp',
  tagAsQuickWin = false
): StudyCard[] {
  const today = todayISO();
  const stamp = Date.now();
  return [...parsed.formulaCards, ...parsed.sopCards, ...parsed.trapCards].map((c, idx) => ({
    id: `${prefix}_${stamp}_${idx}`,
    ...c,
    type: tagAsQuickWin && c.type === 'sop' ? 'quick_win' : c.type,
    dueDate: today,
    interval: 0,
    ease: 2.5,
    reps: 0
  }));
}
