// Lets tests import the app's TypeScript: resolves "@/..." and extensionless imports (Node strips the types).
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    const target = specifier.startsWith("@/") ? new URL(specifier.slice(2), src).href : specifier;
    const inSrc = context.parentURL?.startsWith(src.href) || specifier.startsWith("@/");
    if (inSrc && /^(\.|file:)/.test(target) && !/\.[cm]?[jt]sx?$|\.json$/.test(target)) return next(`${target}.ts`, context);
    return next(target, context);
  },
});
