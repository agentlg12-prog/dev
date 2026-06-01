// Preview launcher: ensures vite runs with its own folder as cwd so that
// PostCSS/Tailwind resolve tailwind.config.ts and relative `content` globs
// correctly, even when node is spawned from a parent directory.
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
process.chdir(here);

const viteEntry = pathToFileURL(
  join(here, "node_modules", "vite", "dist", "node", "index.js")
).href;

const { createServer } = await import(viteEntry);
const server = await createServer();
await server.listen();
server.printUrls();
