import type {
  DiffToken,
  FormatRuleResult,
  GradeResult,
  GradeSource,
  GradeStatus,
  GradingMode,
  SpellingMistake,
  TaskKind,
} from "../types";

const CONTRACTIONS_MAP: Record<string, string> = {
  "i'm": "I am",
  "i've": "I have",
  "i'll": "I will",
  "i'd": "I would / I had",
  "don't": "do not",
  "doesn't": "does not",
  "didn't": "did not",
  "can't": "cannot",
  "won't": "will not",
  "wouldn't": "would not",
  "shouldn't": "should not",
  "couldn't": "could not",
  "isn't": "is not",
  "aren't": "are not",
  "wasn't": "was not",
  "weren't": "were not",
  "haven't": "have not",
  "hasn't": "has not",
  "hadn't": "had not",
  "it's": "it is",
  "that's": "that is",
  "there's": "there is",
  "here's": "here is",
  "what's": "what is",
  "who's": "who is",
  "we're": "we are",
  "you're": "you are",
  "they're": "they are",
  "we've": "we have",
  "you've": "you have",
  "they've": "they have",
  "we'll": "we will",
  "you'll": "you will",
  "they'll": "they will",
  "we'd": "we would",
  "you'd": "you would",
  "they'd": "they would",
  "he's": "he is",
  "she's": "she is",
  "he'll": "he will",
  "she'll": "she will",
  "let's": "let us",
  "mustn't": "must not",
  "needn't": "need not",
  "ain't": "am not / is not",
};

export function normalizeQuotes(text: string): string {
  return text
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\r\n/g, "\n");
}

/**
 * Normalize redundant whitespace per line while preserving line breaks
 * (used for Tier 1 exact-match fast path).
 */
export function normalizeExcessWhitespace(text: string): string {
  return normalizeQuotes(text)
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1))
    .join("\n")
    .trim();
}

export function getWordRange(kind: TaskKind): { min: number; max: number } {
  switch (kind) {
    case "p1":
      return { min: 2, max: 10 };
    case "p2":
      return { min: 20, max: 30 };
    case "p3":
      return { min: 30, max: 40 };
    case "p4-friend":
      return { min: 45, max: 60 };
    case "p4-manager":
      return { min: 120, max: 150 };
  }
}

export function countWords(text: string): number {
  const clean = normalizeQuotes(text).trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export function tokenize(text: string): string[] {
  const clean = normalizeQuotes(text).trim();
  if (!clean) return [];
  return clean.split(/\s+/).filter(Boolean);
}

function stripEdgePunct(word: string): string {
  return word.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, "");
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function wordSimilarity(a: string, b: string): number {
  const la = stripEdgePunct(a).toLowerCase() || a.toLowerCase();
  const lb = stripEdgePunct(b).toLowerCase() || b.toLowerCase();
  const maxLen = Math.max(la.length, lb.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(la, lb) / maxLen;
}

/**
 * Compute optimal word-by-word diff using LCS dynamic programming +
 * smart substitution alignment inside unmatched spans.
 */
export function computeWordDiff(targetText: string, typedText: string): {
  diff: DiffToken[];
  mistakes: SpellingMistake[];
  correctCount: number;
  wrongCount: number;
  missingCount: number;
  extraCount: number;
} {
  const target = tokenize(targetText);
  const typed = tokenize(typedText);
  const m = target.length;
  const n = typed.length;

  // LCS table (exact match on normalized quotes)
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (target[i] === typed[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Backtrack into raw operations
  const ops: Array<{ op: "eq" | "del" | "ins"; word: string }> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (target[i] === typed[j]) {
      ops.push({ op: "eq", word: target[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ op: "del", word: target[i] });
      i++;
    } else {
      ops.push({ op: "ins", word: typed[j] });
      j++;
    }
  }
  while (i < m) {
    ops.push({ op: "del", word: target[i++] });
  }
  while (j < n) {
    ops.push({ op: "ins", word: typed[j++] });
  }

  // Group contiguous del/ins spans and pair substitutions cleanly
  const diff: DiffToken[] = [];
  const mistakes: SpellingMistake[] = [];
  let idx = 0;

  while (idx < ops.length) {
    if (ops[idx].op === "eq") {
      diff.push({ type: "correct", typed: ops[idx].word, expected: ops[idx].word });
      idx++;
      continue;
    }

    const dels: string[] = [];
    const ins: string[] = [];
    while (idx < ops.length && ops[idx].op !== "eq") {
      if (ops[idx].op === "del") dels.push(ops[idx].word);
      else ins.push(ops[idx].word);
      idx++;
    }

    // Align dels & ins: if sizes equal or close, pair in order; if unequal, greedily match similar words in order
    let di = 0;
    let ii = 0;
    while (di < dels.length && ii < ins.length) {
      // Check if ins[ii] actually looks much closer to dels[di+1] (meaning dels[di] was skipped)
      if (
        di + 1 < dels.length &&
        wordSimilarity(dels[di], ins[ii]) < 0.45 &&
        wordSimilarity(dels[di + 1], ins[ii]) >= 0.6
      ) {
        diff.push({ type: "missing", expected: dels[di] });
        di++;
        continue;
      }
      // Check if dels[di] looks much closer to ins[ii+1] (meaning ins[ii] was extra)
      if (
        ii + 1 < ins.length &&
        wordSimilarity(dels[di], ins[ii]) < 0.45 &&
        wordSimilarity(dels[di], ins[ii + 1]) >= 0.6
      ) {
        diff.push({ type: "extra", typed: ins[ii] });
        ii++;
        continue;
      }

      const exp = dels[di];
      const typ = ins[ii];
      diff.push({ type: "wrong", typed: typ, expected: exp });

      const expClean = stripEdgePunct(exp);
      const typClean = stripEdgePunct(typ);
      if (expClean && typClean && expClean !== typClean) {
        mistakes.push({ expected: expClean, typed: typClean });
      }
      di++;
      ii++;
    }

    while (di < dels.length) {
      diff.push({ type: "missing", expected: dels[di++] });
    }
    while (ii < ins.length) {
      diff.push({ type: "extra", typed: ins[ii++] });
    }
  }

  let correctCount = 0;
  let wrongCount = 0;
  let missingCount = 0;
  let extraCount = 0;
  for (const t of diff) {
    if (t.type === "correct") correctCount++;
    else if (t.type === "wrong") wrongCount++;
    else if (t.type === "missing") missingCount++;
    else extraCount++;
  }

  return { diff, mistakes, correctCount, wrongCount, missingCount, extraCount };
}

export function findContractions(text: string): Array<{ found: string; suggestion: string }> {
  const clean = normalizeQuotes(text);
  const matches = clean.match(/\b[a-zA-Z]+'[a-zA-Z]+\b/g) || [];
  const foundList: Array<{ found: string; suggestion: string }> = [];
  const seen = new Set<string>();

  for (const word of matches) {
    const lower = word.toLowerCase();
    if (CONTRACTIONS_MAP[lower] && !seen.has(lower)) {
      seen.add(lower);
      foundList.push({ found: word, suggestion: CONTRACTIONS_MAP[lower] });
    }
  }
  return foundList;
}

const HEAVY_CONNECTORS_RE =
  /\b(firstly|secondly|thirdly|furthermore|moreover|in addition|consequently|in conclusion|indeed|in fact)\b/i;

function makePunctuationSpacingRule(clean: string): FormatRuleResult {
  const hasSpaceBeforePunct = /\s+[.,!?]/.test(clean);
  const hasDoubleSpaces = /[ \t]{2,}/.test(clean);
  const passed = !hasSpaceBeforePunct && !hasDoubleSpaces;
  const problems: string[] = [];
  if (hasSpaceBeforePunct) problems.push("dư dấu cách trước dấu câu (., ,, ?, !)");
  if (hasDoubleSpaces) problems.push("dư 2 dấu cách liên tiếp");
  return {
    id: "punctuation_spacing",
    label: "Dấu câu viết sát chữ & không dư khoảng trắng",
    passed,
    detail: passed
      ? "Đạt chuẩn (mọi dấu câu sát ký tự trước và không dư khoảng trắng kép)."
      : `Phát hiện lỗi gõ: ${problems.join("; ")}.`,
    severity: "error",
  };
}

function makeAntiOveruseRules(clean: string): FormatRuleResult[] {
  const heavyMatch = clean.match(HEAVY_CONNECTORS_RE);
  const hasClauseVariety =
    /\b(and|but|so|because|when|while|although|which|who|that|since|if|so that)\b/i.test(clean);

  return [
    {
      id: "sentence_variety",
      label: "Đa dạng cấu trúc câu (có ít nhất 1 câu ghép / câu phức)",
      passed: hasClauseVariety,
      detail: hasClauseVariety
        ? "Đạt chuẩn (đã kết hợp câu ghép/câu phức tự nhiên)."
        : "Cần ít nhất 1 câu ghép (and, but, so) hoặc câu phức (because, when, while, although, which, so that).",
      severity: "error",
    },
    {
      id: "no_heavy_connectors",
      label: "Từ nối tự nhiên, chống lạm dụng (cấm Firstly/Secondly/Furthermore)",
      passed: !heavyMatch,
      detail: !heavyMatch
        ? "Đạt chuẩn (không lạm dụng từ nối nặng đầu câu)."
        : `Phát hiện "${heavyMatch[0]}" — đoạn ngắn Part 2/3 không nên nhồi từ nối nặng; hãy nối ý bằng because, so, when, Also, hoặc Besides,.`,
      severity: "error",
    },
  ];
}

export function checkFormatRules(typedText: string, kind: TaskKind): FormatRuleResult[] {
  const clean = normalizeQuotes(typedText).trim();
  const wc = countWords(clean);
  const rules: FormatRuleResult[] = [];

  if (!clean) {
    rules.push({
      id: "non_empty",
      label: "Nội dung bài làm",
      passed: false,
      detail: "Bạn chưa gõ nội dung nào.",
      severity: "error",
    });
    return rules;
  }

  if (kind === "p1") {
    const wcOk = wc >= 2 && wc <= 10;
    rules.push({
      id: "wc",
      label: "Số từ Part 1 (chuẩn Slide 3: tối đa 10 từ)",
      passed: wcOk,
      detail: wcOk
        ? `Đạt chuẩn (${wc} từ, nằm gọn trong giới hạn ≤ 10 từ).`
        : wc < 2
        ? `Quá ngắn (${wc} từ) — Slide 4 yêu cầu viết đủ Chủ ngữ + Vị ngữ, không trả lời trống không!`
        : `Quá dài (${wc} từ) — Giới hạn hệ thống tối đa 10 từ/câu.`,
      severity: "error",
    });

    const P1_VERB_RE =
      /\b(?:am|is|are|was|were|be|have|has|had|do|does|did|can|could|will|would|like|likes|liked|enjoy|enjoys|enjoyed|love|loves|loved|adore|adores|prefer|prefers|preferred|want|wants|wanted|need|needs|needed|live|lives|lived|go|goes|went|ride|rides|rode|wear|wears|wore|walk|walks|walked|carry|carries|carried|watch|watches|watched|listen|listens|listened|play|plays|played|work|works|worked|study|studies|studied|learn|learns|learned|drink|drinks|drank|eat|eats|ate|cook|cooks|cooked|read|reads|write|writes|wrote|meet|meets|met|use|uses|used|teach|teaches|taught|visit|visits|visited|feel|feels|felt|stay|stays|stayed|travel|travels|traveled|drive|drives|drove|take|takes|took|wake|wakes|woke|sleep|sleeps|slept|get|gets|got|buy|buys|bought|help|helps|helped|rain|rains|rained|shine|shines|make|makes|made|spend|spends|spent|find|finds|found|think|thinks|thought|know|knows|knew|born|i'm|he's|she's|it's|we're|they're|i've|we've|they've|i'll|don't|doesn't|didn't|can't|won't|isn't|aren't)\b/i;
    const hasVerb = wc >= 2 && P1_VERB_RE.test(clean);
    rules.push({
      id: "subject_verb",
      label: "Đủ Chủ ngữ – Vị ngữ (Slide 4 PPTX)",
      passed: hasVerb,
      detail: hasVerb
        ? "Đạt chuẩn (câu có đầy đủ Chủ ngữ + Vị ngữ)."
        : "Câu có vẻ bị thiếu Chủ ngữ hoặc Vị ngữ (tránh trả lời trống không kiểu 'Vietnamese.' hay 'In Da Lat.').",
      severity: "error",
    });

    const capOk = /^[A-Z]/.test(clean);
    rules.push({
      id: "cap_start",
      label: "Viết hoa chữ cái đầu",
      passed: capOk,
      detail: capOk
        ? "Đạt chuẩn (chữ đầu đã viết hoa)."
        : `Chữ đầu đang viết thường ("${clean[0]}"). Hãy viết hoa chữ cái đầu tiên.`,
      severity: "error",
    });
    const dotOk = /\.$/.test(clean);
    rules.push({
      id: "end_dot",
      label: "Có dấu chấm (.) cuối câu",
      passed: dotOk,
      detail: dotOk
        ? "Đạt chuẩn (đã có dấu chấm cuối câu)."
        : "Thiếu dấu chấm (.) ở cuối câu.",
      severity: "error",
    });
    rules.push(makePunctuationSpacingRule(clean));
    return rules;
  }

  if (kind === "p2") {
    const wcOk = wc >= 20 && wc <= 30;
    const inSafe = wc >= 24 && wc <= 30;
    rules.push({
      id: "wc",
      label: "Số từ Part 2 (20–30 từ · Cách B: 24–30 từ)",
      passed: wcOk,
      detail: wcOk
        ? inSafe
          ? `Rất chuẩn (${wc} từ, nằm gọn trong mục tiêu 24–30 từ).`
          : `Đạt chuẩn (${wc} từ). Mẹo: nên viết 24–30 từ để đủ câu ghép/phức.`
        : wc < 20
        ? `Thiếu từ! Đang có ${wc} từ (cần tối thiểu 20 từ).`
        : `Thừa từ! Đang có ${wc} từ (tối đa 30 từ theo Cách B).`,
      severity: "error",
    });

    const likeVing = clean.match(/\blike\s+[a-z]+ing\b/i);
    rules.push({
      id: "no_like_ving",
      label: "KHÔNG dùng 'like + V-ing' (Slide 9 PPTX)",
      passed: !likeVing,
      detail: !likeVing
        ? "Đạt chuẩn (không dính lỗi like + V-ing)."
        : `Phát hiện "${likeVing[0]}"! Slide 9 yêu cầu thay bằng enjoy / love / have a passion for / be keen on / be fond of + V-ing.`,
      severity: "error",
    });

    const capOk = /^[A-Z]/.test(clean);
    rules.push({
      id: "cap_start",
      label: "Viết hoa chữ cái đầu câu",
      passed: capOk,
      detail: capOk ? "Đạt chuẩn." : "Chưa viết hoa chữ cái đầu tiên của bài.",
      severity: "error",
    });

    const endOk = /[.!?]$/.test(clean);
    rules.push({
      id: "end_punct",
      label: "Có dấu kết câu cuối bài",
      passed: endOk,
      detail: endOk ? "Đạt chuẩn." : "Thiếu dấu chấm (.) ở cuối bài.",
      severity: "error",
    });

    const badSentenceCaps = /[.!?]\s+[a-z]/.test(clean);
    rules.push({
      id: "sentence_caps",
      label: "Viết hoa sau dấu chấm câu",
      passed: !badSentenceCaps,
      detail: !badSentenceCaps
        ? "Đạt chuẩn (tất cả các câu đều viết hoa đúng)."
        : "Có câu sau dấu chấm đang viết thường chữ đầu.",
      severity: "error",
    });

    rules.push(...makeAntiOveruseRules(clean));
    rules.push(makePunctuationSpacingRule(clean));
    return rules;
  }

  if (kind === "p3") {
    const wcOk = wc >= 30 && wc <= 40;
    const inSafe = wc >= 34 && wc <= 40;
    rules.push({
      id: "wc",
      label: "Số từ Part 3 (30–40 từ · Cách B: 34–40 từ)",
      passed: wcOk,
      detail: wcOk
        ? inSafe
          ? `Rất chuẩn (${wc} từ, nằm gọn trong mục tiêu 34–40 từ).`
          : `Đạt chuẩn (${wc} từ). Mẹo: ưu tiên 34–40 từ để đủ câu ghép/phức tự nhiên.`
        : wc < 30
        ? `Thiếu từ! Đang có ${wc} từ (cần 30–40 từ).`
        : `Thừa từ! Đang có ${wc} từ (tối đa 40 từ theo Cách B).`,
      severity: "error",
    });

    const likeVing = clean.match(/\blike\s+[a-z]+ing\b/i);
    rules.push({
      id: "no_like_ving",
      label: "KHÔNG dùng 'like + V-ing' (Slide 9 PPTX)",
      passed: !likeVing,
      detail: !likeVing
        ? "Đạt chuẩn."
        : `Phát hiện "${likeVing[0]}"! Hãy thay bằng enjoy / love / have a passion for + V-ing.`,
      severity: "error",
    });

    const capOk = /^[A-Z]/.test(clean);
    rules.push({
      id: "cap_start",
      label: "Viết hoa chữ cái đầu",
      passed: capOk,
      detail: capOk ? "Đạt chuẩn." : "Chưa viết hoa chữ cái đầu bài.",
      severity: "error",
    });

    const sentences = clean
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter((s) => countWords(s) >= 3);
    const endOk = /[.!?]$/.test(clean) && sentences.length >= 2;
    rules.push({
      id: "full_sentences",
      label: "Viết đủ câu ghép hoàn chỉnh (≥ 2 câu)",
      passed: endOk,
      detail: endOk
        ? `Đạt chuẩn (${sentences.length} câu hoàn chỉnh, có dấu kết câu).`
        : "Cần viết ít nhất 2 câu hoàn chỉnh và có dấu chấm (.) kết thúc bài.",
      severity: "error",
    });

    const badSentenceCaps = /[.!?]\s+[a-z]/.test(clean);
    rules.push({
      id: "sentence_caps",
      label: "Viết hoa đầu mỗi câu",
      passed: !badSentenceCaps,
      detail: !badSentenceCaps
        ? "Đạt chuẩn."
        : "Phát hiện chữ cái đầu câu sau dấu chấm chưa viết hoa.",
      severity: "error",
    });

    rules.push(...makeAntiOveruseRules(clean));
    rules.push(makePunctuationSpacingRule(clean));
    return rules;
  }

  // Part 4 common helpers
  const lines = clean
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const firstLine = lines[0] || "";
  const tailText = lines.slice(-3).join("\n");

  if (kind === "p4-friend") {
    const wcOk = wc >= 45 && wc <= 60;
    const inSafe = wc >= 50 && wc <= 58;
    rules.push({
      id: "wc",
      label: "Số từ Email Bạn (45–60 từ · Cách B: 50–58 từ)",
      passed: wcOk,
      detail: wcOk
        ? inSafe
          ? `Rất chuẩn (${wc} từ, nằm gọn trong mục tiêu 50–58 từ).`
          : `Đạt chuẩn (${wc} từ). Mục tiêu Cách B: 50–58 từ.`
        : wc < 45
        ? `Hơi ngắn (${wc} từ). Nên viết 50–58 từ để đủ 7 bước Slide 24.`
        : `Hơi dài (${wc} từ). Nên gói gọn trong 45–60 từ theo Cách B.`,
      severity: "error",
    });

    const greetingOk = /^(Hi|Hello|Hey)\b/i.test(firstLine);
    rules.push({
      id: "greeting",
      label: "Bước 1: Lời chào thân mật (Hi/Hello ...)",
      passed: greetingOk,
      detail: greetingOk
        ? `Đạt chuẩn ("${firstLine}").`
        : 'Thiếu lời chào ở dòng đầu (VD: "Hi Nam,").',
      severity: "error",
    });

    const healthOk = /\b(how are you|how's it going|hope you('re| are) well)\b/i.test(clean);
    rules.push({
      id: "health_greeting",
      label: "Bước 2: Hỏi thăm sức khỏe (Slide 24 PPTX)",
      passed: healthOk,
      detail: healthOk
        ? "Đạt chuẩn (đã có câu hỏi thăm sức khỏe)."
        : 'Thiếu câu hỏi thăm sức khỏe theo Slide 24 (VD: "How are you? I hope you\'re well.").',
      severity: "error",
    });

    const paraOk = lines.length >= 3;
    rules.push({
      id: "paragraphs",
      label: "Xuống dòng tách đoạn rõ ràng",
      passed: paraOk,
      detail: paraOk
        ? `Đạt chuẩn (đã chia ${lines.length} dòng/đoạn).`
        : "Cần bấm Enter xuống dòng tách rõ: Lời chào → Nội dung → Ký tên.",
      severity: "error",
    });

    const signOk = /\b(Love|Hugs|Hug|Best|Cheers|See you|Take care)\b/i.test(tailText) && lines.length >= 2;
    rules.push({
      id: "signoff",
      label: "Bước 7: Kết thư thân mật & ký tên (Love, Phat.)",
      passed: signOk,
      detail: signOk
        ? "Đạt chuẩn (đã có lời kết thân mật và ký tên)."
        : 'Thiếu lời kết thân mật ở cuối thư (VD: "Love," rồi xuống dòng ghi "Phat.").',
      severity: "error",
    });

    const foundContr = findContractions(clean);
    rules.push({
      id: "informal_contractions",
      label: "Văn phong thân mật (nên có viết tắt)",
      passed: foundContr.length > 0,
      detail:
        foundContr.length > 0
          ? `Tốt! Đã dùng từ viết tắt thân mật: ${foundContr.map((c) => c.found).join(", ")}.`
          : "Gợi ý nhẹ: Email cho bạn thân nên dùng vài từ viết tắt như you're, I'm, it's, don't.",
      severity: "warning",
    });

    rules.push(makePunctuationSpacingRule(clean));
    return rules;
  }

  // kind === "p4-manager"
  const wcOk = wc >= 120 && wc <= 150;
  const inSafe = wc >= 135 && wc <= 150;
  rules.push({
    id: "wc",
    label: "Số từ Email Quản lý (120–150 từ · Cách B: 135–150 từ)",
    passed: wcOk,
    detail: wcOk
      ? inSafe
        ? `Rất chuẩn (${wc} từ, nằm gọn trong mục tiêu 135–150 từ).`
        : `Đạt chuẩn (${wc} từ). Mục tiêu Cách B: 135–150 từ.`
      : wc < 120
      ? `Thiếu từ! Đang có ${wc} từ (cần tối thiểu 120 từ).`
      : `Thừa từ! Đang có ${wc} từ (tối đa 150 từ theo Cách B).`,
    severity: "error",
  });

  const greetingOk = /^Dear\b/i.test(firstLine);
  rules.push({
    id: "greeting",
    label: "Bước 1: Lời chào trang trọng (Dear Sir/Madam,)",
    passed: greetingOk,
    detail: greetingOk
      ? `Đạt chuẩn ("${firstLine}").`
      : 'Email trang trọng phải mở đầu bằng "Dear Sir/Madam," hoặc "Dear President of the Club,".',
    severity: "error",
  });

  const introOk = /\b(member|student)\b/i.test(clean) && /\b(months|years|since)\b/i.test(clean);
  rules.push({
    id: "member_duration",
    label: "Bước 2: Giới thiệu họ tên & thời gian tham gia CLB (Slide 29)",
    passed: introOk,
    detail: introOk
      ? "Đạt chuẩn (đã giới thiệu vai trò thành viên và thời gian gắn bó)."
      : 'Thiếu thời gian tham gia CLB theo Slide 29 (VD: "...have been a member of the ... for 6 months.").',
    severity: "error",
  });

  const pptxGrammarOk =
    /\b(would be better if|would be great if|strongly believe|strongly think|respectfully think)\b/i.test(
      clean
    );
  rules.push({
    id: "pptx_grammar",
    label: "Bước 4: Dùng Câu điều kiện loại 2 / Trạng từ + Động từ (Slide 31–32)",
    passed: pptxGrammarOk,
    detail: pptxGrammarOk
      ? "Xuất sắc! Đã áp dụng đúng ngữ pháp trọng điểm Slide 31–32."
      : 'Cần dùng ít nhất 1 cấu trúc Slide 31–32: "it would be better/great if..." hoặc "I strongly believe/think that...".',
    severity: "error",
  });

  const paraOk = lines.length >= 4;
  rules.push({
    id: "paragraphs",
    label: "Xuống dòng tách đoạn bố cục chuẩn 6 bước",
    passed: paraOk,
    detail: paraOk
      ? `Đạt chuẩn (đã tách ${lines.length} đoạn/dòng rõ ràng).`
      : "Cần bấm Enter xuống dòng tách rõ: Chào → Giới thiệu → Nêu tin & cảm xúc → 2 Đề xuất → Câu kết → Ký tên.",
    severity: "error",
  });

  const signOk =
    /\b(Yours sincerely|Yours faithfully|Best regards|Sincerely|Kind regards|Regards)\b/i.test(
      tailText
    );
  rules.push({
    id: "signoff",
    label: "Bước 6: Lời kết trang trọng & ký đầy đủ họ tên",
    passed: signOk,
    detail: signOk
      ? "Đạt chuẩn (đã có lời kết trang trọng và ký tên)."
      : 'Thiếu lời kết trang trọng ở cuối thư (VD: "Yours sincerely," rồi xuống dòng ghi "Nguyen The Phat.").',
    severity: "error",
  });

  // CRITICAL: Zero contractions check for Formal Manager Email!
  const foundContr = findContractions(clean);
  rules.push({
    id: "no_contractions",
    label: "KHÔNG dùng từ viết tắt (Email trang trọng)",
    passed: foundContr.length === 0,
    detail:
      foundContr.length === 0
        ? "Xuất sắc! Không dính bất kỳ từ viết tắt nào."
        : `BẮT LỖI VIẾT TẮT (${foundContr.length} từ): ${foundContr
            .map((c) => `${c.found} → đổi thành "${c.suggestion}"`)
            .join(" | ")}`,
    severity: "error",
  });

  rules.push(makePunctuationSpacingRule(clean));
  return rules;
}

const SURFACE_RULE_IDS = new Set([
  "cap_start",
  "end_dot",
  "end_punct",
  "sentence_caps",
  "punctuation_spacing",
]);

const HARD_CONTENT_RULE_IDS = new Set([
  "wc",
  "subject_verb",
  "greeting",
  "signoff",
  "no_contractions",
  "no_like_ving",
  "no_heavy_connectors",
  "paragraphs",
]);

function buildSurfaceFixSuggestion(
  typedText: string,
  targetText: string,
  kind: TaskKind
): string {
  const clean = normalizeExcessWhitespace(typedText)
    .replace(/\s+([.,!?])/g, "$1")
    .trim();
  if (!clean) return normalizeExcessWhitespace(targetText);
  let fixed = clean;
  if (/^[a-z]/.test(fixed)) {
    fixed = fixed[0].toUpperCase() + fixed.slice(1);
  }
  if ((kind === "p1" || kind === "p2" || kind === "p3") && !/[.!?]$/.test(fixed)) {
    fixed += ".";
  }
  return fixed;
}

export function gradeSubmission(
  targetText: string,
  typedText: string,
  kind: TaskKind
): GradeResult {
  const { diff, mistakes, correctCount, wrongCount, missingCount, extraCount } =
    computeWordDiff(targetText, typedText);
  const rules = checkFormatRules(typedText, kind);

  const wordCount = countWords(typedText);
  const targetWordCount = countWords(targetText);
  const denom = Math.max(targetWordCount, wordCount);
  const accuracy =
    wordCount === 0 || denom === 0
      ? 0
      : Math.round((correctCount / denom) * 1000) / 10;

  const formatErrorCount = rules.filter((r) => !r.passed && r.severity === "error").length;
  const formatWarningCount = rules.filter((r) => !r.passed && r.severity === "warning").length;
  const passedMastery = accuracy >= 95 && formatErrorCount === 0;

  const isExactNormalized =
    wordCount > 0 &&
    normalizeExcessWhitespace(typedText) === normalizeExcessWhitespace(targetText) &&
    !/\s+[.,!?]/.test(normalizeQuotes(typedText).trim());

  const firstFailedError = rules.find((r) => !r.passed && r.severity === "error");
  const hasCoreStructFail = rules.some(
    (r) => !r.passed && r.severity === "error" && !SURFACE_RULE_IDS.has(r.id)
  );

  let status: GradeStatus;
  let passed: boolean;
  let feedback: string;
  let suggestion = "";

  if (wordCount === 0) {
    status = "wrong";
    passed = false;
    feedback = "Bạn chưa nhập nội dung câu trả lời.";
    suggestion = kind === "p1" ? normalizeExcessWhitespace(targetText) : "";
  } else if (isExactNormalized && formatErrorCount === 0) {
    status = "exact";
    passed = true;
    feedback = "Chuẩn xác 100% theo văn mẫu!";
  } else if (passedMastery) {
    status = "accepted";
    passed = true;
    feedback = "Đạt chuẩn theo mẫu (chỉ chênh chi tiết rất nhỏ).";
  } else if (accuracy >= 82 && !hasCoreStructFail) {
    status = "warning";
    passed = false;
    feedback = firstFailedError
      ? firstFailedError.detail
      : `Gần đúng theo mẫu (${wrongCount + missingCount + extraCount} từ khác biệt nhẹ).`;
    suggestion = kind === "p1" ? normalizeExcessWhitespace(targetText) : buildSurfaceFixSuggestion(typedText, targetText, kind);
  } else {
    status = "wrong";
    passed = false;
    feedback = firstFailedError
      ? firstFailedError.detail
      : `Chưa khớp văn mẫu (độ chính xác ${accuracy}%, sai/thiếu ${wrongCount + missingCount} từ).`;
    suggestion = kind === "p1" ? normalizeExcessWhitespace(targetText) : "";
  }

  return {
    status,
    passed,
    source: "strict-local",
    feedback,
    suggestion,
    accuracy: isExactNormalized && formatErrorCount === 0 ? 100 : accuracy,
    wordCount,
    targetWordCount,
    correctCount,
    wrongCount,
    missingCount,
    extraCount,
    diff,
    rules,
    formatErrorCount,
    formatWarningCount,
    passedMastery,
    mistakes,
  };
}

// ============================================================================
// TIER 1 + TIER 2 HYBRID GRADING ENGINE & LOCAL SYNONYM FALLBACK
// ============================================================================

export interface HybridGradeItemInput {
  id: string;
  taskType: TaskKind;
  question: string;
  expected: string;
  userAnswer: string;
}

export interface HybridBatchResponse {
  results: Record<string, GradeResult>;
  notice?: string;
}

interface ApiGradeItemResult {
  id: string;
  status: GradeStatus;
  passed: boolean;
  score: number;
  feedback: string;
  suggestion: string;
}

interface ApiGradePayload {
  ok?: boolean;
  error?: boolean | string;
  results?: ApiGradeItemResult[];
  reason?: string;
  fallback?: boolean;
  fallbackReason?: string;
  message?: string;
}

/**
 * Filter diff mistakes so accepted/paraphrased answers don't flood the mistake log,
 * keeping likely typo pairs when a submission fails or receives a warning.
 */
function extractLikelyTypoMistakes(diff: DiffToken[]): SpellingMistake[] {
  const result: SpellingMistake[] = [];
  for (const tok of diff) {
    if (tok.type === "wrong" && tok.expected && tok.typed) {
      const exp = stripEdgePunct(tok.expected);
      const typ = stripEdgePunct(tok.typed);
      if (exp && typ && exp.toLowerCase() !== typ.toLowerCase() && wordSimilarity(exp, typ) >= 0.55) {
        result.push({ expected: exp, typed: typ });
      }
    }
  }
  return result;
}

const PHRASE_SYNONYMS: Array<[RegExp, string]> = [
  [/\bplay video games\b/g, "play games"],
  [/\bplaying video games\b/g, "playing games"],
  [/\bplay computer games\b/g, "play games"],
  [/\bplaying computer games\b/g, "playing games"],
  [/\ba lot of\b/g, "many"],
  [/\blots of\b/g, "many"],
  [/\bin my free time\b/g, "in free time"],
  [/\bin my spare time\b/g, "in free time"],
  [/\bduring my free time\b/g, "in free time"],
  [/\bwork out\b/g, "exercise"],
  [/\bworking out\b/g, "exercising"],
  [/\bdo exercise\b/g, "exercise"],
  [/\bmeet my friends?\b/g, "meet friends"],
  [/\bhang out with my friends?\b/g, "meet friends"],
  [/\bwatch films?\b/g, "watch movies"],
  [/\bsee movies?\b/g, "watch movies"],
  [/\bsee films?\b/g, "watch movies"],
  [/\bgo for a walk\b/g, "walk"],
  [/\btake a bus\b/g, "go by bus"],
  [/\btravel by bus\b/g, "go by bus"],
  [/\bride a bike\b/g, "cycle"],
  [/\bgo by bike\b/g, "cycle"],
  [/\b(?:go|travel|commute) by (?:my )?(?:electric )?motorbike\b/g, "ride motorbike"],
  [/\bride (?:my |an |a )?(?:electric )?motorbike\b/g, "ride motorbike"],
  [/\bi am from\b/g, "i come from"],
  [/\bhow are you\b/g, "how things"],
  [/\bhow's it going\b/g, "how things"],
  [/\bi hope you(?:'re| are) well\b/g, "hope well"],
  [/\bi'm\b/g, "i am"],
  [/\bit's\b/g, "it is"],
  [/\byou're\b/g, "you are"],
  [/\bwe're\b/g, "we are"],
  [/\bdon't\b/g, "do not"],
  [/\bdoesn't\b/g, "does not"],
  [/\bcan't\b/g, "cannot"],
  [/\bi've\b/g, "i have"],
  [/\bcan not\b/g, "cannot"],
  [/\bfavourite\b/g, "favorite"],
  [/\bcolour\b/g, "color"],
  [/\bcentre\b/g, "center"],
  [/\btravelling\b/g, "traveling"],
  [/\bprogramme\b/g, "program"],
];

const WORD_SYNONYMS: Record<string, string> = {
  enjoy: "like",
  enjoys: "likes",
  enjoyed: "liked",
  love: "like",
  loves: "likes",
  loved: "liked",
  adore: "like",
  often: "usually",
  normally: "usually",
  frequently: "usually",
  happy: "glad",
  excited: "glad",
  pleased: "glad",
  delighted: "glad",
  helpful: "useful",
  beneficial: "useful",
  nice: "good",
  great: "good",
  wonderful: "good",
  amazing: "good",
  fantastic: "good",
  awesome: "good",
  important: "essential",
  necessary: "essential",
  big: "large",
  huge: "large",
  small: "little",
  tiny: "little",
  friend: "friends",
  movie: "movies",
  film: "movies",
  films: "movies",
  game: "games",
  delicious: "tasty",
  yummy: "tasty",
  calm: "relaxed",
  comfortable: "relaxed",
  motorbike: "motorcycle",
};

function canonicalizeForFlex(text: string): string {
  let lower = normalizeQuotes(text)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  for (const [pattern, replacement] of PHRASE_SYNONYMS) {
    lower = lower.replace(pattern, replacement);
  }
  const tokens = lower
    .split(" ")
    .map((t) => stripEdgePunct(t))
    .filter(Boolean)
    .map((t) => WORD_SYNONYMS[t] ?? t);
  return tokens.join(" ");
}

/**
 * Tier 2 offline/quota fallback grader: evaluates synonym equivalence,
 * typo similarity (e.g., "coffe" -> warning), punctuation, and APTIS rules locally.
 */
export function gradeFlexibleLocal(
  targetText: string,
  typedText: string,
  kind: TaskKind,
  source: GradeSource = "fallback-local"
): GradeResult {
  const base = gradeSubmission(targetText, typedText, kind);
  const clean = normalizeQuotes(typedText).trim();
  const cleanTarget = normalizeExcessWhitespace(targetText);

  if (!clean) {
    return {
      ...base,
      status: "wrong",
      passed: false,
      source,
      accuracy: 0,
      feedback: "Bạn chưa nhập câu trả lời.",
      suggestion: kind === "p1" ? cleanTarget : "",
    };
  }

  // Exact match check first
  if (
    normalizeExcessWhitespace(typedText) === cleanTarget &&
    !/\s+[.,!?]/.test(clean) &&
    base.formatErrorCount === 0
  ) {
    return {
      ...base,
      status: "exact",
      passed: true,
      source: source === "fallback-local" ? "tier1-exact" : source,
      accuracy: 100,
      feedback: "Chuẩn xác 100% theo văn mẫu!",
      suggestion: "",
      mistakes: [],
    };
  }

  // Check mandatory structural rules first
  const wcRule = base.rules.find((r) => r.id === "wc");
  const svRule = base.rules.find((r) => r.id === "subject_verb");
  if (svRule && !svRule.passed) {
    return {
      ...base,
      status: "wrong",
      passed: false,
      source,
      accuracy: Math.min(base.accuracy, 45),
      feedback: "Câu Part 1 thiếu Chủ ngữ hoặc Vị ngữ — không trả lời cụm từ cộc lốc.",
      suggestion: cleanTarget,
    };
  }
  if (wcRule && !wcRule.passed) {
    return {
      ...base,
      status: "wrong",
      passed: false,
      source,
      accuracy: Math.min(base.accuracy, 55),
      feedback: wcRule.detail,
      suggestion: "",
    };
  }

  const canonTarget = canonicalizeForFlex(targetText);
  const canonTyped = canonicalizeForFlex(typedText);
  const canonDiff = computeWordDiff(canonTarget, canonTyped);
  const canonTargetLen = canonTarget ? canonTarget.split(" ").length : 0;
  const canonTypedLen = canonTyped ? canonTyped.split(" ").length : 0;
  const canonDenom = Math.max(canonTargetLen, canonTypedLen);
  const canonAccuracy =
    canonDenom === 0 ? 0 : Math.round((canonDiff.correctCount / canonDenom) * 1000) / 10;

  // Detect minor surface & APTIS style warnings
  const failedRules = base.rules.filter((r) => !r.passed && r.severity === "error");
  const surfaceFails = failedRules.filter((r) => SURFACE_RULE_IDS.has(r.id));
  const styleFails = failedRules.filter((r) => HARD_CONTENT_RULE_IDS.has(r.id));

  // Detect near-miss typos (e.g. "coffe" vs "coffee")
  const typoPairs: SpellingMistake[] = [];
  for (const tok of canonDiff.diff) {
    if (tok.type === "wrong" && tok.expected && tok.typed) {
      const exp = stripEdgePunct(tok.expected);
      const typ = stripEdgePunct(tok.typed);
      const dist = levenshtein(exp, typ);
      const sim = wordSimilarity(exp, typ);
      if (exp && typ && dist >= 1 && dist <= 2 && sim >= 0.72) {
        typoPairs.push({ expected: exp, typed: typ });
      }
    }
  }

  // Case A: Synonym / paraphrase matches canonical target >= 88% with no typos or hard fails
  if (canonAccuracy >= 88 && typoPairs.length === 0 && styleFails.length === 0) {
    if (surfaceFails.length === 0) {
      return {
        ...base,
        status: "accepted",
        passed: true,
        source,
        accuracy: Math.max(95, Math.min(99, Math.round(canonAccuracy))),
        formatErrorCount: 0,
        passedMastery: true,
        mistakes: [],
        feedback:
          canonAccuracy >= 99
            ? "Đúng ý & đúng cấu trúc (chấp nhận từ đồng nghĩa/diễn đạt tương đương)."
            : "Đạt chuẩn B1 (diễn đạt linh hoạt, giữ đúng trọng tâm và ngữ pháp).",
        suggestion: "",
      };
    }

    return {
      ...base,
      status: "warning",
      passed: false,
      source,
      accuracy: 85,
      passedMastery: false,
      mistakes: [],
      feedback: `Đúng ý nhưng cần sửa lỗi nhỏ: ${surfaceFails[0].detail}`,
      suggestion: buildSurfaceFixSuggestion(typedText, targetText, kind),
    };
  }

  // Case B: Core words match nicely EXCEPT 1-2 spelling typos (e.g. "coffe" instead of "coffee")
  const effectiveHits = canonDiff.correctCount + typoPairs.length;
  const effectiveRatio = canonDenom === 0 ? 0 : effectiveHits / canonDenom;
  if (typoPairs.length > 0 && effectiveRatio >= 0.75 && styleFails.length === 0) {
    const firstTypo = typoPairs[0];
    return {
      ...base,
      status: "warning",
      passed: false,
      source,
      accuracy: Math.max(72, Math.min(89, Math.round(canonAccuracy))),
      passedMastery: false,
      mistakes: typoPairs,
      feedback: `Đúng ý nhưng sai chính tả nhẹ ở từ "${firstTypo.typed}" (sửa thành "${firstTypo.expected}").`,
      suggestion: buildTypoFixSuggestion(typedText, typoPairs, kind),
    };
  }

  // Case C: Style violation on an otherwise good answer (e.g. contraction in Manager email, like+Ving)
  if (styleFails.length > 0 && canonAccuracy >= 72) {
    return {
      ...base,
      status: "warning",
      passed: false,
      source,
      accuracy: Math.max(68, Math.min(84, Math.round(canonAccuracy))),
      passedMastery: false,
      mistakes: typoPairs,
      feedback: styleFails[0].detail,
      suggestion: kind === "p1" ? cleanTarget : "",
    };
  }

  // Case D: Moderate overlap (>= 65%) -> warning for minor gap, otherwise wrong
  if (canonAccuracy >= 72 && styleFails.length === 0 && (surfaceFails.length > 0 || canonDiff.wrongCount + canonDiff.missingCount <= 2)) {
    return {
      ...base,
      status: "warning",
      passed: false,
      source,
      accuracy: Math.round(canonAccuracy),
      passedMastery: false,
      mistakes: extractLikelyTypoMistakes(base.diff),
      feedback: surfaceFails[0]?.detail || "Gần đúng ý nhưng còn lỗi nhỏ về diễn đạt hoặc chi tiết.",
      suggestion: kind === "p1" ? cleanTarget : "",
    };
  }

  return {
    ...base,
    status: "wrong",
    passed: false,
    source,
    accuracy: Math.min(base.accuracy, Math.round(canonAccuracy)),
    passedMastery: false,
    mistakes: extractLikelyTypoMistakes(base.diff),
    feedback:
      styleFails[0]?.detail ||
      surfaceFails[0]?.detail ||
      "Chưa khớp trọng tâm hoặc còn lỗi ngữ pháp/cấu trúc câu.",
    suggestion: kind === "p1" ? cleanTarget : "",
  };
}

function buildTypoFixSuggestion(
  typedText: string,
  typos: SpellingMistake[],
  kind: TaskKind
): string {
  let next = normalizeExcessWhitespace(typedText);
  for (const t of typos) {
    const escaped = t.typed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    next = next.replace(new RegExp(`\\b${escaped}\\b`, "i"), t.expected);
  }
  return buildSurfaceFixSuggestion(next, next, kind);
}

function applyDeterministicGuardrails(
  rawAi: ApiGradeItemResult,
  base: GradeResult,
  typedText: string,
  targetText: string,
  kind: TaskKind
): GradeResult {
  const wcRule = base.rules.find((r) => r.id === "wc");
  const svRule = base.rules.find((r) => r.id === "subject_verb");
  const failedErrors = base.rules.filter((r) => !r.passed && r.severity === "error");
  const surfaceFails = failedErrors.filter((r) => SURFACE_RULE_IDS.has(r.id));
  const styleFails = failedErrors.filter(
    (r) => HARD_CONTENT_RULE_IDS.has(r.id) && r.id !== "wc" && r.id !== "subject_verb"
  );

  let status: GradeStatus = rawAi.status;
  let score = Math.max(0, Math.min(100, Math.round(rawAi.score)));
  let feedback = (rawAi.feedback || "").trim();
  let suggestion = (rawAi.suggestion || "").trim();

  // Hard deterministic overrides for core APTIS structural requirements
  if (svRule && !svRule.passed) {
    status = "wrong";
    score = Math.min(score, 45);
    feedback = "Câu Part 1 thiếu Chủ ngữ hoặc Vị ngữ — không trả lời cụm từ trống không.";
    suggestion = suggestion || normalizeExcessWhitespace(targetText);
  } else if (wcRule && !wcRule.passed) {
    status = "wrong";
    score = Math.min(score, 55);
    feedback = wcRule.detail;
  } else if ((status === "exact" || status === "accepted") && styleFails.length > 0) {
    status = "warning";
    score = Math.min(score, 82);
    feedback = styleFails[0].detail;
  } else if ((status === "exact" || status === "accepted") && surfaceFails.length > 0) {
    status = "warning";
    score = Math.min(score, 88);
    feedback = surfaceFails[0].detail;
    suggestion = suggestion || buildSurfaceFixSuggestion(typedText, targetText, kind);
  }

  const passed = status === "exact" || status === "accepted";
  const normalizedAccuracy =
    status === "exact"
      ? 100
      : status === "accepted"
      ? Math.max(95, score)
      : Math.min(89, score);

  return {
    ...base,
    status,
    passed,
    source: "tier2-ai",
    feedback:
      feedback ||
      (passed
        ? "Đạt chuẩn APTIS B1 (chấp nhận diễn đạt linh hoạt)."
        : "Cần rà soát lại lỗi nhỏ được gợi ý."),
    suggestion: passed ? "" : suggestion,
    accuracy: normalizedAccuracy,
    formatErrorCount: passed ? 0 : Math.max(base.formatErrorCount, 1),
    passedMastery: passed,
    mistakes: passed ? [] : extractLikelyTypoMistakes(base.diff),
  };
}

function formatFallbackNotice(reason?: string, httpStatus?: number): string {
  const code = (reason || "").toUpperCase();
  if (code === "MISSING_API_KEY" || httpStatus === 503) {
    return "Chưa cấu hình GEMINI_API_KEY trên server — đang chấm bằng bộ đối chiếu đồng nghĩa tại máy.";
  }
  if (code === "RATE_LIMIT" || httpStatus === 429) {
    return "AI tạm hết lượt (429) — đã tự chuyển sang bộ chấm linh hoạt tại máy.";
  }
  return "Không kết nối được Gemini AI — đã tự chuyển sang bộ chấm linh hoạt tại máy.";
}

/**
 * 2-tier Hybrid Batched Grader:
 * - Strict mode: runs exact-match deterministic grader locally.
 * - Hybrid mode: Tier 1 exact fast-pass -> sends ONLY non-empty non-exact answers
 *   in 1 batch request to `/api/grade` -> auto-falls back to local synonym grader on error/429.
 */
export async function gradeHybridBatch(
  items: HybridGradeItemInput[],
  mode: GradingMode
): Promise<HybridBatchResponse> {
  const results: Record<string, GradeResult> = {};

  if (mode === "strict") {
    for (const item of items) {
      results[item.id] = gradeSubmission(item.expected, item.userAnswer, item.taskType);
    }
    return { results };
  }

  const tier2Queue: HybridGradeItemInput[] = [];
  const baseMap = new Map<string, GradeResult>();

  // TIER 1: Client fast exact comparison
  for (const item of items) {
    const cleanTyped = normalizeQuotes(item.userAnswer).trim();
    const base = gradeSubmission(item.expected, item.userAnswer, item.taskType);
    baseMap.set(item.id, base);

    if (!cleanTyped) {
      results[item.id] = {
        ...base,
        status: "wrong",
        passed: false,
        source: "tier1-exact",
        accuracy: 0,
        feedback: "Bạn chưa nhập nội dung câu trả lời.",
        suggestion: item.taskType === "p1" ? normalizeExcessWhitespace(item.expected) : "",
        passedMastery: false,
      };
      continue;
    }

    const normTyped = normalizeExcessWhitespace(item.userAnswer);
    const normTarget = normalizeExcessWhitespace(item.expected);
    const hasSpaceBeforePunct = /\s+[.,!?]/.test(cleanTyped);
    const nonSpacingFormatErrors = base.rules.filter(
      (r) => !r.passed && r.severity === "error" && r.id !== "punctuation_spacing"
    ).length;

    if (normTyped === normTarget && !hasSpaceBeforePunct && nonSpacingFormatErrors === 0) {
      results[item.id] = {
        ...base,
        status: "exact",
        passed: true,
        source: "tier1-exact",
        accuracy: 100,
        formatErrorCount: 0,
        passedMastery: true,
        mistakes: [],
        feedback: "Chuẩn xác 100% theo văn mẫu (Tier 1)!",
        suggestion: "",
      };
    } else {
      tier2Queue.push(item);
    }
  }

  if (tier2Queue.length === 0) {
    return { results };
  }

  // TIER 2: Single batched request to /api/grade
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    const response = await fetch("/api/grade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        items: tier2Queue.map((item) => {
          const range = getWordRange(item.taskType);
          return {
            id: item.id,
            taskType: item.taskType,
            question: item.question,
            expected: item.expected,
            userAnswer: item.userAnswer,
            wordMin: range.min,
            wordMax: range.max,
          };
        }),
      }),
    });
    clearTimeout(timeoutId);

    let payload: ApiGradePayload | null = null;
    try {
      payload = (await response.json()) as ApiGradePayload;
    } catch {
      payload = null;
    }

    if (
      response.ok &&
      payload?.ok !== false &&
      payload?.error !== true &&
      Array.isArray(payload?.results) &&
      !payload.fallback &&
      !payload.fallbackReason
    ) {
      const apiById = new Map(payload.results.map((r) => [r.id, r]));
      for (const q of tier2Queue) {
        const aiItem = apiById.get(q.id);
        const base = baseMap.get(q.id)!;
        if (aiItem) {
          results[q.id] = applyDeterministicGuardrails(
            aiItem,
            base,
            q.userAnswer,
            q.expected,
            q.taskType
          );
        } else {
          results[q.id] = gradeFlexibleLocal(q.expected, q.userAnswer, q.taskType);
        }
      }
      return { results };
    }

    const notice = formatFallbackNotice(
      payload?.reason || (typeof payload?.error === "string" ? payload.error : "") || payload?.fallbackReason,
      response.status
    );
    for (const q of tier2Queue) {
      results[q.id] = gradeFlexibleLocal(q.expected, q.userAnswer, q.taskType);
    }
    return { results, notice };
  } catch {
    for (const q of tier2Queue) {
      results[q.id] = gradeFlexibleLocal(q.expected, q.userAnswer, q.taskType);
    }
    return {
      results,
      notice: formatFallbackNotice("network"),
    };
  }
}
