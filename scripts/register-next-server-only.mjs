import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      const emptyModule = pathToFileURL(
        resolve(process.cwd(), "node_modules/next/dist/compiled/server-only/empty.js"),
      ).href;
      return nextResolve(emptyModule, context);
    }
    if (specifier.startsWith("@/")) {
      const basePath = resolve(process.cwd(), "src", specifier.slice(2));
      const candidates = extname(basePath)
        ? [basePath]
        : [".ts", ".tsx", ".js", ".mjs", ".json"].map((extension) => `${basePath}${extension}`);
      const targetPath = candidates.find((candidate) => existsSync(candidate));
      if (targetPath) return nextResolve(pathToFileURL(targetPath).href, context);
    }
    return nextResolve(specifier, context);
  },
});
