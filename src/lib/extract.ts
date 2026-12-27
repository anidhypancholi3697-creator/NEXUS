const MAX_XML = 5_000_000;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e) => ENTITIES[e]);

/** Reads word/document.xml out of a DOCX (zip). Size-capped against zip bombs. */
async function docxText(buf: ArrayBuffer): Promise<string> {
  const v = new DataView(buf);
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("DOCX file kharab hai.");
  let p = v.getUint32(end + 16, true);
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    if (new TextDecoder().decode(buf.slice(p + 46, p + 46 + n)) === "word/document.xml") {
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      let stream = new Blob([buf.slice(start, start + size)]).stream();
      if (method === 8) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
      const reader = stream.getReader(), decoder = new TextDecoder();
      let xml = "", total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > MAX_XML) throw new Error("DOCX bahut bada hai.");
        xml += decoder.decode(value, { stream: true });
      }
      return decode(xml.replace(/<\/w:p>/g, "\n").replace(/<w:tab\/>/g, " ").replace(/<[^>]+>/g, ""));
    }
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error("DOCX me text nahi mila.");
}

export async function extractText(name: string, buf: ArrayBuffer): Promise<string> {
  if (buf.byteLength > 2_000_000) throw new Error("File 2 MB se chhoti honi chahiye.");
  const ext = name.toLowerCase().split(".").pop();
  let text: string;
  if (ext === "docx") text = await docxText(buf);
  else if (["txt", "md", "csv", "json", "html", "htm"].includes(ext ?? "")) {
    text = new TextDecoder().decode(buf);
    if (ext === "json") text = JSON.stringify(JSON.parse(text), null, 1);
    if (ext?.startsWith("htm")) text = decode(text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<\/(p|div|h\d|li|tr)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""));
  } else throw new Error("Supported: DOCX, TXT, MD, CSV, JSON, HTML.");
  text = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new Error("File me text nahi mila.");
  if (text.length > 200_000) throw new Error("Text 200,000 characters se zyada hai.");
  return text;
}
