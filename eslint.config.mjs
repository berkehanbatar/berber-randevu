import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // vinext/vite derleme çıktıları (gitignore'da):
    "dist/**",
    ".vinext/**",
    ".cloudflare/**",
    // iPhone uygulaması kendi denetimini kullanır (mobil/package.json); Deno işlevi Next kurallarına girmez:
    "mobil/**",
    "supabase/functions/**",
    // Playwright MCP oturum çıktıları (gitignore'da):
    ".playwright-mcp/**",
  ]),
]);

export default eslintConfig;
