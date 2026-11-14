import { handleJsonPost } from "@/server/http/json-route";
import { PdfRequestSchema, pdfResponse } from "@/server/pdf/render-cv-pdf";

export const POST = handleJsonPost({
  schema: PdfRequestSchema,
  maxBytes: 1_000_000,
  failureCode: "pdf_failed",
  handle: pdfResponse,
});
