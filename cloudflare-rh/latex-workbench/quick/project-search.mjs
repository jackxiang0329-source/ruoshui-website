// Bounded, local-only literal search across the current TeX project.
// The active editor buffer wins over its last saved byte snapshot.
export const PROJECT_SEARCH_MAX_FILE_BYTES = 1024 * 1024;
export const PROJECT_SEARCH_MAX_TOTAL_BYTES = 16 * 1024 * 1024;
export const PROJECT_SEARCH_MAX_RESULTS = 500;
const TEXT_FILE = /\\.(?:tex|ltx|cls|sty|bib|bst|tikz|txt|md|csv|cfg|def|clo|ldf|bbx|cbx|lbx|dbx)$/i;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", {fatal: true});

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&");
}

export function searchProject(files, activePath, activeText, rawQuery) {
  if (!(files instanceof Map)) throw Error("工程搜索数据无效");
  const query = String(rawQuery ?? "").trim();
  if (!query || query.length > 120 || /[\\u0000-\\u001f\\u007f]/u.test(query)) {
    throw Error("请输入 1—120 个不含换行或控制字符的搜索内容");
  }

  const pattern = new RegExp(escapeRegExp(query), "giu");
  const results = [];
  let scannedFiles = 0, scannedBytes = 0, skippedFiles = 0, truncated = false;
  const rows = [...files].sort(([a], [b]) => a.localeCompare(b));

  for (const [path, bytes] of rows) {
    if (!TEXT_FILE.test(path)) continue;
    let source, size;
    if (path === activePath) {
      source = String(activeText ?? "");
      size = encoder.encode(source).byteLength;
    } else {
      if (!(bytes instanceof Uint8Array)) { skippedFiles++; continue; }
      size = bytes.byteLength;
      if (size > PROJECT_SEARCH_MAX_FILE_BYTES || scannedBytes + size > PROJECT_SEARCH_MAX_TOTAL_BYTES) {
        skippedFiles++;
        continue;
      }
      try { source = decoder.decode(bytes); }
      catch { skippedFiles++; continue; }
    }
    if (size > PROJECT_SEARCH_MAX_FILE_BYTES || scannedBytes + size > PROJECT_SEARCH_MAX_TOTAL_BYTES) {
      skippedFiles++;
      continue;
    }
    scannedBytes += size;
    scannedFiles++;

    let lineNumber = 1, lineStart = 0;
    while (lineStart <= source.length) {
      const newline = source.indexOf("\\n", lineStart);
      const lineEnd = newline < 0 ? source.length : newline;
      const rawLine = source.slice(lineStart, lineEnd);
      const line = rawLine.endsWith("\\r") ? rawLine.slice(0, -1) : rawLine;
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(line)) !== null) {
        if (results.length >= PROJECT_SEARCH_MAX_RESULTS) {
          truncated = true;
          break;
        }
        const start = Math.max(0, match.index - 56);
        const end = Math.min(line.length, match.index + match[0].length + 96);
        results.push({
          path,
          line: lineNumber,
          column: match.index + 1,
          offset: lineStart + match.index,
          matchLength: match[0].length,
          excerpt: (start ? "…" : "") + line.slice(start, end) + (end < line.length ? "…" : "")
        });
      }
      if (truncated || newline < 0) break;
      lineStart = newline + 1;
      lineNumber++;
    }
    if (truncated) break;
  }

  return {results, scannedFiles, scannedBytes, skippedFiles, truncated};
}
