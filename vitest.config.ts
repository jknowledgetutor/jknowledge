import { defineConfig } from "vitest/config"

// Unit tests target pure logic only (no DB, no React) — node environment is
// enough and avoids pulling in jsdom. Test files live next to the code they
// cover as `*.test.ts`.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
})
