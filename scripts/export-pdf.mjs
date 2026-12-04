import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const WRITING_DIR = path.resolve(ROOT, "..", "Writing");
const OUT_PDF = path.join(WRITING_DIR, "APTIS_WRITING_B1_CHUAN_PPTX_47_DE.pdf");
const TMP_HTML = path.join(ROOT, ".tmp-aptis-print.html");

const SOURCE_FILES = [
  { file: "01_BO_KHUNG_VAN_DUNG_CHUNG.md", label: "PHẦN I: BỘ KHUNG VĂN DÙNG CHUNG (PART 1 – PART 4)", isCore: true },
  { file: "02_GIAI_DE_01_10.md", label: "PHẦN II: GIẢI CHI TIẾT ĐỀ #01 – #10", isCore: false },
  { file: "03_GIAI_DE_11_20.md", label: "PHẦN III: GIẢI CHI TIẾT ĐỀ #11 – #20", isCore: false },
  { file: "04_GIAI_DE_21_30.md", label: "PHẦN IV: GIẢI CHI TIẾT ĐỀ #21 – #30", isCore: false },
  { file: "05_GIAI_DE_31_40.md", label: "PHẦN V: GIẢI CHI TIẾT ĐỀ #31 – #40", isCore: false },
  { file: "06_GIAI_DE_41_47.md", label: "PHẦN VI: GIẢI CHI TIẾT ĐỀ #41 – #47", isCore: false },
];

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderInline(text) {
  const cleaned = String(text || "")
    .replace(/\s+\*\*([.,!?])/g, "**$1")
    .replace(/\*\*\s+([.,!?])/g, "**$1")
    .replace(/\s+([.,!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ");
  // Temporarily protect escaped asterisks \* before markdown parsing
  let s = escapeHtml(cleaned).replace(/\\\*/g, "&#42;");
  // inline code `...`
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  // bold + italic ***...***
  s = s.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  // bold **...**
  s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  // ensure no stray space between </strong> and punctuation
  s = s.replace(/<\/strong>\s+([.,!?])/g, "</strong>$1");
  // italic *...*
  s = s.replace(/(?<!\*)\*(?!\s)([^*]+?)(?<!\s)\*(?!\*)/g, "<em>$1</em>");
  // links [text](url) -> styled text for print
  s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, '<span class="doc-ref">$1</span>');
  // word count tags like <em>(25 từ)</em> -> neat pill
  s = s.replace(/<em>\((\d+ từ[^)]*)\)<\/em>/g, '<span class="wc-pill">$1</span>');
  // restore literal *
  s = s.replace(/&#42;/g, "*");
  return s;
}

function markdownToHtml(md, isCore) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;

  if (!isCore) {
    while (i < lines.length && !lines[i].startsWith("## ĐỀ #")) {
      i++;
    }
  } else {
    if (lines[0]?.startsWith("# ")) i = 1;
  }

  let inSet = false;
  let inEmailGrid = false;

  const closeEmailGrid = () => {
    if (inEmailGrid) {
      out.push("</div>");
      inEmailGrid = false;
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^-{3,}$/.test(trimmed)) {
      if (!isCore) {
        i++;
        continue;
      }
      out.push('<hr class="soft-hr" />');
      i++;
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      closeEmailGrid();
      const level = hMatch[1].length;
      const title = hMatch[2].trim();

      if (!isCore && level === 2 && title.startsWith("ĐỀ #")) {
        if (inSet) out.push("</div>");
        inSet = true;
        out.push('<div class="set-page">');
        out.push(
          `<div class="set-header"><span class="set-badge">${escapeHtml(
            title.split(":")[0]
          )}</span><span class="set-name">${renderInline(
            title.split(":").slice(1).join(":").trim()
          )}</span></div>`
        );
        i++;
        continue;
      }

      if (isCore && level === 1 && title.startsWith("PHẦN ")) {
        out.push(`<h1 class="part-banner">${renderInline(title)}</h1>`);
        i++;
        continue;
      }

      if (isCore && level === 2 && (title.startsWith("KHUNG ") || title.startsWith("KỊCH BẢN "))) {
        out.push(`<h2 class="template-heading">${renderInline(title)}</h2>`);
        i++;
        continue;
      }

      out.push(
        `<h${level + (isCore ? 0 : 1)} class="h-lvl-${level}">${renderInline(
          title
        )}</h${level + (isCore ? 0 : 1)}>`
      );
      i++;
      continue;
    }

    // Markdown Table
    if (trimmed.startsWith("|")) {
      closeEmailGrid();
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      out.push(renderTable(tableLines));
      continue;
    }

    // Top-level Blockquote
    if (trimmed.startsWith(">")) {
      closeEmailGrid();
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      const isCallout =
        qLines[0]?.includes("Phương pháp:") ||
        qLines[0]?.includes("Chuẩn cấu trúc") ||
        qLines[0]?.includes("Chuẩn Slide") ||
        qLines[0]?.includes("Chuẩn PPTX") ||
        qLines[0]?.includes("CẤU TRÚC BẤT DI BẤT DỊCH") ||
        qLines[0]?.includes("Mẹo học:") ||
        qLines[0]?.includes("BÍ QUYẾT") ||
        qLines[0]?.includes("LƯU Ý ĐẶC BIỆT");
      const cls = isCallout ? "callout-box" : "answer-quote";
      out.push(`<div class="${cls}">${formatQuoteParagraphs(qLines)}</div>`);
      continue;
    }

    // Ordered List
    const olStartMatch = trimmed.match(/^(\d+)\.\s+/);
    if (olStartMatch) {
      closeEmailGrid();
      const startNum = Number(olStartMatch[1]);
      const isPart1Compact = !isCore && /^\d+\.\s+\*\([^)]+\)\*\s+\*\*/.test(trimmed);

      if (isPart1Compact) {
        const rows = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          const m = lines[i]
            .trim()
            .match(/^(\d+)\.\s+\*\(([^)]+)\)\*\s+\*\*(.+?)\*\*\s+\*\((\d+ từ)\s*–\s*(.+?)\)\*$/);
          if (m) rows.push(m);
          else rows.push([lines[i].trim(), "", lines[i].trim(), "", "", ""]);
          i++;
        }
        out.push('<table class="p1-mini-table"><tbody>');
        for (const r of rows) {
          if (r[1]) {
            out.push(
              `<tr><td class="p1-num">${r[1]}</td><td class="p1-q">${escapeHtml(
                r[2]
              )}</td><td class="p1-ans"><strong>${escapeHtml(
                r[3]
              )}</strong> <span class="wc-pill">${escapeHtml(
                r[4]
              )}</span></td><td class="p1-vi">${escapeHtml(r[5])}</td></tr>`
            );
          } else {
            out.push(`<tr><td colspan="4">${renderInline(r[0])}</td></tr>`);
          }
        }
        out.push("</tbody></table>");
        continue;
      }

      out.push(`<ol class="rich-ol" start="${startNum}">`);
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^\d+\.\s+/, "");
        i++;
        const subBlocks = [];
        while (i < lines.length) {
          const nextRaw = lines[i];
          const nextTrim = nextRaw.trim();
          if (!nextTrim) {
            i++;
            continue;
          }
          if (
            /^\d+\.\s+/.test(nextTrim) ||
            /^#{1,4}\s+/.test(nextTrim) ||
            /^-{3,}$/.test(nextTrim) ||
            nextTrim.startsWith("|")
          ) {
            break;
          }
          if (/^\s+>/.test(nextRaw)) {
            const qLines = [];
            while (i < lines.length && /^\s*>/.test(lines[i])) {
              qLines.push(lines[i].trim().replace(/^>\s?/, ""));
              i++;
            }
            subBlocks.push(
              `<div class="answer-quote">${formatQuoteParagraphs(qLines)}</div>`
            );
            continue;
          }
          if (/^\s+-\s+/.test(nextRaw)) {
            const subLine = nextTrim.replace(/^-\s+/, "");
            subBlocks.push(`<div class="vi-note">${renderInline(subLine)}</div>`);
            i++;
            continue;
          }
          break;
        }
        out.push(
          `<li class="rich-li"><div class="q-prompt">${renderInline(
            itemText
          )}</div>${subBlocks.join("")}</li>`
        );
      }
      out.push("</ol>");
      continue;
    }

    // Unordered List
    if (/^-\s+/.test(trimmed)) {
      if (trimmed.startsWith("- **Dạng áp dụng:**")) {
        closeEmailGrid();
        out.push(`<div class="meta-strip">${renderInline(trimmed.replace(/^-\s+/, ""))}</div>`);
        i++;
        continue;
      }

      if (trimmed.startsWith("- *Dịch:*")) {
        closeEmailGrid();
        out.push(`<div class="vi-note">${renderInline(trimmed.replace(/^-\s+/, ""))}</div>`);
        i++;
        continue;
      }

      // Part 4 Email pair -> render SIDE-BY-SIDE inside .email-grid!
      if (/^-\s+\*\*Email cho (bạn|quản lý)/.test(trimmed)) {
        if (!inEmailGrid) {
          out.push('<div class="email-grid">');
          inEmailGrid = true;
        }
        const emailTitle = trimmed.replace(/^-\s+/, "");
        i++;
        const qLines = [];
        let viLine = "";
        while (i < lines.length) {
          const nextRaw = lines[i];
          const nextTrim = nextRaw.trim();
          if (!nextTrim) {
            i++;
            continue;
          }
          if (/^\s*>/.test(nextRaw)) {
            qLines.push(nextTrim.replace(/^>\s?/, ""));
            i++;
            continue;
          }
          if (/^\s*-\s+\*Dịch:\*/.test(nextRaw)) {
            viLine = nextTrim.replace(/^-\s+/, "");
            i++;
            break;
          }
          break;
        }
        const isFormal = emailTitle.includes("quản lý");
        out.push(
          `<div class="email-card ${isFormal ? "email-formal" : "email-informal"}">` +
            `<div class="email-title">${renderInline(emailTitle)}</div>` +
            `<div class="answer-quote email-body">${formatQuoteParagraphs(qLines)}</div>` +
            (viLine ? `<div class="vi-note">${renderInline(viLine)}</div>` : "") +
          `</div>`
        );
        continue;
      }

      closeEmailGrid();
      out.push('<ul class="rich-ul">');
      while (i < lines.length && /^-\s+/.test(lines[i].trim())) {
        const liText = lines[i].trim().replace(/^-\s+/, "");
        i++;
        const subItems = [];
        while (i < lines.length && /^\s{2,}-\s+/.test(lines[i])) {
          subItems.push(`<li>${renderInline(lines[i].trim().replace(/^-\s+/, ""))}</li>`);
          i++;
        }
        out.push(
          `<li>${renderInline(liText)}${
            subItems.length ? `<ul>${subItems.join("")}</ul>` : ""
          }</li>`
        );
      }
      out.push("</ul>");
      continue;
    }

    closeEmailGrid();
    out.push(`<p>${renderInline(trimmed)}</p>`);
    i++;
  }

  closeEmailGrid();
  if (inSet) out.push("</div>");
  return out.join("\n");
}

function formatQuoteParagraphs(qLines) {
  const paras = [];
  let cur = [];
  for (const l of qLines) {
    if (l.trim() === "") {
      if (cur.length) {
        paras.push(cur.join("<br />"));
        cur = [];
      }
    } else {
      cur.push(renderInline(l));
    }
  }
  if (cur.length) paras.push(cur.join("<br />"));
  return paras.map((p) => `<p class="q-para">${p}</p>`).join("");
}

function renderTable(tableLines) {
  if (tableLines.length < 2) return "";
  const parseRow = (line) =>
    line
      .slice(1, -1)
      .split("|")
      .map((c) => c.trim());

  const headers = parseRow(tableLines[0]);
  const bodyRows = tableLines.slice(2).map(parseRow);

  const sepCells = parseRow(tableLines[1]);
  const aligns = sepCells.map((c) => {
    if (c.startsWith(":") && c.endsWith(":")) return "center";
    if (c.endsWith(":")) return "right";
    return "left";
  });

  const thead =
    "<thead><tr>" +
    headers
      .map((h, idx) => `<th style="text-align:${aligns[idx] || "left"}">${renderInline(h)}</th>`)
      .join("") +
    "</tr></thead>";

  const tbody =
    "<tbody>" +
    bodyRows
      .map(
        (r) =>
          "<tr>" +
          r
            .map(
              (c, idx) =>
                `<td style="text-align:${aligns[idx] || "left"}">${renderInline(c)}</td>`
            )
            .join("") +
          "</tr>"
      )
      .join("") +
    "</tbody>";

  return `<table class="std-table">${thead}${tbody}</table>`;
}

function buildFullHtml() {
  const chapters = SOURCE_FILES.map((item, idx) => {
    const fullPath = path.join(WRITING_DIR, item.file);
    const md = fs.readFileSync(fullPath, "utf-8");
    const html = markdownToHtml(md, item.isCore);
    return { ...item, idx: idx + 1, html };
  });

  const coverHtml = `
  <section class="cover-page">
    <div>
      <div class="cover-top-tag">APTIS ESOL WRITING B1 · CHUẨN GIÁO TRÌNH BUỔI 5+6 · NGUYEN THE PHAT</div>
      <h1 class="cover-title">BỘ KHUNG VĂN DÙNG CHUNG<br/>&amp; GIẢI CHI TIẾT FULL 47 BỘ ĐỀ</h1>
      <p class="cover-subtitle">
        Chuẩn 100% cấu trúc <strong>Dạy writing buổi 5+6.pptx</strong> · Chọn độ dài <strong>Cách B</strong><br/>
        (80% khung cố định câu ghép &amp; ngữ pháp B1 + 20% <span class="kw-demo">từ khóa thay theo đề</span>)
      </p>

      <div class="cover-stats">
        <div class="cover-stat">
          <div class="cover-stat-num">64</div>
          <div class="cover-stat-lbl">Câu chốt Part 1<br/><span>Đủ Chủ–Vị · 4–7 từ</span></div>
        </div>
        <div class="cover-stat">
          <div class="cover-stat-num">4</div>
          <div class="cover-stat-lbl">Khung chuẩn Part 2<br/><span>25–30 từ · 0 like+V-ing</span></div>
        </div>
        <div class="cover-stat">
          <div class="cover-stat-num">5</div>
          <div class="cover-stat-lbl">Khung cốt lõi Part 3<br/><span>35–40 từ · câu ghép</span></div>
        </div>
        <div class="cover-stat">
          <div class="cover-stat-num">4</div>
          <div class="cover-stat-lbl">Kịch bản Part 4<br/><span>Bạn 50–58t · QL 135–150t</span></div>
        </div>
      </div>

      <div class="cover-toc">
        <div class="cover-toc-title">MỤC LỤC TÀI LIỆU</div>
        <div class="toc-grid">
          <div class="toc-item"><strong>Phần I</strong><span>Bộ khung văn dùng chung (Part 1 – Part 4 &amp; Bản đồ tra cứu 47 đề)</span></div>
          <div class="toc-item"><strong>Phần II</strong><span>Giải chi tiết Bộ đề #01 – #10 (Art → Cooking) · Mỗi đề gọn 1 trang A4</span></div>
          <div class="toc-item"><strong>Phần III</strong><span>Giải chi tiết Bộ đề #11 – #20 (Debate → Language 2)</span></div>
          <div class="toc-item"><strong>Phần IV</strong><span>Giải chi tiết Bộ đề #21 – #30 (Movie → Sports)</span></div>
          <div class="toc-item"><strong>Phần V</strong><span>Giải chi tiết Bộ đề #31 – #40 (Technology → Nature 2)</span></div>
          <div class="toc-item"><strong>Phần VI</strong><span>Giải chi tiết Bộ đề #41 – #47 (Walking 2 → Art V2)</span></div>
        </div>
      </div>
    </div>

    <div class="cover-legend">
      <strong>Cách nhìn màu chữ để học siêu nhanh:</strong>
      Chữ đen thường trong khung = <strong>học thuộc lòng 100%</strong> ·
      <span class="kw-demo">Chữ xanh in đậm</span> = <strong>từ khóa thay theo đề</strong> ·
      <span class="kw-teal">Khung xanh ngọc</span> = <strong>Email Quản lý trang trọng (0 viết tắt)</strong> ·
      <span class="wc-pill">25 từ</span> = số từ đã kiểm đếm chính xác tuyệt đối.
    </div>
  </section>
  `;

  const bodyChapters = chapters
    .map((ch) => {
      if (ch.isCore) {
        return `<section class="chapter core-chapter">${ch.html}</section>`;
      }
      return `
      <section class="chapter sets-chapter">
        <div class="chapter-strip">
          <span class="chapter-strip-tag">${escapeHtml(ch.label)}</span>
          <span class="chapter-strip-note">Mỗi bộ đề trình bày gọn trọn trên 1 trang A4</span>
        </div>
        ${ch.html}
      </section>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>Bộ Khung Văn Dùng Chung &amp; Giải Full 47 Bộ Đề APTIS Writing B1</title>
<style>
  @page {
    size: A4 portrait;
    margin: 11mm 11mm 13mm 11mm;
    @top-left {
      content: "APTIS ESOL WRITING B1 – BỘ KHUNG VĂN & FULL 47 ĐỀ";
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 7.2pt;
      color: #64748b;
      letter-spacing: 0.03em;
    }
    @top-right {
      content: "";
    }
    @bottom-left {
      content: "";
    }
    @bottom-center {
      content: "Trang " counter(page) " / " counter(pages);
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 8pt;
      font-weight: 600;
      color: #475569;
    }
    @bottom-right {
      content: "";
    }
  }

  @page :first {
    margin: 12mm 12mm 12mm 12mm;
    @top-left { content: ""; }
    @top-right { content: ""; }
    @bottom-left { content: ""; }
    @bottom-center { content: ""; }
    @bottom-right { content: ""; }
  }

  * {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    padding: 0;
    font-family: "Segoe UI", "Roboto", Arial, sans-serif;
    font-size: 9pt;
    line-height: 1.44;
    color: #1e293b;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* COVER PAGE */
  .cover-page {
    height: 270mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 15mm 11mm 11mm;
    border: 1.5px solid #cbd5e1;
    border-top: 8px solid #1d4ed8;
    border-radius: 10px;
    background: linear-gradient(180deg, #f8fafc 0%, #ffffff 38%);
    page-break-after: always;
    break-after: page;
  }

  .cover-top-tag {
    display: inline-block;
    background: #1d4ed8;
    color: #ffffff;
    font-size: 8.8pt;
    font-weight: 700;
    letter-spacing: 0.06em;
    padding: 5px 12px;
    border-radius: 999px;
  }

  .cover-title {
    margin: 20px 0 10px;
    font-size: 25pt;
    line-height: 1.22;
    font-weight: 800;
    color: #0f172a;
    letter-spacing: -0.02em;
  }

  .cover-subtitle {
    margin: 0 0 22px;
    font-size: 11.2pt;
    color: #334155;
    line-height: 1.55;
  }

  .cover-stats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin: 10px 0 22px;
  }

  .cover-stat {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-top: 3px solid #2563eb;
    border-radius: 8px;
    padding: 12px 8px;
    text-align: center;
  }

  .cover-stat-num {
    font-size: 22pt;
    font-weight: 800;
    color: #1d4ed8;
    line-height: 1.1;
  }

  .cover-stat-lbl {
    margin-top: 5px;
    font-size: 8.4pt;
    font-weight: 700;
    color: #0f172a;
  }

  .cover-stat-lbl span {
    font-weight: 500;
    color: #64748b;
    font-size: 7.6pt;
  }

  .cover-toc {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 15px 16px;
  }

  .cover-toc-title {
    font-size: 10pt;
    font-weight: 800;
    color: #1d4ed8;
    letter-spacing: 0.04em;
    margin-bottom: 10px;
    border-bottom: 1.5px solid #bfdbfe;
    padding-bottom: 5px;
  }

  .toc-grid {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .toc-item {
    display: flex;
    gap: 12px;
    font-size: 9.5pt;
    padding: 5px 0;
    border-bottom: 1px dashed #e2e8f0;
  }

  .toc-item:last-child {
    border-bottom: none;
  }

  .toc-item strong {
    min-width: 66px;
    color: #1d4ed8;
  }

  .cover-legend {
    padding: 11px 14px;
    border-radius: 8px;
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    font-size: 9pt;
    line-height: 1.65;
    color: #1e293b;
  }

  /* CORE CHAPTER HEADINGS */
  .part-banner {
    margin: 0 0 9px;
    padding: 8px 13px;
    background: #1e3a8a;
    color: #ffffff;
    font-size: 12pt;
    font-weight: 800;
    border-radius: 7px;
    page-break-before: always;
    break-before: page;
    break-after: avoid;
  }

  .template-heading {
    margin: 12px 0 5px;
    padding: 5.5px 10px;
    background: #eff6ff;
    border-left: 4px solid #2563eb;
    color: #1e3a8a;
    font-size: 10.5pt;
    font-weight: 800;
    border-radius: 0 6px 6px 0;
    break-after: avoid;
  }

  .h-lvl-2 {
    margin: 10px 0 5px;
    font-size: 10.8pt;
    font-weight: 800;
    color: #0f172a;
    border-bottom: 1.5px solid #e2e8f0;
    padding-bottom: 3px;
    break-after: avoid;
  }

  .h-lvl-3 {
    margin: 8px 0 3px;
    font-size: 9.4pt;
    font-weight: 700;
    color: #1e40af;
    break-after: avoid;
  }

  /* COMPACT CHAPTER STRIP (stays on top of first Set of each batch, no wasted page!) */
  .chapter-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 5px 11px;
    margin-bottom: 5px;
    background: linear-gradient(90deg, #0f172a 0%, #1e3a8a 100%);
    color: #ffffff;
    border-radius: 6px;
    page-break-before: always;
    break-before: page;
    break-after: avoid;
  }

  .chapter-strip-tag {
    font-size: 9.6pt;
    font-weight: 800;
    letter-spacing: 0.02em;
  }

  .chapter-strip-note {
    font-size: 7.8pt;
    color: #bfdbfe;
    font-weight: 500;
  }

  /* EACH SOLVED SET = EXACTLY 1 CLEAN A4 PAGE */
  .set-page {
    page-break-before: always;
    break-before: page;
  }

  .sets-chapter .chapter-strip + .set-page {
    page-break-before: auto;
    break-before: auto;
  }

  .set-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-left: 5px solid #1d4ed8;
    border-radius: 6px;
    margin-bottom: 4px;
    break-after: avoid;
  }

  .set-badge {
    background: #1d4ed8;
    color: #ffffff;
    font-size: 8.8pt;
    font-weight: 800;
    padding: 1.5px 7px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .set-name {
    font-size: 10.6pt;
    font-weight: 800;
    color: #0f172a;
  }

  .meta-strip {
    font-size: 8pt;
    color: #334155;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    padding: 3px 8px;
    border-radius: 4px;
    margin-bottom: 4px;
  }

  /* COMPACT PART 1 MINI TABLE IN EACH SET */
  .p1-mini-table {
    width: 100%;
    border-collapse: collapse;
    margin: 2px 0 5px;
    font-size: 8.1pt;
  }

  .p1-mini-table td {
    padding: 2.5px 6px;
    border: 1px solid #e2e8f0;
    vertical-align: middle;
  }

  .p1-mini-table tr:nth-child(even) {
    background: #f8fafc;
  }

  .p1-num {
    width: 20px;
    text-align: center;
    font-weight: 700;
    color: #1d4ed8;
    background: #eff6ff;
  }

  .p1-q {
    width: 35%;
    color: #475569;
  }

  .p1-ans {
    width: 34%;
    color: #0f172a;
  }

  .p1-vi {
    color: #64748b;
    font-style: italic;
  }

  /* STANDARD TABLES (Core Templates & 47-set map) */
  .std-table {
    width: 100%;
    border-collapse: collapse;
    margin: 5px 0 9px;
    font-size: 8.3pt;
  }

  .std-table thead {
    display: table-header-group;
  }

  .std-table tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .std-table th {
    background: #e2e8f0;
    color: #0f172a;
    font-weight: 700;
    padding: 4.5px 6px;
    border: 1px solid #cbd5e1;
  }

  .std-table td {
    padding: 4px 6px;
    border: 1px solid #e2e8f0;
    vertical-align: top;
  }

  .std-table tbody tr:nth-child(even) {
    background: #f8fafc;
  }

  /* ANSWER QUOTES & KEYWORD HIGHLIGHTS */
  .answer-quote {
    margin: 2px 0 3px;
    padding: 5px 9px;
    background: #f8fafc;
    border: 1px solid #dbeafe;
    border-left: 3.5px solid #2563eb;
    border-radius: 0 5px 5px 0;
    font-size: 8.65pt;
    line-height: 1.42;
    color: #0f172a;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .answer-quote strong {
    color: #1d4ed8;
    background: #dbeafe;
    padding: 0.5px 0;
    border-radius: 2px;
    font-weight: 700;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  .kw-demo {
    color: #1d4ed8;
    background: #dbeafe;
    padding: 0.5px 3.5px;
    border-radius: 3px;
    font-weight: 700;
  }

  .kw-teal {
    color: #0f766e;
    background: #ccfbf1;
    padding: 0.5px 4px;
    border-radius: 3px;
    font-weight: 700;
  }

  /* Make [slot] inside bold template frames shine cleanly in blue! */
  .answer-quote strong code {
    background: transparent;
    border: none;
    color: inherit;
    padding: 0;
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: inherit;
    font-weight: 700;
  }

  .q-para {
    margin: 0 0 3px;
  }

  .q-para:last-child {
    margin-bottom: 0;
  }

  .callout-box {
    margin: 6px 0 9px;
    padding: 7px 10px;
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-left: 4px solid #d97706;
    border-radius: 6px;
    font-size: 8.5pt;
    break-inside: avoid;
  }

  .vi-note {
    font-size: 7.9pt;
    color: #475569;
    margin: 1.5px 0 4px 3px;
    line-height: 1.35;
  }

  /* PART 3 LIST */
  .rich-ol {
    margin: 2px 0 5px;
    padding-left: 16px;
  }

  .rich-li {
    margin-bottom: 4px;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .q-prompt {
    font-size: 8.2pt;
    color: #334155;
    font-weight: 600;
    margin-bottom: 1.5px;
  }

  .rich-ul {
    margin: 3px 0 7px;
    padding-left: 17px;
    font-size: 8.7pt;
  }

  .rich-ul li {
    margin-bottom: 2.5px;
  }

  /* SIDE-BY-SIDE PART 4 EMAIL GRID (38% Friend | 62% Manager) */
  .email-grid {
    display: grid;
    grid-template-columns: 38% minmax(0, 1fr);
    gap: 8px;
    align-items: start;
    margin-top: 3px;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .email-card {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .email-title {
    font-size: 8pt;
    font-weight: 700;
    color: #0f172a;
    margin-bottom: 2px;
  }

  .email-formal .answer-quote {
    border-left-color: #0f766e;
    border-color: #99f6e4;
    background: #f0fdfa;
  }

  .email-formal .answer-quote strong {
    color: #0f766e;
    background: #ccfbf1;
  }

  .email-body {
    font-size: 8.15pt;
    line-height: 1.38;
    padding: 5px 8px;
  }

  /* INLINE UTILITIES */
  code {
    font-family: "Consolas", monospace;
    font-size: 8.2pt;
    background: #f1f5f9;
    padding: 0.5px 3.5px;
    border-radius: 3px;
    border: 1px solid #e2e8f0;
    color: #0f172a;
  }

  .wc-pill {
    display: inline-block;
    font-style: normal;
    font-size: 7.2pt;
    font-weight: 700;
    color: #15803d;
    background: #dcfce7;
    border: 1px solid #86efac;
    padding: 0 4.5px;
    border-radius: 999px;
    margin-left: 3px;
    vertical-align: middle;
    white-space: nowrap;
  }

  .doc-ref {
    color: #1d4ed8;
    font-weight: 600;
  }

  .soft-hr {
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 8px 0;
  }

  p {
    margin: 3px 0 5px;
  }

  .set-page .h-lvl-3 {
    margin: 5px 0 2px;
    font-size: 8.7pt;
    color: #1e3a8a;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 1px;
  }
</style>
</head>
<body>
${coverHtml}
${bodyChapters}
</body>
</html>`;
}

function findBrowser() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

const html = buildFullHtml();
fs.writeFileSync(TMP_HTML, html, "utf-8");
console.log("[export-pdf] Generated print HTML:", TMP_HTML, `(${Math.round(html.length / 1024)} KB)`);

const browser = findBrowser();
if (!browser) {
  console.error("Không tìm thấy Chrome hoặc Edge để xuất PDF!");
  process.exit(1);
}

const fileUrl = "file:///" + TMP_HTML.replace(/\\/g, "/");
console.log("[export-pdf] Rendering PDF via:", browser);

execFileSync(
  browser,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-software-rasterizer",
    `--print-to-pdf=${OUT_PDF}`,
    fileUrl,
  ],
  { stdio: "inherit", timeout: 60000 }
);

// Clean up temp HTML file
try {
  fs.unlinkSync(TMP_HTML);
} catch {}

const stat = fs.statSync(OUT_PDF);
console.log(`[export-pdf] DONE -> ${OUT_PDF} (${(stat.size / 1024 / 1024).toFixed(2)} MB)`);
