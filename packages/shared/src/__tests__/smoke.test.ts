import { describe, expect, test } from "bun:test";
import { version } from "../index";

describe("shared", () => {
  test("version is a string", () => {
    expect(typeof version).toBe("string");
  });
});
