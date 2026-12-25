export type Reviewed = {
  pages: string[];
  format: "PDF" | "PDF with OCR" | "Image OCR" | "Text";
};
export const maxChars = 60000;
export const maxPages = 12;

export function checkText(pages: string[]) {
  if (
    pages.length > maxPages ||
    pages.reduce((n, p) => n + p.length, 0) > maxChars
  )
    throw Error("Use at most 12 pages and 60,000 characters.");
  if (pages.some((p) => p.includes("\0")))
    throw Error("Only plain text is supported.");
  if (!pages.some((p) => p.trim()))
    throw Error("No text found. Try a clearer scan or paste text.");
}
export function extract(pages: string[]) {
  const dates = new Map<string, number>();
  const refs = new Map<string, number>();
  const words = new Map<string, number>();
  const sentences: { text: string; page: number; terms: string[] }[] = [];
  const skip = new Set(
    "with this that between their from have what into there when where your were which been they will should about only later after would these".split(
      " ",
    ),
  );
  for (const [i, page] of pages.entries()) {
    for (const hit of page.matchAll(
      /\b(?:\d{4}-\d\d-\d\d|\d{1,2}[/.]\d{1,2}[/.]\d{2,4}|\d{1,2} [A-Za-z]{3,9} \d{4})\b/g,
    ))
      if (!dates.has(hit[0])) dates.set(hit[0], i);
    for (const hit of page.matchAll(
      /\b[A-Z]{2,10}[-/]\d{2,12}(?:[-/][A-Z0-9]{1,10})?\b/g,
    ))
      if (!refs.has(hit[0])) refs.set(hit[0], i);
    const terms = (s: string) =>
      (s.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => !skip.has(w));
    for (const word of terms(page)) words.set(word, (words.get(word) ?? 0) + 1);
    for (const raw of page.split(/(?<=[.!?])\s+|\n+/)) {
      const text = raw.trim().slice(0, 300);
      if (text.length >= 16)
        sentences.push({ text, page: i, terms: [...new Set(terms(text))] });
    }
  }
  // Score verbatim passages by recurring terms, without generating facts.
  const score = (terms: string[]) =>
    terms.reduce((n, w) => n + Math.log1p(words.get(w) ?? 0), 0) /
    Math.sqrt(1 + terms.length);
  const passages = sentences
    .map((s) => ({ ...s, score: score(s.terms) }))
    .sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const highlights = passages
    .filter((s) => {
      if (seen.has(s.text)) return false;
      seen.add(s.text);
      return true;
    })
    .slice(0, 3);
  return {
    highlights,
    dates: [...dates].slice(0, 12),
    refs: [...refs].slice(0, 12),
    keywords: [...words].sort((a, b) => b[1] - a[1]).slice(0, 6),
  };
}

// Reject oversized rasters before asking the browser to decode them.
export function imageBounds(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0,
    height = 0;
  if (
    bytes.length >= 24 &&
    v.getUint32(0) === 0x89504e47 &&
    v.getUint32(4) === 0x0d0a1a0a &&
    v.getUint32(12) === 0x49484452
  ) {
    width = v.getUint32(16);
    height = v.getUint32(20);
  } else if (bytes[0] === 255 && bytes[1] === 216) {
    let i = 2;
    while (i + 8 < bytes.length && bytes[i] === 255) {
      const marker = bytes[i + 1];
      if (marker === 255) {
        i++;
        continue;
      }
      if ([192, 193, 194].includes(marker)) {
        height = v.getUint16(i + 5);
        width = v.getUint16(i + 7);
        break;
      }
      const length = v.getUint16(i + 2);
      if (length < 2) break;
      i += 2 + length;
    }
  }
  if (
    !width ||
    !height ||
    Math.max(width, height) > 10000 ||
    width * height > 12_000_000
  )
    throw Error(
      "Use a valid PNG or JPEG up to 12 megapixels and 10,000 pixels per side.",
    );
}
