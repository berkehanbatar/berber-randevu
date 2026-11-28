import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("çakışan Tailwind sınıflarında sonuncuyu tutar", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });
});
