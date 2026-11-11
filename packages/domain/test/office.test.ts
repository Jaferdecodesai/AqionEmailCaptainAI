import { describe, expect, it } from "vitest";
import { buildOfficeFile } from "../src/index";

describe("office files", () => {
  it("builds a pdf, a word document, and a spreadsheet from the same text", () => {
    const pdf = buildOfficeFile({ kind: "pdf", title: "Brief", text: "Please review" });
    const docx = buildOfficeFile({ kind: "docx", title: "Brief", text: "Please review" });
    const xlsx = buildOfficeFile({ kind: "xlsx", title: "Brief", text: "Please review" });
    expect(new TextDecoder().decode(pdf.bytes)).toContain("%PDF-1.4");
    expect(docx.bytes[0]).toBe(0x50);
    expect(docx.bytes[1]).toBe(0x4b);
    expect(xlsx.filename).toBe("Brief.xlsx");
    expect(xlsx.bytes[0]).toBe(0x50);
  });
});