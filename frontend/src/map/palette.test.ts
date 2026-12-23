import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { palette, PALETTE_KEY, setPalette, subscribePalette } from "./palette.ts";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.palette;
});

it("sets and clears the attribute", () => {
  setPalette(true);
  expect(document.documentElement.dataset.palette).toBe("cb");
  expect(palette()).toBe(true);
  setPalette(false);
  expect(document.documentElement.dataset.palette).toBeUndefined();
  expect(palette()).toBe(false);
});

it("notifies subscribers until they unsubscribe", () => {
  const fn = vi.fn();
  const off = subscribePalette(fn);
  setPalette(true);
  expect(fn).toHaveBeenCalledTimes(1);
  off();
  setPalette(false);
  expect(fn).toHaveBeenCalledTimes(1);
});

it("still applies the palette when storage throws", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  setPalette(true);
  expect(palette()).toBe(true);
});

it("stores the choice and clears it again", () => {
  setPalette(true);
  expect(localStorage.getItem(PALETTE_KEY)).toBe("cb");
  setPalette(false);
  expect(localStorage.getItem(PALETTE_KEY)).toBeNull();
});

it("uses the same key as the inline script in index.html", () => {
  expect(readFileSync("index.html", "utf8")).toContain(`getItem("${PALETTE_KEY}") === "cb"`);
});
