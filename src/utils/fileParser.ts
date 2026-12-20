import { LIMITS, clampText } from './validation.ts';

/**
 * Lightweight, safe PDF text-stream extractor for uncompressed text runs (BT...ET).
 * Avoids heavy binary parsing dependencies; returns a clear notice for scanned/compressed PDFs.
 */
export function extractPdfTextFromLatin1(rawPdf: string, maxLength: number = LIMITS.FILE_EXCERPT_MAX): string {
  const chunks: string[] = [];
  const btBlocks = rawPdf.match(/BT[\s\S]{0,40000}?ET/g) ?? [];

  for (const block of btBlocks) {
    const stringLiterals = block.match(/\((?:\\.|[^\\()])+\)/g) ?? [];
    for (const token of stringLiterals) {
      const inner = token
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, ' ')
        .replace(/\\t/g, ' ')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\')
        .replace(/[^\x20-\x7E\n]/g, ' ')
        .trim();
      if (inner) {
        chunks.push(inner);
      }
      if (chunks.join(' ').length >= maxLength) {
        break;
      }
    }
    if (chunks.join(' ').length >= maxLength) {
      break;
    }
  }

  return clampText(chunks.join(' ').replace(/[ \t]{2,}/g, ' ').trim(), maxLength);
}

export function isTextLikeFile(name: string, mimeType: string): boolean {
  return (
    mimeType.startsWith('text/') ||
    mimeType === 'application/json' ||
    /\.(md|txt|csv|json|ts|tsx|js|jsx|py|html|css|yml|yaml|sql|xml|log|sh)$/i.test(name)
  );
}

export function isPdfFile(name: string, mimeType: string): boolean {
  return mimeType === 'application/pdf' || /\.pdf$/i.test(name);
}

export async function extractFileExcerpt(file: File): Promise<string> {
  if (isTextLikeFile(file.name, file.type)) {
    const raw = await file.text();
    return clampText(raw, LIMITS.FILE_EXCERPT_MAX);
  }

  if (isPdfFile(file.name, file.type)) {
    const buffer = await file.arrayBuffer();
    // Read bounded prefix as Latin-1 to extract readable PDF text operators safely
    const slice = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 2 * 1024 * 1024));
    let latin1 = '';
    for (let i = 0; i < slice.length; i += 1) {
      latin1 += String.fromCharCode(slice[i]);
    }
    const extracted = extractPdfTextFromLatin1(latin1, LIMITS.FILE_EXCERPT_MAX);
    if (extracted.length >= 20) {
      return extracted;
    }
    return `PDF uploaded: ${file.name} (${file.size.toLocaleString()} bytes). This PDF uses compressed or scanned image streams; export or paste its text content as .txt/.md for inline AI analysis.`;
  }

  return `File metadata: ${file.name} (${file.type || 'application/octet-stream'}, ${file.size.toLocaleString()} bytes). Upload Markdown, text, CSV, JSON, source code, or text-based PDFs for inline analysis.`;
}
