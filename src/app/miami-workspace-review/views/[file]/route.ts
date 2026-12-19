import { readFile } from "node:fs/promises";
import path from "node:path";

const views = path.join(process.cwd(), "reports/miami-workspace-review/views");
const image = /^(mixed|cascade|folded)(-(Northern|Southern)-(axon|plan|letters|cut))?\.png$/;

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (file === "index.html") {
    // Keep the standalone report usable on its own ports and link back to this app when embedded.
    const html = await readFile(path.join(views, file), "utf8");
    return new Response(html.replace("http://127.0.0.1:39518/experiment/", "/experiment/"), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  if (!image.test(file) && file !== "measures.json") return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await readFile(path.join(views, file))), {
    headers: { "Content-Type": file.endsWith(".png") ? "image/png" : "application/json" },
  });
}
