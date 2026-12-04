import type {
  DiffToken,
  FormatRuleResult,
  GradeResult,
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

    const hasVerb =
      wc >= 3 &&
      /\b(am|is|are|was|were|have|has|had|enjoy|love|prefer|want|need|live|go|went|ride|wear|walk|carry|watch|watched|listen|play|played|work|drink|meet|use|taught|visit)\b/i.test(
        clean
      );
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

  return {
    accuracy,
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
