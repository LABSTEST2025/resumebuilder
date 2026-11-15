import { handleJsonPost } from "@/server/http/json-route";
import {
  PDF_FAILURE_CODE,
  PdfRequestSchema,
  pdfResponse,
} from "@/server/pdf/render-cv-pdf";

export const POST = handleJsonPost({
  schema: PdfRequestSchema,
  maxBytes: 1_000_000,
  failureCode: PDF_FAILURE_CODE,
  handle: pdfResponse,
});
