import { describe, expect, it } from "vitest";
import { LS } from "../constants/storage";
import { usePreferences } from "./usePreferences";

describe("usePreferences", () => {
  it("persists cache limit changes", () => {
    const preferences = usePreferences();

    preferences.setCacheLimit(1024);

    expect(preferences.cacheLimitMB.value).toBe(1024);
    expect(JSON.parse(localStorage.getItem(LS.cacheLimitMB) || "0")).toBe(1024);
  });

  it("loads cache limit from storage", () => {
    localStorage.setItem(LS.cacheLimitMB, JSON.stringify(2048));

    const preferences = usePreferences();
    preferences.loadPreferences();

    expect(preferences.cacheLimitMB.value).toBe(2048);
  });
});
