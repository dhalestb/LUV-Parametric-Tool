// Digital master. Preview and thumbnail sizes are generated independently.
const maxWidth = 7407;
const pixelBudget = maxWidth * 2160;

function isPdf(file: Blob, name = "") {
  return file.type.includes("pdf") || name.toLowerCase().endsWith(".pdf");
}

async function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function imageToWebp(file: Blob, preserveSize = false): Promise<Blob> {
  if (file.type === "image/webp") return file;
  const bitmap = await createImageBitmap(file);
  const scale = preserveSize ? 1 : Math.min(1, maxWidth / bitmap.width, Math.sqrt(pixelBudget / Math.max(1, bitmap.width * bitmap.height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the slide image.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = await canvasBlob(canvas, "image/webp", preserveSize ? 1 : 0.96);
    if (image?.type !== 'image/webp') throw new Error("Could not encode this slide as WebP.");
    return image;
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}

/** Replace a presentation PDF or PNG with one WebP image. WebP files are returned unchanged. */
export async function lightenBoardFile(file: Blob, name = ""): Promise<Blob> {
  if (!isPdf(file, name)) return imageToWebp(file);
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: HTMLCanvasElement[] = [];
  try {
    let naturalWidth = 1;
    let naturalHeight = 0;
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const viewport = (await pdf.getPage(number)).getViewport({ scale: 1 });
      naturalWidth = Math.max(naturalWidth, viewport.width);
      naturalHeight += viewport.height;
    }
    const scale = Math.min(maxWidth / naturalWidth, Math.sqrt(pixelBudget / Math.max(1, naturalWidth * naturalHeight)));
    let outputWidth = 1;
    let outputHeight = 0;
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare the slide image.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      page.cleanup();
      pages.push(canvas);
      outputWidth = Math.max(outputWidth, canvas.width);
      outputHeight += canvas.height;
    }
    const output = document.createElement("canvas");
    output.width = outputWidth;
    output.height = Math.max(1, outputHeight);
    const context = output.getContext("2d");
    if (!context) throw new Error("Could not prepare the slide image.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, output.width, output.height);
    let top = 0;
    for (const page of pages) {
      context.drawImage(page, 0, top);
      top += page.height;
      page.width = 0;
      page.height = 0;
    }
    const image = await canvasBlob(output, "image/webp", 0.96);
    output.width = 0;
    output.height = 0;
    if (image?.type !== 'image/webp') throw new Error("Could not encode this PDF as WebP.");
    return image;
  } finally {
    await pdf.destroy();
  }
}
