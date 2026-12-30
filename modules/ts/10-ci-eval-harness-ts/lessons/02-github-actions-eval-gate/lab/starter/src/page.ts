import { fileURLToPath } from "node:url";
import { build } from "esbuild";

export type Page = Map<string | undefined, { type: string; body: string }>;

const HTML = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Atlas Workspace</title>
<link rel="stylesheet" href="/page.css">
<div id="root"></div>
<script type="module" src="/main.js"></script>
</html>
`;

/** Makes one JavaScript file for the browser out of web/, and keeps it in memory. A framework such as Next.js does this for you. */
export async function buildPage(): Promise<Page> {
  const { outputFiles } = await build({
    entryPoints: ["main.tsx", "page.css"],
    absWorkingDir: fileURLToPath(new URL("../web", import.meta.url)),
    bundle: true, minify: true, write: false, outdir: ".", format: "esm", target: "es2022", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const file = (end: string) => outputFiles.find((one) => one.path.endsWith(end))!.text;
  return new Map([
    ["/", { type: "text/html; charset=utf-8", body: HTML }],
    ["/main.js", { type: "text/javascript; charset=utf-8", body: file("main.js") }],
    ["/page.css", { type: "text/css; charset=utf-8", body: file("page.css") }],
  ]);
}
