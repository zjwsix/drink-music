import { describe, expect, it } from "vitest";
import { loadJson, saveJson } from "./storage";

describe("storage utils", () => {
  it("saves and loads json values", () => {
    saveJson("demo", { value: 1 });
    expect(loadJson("demo", null)).toEqual({ value: 1 });
  });

  it("returns fallback when json is invalid", () => {
    localStorage.setItem("broken", "{");
    expect(loadJson("broken", ["fallback"])).toEqual(["fallback"]);
  });
});
