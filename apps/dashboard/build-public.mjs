import { build } from "esbuild";
import { writeFile } from "node:fs/promises";
await build({
  entryPoints: ["workspace/public.tsx"],
  bundle: true,
  minify: true,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  outfile: "public-demo/app.js",
  legalComments: "eof",
});
await writeFile(
  "public-demo/index.html",
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>GamePulse · Synthetic analytics sandbox</title><link rel="stylesheet" href="./app.css">
</head><body><div id="app"><div class="gp boot" role="status"><div class="meter"><i></i><i></i><i></i><i></i><i></i></div>GamePulse</div></div><script src="./app.js" defer></script></body></html>`,
);
