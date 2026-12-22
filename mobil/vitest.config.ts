import { defineConfig } from "vitest/config";
// Saf hesap testleri (React Native gerekmez).
export default defineConfig({ test: { include: ["src/**/*.test.ts"] } });
