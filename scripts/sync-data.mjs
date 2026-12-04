import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const WRITING_DIR = path.resolve(ROOT, "..", "Writing");
const OUT_FILE = path.resolve(ROOT, "src", "data", "aptisData.json");

function normalizePunctuationSpacing(s) {
  return String(s || "")
    .replace(/\r\n/g, "\n")
    .replace(/\s+\*\*([.,!?])/g, "**$1")
    .replace(/\*\*\s+([.,!?])/g, "**$1")
    .split("\n")
    .map((line) =>
      line
        .replace(/\s+([.,!?])/g, "$1")
        .replace(/[ \t]{2,}/g, " ")
        .trim()
    )
    .join("\n")
    .trim();
}

function stripMdBold(s) {
  return normalizePunctuationSpacing(s.replace(/\*\*/g, ""));
}

function cleanText(s) {
  return normalizePunctuationSpacing(s);
}

function countWords(s) {
  const clean = s.replace(/[`*]/g, "").trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

// ------------------------------------------------------------
// 1. PARSE 01_BO_KHUNG_VAN_DUNG_CHUNG.md -> Core Templates
// ------------------------------------------------------------
function parseCoreTemplates(mdPath) {
  const raw = fs.readFileSync(mdPath, "utf-8").replace(/\r\n/g, "\n");
  const templates = [];

  // --- PART 1: 8 Groups (61 short answers) ---
  const p1Sec = raw.match(/# PHẦN 1:.*?\n([\s\S]*?)\n# PHẦN 2:/);
  if (p1Sec) {
    const groupBlocks = p1Sec[1].split(/\n(?=### Nhóm \d+:)/).filter((b) => b.trim().startsWith("### Nhóm"));
    for (const blk of groupBlocks) {
      const titleMatch = blk.match(/^### (Nhóm (\d+): .+)$/m);
      if (!titleMatch) continue;
      const groupTitle = titleMatch[1].trim();
      const groupNum = Number(titleMatch[2]);
      const items = [];
      const rowRegex = /^\|\s*(\d+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(\d+)\s*\|\s*(.+?)\s*\|$/gm;
      let m;
      while ((m = rowRegex.exec(blk)) !== null) {
        const stt = Number(m[1]);
        const question = m[2].replace(/\*/g, "").trim();
        let ansRaw = m[3].replace(/`/g, "").replace(/\*\*/g, "").trim();
        // Clean brackets like [Nguyen Minh An]. -> Nguyen Minh An.
        const answer = ansRaw.replace(/\[([^\]]+)\]/g, "$1").trim();
        const vi = m[5].trim();
        items.push({
          stt,
          question,
          answer,
          wordCount: countWords(answer),
          vi,
        });
      }
      templates.push({
        id: `P1-G${groupNum}`,
        part: 1,
        code: `Part 1 · Nhóm ${groupNum}`,
        title: groupTitle,
        subtitle: `${items.length} câu đủ Chủ – Vị (4–7 từ, tối đa 10 từ)`,
        wordLimit: { min: 2, max: 10, safeMin: 3, safeMax: 7 },
        p1Items: items,
        skeleton: items.map((it) => `${it.question} → ${it.answer}`).join("\n"),
        practiceTarget: items.map((it) => it.answer).join("\n"),
        vi: `Học thuộc ${items.length} đáp án đủ Chủ ngữ – Vị ngữ cho ${groupTitle.toLowerCase()}. Tuyệt đối không trả lời trống không; nhớ viết hoa chữ đầu và có dấu chấm (.) cuối mỗi câu.`,
        keywordTable: [],
        appliedSets: [],
      });
    }
  }

  // --- PART 2: 2A, 2B, 2B-Lịch, 2C, 2D ---
  const p2Sec = raw.match(/# PHẦN 2:.*?\n([\s\S]*?)\n# PHẦN 3:/);
  if (p2Sec) {
    const blocks = p2Sec[1].split(/\n(?=## KHUNG 2)/).filter((b) => b.trim().startsWith("## KHUNG 2"));
    for (const blk of blocks) {
      const hdr = blk.match(/^## KHUNG (2[A-D]):\s*(.+)$/m);
      if (!hdr) continue;
      const code = hdr[1];
      const title = hdr[2].trim();
      const signMatch = blk.match(/\*\*Dấu hiệu nhận biết:\*\*\s*(.+)/);
      const setsMatch = blk.match(/#\d{2}/g) || [];
      const appliedSets = [...new Set(setsMatch.map((s) => Number(s.slice(1))))].sort((a, b) => a - b);

      // Extract keyword tables
      const keywordTables = extractAllMarkdownTables(blk);
      const keywordTable = keywordTables[0] || [];

      // Main template blockquote
      const quotes = [...blk.matchAll(/^>\s*(.+)$/gm)].map((x) => x[1].trim());
      const viMatch = blk.match(/### Dịch nghĩa tiếng Việt\n([\s\S]*?)\n### Bảng từ khóa/);
      const viText = viMatch ? viMatch[1].replace(/^>\s*/gm, "").replace(/\*\*/g, "").trim() : "";

      // Main example
      const exMatches = [...blk.matchAll(/- \*\*Ví dụ[^:]*:\*\*\s*(.+?)\s*\*\((\d+) từ\)\*/g)];

      if (code === "2B") {
        // Split 2B main and 2B-Lịch into 2 distinct trainable templates!
        const mainEx = exMatches[0] ? exMatches[0][1].trim() : "";
        const lichEx = exMatches[1] ? exMatches[1][1].trim() : "";
        const mainVi = (viText.match(/-\s*Khung chính:\s*(.+)/) || [])[1] || viText;
        const lichVi = (viText.match(/-\s*2B-Lịch:\s*(.+)/) || [])[1] || "";
        const lichTable =
          keywordTables[1] ||
          keywordTable.filter((r, i) => i === 0 || r.some((c) => /07|10|17|Lịch/i.test(c)));

        templates.push({
          id: "P2-2B",
          part: 2,
          code: "Khung 2B",
          title: title,
          subtitle: signMatch ? signMatch[1].replace(/`/g, "").trim() : "Thói quen, thời gian, địa điểm",
          wordLimit: { min: 20, max: 30, safeMin: 24, safeMax: 30 },
          skeleton: cleanText(quotes[0] || ""),
          practiceMarkup: cleanText(mainEx),
          practiceTarget: stripMdBold(mainEx),
          vi: mainVi,
          keywordTable,
          appliedSets: appliedSets.filter((n) => ![7, 10, 17].includes(n)),
        });

        templates.push({
          id: "P2-2B-LICH",
          part: 2,
          code: "Khung 2B-Lịch",
          title: "Đăng ký lịch học / Lớp muốn tham gia (#07, #10, #17)",
          subtitle: "What days and times can you join / attend courses / classes?",
          wordLimit: { min: 20, max: 30, safeMin: 24, safeMax: 30 },
          skeleton: cleanText((quotes[1] || "").replace(/\s*\*\([^)]+\)\*$/, "")),
          practiceMarkup: cleanText(lichEx),
          practiceTarget: stripMdBold(lichEx),
          vi: lichVi,
          keywordTable: lichTable,
          appliedSets: [7, 10, 17],
        });
      } else {
        const mainEx = exMatches[0] ? exMatches[0][1].trim() : "";
        templates.push({
          id: `P2-${code}`,
          part: 2,
          code: `Khung ${code}`,
          title,
          subtitle: signMatch ? signMatch[1].replace(/`/g, "").trim() : "",
          wordLimit: { min: 20, max: 30, safeMin: 24, safeMax: 30 },
          skeleton: cleanText(quotes[0] || ""),
          practiceMarkup: cleanText(mainEx),
          practiceTarget: stripMdBold(mainEx),
          vi: viText,
          keywordTable,
          appliedSets,
        });
      }
    }
  }

  // --- PART 3: 3.1 to 3.5 ---
  const p3Sec = raw.match(/# PHẦN 3:.*?\n([\s\S]*?)\n# PHẦN 4:/);
  if (p3Sec) {
    const blocks = p3Sec[1].split(/\n(?=## KHUNG 3\.)/).filter((b) => b.trim().startsWith("## KHUNG 3."));
    for (const blk of blocks) {
      const hdr = blk.match(/^## KHUNG (3\.\d):\s*(.+)$/m);
      if (!hdr) continue;
      const code = hdr[1];
      const title = hdr[2].trim();
      const signMatch = blk.match(/\*\*Dấu hiệu nhận biết:\*\*\s*(.+)/);
      const setsMatch = blk.match(/#\d{2}/g) || [];
      const appliedSets = [...new Set(setsMatch.map((s) => Number(s.slice(1))))].sort((a, b) => a - b);
      const quoteMatch = blk.match(/### Khung tiếng Anh[^\n]*\n>\s*(.+)/);
      const viMatch = blk.match(/### Dịch nghĩa tiếng Việt\n>\s*(.+)/);
      const exMatch = blk.match(/- \*\*Ví dụ[^:]*:\*\*\s*(.+?)\s*\*\((\d+) từ\)\*/);
      const keywordTable = extractMarkdownTable(blk);

      templates.push({
        id: `P3-${code.replace(".", "_")}`,
        part: 3,
        code: `Khung ${code}`,
        title,
        subtitle: signMatch ? signMatch[1].replace(/`/g, "").trim() : "",
        wordLimit: { min: 30, max: 40, safeMin: 34, safeMax: 40 },
        skeleton: cleanText(quoteMatch ? quoteMatch[1] : ""),
        practiceMarkup: cleanText(exMatch ? exMatch[1] : ""),
        practiceTarget: exMatch ? stripMdBold(exMatch[1]) : "",
        vi: viMatch ? viMatch[1].replace(/\*\*/g, "").trim() : "",
        keywordTable,
        appliedSets,
      });
    }
  }

  // --- PART 4: 4 Scenarios x (Friend + Manager) = 8 Templates (100% PPTX Buổi 5+6) ---
  const p4Samples = {
    "1A": {
      markup: `Hi Nam,\n\nHow are you? I hope you're well. Have you read the email from the **Art Club** about **inviting an artist**? I'm over the moon because **it's a great chance to learn**. I think the club should **invite a local painter**. How about you? Drop me a line.\n\nLove,\nPhat.`,
    },
    "1B": {
      markup: `Dear Sir/Madam,\n\nI hope this email reaches you in the best health. My name is Nguyen The Phat, and I have been a member of the **Art Club** for 6 months. I am writing this email to express my feelings and suggestions about **the public art talk**.\n\nAccording to the last email, **our club plans to invite an artist to attract young and older members**. I felt over the moon because **this event can bring everyone together**.\n\nFirst of all, it would be better if the club could **invite a famous local painter** because **many people enjoy simple styles**. Secondly, I strongly believe that we should **choose daily art as the topic**, and it would be great if you could **add a short question time at the end**.\n\nI am looking forward to hearing from you if my recommendations are accepted.\n\nYours sincerely,\nNguyen The Phat.`,
    },
    "2A": {
      markup: `Hi Nam,\n\nHow are you? I hope you're well. Have you read the email from the **Cooking Club** about **canceling next week's classes**? I felt blue because **it's unfair to all members**. I think the club should **give us makeup classes later**. How about you? Drop me a line.\n\nLove,\nPhat.`,
    },
    "2B": {
      markup: `Dear Sir/Madam,\n\nI hope this email reaches you in the best health. My name is Nguyen The Phat, and I have been a member of the **Cooking Club** for 6 months. I am writing this email to express my feelings and suggestions about **canceling next week classes**.\n\nAccording to the last email, **all classes are canceled without refunds because the chef is away**. I felt down in the dumps because **members already paid full fees**.\n\nFirst of all, it would be better if the club could **keep our fees for makeup classes** because **members will not lose money**. Secondly, I strongly believe that we should **invite another chef to teach**, and it would be great if you could **inform us earlier next time**.\n\nI am looking forward to hearing from you if my recommendations are accepted.\n\nYours sincerely,\nNguyen The Phat.`,
    },
    "3A": {
      markup: `Hi Nam,\n\nHow are you? I hope you're well. Have you read the email from the **Outdoor Club** about **our summer trip**? I'm pumped up because **it'll be super fun**. I think the club should choose **the coast** instead of **the mountains**. How about you? Drop me a line.\n\nLove,\nPhat.`,
    },
    "3B": {
      markup: `Dear Sir/Madam,\n\nI hope this email reaches you in the best health. My name is Nguyen The Phat, and I have been a member of the **Outdoor Club** for 6 months. I am writing this email to express my feelings and suggestions about **our summer club trip**.\n\nAccording to the last email, **we are choosing between the mountains and the coast for all ages**. I felt very pleased because members can share their own views.\n\nFirst of all, it would be better if the club could choose **the coast** rather than **the mountains** because **flat beaches are safe for older members**. Secondly, I strongly believe that **young members can play beach football**, and it would be great if you could **add relaxing picnic spots**.\n\nI am looking forward to hearing from you if my recommendations are accepted.\n\nYours sincerely,\nNguyen The Phat.`,
    },
    "4A": {
      markup: `Hi Nam,\n\nHow are you? I hope you're well. Have you read the email from the **Community Club** about **supporting our projects**? I'm over the moon because **we can help local people**. I think the club should **organize a weekend cleanup day**. How about you? Drop me a line.\n\nLove,\nPhat.`,
    },
    "4B": {
      markup: `Dear Sir/Madam,\n\nI hope this email reaches you in the best health. My name is Nguyen The Phat, and I have been a member of the **Community Club** for 6 months. I am writing this email to express my feelings and suggestions about **supporting our club projects**.\n\nAccording to the last email, **our club needs active members and creative ideas for new activities**. I felt over the moon because **I want to support our community actively**.\n\nFirst of all, it would be better if the club could **organize a weekend cleanup day** because **students have free time then**. Secondly, I strongly believe that we should **launch online campaigns to collect ideas**, and it would be great if you could **give small thank-you gifts**.\n\nI am looking forward to hearing from you if my recommendations are accepted.\n\nYours sincerely,\nNguyen The Phat.`,
    },
  };

  const p4Sec = raw.match(/# PHẦN 4:.*?\n([\s\S]*?)\n# PHẦN 5:/);
  if (p4Sec) {
    const blocks = p4Sec[1].split(/\n(?=## KỊCH BẢN \d:)/).filter((b) => b.trim().startsWith("## KỊCH BẢN"));
    for (const blk of blocks) {
      const hdr = blk.match(/^## KỊCH BẢN (\d):\s*(.+)$/m);
      if (!hdr) continue;
      const kbNum = hdr[1];
      const kbTitle = hdr[2].trim();
      const appliedLine = blk.match(/\*\*Áp dụng cho \d+ đề:\*\*\s*(.+)/);
      const appliedSets = appliedLine
        ? [...new Set((appliedLine[1].match(/#\d{2}/g) || []).map((s) => Number(s.slice(1))))].sort((a, b) => a - b)
        : [];
      const keywordTable = extractMarkdownTable(blk);

      // Extract Friend (xA) and Manager (xB)
      for (const sub of ["A", "B"]) {
        const isFriend = sub === "A";
        const subRe = isFriend
          ? new RegExp(`### ${kbNum}A\\. Email cho bạn[^\\n]*\\n((?:>.*\\n)+)- \\*\\*Dịch tiếng Việt:\\*\\*\\s*\\*([\\s\\S]*?)\\*\\n`)
          : new RegExp(`### ${kbNum}B\\. Email cho quản lý[^\\n]*\\n((?:>.*\\n)+)- \\*\\*Dịch tiếng Việt:\\*\\*\\s*\\*([\\s\\S]*?)\\*\\n`);
        const mSub = blk.match(subRe);
        const skeleton = mSub
          ? mSub[1]
              .split("\n")
              .map((l) => l.replace(/^>\s?/, ""))
              .join("\n")
              .trim()
          : "";
        const vi = mSub ? mSub[2].replace(/\*\*/g, "").trim() : "";
        const key = `${kbNum}${sub}`;
        const sampleMarkup = p4Samples[key].markup;

        templates.push({
          id: `P4-KB${kbNum}-${isFriend ? "FRIEND" : "MANAGER"}`,
          part: isFriend ? "4-friend" : "4-manager",
          code: `KB ${kbNum} · ${isFriend ? "Email Bạn" : "Email Quản lý"}`,
          title: `Kịch bản ${kbNum}: ${kbTitle}`,
          subtitle: isFriend
            ? "Văn phong thân mật · 50–58 từ · Đủ 7 bước PPTX · CÓ viết tắt"
            : "Văn phong trang trọng · 135–150 từ · Đủ 6 bước PPTX · KHÔNG viết tắt",
          wordLimit: isFriend
            ? { min: 45, max: 60, safeMin: 50, safeMax: 58 }
            : { min: 120, max: 150, safeMin: 135, safeMax: 150 },
          skeleton: cleanText(skeleton),
          practiceMarkup: cleanText(sampleMarkup),
          practiceTarget: stripMdBold(sampleMarkup),
          vi,
          keywordTable,
          appliedSets,
        });
      }
    }
  }

  return templates;
}

function extractAllMarkdownTables(block) {
  const lines = block.split("\n");
  const tables = [];
  let rows = [];
  let inTable = false;
  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      inTable = true;
      if (/^\|[\s:|-]+\|$/.test(line.trim())) continue;
      const cells = line
        .trim()
        .slice(1, -1)
        .split("|")
        .map((c) => c.replace(/`/g, "").replace(/\*\*/g, "").trim());
      rows.push(cells);
    } else if (inTable) {
      tables.push(rows);
      rows = [];
      inTable = false;
    }
  }
  if (inTable && rows.length > 0) tables.push(rows);
  return tables;
}

function extractMarkdownTable(block) {
  return extractAllMarkdownTables(block)[0] || [];
}

// ------------------------------------------------------------
// 2. PARSE ORIGINAL 47 SETS PROMPTS from aptis_writing_full_47_sets.txt
// ------------------------------------------------------------
function parseOriginalPrompts(txtPath) {
  const raw = fs.readFileSync(txtPath, "utf-8").replace(/\r\n/g, "\n");
  const blocks = raw.split(/-{10,}\nCHỦ ĐỀ /).slice(1);
  const map = {};

  blocks.forEach((b, i) => {
    const id = i + 1;
    const headerLine = b.split("\n")[0].trim();
    const clubName = headerLine.replace(/^\d+:\s*/, "").trim();

    const m1 = b.match(/\[Part 1.*?\]([\s\S]*?)\[Part 2/);
    const m2 = b.match(/\[Part 2.*?\]([\s\S]*?)\[Part 3/);
    const m3 = b.match(/\[Part 3.*?\]([\s\S]*?)\[Part 4/);
    const m4 = b.match(/\[Part 4.*?\]([\s\S]*)/);

    const p1Questions = m1
      ? [...m1[1].matchAll(/^\d+\.\s*(.+)$/gm)].map((x) => x[1].trim())
      : [];
    const p2Prompt = m2
      ? m2[1]
          .trim()
          .split("\n")
          .map((l) => l.trim().replace(/^-\s*/, ""))
          .join(" ")
          .replace(/\s+/g, " ")
      : "";
    const p3Raw = m3 ? m3[1].trim() : "";
    const p3Questions = p3Raw
      .split(/\n(?=\d+\.\s)/)
      .map((q) => q.replace(/^\d+\.\s*/, "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const p4Raw = m4
      ? m4[1].replace(/={5,}[\s\S]*$/, "").trim()
      : "";

    // Split p4 notice vs friend/manager instructions cleanly
    const p4Lines = p4Raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    let noticeParts = [];
    let friendInstr = "";
    let managerInstr = "";
    let cur = "notice";
    for (const line of p4Lines) {
      if (line.startsWith("- Friend") || line.startsWith("- Write a short email")) {
        cur = "friend";
        friendInstr += (friendInstr ? " " : "") + line.replace(/^-\s*/, "");
      } else if (line.startsWith("- President") || line.startsWith("- Manager")) {
        cur = "manager";
        managerInstr += (managerInstr ? " " : "") + line.replace(/^-\s*/, "");
      } else {
        if (cur === "notice") noticeParts.push(line);
        else if (cur === "friend") friendInstr += " " + line;
        else managerInstr += " " + line;
      }
    }

    map[id] = {
      id,
      clubName,
      p1Questions,
      p2Prompt,
      p3Questions,
      p4Notice: noticeParts.join(" ").replace(/^Notice:\s*/i, "").trim(),
      p4FriendPrompt:
        friendInstr ||
        "Write an email to your friend (~50 words) about your feelings and what you plan to do.",
      p4ManagerPrompt:
        managerInstr ||
        "Write an email to the club manager/president (120-150 words) about your thoughts and suggestions.",
    };
  });

  return map;
}

// ------------------------------------------------------------
// 3. PARSE SOLVED SETS from 02_GIAI_DE_*.md .. 06_GIAI_DE_*.md
// ------------------------------------------------------------
function parseSolvedSets(writingDir, originalMap) {
  const mdFiles = fs
    .readdirSync(writingDir)
    .filter((f) => /^0[2-9]_GIAI_DE_.*\.md$/i.test(f))
    .sort();

  const sets = [];

  for (const fname of mdFiles) {
    const raw = fs.readFileSync(path.join(writingDir, fname), "utf-8").replace(/\r\n/g, "\n");
    const sections = raw.split(/^## ĐỀ #/m).slice(1);

    for (const sec of sections) {
      const mHdr = sec.match(/^(\d+):\s*(.+)$/m);
      if (!mHdr) continue;
      const id = Number(mHdr[1]);
      const title = mHdr[2].trim();
      const orig = originalMap[id] || {};

      const tagMatch = sec.match(/- \*\*Dạng áp dụng:\*\*\s*(.+)/);
      const appliedTags = tagMatch ? tagMatch[1].replace(/`/g, "").trim() : "";

      // Part 1
      const m1 = sec.match(/### Part 1.*?\n([\s\S]*?)\n### Part 2/);
      const p1 = [];
      if (m1) {
        const re1 = /^\d+\.\s+\*\(([^)]+)\)\*\s+\*\*(.+?)\*\*\s+\*\((\d+) từ\s*–\s*(.+?)\)\*$/gm;
        let mm;
        let idx = 0;
        while ((mm = re1.exec(m1[1])) !== null) {
          const cleanAns = stripMdBold(mm[2]);
          p1.push({
            question: cleanText(orig.p1Questions?.[idx] || mm[1]),
            answer: cleanAns,
            wordCount: countWords(cleanAns),
            vi: mm[4].trim(),
          });
          idx++;
        }
      }

      // Part 2
      const m2 = sec.match(/### Part 2(.*?)\n([\s\S]*?)\n### Part 3/);
      const p2Tag = m2 ? m2[1].replace(/[–—*]/g, "").replace(/\(20–30 từ\)/, "").trim() : "";
      const p2Q = m2 ? m2[2].match(/^>\s*(.+?)\s*\*\((\d+) từ\)\*$/m) : null;
      const p2Vi = m2 ? m2[2].match(/- \*Dịch:\*\s*(.+)/) : null;
      const p2Markup = cleanText(p2Q ? p2Q[1] : "");
      const p2 = {
        prompt: cleanText(orig.p2Prompt || ""),
        templateTag: p2Tag,
        answerMarkup: p2Markup,
        answer: stripMdBold(p2Markup),
        wordCount: countWords(stripMdBold(p2Markup)),
        vi: p2Vi ? p2Vi[1].trim() : "",
      };

      // Part 3
      const m3 = sec.match(/### Part 3.*?\n([\s\S]*?)\n### Part 4/);
      const p3 = [];
      if (m3) {
        const qBlocks = m3[1].trim().split(/\n(?=\d+\.\s+\*\()/);
        qBlocks.forEach((qb, idx) => {
          const hdr3 = qb.match(/^\d+\.\s+\*\((.+?)\)\*/);
          const ans3 = qb.match(/^\s*>\s*(.+?)\s*\*\((\d+) từ\)\*$/m);
          const vi3 = qb.match(/- \*Dịch:\*\s*(.+)/);
          const markup = cleanText(ans3 ? ans3[1] : "");
          const tagInfo = hdr3 ? hdr3[1] : "";
          const tplMatch = tagInfo.match(/Khung\s*3\.\d/);
          p3.push({
            question: cleanText(orig.p3Questions?.[idx] || tagInfo),
            templateTag: tplMatch ? tplMatch[0] : "",
            answerMarkup: markup,
            answer: stripMdBold(markup),
            wordCount: countWords(stripMdBold(markup)),
            vi: vi3 ? vi3[1].trim() : "",
          });
        });
      }

      // Part 4
      const m4 = sec.match(/### Part 4(.*?)\n([\s\S]*)/);
      const p4Hdr = m4 ? m4[1].replace(/[–—*]/g, "").trim() : "";
      const p4Body = m4 ? m4[2] : "";

      const m4F = p4Body.match(/- \*\*Email cho bạn.*?\n((?:  >.*\n)+)\s*- \*Dịch:\*\s*(.+)/);
      const m4M = p4Body.match(/- \*\*Email cho quản lý.*?\n((?:  >.*\n)+)\s*- \*Dịch:\*\s*(.+)/);

      const parseEmailBlock = (rawBlk) => {
        if (!rawBlk) return "";
        const joined = rawBlk
          .replace(/\s*\*\(\d+ từ\)\*/g, "")
          .split("\n")
          .map((l) => l.replace(/^\s*>\s?/, ""))
          .join("\n")
          .trim();
        return cleanText(joined);
      };

      const friendMarkup = parseEmailBlock(m4F ? m4F[1] : "");
      const managerMarkup = parseEmailBlock(m4M ? m4M[1] : "");

      const p4 = {
        scenarioTag: p4Hdr,
        notice: cleanText(orig.p4Notice || ""),
        friendPrompt: cleanText(orig.p4FriendPrompt || ""),
        managerPrompt: cleanText(orig.p4ManagerPrompt || ""),
        friend: {
          answerMarkup: friendMarkup,
          answer: stripMdBold(friendMarkup),
          wordCount: countWords(stripMdBold(friendMarkup)),
          vi: m4F ? m4F[2].trim() : "",
        },
        manager: {
          answerMarkup: managerMarkup,
          answer: stripMdBold(managerMarkup),
          wordCount: countWords(stripMdBold(managerMarkup)),
          vi: m4M ? m4M[2].trim() : "",
        },
      };

      sets.push({
        id,
        code: `#${String(id).padStart(2, "0")}`,
        title,
        sourceFile: fname,
        appliedTags,
        part1: p1,
        part2: p2,
        part3: p3,
        part4: p4,
      });
    }
  }

  sets.sort((a, b) => a.id - b.id);
  return sets;
}

// ------------------------------------------------------------
// RUN SYNC
// ------------------------------------------------------------
const templatesPath = path.join(WRITING_DIR, "01_BO_KHUNG_VAN_DUNG_CHUNG.md");
const origPath = path.join(WRITING_DIR, "aptis_writing_full_47_sets.txt");

if (!fs.existsSync(templatesPath)) {
  if (fs.existsSync(OUT_FILE)) {
    console.log("[sync-data] Bỏ qua đồng bộ .md (môi trường deploy), giữ nguyên src/data/aptisData.json.");
    process.exit(0);
  }
  console.error("Không tìm thấy file:", templatesPath);
  process.exit(1);
}

const templates = parseCoreTemplates(templatesPath);
const originalMap = fs.existsSync(origPath) ? parseOriginalPrompts(origPath) : {};
const sets = parseSolvedSets(WRITING_DIR, originalMap);

// Attach authentic English sample prompts + Vietnamese translations + exam clues to all Part 2-4 templates
const trPath = path.join(ROOT, "src", "data", "promptTranslations.json");
const trMap = fs.existsSync(trPath) ? JSON.parse(fs.readFileSync(trPath, "utf-8")) : {};
const setById = new Map(sets.map((s) => [s.id, s]));

const SAMPLE_PROMPT_SPEC = {
  "P2-2A": {
    setId: 2,
    kind: "p2",
    clues: "Why do you want to join / Why did you join / Why are you interested in / What is your reason for joining",
  },
  "P2-2B": {
    setId: 31,
    kind: "p2",
    clues: "When / Where / How often do you... / Do you usually... / What do you usually use ... for?",
  },
  "P2-2B-LICH": {
    setId: 7,
    kind: "p2",
    clues: "What days and times can you join / attend courses / classes suitable for you?",
  },
  "P2-2C": {
    setId: 14,
    kind: "p2",
    clues: "the last time you... / When was the last time... / recently visited (Quá khứ) · started recently (HTHT → HTĐ)",
  },
  "P2-2D": {
    setId: 1,
    kind: "p2",
    clues: "Tell me a... / Describe where you live / favorite... / Which ... do you like / recommend / most useful?",
  },
  "P3-3_1": {
    setId: 1,
    kind: "p3",
    idx: 1,
    clues: "give me some advice / What would you suggest? / Can you suggest? / tips / solutions / How can I...?",
  },
  "P3-3_2": {
    setId: 2,
    kind: "p3",
    idx: 2,
    clues: "Do you agree? / What is your opinion? / What do you think about this? / Is this a good idea? / Do you think...?",
  },
  "P3-3_3": {
    setId: 36,
    kind: "p3",
    idx: 1,
    clues: "Do you prefer A or B? / Should we A or B? / A or B, which do you prefer? / Some people like A, some prefer B",
  },
  "P3-3_4": {
    setId: 13,
    kind: "p3",
    idx: 1,
    clues: "Tell me about a time... / Can you remember the first time... / The last time... / memories / a bad time / a problem",
  },
  "P3-3_5": {
    setId: 2,
    kind: "p3",
    idx: 0,
    clues: "What about you? / When / Where / How often? / How do you feel about...? / Describe... / skills needed",
  },
  "P4-KB1-FRIEND": {
    setId: 1,
    kind: "p4f",
    clues: "invite an artist / hold an event / attract young and elderly members / lecture / exhibition / talk show",
  },
  "P4-KB1-MANAGER": {
    setId: 1,
    kind: "p4m",
    clues: "invite an artist / hold an event / attract young and elderly members / lecture / exhibition / talk show",
  },
  "P4-KB2-FRIEND": {
    setId: 10,
    kind: "p4f",
    clues: "canceled / rescheduled / fees won't be refunded / closed / complaints / cut costs / repair",
  },
  "P4-KB2-MANAGER": {
    setId: 10,
    kind: "p4m",
    clues: "canceled / rescheduled / fees won't be refunded / closed / complaints / cut costs / repair",
  },
  "P4-KB3-FRIEND": {
    setId: 25,
    kind: "p4f",
    clues: "two proposals / option 1 ... option 2 ... / OR / mountains or the coast / increase 50% or sponsorship",
  },
  "P4-KB3-MANAGER": {
    setId: 25,
    kind: "p4m",
    clues: "two proposals / option 1 ... option 2 ... / OR / mountains or the coast / increase 50% or sponsorship",
  },
  "P4-KB4-FRIEND": {
    setId: 8,
    kind: "p4f",
    clues: "volunteers / ongoing projects / creative ideas / improve / attract more members / encourage",
  },
  "P4-KB4-MANAGER": {
    setId: 8,
    kind: "p4m",
    clues: "volunteers / ongoing projects / creative ideas / improve / attract more members / encourage",
  },
};

for (const tpl of templates) {
  const spec = SAMPLE_PROMPT_SPEC[tpl.id];
  if (!spec) continue;
  const s = setById.get(spec.setId);
  if (!s) continue;

  const setRef = `Đề ${s.code} · ${s.title}${spec.kind === "p3" ? ` (Câu ${spec.idx + 1})` : ""}`;
  let promptEn = "";
  let noticeEn = "";
  if (spec.kind === "p2") {
    promptEn = s.part2.prompt;
  } else if (spec.kind === "p3") {
    promptEn = s.part3[spec.idx]?.question || "";
  } else if (spec.kind === "p4f") {
    noticeEn = s.part4.notice || "";
    promptEn = s.part4.friendPrompt || "";
  } else if (spec.kind === "p4m") {
    noticeEn = s.part4.notice || "";
    promptEn = s.part4.managerPrompt || "";
  }

  tpl.samplePrompt = {
    setRef,
    ...(noticeEn ? { noticeEn, noticeVi: trMap[noticeEn.trim()] || "" } : {}),
    promptEn,
    promptVi: trMap[promptEn.trim()] || "",
    clues: spec.clues,
  };
}

const payload = {
  generatedAt: new Date().toISOString(),
  stats: {
    totalTemplates: templates.length,
    totalPart1Questions: templates
      .filter((t) => t.part === 1)
      .reduce((acc, t) => acc + (t.p1Items?.length || 0), 0),
    totalSets: sets.length,
  },
  templates,
  sets,
};

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), "utf-8");

console.log(
  `[sync-data] OK -> ${payload.stats.totalTemplates} khung mẫu (${payload.stats.totalPart1Questions} câu Part 1) & ${payload.stats.totalSets} bộ đề -> ${path.relative(ROOT, OUT_FILE)}`
);
