import { checkText, imageBounds, maxPages, type Reviewed } from "./analysis";
import type { Worker as OCR } from "tesseract.js";
import corePath from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import workerPath from "tesseract.js/dist/worker.min.js?url";

import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export async function readFile(
  file: File,
  signal: AbortSignal,
  status: (message: string) => void,
): Promise<Reviewed> {
  if (file.size > 10 * 1024 * 1024 || file.size === 0)
    throw Error("Choose a non-empty file up to 10 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  let worker: OCR | undefined;
  async function recognize(image: File | HTMLCanvasElement) {
    signal.throwIfAborted();
    if (!worker) {
      status("Loading the local English OCR model…");
      const { createWorker } = await import("tesseract.js");
      signal.throwIfAborted();
      worker = await createWorker("eng", 1, {
        langPath: import.meta.env.BASE_URL + "ocr",
        corePath,
        workerPath,
        workerBlobURL: false,
        cacheMethod: "none",
        errorHandler: () => {},
      });
    }
    signal.throwIfAborted();
    status("Recognizing English text…");
    const result = await worker.recognize(image);
    return result.data.text.trim();
  }
  let dispose: (() => Promise<void>) | undefined;
  const stop = () => {
    void worker?.terminate();
    void dispose?.();
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    const pages: string[] = [];
    let format: Reviewed["format"] = "Text";
    if (new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-") {
      format = "PDF";
      const pdf = await import("pdfjs-dist");
      pdf.GlobalWorkerOptions.workerSrc = pdfWorker;
      const task = pdf.getDocument({
        data: bytes,
        maxImageSize: 12_000_000,
        enableXfa: false,
        useWorkerFetch: false,
        useWasm: false,
        disableFontFace: true,
        stopAtErrors: true,
      });
      dispose = () => task.destroy();
      const doc = await task.promise;
      if (doc.numPages > maxPages)
        throw Error("Choose a PDF of up to 12 pages.");
      for (let i = 1; i <= doc.numPages; i++) {
        signal.throwIfAborted();
        status("Reading page " + i + " of " + doc.numPages + "…");
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        let text = content.items
          .map((x) => ("str" in x ? x.str + (x.hasEOL ? "\n" : " ") : ""))
          .join("")
          .trim();
        if (!text) {
          format = "PDF with OCR";
          const bounds = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({
            scale: Math.min(2.5, 2200 / Math.max(bounds.width, bounds.height)),
          });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await page.render({
            canvas,
            viewport,
            annotationMode: pdf.AnnotationMode.DISABLE,
          }).promise;
          text = await recognize(canvas);
          canvas.width = canvas.height = 0;
        }
        pages.push(text);
        page.cleanup();
      }
    } else if (/\.txt$/i.test(file.name)) {
      pages.push(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } else {
      imageBounds(bytes);
      format = "Image OCR";
      pages.push(await recognize(file));
    }
    checkText(pages);
    return { format, pages };
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
