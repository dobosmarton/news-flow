import { describe, expect, test } from "bun:test";
import { version } from "@news-flow/shared";

describe("worker workspace", () => {
  test("cross-workspace import resolves", () => {
    expect(typeof version).toBe("string");
  });
});
