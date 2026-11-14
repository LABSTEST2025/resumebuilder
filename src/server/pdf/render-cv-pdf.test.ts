import { describe, expect, it, vi } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import { createEmptyCv } from "../../domain/cv/empty";
import { Cv } from "../../domain/cv/schema";
import { CV_DOCUMENT_CSS } from "../../features/cv-document";
import {
  buildCvHtml,
  escapeHtml,
  pdfContentDisposition,
  pdfResponse,
  type PdfRequest,
} from "./render-cv-pdf";

const FONTS = {
  regular: "data:font/woff2;base64,AAAA",
  semibold: "data:font/woff2;base64,BBBB",
};

function fullCv(): Cv {
  return Cv.parse(cvFullJson);
}

describe("buildCvHtml", () => {
  it("embeds the fonts as data: URIs and references no external resource", () => {
    const html = buildCvHtml(fullCv(), FONTS);

    expect(html).toContain("src: url(data:font/woff2;base64,AAAA) format(\"woff2\")");
    expect(html).toContain("src: url(data:font/woff2;base64,BBBB) format(\"woff2\")");
    expect(html).not.toMatch(/(?:src|href)=["']?https?:/);
    expect(html).not.toContain("url(http");
    expect(html).toContain(CV_DOCUMENT_CSS.trim());
  });

  it("renders the shared document with the CV text escaped", () => {
    const cv = Cv.parse({
      ...fullCv(),
      personal: { ...fullCv().personal, fullName: "<script>alert(1)</script>" },
    });

    const html = buildCvHtml(cv, FONTS);

    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });

  it("renders an exported title from the PDF file name", () => {
    expect(buildCvHtml(fullCv(), FONTS)).toContain("<title>CV-Camille-Martin.pdf</title>");
    expect(buildCvHtml(createEmptyCv(), FONTS)).toContain("<title>CV.pdf</title>");
  });

  it("escapes every interpolated value", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  });
});

describe("pdfContentDisposition", () => {
  it("uses the §4.4 ASCII fallback and the UTF-8 file name", () => {
    expect(pdfContentDisposition(fullCv())).toBe(
      `attachment; filename="CV.pdf"; filename*=UTF-8''CV-Camille-Martin.pdf`,
    );
    expect(pdfContentDisposition(createEmptyCv())).toContain("filename*=UTF-8''CV.pdf");
  });

  it("percent-encodes accented names in the UTF-8 file name", () => {
    const cv = Cv.parse({
      ...fullCv(),
      personal: { ...fullCv().personal, fullName: "Élodie Dupont" },
    });

    expect(pdfContentDisposition(cv)).toContain(
      "filename*=UTF-8''CV-%C3%89lodie-Dupont.pdf",
    );
  });
});

describe("pdfResponse", () => {
  it("returns the rendered PDF with the attachment headers", async () => {
    const request: PdfRequest = { cv: fullCv() };
    const render = vi.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70]));

    const response = await pdfResponse(request, render);

    expect(render).toHaveBeenCalledWith(request.cv);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="CV.pdf"; filename*=UTF-8''CV-Camille-Martin.pdf`,
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([37, 80, 68, 70]),
    );
  });
});
