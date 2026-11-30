import { expect, test } from "bun:test";
import { Sprite, type Costume } from "../src/engine/sprite.ts";

const box = (overrides: Partial<Costume> = {}): Costume => ({
  name: "box",
  file: "box.svg",
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  centerX: 5,
  centerY: 5,
  smooth: true,
  ...overrides,
});

test("opaque sprites touch even when the overlap exceeds the maximum array length", () => {
  const limit = Number.MAX_SAFE_INTEGER;
  const wide = box({ width: 2 ** 32, height: 1, centerX: 0, centerY: 0 });
  const tall = box({ width: 1, height: 2 ** 32, centerX: 0, centerY: 0 });
  const signed = box({ width: limit * 2, height: 1, centerX: limit, centerY: 0 });
  const make = (costume: Costume, x = 0, y = 0) => {
    const sprite = new Sprite("opaque sprite", [costume], {
      x, y, size: 100, direction: 90, costume: 0, visible: true, rotationStyle: "don't rotate",
    });
    const isOpaqueAt = sprite.isOpaqueAt.bind(sprite);
    let probes = 0;
    sprite.isOpaqueAt = (px, py) => {
      if (++probes > 16) throw new Error("The large overlap did not resolve near its first pixel");
      return isOpaqueAt(px, py);
    };
    return sprite;
  };
  // A removed loop body never calls isOpaqueAt. Bound the real iterator too.
  const nativeKeys = Array.prototype.keys;
  Array.prototype.keys = function (this: { length: number }) {
    const iterator = nativeKeys.call(this);
    if (Array.isArray(this) || this.length <= 32) return iterator;
    const next = iterator.next.bind(iterator);
    let steps = 0;
    iterator.next = () => {
      if (++steps > 32) throw new Error("The oversized scan did not stop near the first pixel");
      return next();
    };
    return iterator;
  };
  try {
    expect(make(wide).isTouching(make(wide))).toBe(true);
    const atColumnLimit = { ...wide, width: 2 ** 32 - 1 };
    const atRowLimit = { ...tall, height: 2 ** 32 - 1 };
    expect(make(atColumnLimit).isTouching(make(atColumnLimit))).toBe(true);
    expect(make(atRowLimit).isTouching(make(atRowLimit))).toBe(true);
    expect(make(wide).isTouching(make(wide, 128))).toBe(true);
    expect(make(box()).isTouching(make(wide, 128))).toBe(false);
    expect(make(tall).isTouching(make(tall, 0, 128))).toBe(true);
    expect(make(box({ height: 64 }), 0, 128).isTouching(make(tall))).toBe(false);
    expect(make(signed).isTouching(make(signed))).toBe(true);
  } finally {
    Array.prototype.keys = nativeKeys;
  }
});
