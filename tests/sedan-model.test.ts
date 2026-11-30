import { expect, test } from "bun:test";
import { SEDAN_MATERIALS, SEDAN_PARTS } from "../src/remaster/sedan-model.ts";

test("the imported sedan can load each material and draw all of its parts", async () => {
  expect(SEDAN_MATERIALS.length).toBeGreaterThan(1);
  expect(new Set(SEDAN_MATERIALS.map(({ file }) => file)).size).toBe(SEDAN_MATERIALS.length);
  expect(SEDAN_MATERIALS.filter(({ glass }) => glass)).toHaveLength(1);
  expect(SEDAN_PARTS.map(({ material }) => material)).toEqual(SEDAN_MATERIALS.map((_, i) => i));
  for (const { file, color } of SEDAN_MATERIALS) {
    expect(await Bun.file(new URL(`../src/assets/sedan/${file}`, import.meta.url)).exists()).toBe(true);
    expect(color).toHaveLength(3);
    expect(color.every((channel) => Number.isInteger(channel) && channel >= 0 && channel <= 255)).toBe(true);
  }
  for (const { corners, triangles } of SEDAN_PARTS) {
    expect(corners.length).toBeGreaterThan(0);
    expect(corners.length % 8).toBe(0);
    expect(triangles.length).toBeGreaterThan(0);
    expect(triangles.length % 3).toBe(0);
    expect(triangles.every((i) => Number.isInteger(i) && i >= 0 && i < corners.length / 8)).toBe(true);
  }
});
