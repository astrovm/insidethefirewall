import { expect, test } from "bun:test";
import { brickTop, DT, Game, noInput, VIRUS_SPAWN, type Input } from "../src/remaster/game.ts";

function bonus(left = 0, draw = 0.9) {
  const game = new Game(() => draw);
  game.start();
  game.player.setXY(left, -100);
  game.cheat("ball");
  const round = game.breakout;
  if (!round) throw new Error("Expected the ball to start the bonus round");
  game.events.length = 0;
  return { game, round, tick: (input: Partial<Input> = {}) => game.update({ ...noInput, ...input }) };
}

test("the bonus hides the room and launches only when the bricks are ready or the wait ends", () => {
  const { round, game, tick } = bonus(230);
  expect([game.player.visible, game.virus.visible, game.monitor.visible]).toEqual([false, false, false]);
  expect(round.paddle).toBe(204);
  expect(round.bricks).toEqual(Array(32).fill(true));
  expect(round.broken).toBe(0);
  tick({ right: true, jumpPressed: true });
  expect(round.paddle).toBe(204);
  expect(round.ball).toEqual({ x: 204, y: -108, vx: 0, vy: 0, stuck: true });
  round.time = 0.8 - DT;
  tick({ left: true, jumpPressed: true });
  expect(round.ball.stuck).toBe(false);
  expect(round.ball.x).toBe(200);
  expect(round.ball.vx).toBeCloseTo(-115.062129265, 8);
  expect(round.ball.vy).toBeCloseTo(210.619814854, 8);

  for (const [draw, sign] of [[0.1, -1], [0.5, 1]] as const) {
    const staying = bonus(-230, draw);
    expect(staying.round.paddle).toBe(-204);
    staying.round.time = 1.4 - 2 * DT;
    staying.tick({ left: true });
    expect(staying.round.ball).toMatchObject({ x: -204, stuck: true });
    staying.round.time = 1.4 - DT;
    staying.tick();
    expect(staying.round.ball.stuck).toBe(false);
    expect(Math.sign(staying.round.ball.vx)).toBe(sign);
  }
});

test("entering the bonus round ends flight or a running escape and reports the new scene", () => {
  for (const state of ["flight", "escape"] as const) {
    const game = new Game(() => 0.42);
    game.start();
    game.player.setXY(0, -20);
    game.onGround = false;
    if (state === "escape") game.cheat("escape");
    else {
      game.cheat("jetpack");
      game.update(noInput);
      expect(game.flying).toBe(true);
    }
    game.events.length = 0;
    game.powerUp.setCostume("ball");
    game.powerUp.setXY(game.player.x, game.player.y);
    game.powerUp.visible = true;
    game.update(noInput);
    expect(game.breakout).not.toBeNull();
    expect([game.flying, game.onGround, game.escapeTime]).toEqual([false, true, Infinity]);
    expect(game.events).toContainEqual({ type: "breakout" });
  }
});

test("the ball bounces off both sides and the ceiling, staying inside the room", () => {
  for (const sign of [-1, 1]) {
    const { round, tick } = bonus();
    round.bricks.fill(false);
    Object.assign(round.ball, { x: sign * 230, y: 20, vx: sign * 240, vy: 0, stuck: false });
    tick();
    expect([round.ball.x, round.ball.vx, round.ball.y]).toEqual([sign * 231, -sign * 240, 20]);
  }
  const { round, tick } = bonus();
  round.bricks.fill(false);
  Object.assign(round.ball, { x: 0, y: 170, vx: 0, vy: 240, stuck: false });
  tick();
  expect([round.ball.y, round.ball.vy]).toEqual([171, -240]);

  for (const edge of ["left", "right", "ceiling"] as const) {
    const { round, tick } = bonus();
    round.bricks.fill(false);
    const sign = edge === "left" ? -1 : 1;
    const upward = edge === "ceiling";
    Object.assign(round.ball, {
      x: upward ? 0 : sign * 229, y: upward ? 169 : 20,
      vx: upward ? 0 : sign * 240, vy: upward ? 240 : 0, stuck: false,
    });
    const position = upward ? "y" : "x";
    const speed = upward ? "vy" : "vx";
    tick();
    expect(round.ball[position]).toBe(upward ? 171 : sign * 231);
    expect(round.ball[speed]).toBe(240 * sign);
    tick();
    expect(round.ball[speed]).toBe(-240 * sign);
  }
});

test("brick hits depend on the approach, and every eighth brick gives one heart", () => {
  expect([0, 7, 8, 16, 31].map(brickTop)).toEqual([170, 170, 154, 138, 122]);
  for (const [coords, axis] of [
    [[-178, 162, 240, 0], "vx"], [[-102, 162, -240, 0], "vx"], [[-140, 144, 0, 240], "vy"],
  ] as const) {
    const { game, round, tick } = bonus();
    round.bricks.fill(false);
    round.bricks[1] = true;
    round.broken = 7;
    const [x, y, vx, vy] = coords;
    Object.assign(round.ball, { x, y, vx, vy, stuck: false });
    tick();
    expect(round.bricks[1]).toBe(false);
    expect(round.broken).toBe(8);
    expect(game.health).toBe(2);
    expect(round.ball[axis]).toBeCloseTo(axis === "vx" ? -Math.sign(vx) * 268 : -268, 8);
    expect(game.events).toContainEqual({ type: "brick", x: round.ball.x, y: round.ball.y, heart: true });
  }
  for (const [x, contact] of [[-179, false], [-178, true]] as const) {
    const { game, round, tick } = bonus();
    round.bricks.fill(false);
    round.bricks[1] = true;
    game.health = 5;
    Object.assign(round.ball, { x, y: 162, vx: 240, vy: 0, stuck: false });
    tick();
    expect(round.broken).toBe(Number(contact));
    expect(game.health).toBe(5);
  }
});

test("a ball tangent to either brick side bounces sideways without taking a heart at full health", () => {
  for (const [boundary, sign] of [[-177, 1], [-103, -1]] as const) {
    for (const angled of [false, true]) {
      const { game, round, tick } = bonus();
      round.bricks.fill(false);
      round.bricks[17] = true;
      round.broken = 7;
      game.health = 5;
      Object.assign(round.ball, {
        x: boundary + (angled ? sign : 0), y: angled ? 145 : 130,
        vx: sign * 200, vy: angled ? -200 : 0, stuck: false,
      });
      tick();
      expect(round.bricks[17]).toBe(false);
      expect(Math.sign(round.ball.vx)).toBe(angled ? sign : -sign);
      expect(round.ball.vy > 0).toBe(angled);
      expect(game.health).toBe(5);
      expect(game.events).toContainEqual({ type: "brick", x: round.ball.x, y: round.ball.y, heart: false });
    }
  }
});

test("the first brick gives no heart, and the ball's last speed is still one short move per tick", () => {
  const first = bonus();
  Object.assign(first.round.ball, { x: -196, y: 144, vx: 0, vy: 240, stuck: false });
  first.tick();
  expect(first.round.bricks[0]).toBe(false);
  expect(first.round.broken).toBe(1);
  expect(first.game.health).toBe(1);
  expect(first.game.events).toContainEqual({ type: "brick", x: -196, y: 146, heart: false });

  const last = bonus();
  last.round.bricks.fill(false);
  last.round.bricks[0] = true;
  last.round.broken = 31;
  Object.assign(last.round.ball, { x: 0, y: 20, vx: 0, vy: 1, stuck: false });
  last.tick();
  expect(last.round.ball.vy).toBe(364);
  expect(last.round.ball.y).toBeCloseTo(23.033333333, 8);
});

test("the paddle bounces descending balls, with a wider angle toward each edge", () => {
  for (const x of [-45, -30, 0, 34, 45, 46]) {
    const { game, round, tick } = bonus();
    Object.assign(round.ball, { x, y: -107, vx: 0, vy: -240, stuck: false });
    tick();
    if (x === 46) {
      expect(round.ball.vy).toBe(-240);
      expect(game.events).toEqual([]);
      continue;
    }
    expect(round.ball.y).toBe(-108);
    expect(round.ball.vy).toBeGreaterThan(0);
    expect(Math.atan2(round.ball.vx, round.ball.vy)).toBeCloseTo(Math.max(-1, Math.min(1, x / 36)) * 1.05, 9);
    expect(game.events).toEqual([{ type: "paddle" }]);
  }
  const fromUnder = bonus();
  Object.assign(fromUnder.round.ball, { x: 0, y: -113, vx: 0, vy: -240, stuck: false });
  fromUnder.tick();
  expect(fromUnder.round.ball.vy).toBe(-240);
  expect(fromUnder.game.events).toEqual([]);

  for (const [lastY, vx, vy, bounce] of [
    [-112, 0, -240, true], [-112.01, 0, -240, false],
    [-108, 240, 0, false], [-110, 0, 240, false],
  ] as const) {
    const { game, round, tick } = bonus();
    Object.assign(round.ball, { x: 0, y: lastY, vx, vy, stuck: false });
    tick();
    expect(game.events.some(({ type }) => type === "paddle")).toBe(bounce);
    expect(round.ball.vy).toBe(bounce ? 240 : vy);
  }
  const offset = bonus(31);
  Object.assign(offset.round.ball, { x: 45, y: -106, vx: 0, vy: -240, stuck: false });
  offset.tick();
  expect(Math.atan2(offset.round.ball.vx, offset.round.ball.vy)).toBeCloseTo(14 / 36 * 1.05, 9);
});

test("a lost ball or expired power brings the room back, while a clear rewards hearts and a shield", () => {
  for (const reason of ["fall", "expired", "cleared"] as const) {
    const { game, round, tick } = bonus(31);
    game.player.setCostume("crouch");
    game.virus.setXY(-120, 80);
    game.health = 1;
    if (reason === "expired") game.powers.ball = 0;
    if (reason === "cleared") {
      round.broken = 31;
      round.bricks.fill(false);
      round.bricks[1] = true;
      Object.assign(round.ball, { x: -140, y: 144, vx: 0, vy: 240, stuck: false });
    }
    if (reason === "fall") {
      Object.assign(round.ball, { x: 60, y: -150, vx: 0, vy: -240, stuck: false });
      tick();
      expect(game.breakout).not.toBeNull();
    }
    tick();
    expect(game.breakout).toBeNull();
    expect(game.layers.filter((sprite) => sprite.visible).map((sprite) => sprite.name)).toEqual(["player", "monitor", "virus"]);
    expect([game.player.x, game.player.y, game.player.currentCostume.name]).toEqual([31, -100, "normal"]);
    expect(game.powers.ball).toBe(0);
    expect([game.virus.x, game.virus.y]).toEqual([VIRUS_SPAWN.x, VIRUS_SPAWN.y]);
    expect(game.invincible).toBe(1);
    expect(game.health).toBe(reason === "cleared" ? 5 : 1);
    expect(game.powers.shield).toBeCloseTo(reason === "cleared" ? 3 - DT : 0, 9);
    expect(game.events).toContainEqual({ type: "breakoutEnd", cleared: reason === "cleared" });
  }
});
