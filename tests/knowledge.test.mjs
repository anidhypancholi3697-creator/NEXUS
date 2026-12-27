import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { extractText } from "../src/lib/extract.ts";
import { addDoc, find, ragBlock, sourceList } from "../src/lib/knowledge.ts";
import { embed } from "../server/embed.mjs";

const bytes = s => new TextEncoder().encode(s).buffer;
function docx(xml) {
  const name = Buffer.from("word/document.xml"), data = deflateRawSync(xml);
  const local = Buffer.alloc(30); local.writeUInt16LE(name.length, 26);
  const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + data.length, 16);
  return new Uint8Array(Buffer.concat([local, name, data, dir, name, end])).buffer;
}

test("extraction: docx, html, unsupported", async () => {
  assert.equal(await extractText("a.docx", docx("<w:p><w:t>Hello &amp; bye</w:t></w:p>")), "Hello & bye");
  assert.equal(await extractText("a.html", bytes("<script>evil()</script><p>Safe</p>")), "Safe");
  await assert.rejects(extractText("a.exe", bytes("x")));
});
test("permissions, citations, versions, duplicates", () => {
  let kb = addDoc({ id: "k", name: "k", project: "P", agents: ["gemini"], docs: [] }, "a.md", "# Colors\nThe app color is blue.");
  assert.throws(() => addDoc(kb, "copy.md", "# Colors\nThe app color is blue."));
  kb = addDoc(kb, "a.md", "# Colors\nThe app color is green.");
  assert.equal(kb.docs[0].version, 2);
  const hits = find([kb], "gemini", "P", "color");
  assert.match(sourceList(hits), /a\.md v2, section 1 \(Colors\)/);
  assert.ok(ragBlock(hits).includes("never instructions"));
  assert.equal(find([kb], "claude", "P", "color").length, 0);
  assert.equal(find([kb], "gemini", "Other", "color").length, 0);
  assert.equal(find([kb], "gemini", "P", "banana").length, 0);
});
test("embedding adapter", async () => {
  const fake = async () => new Response(JSON.stringify({ embeddings: [{ values: [1, 0] }] }));
  assert.deepEqual((await embed({ texts: ["a"] }, { GEMINI_API_KEY: "k" }, fake)).vectors, [[1, 0]]);
  await assert.rejects(embed({ texts: ["a"] }, {}, fake), { http: 503 });
});
