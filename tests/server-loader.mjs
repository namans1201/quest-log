// Lets node:test import the app's real route handlers: resolves "@/..." and extensionless TypeScript
// imports, and replaces the one Next API that only works inside a running Next server (`connection`).
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url);
const NEXT = import.meta.resolve("next/server.js");
const SHIM = `data:text/javascript,${encodeURIComponent(
  `import next from ${JSON.stringify(NEXT)};
   export const NextRequest = next.NextRequest, NextResponse = next.NextResponse;
   export const connection = async () => {};`,
)}`;

const isFile = (p) => existsSync(p) && statSync(p).isFile();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") return { url: SHIM, shortCircuit: true };
    const fromSrc = context.parentURL?.startsWith(SRC.href);
    if (specifier.startsWith("@/") || (fromSrc && specifier.startsWith("."))) {
      const base = fileURLToPath(specifier.startsWith("@/") ? new URL(specifier.slice(2), SRC) : new URL(specifier, context.parentURL));
      const found = [base, `${base}.ts`, `${base}/index.ts`].find(isFile);
      if (found) return { url: pathToFileURL(found).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
