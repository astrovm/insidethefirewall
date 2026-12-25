import { expect, test } from "bun:test";
import * as fc from "fast-check";
import { CELL, cellCoins, spawnTraffic } from "../src/remaster/streets.ts";
import { restingBall } from "../src/remaster/balls.ts";
import { carPoint, CENTER_AHEAD, HALF_LENGTH, HALF_WIDTH, parkedCar } from "../src/remaster/car.ts";
import { AIM_LOCK, CEILING_Y, cellBalls, cellShapes, DT, ESCAPE_BURST, ESCAPE_STUCK, flameCostumes, floorUnder, FLY_SPEED, Game, GRAVITY, GROUND_Y, KICK_TIME, noInput, PICKUP_SHOWN, PLAYER_SPEED, PORTAL_X, powerUpCostumes, RETRY_LOCK, RUN_ACCELERATION, RUN_BRAKING, SCREEN, SCREEN_ROOM, SHOES_SPEED, THIRD_IN, THIRD_OUT, THIRD_TIME, wrapAround, WRECK_BURN, type Cheat, type Input } from "../src/remaster/game.ts";
import { seeded } from "./support.ts";

function room(seed = 17): Game {
  const game = new Game(seeded(seed));
  game.start();
  game.player.setXY(0, -100);
  game.events.length = 0;
  return game;
}

function tick(game: Game, input: Partial<Input> = {}): void {
  game.update({ ...noInput, ...input });
}

function world(cheat: "dive" | "drive" = "dive") {
  const game = room();
  game.cheat(cheat);
  const third = game.third;
  if (!third) throw new Error("Expected the 3D world");
  third.time = THIRD_IN;
  Object.assign(third.player, { x: 570, y: 0, z: 135 });
  if (cheat === "drive") Object.assign(third.car, { x: 570, y: 0, z: 135 });
  Object.assign(third.virus, { x: 410, y: 220, z: 620, warning: Infinity });
  game.events.length = 0;
  return { game, third };
}

function numbers(...values: number[]): number[] {
  return values.map((value) => Number(value.toFixed(7)));
}

test("the world generates distinct stable cells with scenery and balls off the roads", () => {
  const cells = [[0, 0], [1, 0], [-1, 0], [0, -1], [-2, 1], [2, 3], [5, -2]] as const;
  expect(cells.map(([i, j]) => {
    const shapes = cellShapes(i, j);
    expect(cellShapes(i, j)).toBe(shapes);
    const balls = cellBalls(i, j);
    if (i === 0 && j === 0) {
      expect(balls).toEqual([{ id: "0,0,0", kind: "sphere", x: 270, z: 300, r: 26, color: [230, 30, 20] }]);
    } else expect(balls).toEqual(shapes.filter((shape) => shape.kind === "sphere"));
    return `${i},${j}: ${shapes.map(({ id, kind, x, z, r, color }) => [id, kind, ...numbers(x, z, r), color.join("/")].join(" ")).join(" | ")}`;
  })).toMatchInlineSnapshot(`
    [
      "0,0: ",
      "1,0: 1,0,0 cylinder 1048.2904803 556.9958847 73.0544013 255/210/0 | 1,0,1 cone 1147.9134555 1066.4157422 66.5534574 60/90/220 | 1,0,2 cone 1083.5002052 428.6372881 34.9548419 210/100/30 | 1,0,3 cylinder 1502.1008452 670.8156854 45.1854037 255/210/0",
      "-1,0: -1,0,0 sphere -1876.919213 541.3301664 67.2273265 60/90/220 | -1,0,1 box -2025.1594557 974.3040411 50.0046819 150/70/210 | -1,0,2 sphere -1732.4927244 88.6737454 79.4214991 30/170/120 | -1,0,4 sphere -1812.7013598 1164.480543 55.3843396 150/70/210",
      "0,-1: 0,-1,0 cylinder 493.8198088 -1228.8938176 48.0076152 210/100/30 | 0,-1,2 box 434.272244 -1056.2634797 60.1972602 255/210/0 | 0,-1,3 cone 162.8020972 -1517.3909204 30.9636372 30/170/120 | 0,-1,4 cylinder -413.921038 -1300.4055352 65.119092 230/30/20",
      "-2,1: -2,1,0 cylinder -3229.6437149 2032.6542688 79.9929188 70/100/230 | -2,1,1 cylinder -3247.4519424 1897.8167534 55.346883 230/30/20 | -2,1,2 sphere -3700.6292845 2298.5906012 58.2679028 70/100/230 | -2,1,3 sphere -2979.0139854 1880.8005956 50.3546686 30/170/120 | -2,1,4 sphere -2925.8772638 1917.3392958 73.146857 60/90/220 | -2,1,5 cone -3345.4859345 2004.7242865 65.3351098 255/210/0",
      "2,3: 2,3,1 box 2762.8526964 5892.8296409 72.1421319 70/100/230 | 2,3,2 sphere 3147.6748676 5089.5943675 34.357533 210/100/30 | 2,3,3 cone 2746.1638089 5620.1820599 49.4904966 70/100/230 | 2,3,4 box 2652.1099465 5198.0485515 42.8481984 210/100/30",
      "5,-2: 5,-2,0 cone 8563.8912792 -2176.1532514 44.9815979 150/70/210 | 5,-2,1 cylinder 8084.1212401 -2171.4526391 48.1022997 150/70/210 | 5,-2,2 box 8433.6466258 -2586.1257735 64.4602023 150/70/210 | 5,-2,3 cone 7607.3829826 -3154.7897756 64.8409549 210/100/30 | 5,-2,4 cylinder 8059.8562894 -2959.9433346 62.9398668 30/170/120",
    ]
  `);
  function fillsBeforeFlush(row: number): number {
    const before = cellShapes(-7, 11);
    for (let i = 1; i <= 402; i++) {
      cellShapes(i, row);
      const after = cellShapes(-7, 11);
      if (after === before) continue;
      expect(after).toEqual(before);
      return i;
    }
    throw new Error("Expected the scenery cache to make room for new cells");
  }
  fillsBeforeFlush(31);
  // The fresh cache now has the cell that triggered the flush and the one we reloaded.
  expect(fillsBeforeFlush(32)).toBe(400);
});

test("a prop just outside a rotated ramp's clearance remains in the generated terrain", () => {
  expect(cellShapes(-1, -2).map(({ id }) => id)).toContain("-1,-2,2");
});

test("the platform becomes a floor at exactly one step below its lip", () => {
  expect(floorUnder(-340, 660, 78.8)).toBe(90);
  expect(floorUnder(-340, 660, 78.799)).toBe(0);
  expect(floorUnder(-340, 660, 90)).toBe(90);
  expect(floorUnder(300, 780, Infinity)).toBe(0);
  expect(floorUnder(-340, 660, -Infinity)).toBe(0);
});

test("a hidden pickup leaves the previous-frame draw state and a restart opens at the exact lock", () => {
  const game = room();
  game.pickup.setXY(-120, -25);
  game.pickup.visible = true;
  tick(game, { right: true });
  expect(game.previous.has(game.pickup)).toBe(true);
  expect(game.previous.get(game.player)).toEqual({ x: 0, y: GROUND_Y });
  game.pickup.visible = false;
  tick(game);
  expect(game.previous.has(game.pickup)).toBe(false);
  game.phase = "over";
  game.overTime = RETRY_LOCK - 1e-9 - 1e-6;
  expect(game.canRetry).toBe(false);
  game.overTime = RETRY_LOCK - 1e-9;
  expect(game.canRetry).toBe(true);
});

test("the hidden penguin does not start blinking before its first game-over frame", () => {
  const game = room();
  game.virus.visible = false;
  for (let i = 0; i < 180; i++) tick(game);
  expect(game.pickup.visible).toBe(false);
  game.health = 0;
  for (let i = 0; i < 120 && game.phase === "playing"; i++) tick(game);
  expect(game.phase).toBe("over");
  expect(game.pickup.visible).toBe(true);
  expect(game.pickupLeft).toBe(PICKUP_SHOWN);
});

test("the title keeps the actor poses, movement styles and crisp pickup art for the first round", () => {
  const game = new Game();
  expect(game.target).toEqual({ x: 0, y: 0 });
  expect([game.pickup.x, game.gameOver.y, game.hl3.x]).toEqual([-124, -87, -116]);
  const actors = [game.player, game.virus, game.monitor, game.pickup, game.gameOver, game.hl3, game.powerUp];
  for (const sprite of actors) sprite.setDirection(-45);
  expect(actors.map((sprite) => [sprite.flipX, sprite.rotation])).toEqual([
    [-1, 0], [-1, 0], [1, 0], [-1, 0], [1, -3 * Math.PI / 4], [1, -3 * Math.PI / 4], [1, 0],
  ]);
  for (const costume of [...powerUpCostumes, ...flameCostumes]) expect(costume.smooth).toBe(false);
});

test("hit-stop holds the frame only when more than the time tolerance remains", () => {
  for (const [frozen, elapsed] of [[1e-9, DT], [1.01e-9, 0]] as const) {
    const game = room();
    game.frozen = frozen;
    tick(game);
    expect(game.time).toBe(elapsed);
    tick(game);
    expect(game.time).toBe(elapsed + DT);
  }
});

test("time runs normally once a slowdown is close enough to end, but does not snap early", () => {
  for (const [start, end] of [[0.995, 0.9955], [0.9995, 1]] as const) {
    const game = room();
    game.virus.visible = false;
    game.timeScale = start;
    tick(game);
    expect(game.timeScale).toBeCloseTo(end, 12);
  }
});

test("jetpack travel wraps in either direction and at both stage boundaries", () => {
  expect([-721, -480, -241, -240, 0, 239, 240, 241, 480, 721].map(wrapAround)).toEqual([
    239, 0, 239, -240, 0, 239, -240, -239, 0, -239,
  ]);
  expect(wrapAround(2 ** 57 - 224)).toBe(-208);
});

test("a new power-up moves away from the player and wraps only when it would land past the stage", () => {
  for (const [draw, playerX, pickupX] of [[0, 0, 160], [80, 0, 80], [100, 100, -60], [-100, -90, 60]] as const) {
    const game = new Game(() => (draw + 200.5) / 401);
    game.start();
    game.player.setXY(playerX, GROUND_Y);
    game.cheat("powerUpNow");
    tick(game);
    expect(game.powerUp.visible).toBe(true);
    expect(game.powerUp.x).toBe(pickupX);
  }
});

test("both ends of a remaster spawn keep the standing costume inside the stage", () => {
  for (const [random, x] of [[0, -205], [0.99999, 205]] as const) {
    const game = new Game(() => random);
    game.start();
    expect([game.player.x, game.player.y, game.player.direction]).toEqual([x, GROUND_Y, 90]);
    expect(game.player.isTouchingEdge()).toBe(false);
  }
});

test("leaving the bonus round puts the player at the paddle and restores the room", () => {
  const game = room();
  game.player.setXY(-120, GROUND_Y);
  game.cheat("ball");
  const round = game.breakout;
  if (!round) throw new Error("Expected the bonus round");
  expect(game.cheated).toBe(true);
  round.paddle = 120;
  game.powers.ball = 0;
  tick(game);
  expect(game.breakout).toBeNull();
  expect([game.player.x, game.player.y, game.player.visible, game.monitor.visible]).toEqual([120, GROUND_Y, true, true]);
});

test("the first game-over frame clears flight and places a moved monitor back over the player", () => {
  const game = room();
  game.virus.visible = false;
  game.cheat("jetpack");
  tick(game, { jump: true });
  expect(game.flying).toBe(true);
  game.monitor.setXY(125, 85);
  game.health = 0;
  for (let i = 0; i < 120 && game.phase === "playing"; i++) tick(game);
  expect(game.phase).toBe("over");
  expect([game.flying, game.monitor.x, game.monitor.y]).toEqual([false, 0, 110]);
});

test("shoes reach their tuned top speed and the jetpack can settle on the floor at zero vertical speed", () => {
  const runner = room();
  runner.virus.visible = false;
  runner.cheat("shoes");
  for (let i = 0; i < 20; i++) tick(runner, { right: true });
  expect(runner.vx).toBe(960);
  runner.powers.shoes = DT;
  tick(runner, { right: true });
  expect(runner.vx).toBe(960);
  tick(runner, { right: true });
  expect(runner.vx).toBe(910);

  const hover = room();
  hover.virus.visible = false;
  hover.cheat("jetpack");
  hover.onGround = false;
  tick(hover);
  expect([hover.onGround, hover.vy, hover.player.y]).toEqual([true, 0, GROUND_Y]);
  tick(hover);
  expect(hover.events.filter((event) => event.type === "land")).toHaveLength(1);
  tick(hover, { down: true });
  expect(hover.player.currentCostume.name).toBe("crouch");
});

test("a jetpack settles at its commanded speed and retains speed across the stage edge", () => {
  const game = room();
  game.cheat("jetpack");
  game.virus.visible = false;
  game.player.setXY(160, 0);
  game.player.x = 239;
  game.onGround = false;
  game.vx = PLAYER_SPEED;
  game.vy = FLY_SPEED - 3;
  tick(game, { jump: true, right: true });
  expect([game.player.x, game.vx, game.vy]).toEqual([-236, 600, 300]);
  expect(game.player.y).toBe(2.5);
});

test("a player at the top of a jump starts falling even at exactly zero vertical speed", () => {
  const game = room();
  game.player.setXY(160, 0);
  game.onGround = false;
  tick(game);
  const fall = GRAVITY * 1.5 * DT;
  expect(game.vy).toBe(-fall);
  expect(game.player.y).toBe((-fall / 2) * DT);
});

test("cheats obey the current screen and leave the next run in a clean state", () => {
  const game = new Game(() => 0.42);
  const all: Cheat[] = ["god", "heart", "dive", "drive", "escape", "skip", "penguinNow", "powerUpNow", "ball", "shield", "jetpack", "freeze", "shoes", "portal", "pill"];
  for (const cheat of all) game.cheat(cheat);
  expect([game.phase, game.health, game.time, game.cheated, game.god, game.third, game.breakout]).toEqual(["title", 1, 0, false, false, null, null]);
  game.start();
  for (let i = 0; i < 7; i++) game.cheat("heart");
  expect(game.health).toBe(5);
  game.cheat("skip");
  expect(game.time).toBe(30);
  game.cheat("powerUpNow");
  tick(game);
  expect(game.powerUp.visible).toBe(true);
  game.cheat("penguinNow");
  tick(game);
  expect(game.pickup.visible).toBe(true);
  game.cheat("dive");
  const third = game.third;
  if (!third) throw new Error("Expected the 3D world");
  for (const cheat of ["dive", "escape", "ball"] as const) game.cheat(cheat);
  expect(game.third).toBe(third);
  expect(game.escapeTime).toBe(Infinity);
  expect(game.breakout).toBeNull();
  game.cheat("drive");
  expect(third.car.driving).toBe(true);
  game.cheat("drive");
  expect(game.events.filter((event) => event.type === "drive")).toHaveLength(1);
  game.cheat("god");
  expect(game.god).toBe(true);
  game.start();
  expect([game.god, game.cheated, game.time, game.health, game.third, game.breakout]).toEqual([true, true, 0, 1, null, null]);
  game.cheat("god");
  game.start();
  expect([game.god, game.cheated]).toEqual([false, false]);
});

test("a game restarts after damaged, hidden or borrowed sprites and clears old replay state", () => {
  const game = room();
  game.player.setDirection(-90);
  game.player.setCostume("hit");
  game.player.size = 2;
  game.monitor.setXY(173, 18);
  game.pickup.setXY(-98, 51);
  game.gameOver.visible = game.hl3.visible = true;
  game.virus.visible = game.monitor.visible = false;
  game.powers.shield = 10;
  game.powers.jetpack = 5;
  game.invincible = game.frozen = 1;
  game.flying = true;
  game.onGround = false;
  game.vx = 200;
  game.vy = -19;
  game.warning = -2;
  game.sinceThird = 0;
  game.timeScale = 0.36;
  game.grabbed.push("ball");
  game.coins = 42;
  game.start();
  expect([game.player.direction, game.player.currentCostume.name, game.player.y, game.monitor.x, game.monitor.y, game.pickup.y]).toEqual([90, "normal", -100, 0, 110, -25]);
  expect([game.hl3.visible, game.gameOver.visible, game.virus.visible, game.monitor.visible, game.onGround, game.flying]).toEqual([false, false, true, true, true, false]);
  expect([game.vx, game.vy, game.timeScale, game.sinceThird, game.invincible, game.frozen, game.coins]).toEqual([0, 0, 1, Infinity, 0, 0, 0]);
  expect(Object.values(game.powers)).toEqual(Array(7).fill(0));
  expect([game.replay, game.grabbed]).toEqual([[], []]);
  tick(game);
  const frame = game.replay[0];
  if (!frame) throw new Error("Expected a replay frame");
  expect(frame.sprites.map((shot) => shot.costume.name)).toEqual(["normal", "monitor", "virus"]);
  expect([frame.player, frame.jetpack, frame.shield, frame.flying]).toEqual([0, false, false, false]);
  game.toTitle();
  expect(game.layers).toEqual([]);
  expect([game.player.visible, game.virus.visible, game.monitor.visible]).toEqual([false, false, false]);
});

test("a flying virus slows the room only while close, with no slow-down in the 3D world", () => {
  const observations: unknown[] = [];
  for (const [label, x, visible, warning, freeze, pill] of [
    ["near", 106, true, 0, 0, 4], ["far", 160, true, 0, 0, 4], ["hidden", 106, false, 0, 0, 4],
    ["warning", 106, true, 0.2, 0, 4], ["frozen", 106, true, 0, 1, 4], ["no pill", 106, true, 0, 0, 0],
  ] as const) {
    const game = room();
    game.invincible = 1;
    game.warning = warning;
    game.virus.visible = visible;
    game.virus.setXY(x, -99);
    game.virus.setDirection(90);
    game.powers.pill = pill;
    game.powers.freeze = freeze;
    tick(game);
    observations.push([label, ...numbers(game.timeScale, game.warning, game.virus.x)]);
  }
  const { game, third } = world();
  game.powers.pill = 4;
  game.warning = 0;
  game.virus.visible = true;
  game.virus.setXY(106, -99);
  tick(game);
  observations.push(["3D", ...numbers(game.timeScale, third.time)]);
  expect(observations).toMatchInlineSnapshot(`
    [
      [
        "near",
        0.93,
        0,
        107.375,
      ],
      [
        "far",
        1,
        0,
        161.375,
      ],
      [
        "hidden",
        1,
        0,
        106,
      ],
      [
        "warning",
        1,
        0.1916667,
        106,
      ],
      [
        "frozen",
        1,
        0,
        106,
      ],
      [
        "no pill",
        1,
        0,
        107.375,
      ],
      [
        "3D",
        1,
        1.6083333,
      ],
    ]
  `);
});

test("bullet time includes the exact ninety-pixel gap between costumes", () => {
  for (const [x, timeScale] of [[110.99, 0.93], [111, 0.93], [111.01, 1]] as const) {
    const game = room();
    game.player.size = game.virus.size = 100;
    game.virus.setXY(x, -100);
    game.virus.setDirection(90);
    game.speed = 0;
    game.warning = 0;
    game.powers.pill = 5;
    tick(game);
    expect(game.timeScale).toBeCloseTo(timeScale, 9);
  }
});

test("walking enters only an intact sedan within reach and within one step in height", () => {
  for (const [distance, height, wrecked, husk, enters] of [
    [79, 0, -1, false, true], [80, 0, -1, false, false], [81, 0, -1, false, false],
    [79, 11, -1, false, true], [79, 11.2, -1, false, false],
    [79, 0, 0, false, false], [79, 0, -1, true, false],
  ] as const) {
    const { game, third } = world();
    Object.assign(third.car, { x: 300, y: height, z: 300, wrecked, husk });
    Object.assign(third.player, { x: 300 - distance, y: 0, z: 300 });
    tick(game);
    expect(third.car.driving).toBe(enters);
    expect(game.events.some((event) => event.type === "drive")).toBe(enters);
    if (enters) expect([third.player.x, third.player.z, third.player.kick]).toEqual([300, 300, Infinity]);
  }
});

test("on-foot controls approach target speed on both axes and turn the short way", () => {
  const { game, third } = world();
  const p = third.player;
  p.facing = -3.09;
  const observations: unknown[] = [];
  for (const [label, input, frames] of [
    ["diagonal", { right: true, forward: true }, 6], ["reverse", { left: true, down: true }, 4],
    ["hop", { hopPressed: true, left: true }, 1], ["second hop", { hopPressed: true }, 1],
    ["no third hop", { hopPressed: true }, 1], ["coast", {}, 3], ["in-air kick", { kickPressed: true }, 1],
  ] as const) {
    for (let i = 0; i < frames; i++) tick(game, input);
    observations.push([label, game.player.direction, game.player.currentCostume.name, numbers(p.x, p.y, p.z, p.vx, p.vy, p.vz, p.facing, p.step, p.jumps, p.kick), game.events.splice(0)]);
  }
  expect(observations).toMatchInlineSnapshot(`
    [
      [
        "diagonal",
        90,
        "walk1",
        [
          577.7022006,
          0,
          142.7022006,
          212.1320344,
          0,
          212.1320344,
          -3.79,
          10.8925565,
          0,
          Infinity,
        ],
        [],
      ],
      [
        "reverse",
        -90,
        "walk1",
        [
          578.7316017,
          0,
          143.7316017,
          -62.8679656,
          0,
          -62.8679656,
          -3.79,
          14.1334626,
          0,
          Infinity,
        ],
        [],
      ],
      [
        "hop",
        -90,
        "walk1",
        [
          577.7910353,
          1.7493192,
          143.7316017,
          -112.8679656,
          209.9183001,
          0,
          -3.6733333,
          15.074029,
          1,
          Infinity,
        ],
        [
          {
            "double": false,
            "type": "hop",
          },
        ],
      ],
      [
        "second hop",
        -90,
        "normal",
        [
          577.475469,
          3.4986383,
          143.7316017,
          -37.8679656,
          209.9183001,
          0,
          -3.6733333,
          15.3895954,
          2,
          Infinity,
        ],
        [
          {
            "double": true,
            "type": "hop",
          },
        ],
      ],
      [
        "no third hop",
        -90,
        "normal",
        [
          577.475469,
          5.2124019,
          143.7316017,
          0,
          205.6516335,
          0,
          -3.6733333,
          15.3895954,
          2,
          Infinity,
        ],
        [],
      ],
      [
        "coast",
        -90,
        "normal",
        [
          577.475469,
          10.1403595,
          143.7316017,
          0,
          192.8516335,
          0,
          -3.6733333,
          15.3895954,
          2,
          Infinity,
        ],
        [],
      ],
      [
        "in-air kick",
        -90,
        "normal",
        [
          577.475469,
          11.7119008,
          143.7316017,
          0,
          188.5849668,
          0,
          -3.6733333,
          15.3895954,
          2,
          0.0083333,
        ],
        [
          {
            "type": "kick",
          },
        ],
      ],
    ]
  `);
});

test("walking straight ahead turns the player without a sideways input", () => {
  const { game, third } = world();
  third.player.facing = Math.PI / 2;
  tick(game, { forward: true });
  expect(third.player.z).toBeGreaterThan(135);
  expect(third.player.facing).toBeLessThan(Math.PI / 2);
  expect(game.player.direction).toBe(90);
  expect(game.player.currentCostume.name).toBe("walk1");
  const facing = third.player.facing;
  tick(game, { forward: true, down: true });
  expect(third.player.facing).toBe(facing);
  expect(game.player.currentCostume.name).toBe("normal");
  tick(game, { left: true });
  expect(game.player.direction).toBe(-90);
  tick(game, { right: true });
  expect(game.player.direction).toBe(90);
});

test("walking slides along the ramp walls and keeps a pushed ball out of a wall", () => {
  const observations: unknown[] = [];
  for (const [label, position, input] of [
    ["left wall", [84, 0, 1100, 200, 50], { right: true, forward: true }],
    ["right wall", [216, 0, 1100, -200, 50], { left: true, forward: true }],
    ["tall end", [149, 0, 1171, 50, -200], { right: true, down: true }],
    ["sloped end", [152, 0, 999, -60, 190], { left: true, forward: true }],
    ["embedded prop", [-340, 0, 660, 0, 0], {}],
    ["glancing prop", [-390, 0, 620, 100, 180], { right: true, forward: true }],
    ["over prop", [-390, 90, 620, 100, 180], { right: true, forward: true }],
    ["ball at wall", [62, 0, 1100, 200, 50], { right: true, forward: true }],
  ] as const) {
    const { game, third } = world();
    const [x, y, z, vx, vz] = position;
    Object.assign(third.player, { x, y, z, vx, vz, step: 67 });
    const stuck = restingBall("fixture", 82, 1105, 20, [200, 200, 200]);
    if (label === "ball at wall") third.balls.set(stuck.id, stuck);
    tick(game, input);
    const p = third.player;
    observations.push([label, numbers(p.x, p.y, p.z, p.vx, p.vz, p.vy, p.step), game.events.map((e) => e.type), numbers(stuck.x, stuck.z, stuck.vx, stuck.vz)]);
  }
  expect(observations).toMatchInlineSnapshot(`
    [
      [
        "left wall",
        [
          84,
          0,
          1100.8333333,
          212.1320344,
          100,
          0,
          67.8333333,
        ],
        [
          "step",
        ],
        [
          82,
          1105,
          0,
          0,
        ],
      ],
      [
        "right wall",
        [
          216,
          0,
          1100.8333333,
          -212.1320344,
          100,
          0,
          67.8333333,
        ],
        [
          "step",
        ],
        [
          82,
          1105,
          0,
          0,
        ],
      ],
      [
        "tall end",
        [
          149.8333333,
          0,
          1169.232233,
          100,
          -212.1320344,
          0,
          68.9543399,
        ],
        [
          "step",
        ],
        [
          82,
          1105,
          0,
          0,
        ],
      ],
      [
        "sloped end",
        [
          151.0833333,
          0.2149747,
          1000.767767,
          -110,
          212.1320344,
          0,
          68.9913005,
        ],
        [
          "step",
        ],
        [
          82,
          1105,
          0,
          0,
        ],
      ],
      [
        "embedded prop",
        [
          -340,
          0,
          583.2,
          0,
          0,
          0,
          143.8,
        ],
        [
          "step",
        ],
        [
          82,
          1105,
          0,
          0,
        ],
      ],
      [
        "glancing prop",
        [
          -400.4321851,
          0,
          612.6060024,
          150,
          212.1320344,
          0,
          79.7867778,
        ],
        [
          "step",
        ],
        [
          82,
          1105,
          0,
          0,
        ],
      ],
      [
        "over prop",
        [
          -388.75,
          89.9644444,
          621.767767,
          150,
          212.1320344,
          -4.2666667,
          69.1650635,
        ],
        [],
        [
          82,
          1105,
          0,
          0,
        ],
      ],
      [
        "ball at wall",
        [
          50.024374,
          0,
          1097.6925147,
          212.1320344,
          100,
          0,
          79.1959053,
        ],
        [
          "step",
        ],
        [
          82,
          1105,
          0,
          0,
        ],
      ],
    ]
  `);
});

test("a ball trapped against a ramp stays put, and the player backs out only if there is room", () => {
  for (const [label, px, pz, bx, bz, expectedX, expectedZ] of [
    ["from the right", 225, 1100, 219, 1100, 251.8, 1100],
    ["same spot with room", 83, 1100, 83, 1100, 83, 1067.2],
    ["same spot at the wall", 85, 1100, 85, 1100, 85, 1100],
  ] as const) {
    const { game, third } = world();
    Object.assign(third.player, { x: px, z: pz });
    const ball = restingBall(label, bx, bz, 20, [200, 200, 200]);
    third.balls.set(ball.id, ball);
    tick(game);
    expect(numbers(third.player.x, third.player.z)).toEqual([expectedX, expectedZ]);
    expect(numbers(ball.x, ball.z, ball.vx, ball.vz)).toEqual([bx, bz, 0, 0]);
  }
});

test("the walker checks each foot corner at the ramp, even when the middle has room", () => {
  for (const [x, z, side] of [[83, 1035, 1], [83, 1165, 1], [217, 1035, -1], [217, 1165, -1]] as const) {
    const { game, third } = world();
    Object.assign(third.player, { x, z, vx: side * 240 });
    tick(game, { right: side === 1, left: side === -1 });
    expect([third.player.x, third.player.z]).toEqual([x, z]);
  }
  const shallower = world();
  Object.assign(shallower.third.player, { x: 83, z: 1040 - 12.8 * Math.SQRT1_2, vx: 240 });
  tick(shallower.game, { right: true });
  expect(shallower.third.player.x).toBeGreaterThan(83);

  const middle = world();
  Object.assign(middle.third.player, { x: 150, y: 32.5, z: 1161, vz: -300 });
  tick(middle.game, { down: true });
  expect(middle.third.player.z).toBe(1161);
});

test("a parked traffic car pushes the walker out of the nearest face", () => {
  const observations: unknown[] = [];
  for (const [label, across, along, y] of [
    ["right side", 31, 5, 0], ["left side", -31, -15, 0], ["front", 11, 93, 0], ["rear", -11, -92, 0],
    ["clear", 52, -10, 0],
  ] as const) {
    const { game, third } = world();
    const t = spawnTraffic(0, 600, seeded(7));
    const heading = 0.41, mid = along - 21.6;
    Object.assign(t, { car: parkedCar(430, 430, heading), loose: true });
    third.traffic = [t];
    Object.assign(third.player, { x: 430 + across * Math.cos(heading) + mid * Math.sin(heading), y, z: 430 - across * Math.sin(heading) + mid * Math.cos(heading) });
    tick(game);
    const p = third.player;
    observations.push([label, numbers(p.x, p.y, p.z, p.vx, p.vz), game.events.map((e) => e.type)]);
  }
  expect(observations).toMatchInlineSnapshot(`
    [
      [
        "right side",
        [
          468.5054296,
          0,
          395.1642154,
          0,
          0,
        ],
        [],
      ],
      [
        "left side",
        [
          370.2885541,
          0,
          416.0449568,
          0,
          0,
        ],
        [],
      ],
      [
        "front",
        [
          471.1798566,
          0,
          497.1507216,
          0,
          0,
        ],
        [],
      ],
      [
        "rear",
        [
          371.6002204,
          0,
          323.2296589,
          0,
          0,
        ],
        [],
      ],
      [
        "clear",
        [
          465.094228,
          0,
          380.2912969,
          0,
          0,
        ],
        [],
      ],
    ]
  `);
});

test("traffic cars can hit each other and an abandoned sedan does not shake the view", () => {
  const observations: unknown[] = [];
  for (const mode of ["traffic pair", "driven prop", "abandoned prop"] as const) {
    const { game, third } = world(mode === "driven prop" ? "drive" : "dive");
    if (mode === "traffic pair") {
      const a = spawnTraffic(0, 600, seeded(1));
      const b = spawnTraffic(0, 600, seeded(2));
      Object.assign(a, { car: { ...parkedCar(540, 380, 0.12), vz: 655, hitPoints: 2 }, loose: true });
      Object.assign(b, { car: { ...parkedCar(558, 482, Math.PI / 2), vx: 180, hitPoints: 2 }, loose: true });
      third.traffic = [a, b];
      tick(game);
      observations.push([mode, ...[a, b].map(({ car }) => numbers(car.x, car.z, car.vx, car.vz, car.spin, car.hitPoints, car.wrecked))]);
      continue;
    }
    Object.assign(third.car, { x: -110, z: 811, heading: 0.12, vx: 112, vz: 555 });
    if (mode === "driven prop") Object.assign(third.player, { x: -110, z: 811 });
    tick(game);
    const c = third.car;
    observations.push([mode, numbers(c.x, c.z, c.vx, c.vz, c.spin, c.hitPoints), third.sparks, game.events.map((e) => e.type)]);
  }
  expect(observations).toMatchInlineSnapshot(`
    [
      [
        "traffic pair",
        [
          540.0250908,
          382.2497067,
          46.115276,
          384.042926,
          -1.5261854,
          1.8719114,
          -1,
        ],
        [
          559.494986,
          485.1992713,
          136.2939469,
          269.8344447,
          4.9022625,
          1.8719114,
          -1,
        ],
      ],
      [
        "driven prop",
        [
          -110.5799534,
          803.2283637,
          16.2518318,
          -102.0235622,
          -3.4857546,
          2.6891175,
        ],
        [
          {
            "power": 0.31088246393953006,
            "time": 1.6083333333333334,
            "x": -114.73454166244919,
            "y": 19.2,
            "z": 880.7674588074049,
          },
        ],
        [
          "crash",
        ],
      ],
      [
        "abandoned prop",
        [
          -110.5799534,
          803.2283637,
          16.2518318,
          -102.0235622,
          -3.4857546,
          2.6891175,
        ],
        [
          {
            "power": 0.31088246393953006,
            "time": 1.6083333333333334,
            "x": -114.73454166244919,
            "y": 19.2,
            "z": 880.7674588074049,
          },
        ],
        [],
      ],
    ]
  `);
});

test("three-dimensional virus aiming, launch, flight and respawn use all axes", () => {
  const observations: unknown[] = [];
  for (const scene of ["aim", "lock", "launch", "flight", "kicked", "at range", "beyond range", "floor", "parked car", "above parked car"] as const) {
    const { game, third } = world();
    const v = third.virus;
    Object.assign(v, { x: 470, y: 161, z: 575, dx: 0.36, dy: -0.48, dz: 0.8, warning: 0 });
    game.speed = 1350;
    if (scene === "aim") v.warning = 0.4;
    if (scene === "lock") v.warning = 0.150000001;
    if (scene === "launch") v.warning = DT;
    if (scene === "kicked") v.kicked = true;
    if (scene === "at range" || scene === "beyond range") Object.assign(v, { x: third.player.x + (scene === "at range" ? 650 : 650.5), y: 400, z: third.player.z, dx: 0, dy: 0, dz: 0 });
    if (scene === "floor") Object.assign(v, { x: 604, z: 256, y: -20.01, dx: 0, dy: 0, dz: 0 });
    if (scene === "parked car" || scene === "above parked car") {
      Object.assign(third.car, { x: 600, y: 4, z: 480, heading: 0.53 });
      Object.assign(v, { x: 615, z: 508, y: scene === "parked car" ? 48.8 : 49, dx: 0, dy: 0, dz: 0 });
    }
    tick(game);
    observations.push(`${scene}: ${numbers(v.x, v.y, v.z, v.dx, v.dy, v.dz, v.warning).join(" ")} | ${game.events.map((e) => e.type).join(" ")}`);
  }
  expect(observations).toMatchInlineSnapshot(`
    [
      "aim: 470 161 575 0.2140582 -0.2590104 -0.941856 0.3916667 | ",
      "lock: 470 161 575 0.36 -0.48 0.8 0.1416667 | ",
      "launch: 474.05 155.6 584 0.36 -0.48 0.8 0 | launch",
      "flight: 474.05 155.6 584 0.36 -0.48 0.8 0 | ",
      "kicked: 478.1 150.2 593 0.36 -0.48 0.8 0 | ",
      "at range: 1220 400 135 0 0 0 0 | ",
      "beyond range: 516 120 615 0 0 0 0.3 | ",
      "floor: 516 120 615 0 0 0 0.3 | splat",
      "parked car: 516 120 615 0 0 0 0.3 | splat",
      "above parked car: 615 49 508 0 0 0 0 | ",
    ]
  `);
});

test("a returning virus spawns above the tall post only inside its twenty-pixel clearance", () => {
  for (const [offset, height] of [[0, 240], [25, 240], [26, 120], [-26, 120]] as const) {
    const game = new Game(() => 0.5);
    game.start();
    game.cheat("dive");
    const third = game.third;
    if (!third) throw new Error("Expected the 3D world");
    third.time = THIRD_IN;
    Object.assign(third.player, { x: -370 + offset, z: 40 });
    Object.assign(third.virus, { x: 600, y: 400, z: 40, warning: 0, dx: 0, dy: 0, dz: 0 });
    tick(game);
    expect([third.virus.x, third.virus.y, third.virus.z]).toEqual([-370 + offset, height, 520]);
    expect(third.virus.warning).toBeGreaterThan(0);
  }
});

test("a returning virus lines up ahead of the sedan with the drawn side offset", () => {
  const game = new Game(() => 0.75);
  game.start();
  game.cheat("drive");
  const third = game.third;
  if (!third) throw new Error("Expected the 3D world");
  third.time = THIRD_IN;
  Object.assign(third.car, { x: 570, z: 135, heading: Math.PI / 3 });
  Object.assign(third.player, { x: 570, z: 135 });
  Object.assign(third.virus, { x: 1570, y: 400, z: 135, warning: 0, dx: 0, dy: 0, dz: 0 });
  tick(game);
  expect(numbers(third.virus.x, third.virus.y, third.virus.z)).toEqual([1023.1921938, 120, 310.0480947]);
  expect(third.virus.warning).toBeGreaterThan(0);
});

test("the driver reaches the virus only inside the sedan's front and vertical limits", () => {
  for (const [dx, dz, y, hits] of [
    [0, 69.9, 24, true], [0, 70, 24, false],
    [70, 0, 24, false], [-69.9, 0, 24, true],
    [0, 0, 69.9, true], [0, 0, 70, false],
    [0, 0, -19.9, true], [0, 0, -20, false],
  ] as const) {
    const { game, third } = world("drive");
    Object.assign(third.virus, { x: third.car.x + dx, z: third.car.z + dz, y, warning: 0, dx: 0, dy: 0, dz: 0 });
    tick(game);
    expect(game.events.some((event) => event.type === "smash")).toBe(hits);
  }
});

test("a 3D smash does not leave a near-miss sound waiting in the room", () => {
  const { game, third } = world("drive");
  Object.assign(third.virus, { x: third.car.x, y: 35, z: third.car.z, warning: 0, dx: 0, dy: 0, dz: 0 });
  tick(game);
  expect(game.events).toContainEqual({ type: "smash" });
  third.time = THIRD_TIME + THIRD_OUT - DT;
  tick(game);
  expect(game.third).toBeNull();
  game.events.length = 0;
  game.warning = 0;
  game.virus.setXY(239, -100);
  game.virus.setDirection(90);
  tick(game);
  expect(game.warning).toBeGreaterThan(0);
  expect(game.events.some((event) => event.type === "nearMiss")).toBe(false);
});

test("a dive starts the virus still and pauses the room replay until the player returns", () => {
  const game = room();
  tick(game);
  game.cheat("dive");
  const third = game.third;
  if (!third) throw new Error("Expected the 3D world");
  expect([third.virus.dx, third.virus.dy, third.virus.dz, third.virus.kicked]).toEqual([0, 0, 0, false]);
  expect(third.virus.warning).toBeGreaterThan(0);
  tick(game);
  expect(game.replay).toHaveLength(1);
  third.time = THIRD_TIME + THIRD_OUT - DT;
  tick(game);
  expect(game.replay).toHaveLength(2);
});

test("after a dive, escape or shatter, a far virus flight does not make a near-miss sound", () => {
  for (const mode of ["dive", "escape", "freeze"] as const) {
    const game = room();
    game.cheat(mode);
    if (game.third) {
      game.third.time = THIRD_TIME + THIRD_OUT - DT;
      tick(game);
    } else if (mode === "escape") {
      game.escapeTime = ESCAPE_STUCK - DT;
      tick(game);
    } else {
      game.virus.setXY(game.player.x, game.player.y);
      tick(game);
      expect(game.events.some(({ type }) => type === "shatter")).toBe(true);
    }
    game.events.length = 0;
    game.virus.setXY(200, 80);
    game.virus.setDirection(90);
    game.warning = 0;
    for (let i = 0; i < 80 && game.warning === 0; i++) tick(game);
    expect(game.warning).toBeGreaterThan(0);
    expect(game.events.some(({ type }) => type === "nearMiss")).toBe(false);
  }
});

test("the virus splats only inside the whole rotated body of a parked car", () => {
  for (const [across, along, y, hits] of [
    [34, 45, 21, true], [36, 45, 21, false], [-36, -60, 21, false],
    [27, 63, 21, true], [27, 65, 21, false],
    [-34, -104, 21, true], [-34, -109, 21, false],
    [0, 0, 3.99, false], [0, 0, 4, true], [0, 0, 48.8, true], [0, 0, 48.81, false],
  ] as const) {
    const { game, third } = world();
    Object.assign(third.car, { x: 520, y: 4, z: 440, heading: 0.61 });
    const [x, z] = carPoint(third.car, across, along);
    Object.assign(third.virus, { x, y, z, warning: 0, dx: 0, dy: 0, dz: 0 });
    tick(game);
    expect(game.events.some((event) => event.type === "splat")).toBe(hits);
  }
});

test("the virus ignores the sedan once the player drives it, but still hits traffic", () => {
  const { game, third } = world("drive");
  Object.assign(third.car, { x: 520, y: 4, z: 440, heading: 0 });
  expect(game["virusHits"](520, 21, 440)).toBe(false);
  const traffic = spawnTraffic(520, 440, () => 0.5);
  Object.assign(traffic.car, { x: 520, y: 4, z: 440, heading: 0 });
  third.traffic.push(traffic);
  expect(game["virusHits"](520, 21, 440)).toBe(true);
});

test("a 3D virus respawns only after it passes the exact flight radius", () => {
  for (const [x, respawned] of [[1220, false], [1220.01, true]] as const) {
    const { game, third } = world();
    Object.assign(third.virus, { x, z: 135, y: 400, warning: 0, dx: 0, dy: 0, dz: 0 });
    tick(game);
    expect(third.virus.warning > 0).toBe(respawned);
    if (!respawned) expect(third.virus.x).toBe(x);
  }
});

test("a fast virus hits the thin post during the frame and draws its splat at the hit", () => {
  const { game, third } = world();
  Object.assign(third.player, { x: -300, z: 420 });
  Object.assign(third.virus, { x: -370, y: 90, z: 490, warning: 0, dx: 0, dy: 0, dz: 1 });
  game.speed = 7200;
  tick(game);
  expect(third.splats).toEqual([{ x: -370, y: 90, z: 520, time: third.time }]);
  expect(game.events).toContainEqual({ type: "splat" });
});

test("feet step onto a low ramp and reset at the floor, with a sound only above the landing threshold", () => {
  const step = world();
  Object.assign(step.third.player, { x: 150, z: 1100, y: 38, vy: 0 });
  tick(step.game);
  expect(step.third.player.y).toBe(28);
  for (const finalSpeed of [-64.01, -64, -63.99]) {
    const { game, third } = world();
    Object.assign(third.player, { y: -finalSpeed * DT, vy: finalSpeed + 512 * DT, jumps: 1 });
    tick(game);
    expect([third.player.y, third.player.vy, third.player.jumps]).toEqual([0, 0, 0]);
    expect(game.events.some((event) => event.type === "footLand")).toBe(finalSpeed < -64);
  }
});

test("traffic wrecks, stale effects, ball contact and coin pickup update the public world", () => {
  const { game, third } = world("drive");
  const t = spawnTraffic(0, 600, seeded(10));
  Object.assign(t, { car: parkedCar(430, 430), loose: true });
  t.car.wrecked = 0;
  third.traffic = [t];
  third.sparks.push({ x: 10, y: 20, z: 30, time: third.time - 0.7, power: 0.2 }, { x: 5, y: 20, z: -30, time: third.time - 0.1, power: 0.3 });
  third.blasts.push({ x: 10, z: 30, time: third.time - 1.5 });
  third.splats.push({ x: 30, y: 40, z: 50, time: third.time - 0.8 });
  const coin = cellCoins(-1, -1)[0];
  if (!coin) throw new Error("Expected the first road coin");
  Object.assign(third.car, { x: coin.x - 45, y: 0, z: coin.z - 30, heading: 0.28, vx: 120, vz: 150 });
  Object.assign(third.player, { x: third.car.x, y: 0, z: third.car.z });
  third.balls.set("a", Object.assign(restingBall("a", coin.x + 148, coin.z + 60, 25, [1, 2, 3]), { vx: 42, vz: 33, asleep: false }));
  third.balls.set("b", restingBall("b", coin.x + 174, coin.z + 82, 25, [4, 5, 6]));
  tick(game, { gas: true, right: true });
  expect(t.car.husk).toBe(true);
  expect(third.sparks.map(({ x }) => x)).toEqual([5]);
  expect(third.blasts.map(({ x }) => x)).toEqual([430]);
  expect(third.splats).toHaveLength(0);
  expect(third.coins.has(coin.id)).toBe(true);
  expect(game.events.map((e) => e.type)).toEqual(["explode", "coin", "coin"]);
  const trace = [third.car, third.player, third.balls.get("a"), third.balls.get("b")].map((obj) => {
    if (!obj) throw new Error("Expected the 3D body");
    return numbers(obj.x - coin.x, obj.y, obj.z - coin.z, obj.vx, obj.vy, obj.vz);
  });
  expect(trace).toMatchInlineSnapshot(`
    [
      [
        -44.0709679,
        0,
        -28.7094054,
        111.4838534,
        0,
        154.8713477,
      ],
      [
        -44.0709679,
        0,
        -28.7094054,
        0,
        0,
        0,
      ],
      [
        142.0959811,
        0,
        54.9782895,
        5.2799377,
        0,
        1.9291038,
      ],
      [
        180.2499576,
        0,
        87.2935194,
        36.2327019,
        0,
        30.6879702,
      ],
    ]
  `);
  tick(game);
  expect(game.coins).toBe(2);
});

test("an explosion stops drawing at the exact end of its lifetime", () => {
  const { game, third } = world();
  third.time = 3 - DT;
  third.blasts = [
    { x: 1, z: 30, time: 1.8 },
    { x: 2, z: 30, time: 1.800001 },
    { x: 3, z: 30, time: 1.799999 },
  ];
  tick(game);
  expect(third.time).toBe(3);
  expect(third.blasts.map((blast) => blast.x)).toEqual([2]);
});

test("standing balls stay still until one rolls into the other, making a sound at a real impact", () => {
  for (const speed of [0, 160, 800]) {
    const { game, third } = world();
    const a = restingBall("first", 600, 420, 20, [200, 200, 200]);
    const b = restingBall("second", 630, 420, 20, [200, 200, 200]);
    if (speed) Object.assign(b, { vx: -speed, asleep: false });
    third.balls.set(a.id, a);
    third.balls.set(b.id, b);
    tick(game);
    const bounce = game.events.find((event) => event.type === "bounce");
    if (!speed) {
      expect([a.x, b.x, a.vx, b.vx]).toEqual([600, 630, 0, 0]);
      expect(bounce).toBeUndefined();
    } else {
      expect(a.vx).toBeLessThan(0);
      expect(bounce?.power).toBeGreaterThan(0);
      if (speed === 160) expect(bounce?.power).toBeLessThan(1);
      else expect(bounce?.power).toBe(1);
    }
  }
});

test("coin reach is measured at the walker's chest or above the sedan", () => {
  const coin = cellCoins(0, 0)[0];
  if (!coin) throw new Error("Expected the first coin");
  for (const [mode, y, collects] of [
    ["dive", 47.99, true], ["dive", 48, false],
    ["drive", 90, true], ["drive", 120, false],
  ] as const) {
    const { game, third } = world(mode);
    Object.assign(third.player, { x: coin.x, y, z: coin.z, vy: 512 * DT });
    if (mode === "drive") Object.assign(third.car, { x: coin.x, y, z: coin.z, airborne: true });
    tick(game);
    expect(third.coins.has(coin.id)).toBe(collects);
  }
});

test("the game brings traffic and balls near the player's new cell", () => {
  const { game, third } = world();
  const p = third.player;
  [p.x, p.z] = [-3 * CELL + 110, 2 * CELL + 570];
  tick(game, { forward: true, left: true });
  expect(third.traffic).toHaveLength(5);
  expect(third.balls.size).toBeGreaterThan(0);
  expect([...third.balls.keys()].some((id) => id.startsWith("-3,2,"))).toBe(cellBalls(-3, 2).length > 0);
});

test("a player above a parked car is not shoved sideways", () => {
  const { game, third } = world();
  const t = spawnTraffic(0, 600, seeded(7));
  Object.assign(t, { car: parkedCar(430, 430, 0.41), loose: true });
  third.traffic = [t];
  Object.assign(third.player, { x: 441, y: 70, z: 425 });
  tick(game);
  expect([third.player.x, third.player.z]).toEqual([441, 425]);
});

test("a player above a parked car or under it is shoved only while the bodies overlap in height", () => {
  for (const [playerY, carY, pushed] of [
    [44.79, 0, true], [44.8, 0, false], [44.81, 0, false],
    [0, 57.59, true], [0, 57.6, false], [0, 57.61, false],
  ] as const) {
    const { game, third } = world();
    Object.assign(third.car, { x: 430, y: carY, z: 430, heading: 0.41 });
    Object.assign(third.player, { x: 441, y: playerY, z: 425, vy: 512 * DT });
    tick(game);
    expect(third.player.x !== 441 || third.player.z !== 425).toBe(pushed);
  }
});

test("three cars pile up in road order without hitting a pair twice", () => {
  const { game, third } = world();
  const cars = [
    { ...parkedCar(800, 300), vz: 655, hitPoints: 2 },
    { ...parkedCar(800, 466), vz: 180, hitPoints: 2 },
    { ...parkedCar(800, 632), vz: -480, hitPoints: 2 },
  ];
  third.traffic = cars.map((car, i) => ({ ...spawnTraffic(0, 600, seeded(i + 4)), car, loose: true }));
  tick(game);
  expect(cars.map((car) => numbers(car.x, car.z, car.vx, car.vz, car.spin, car.hitPoints))).toMatchInlineSnapshot(`
    [
      [
        800,
        300.8734948,
        0,
        357.4641105,
        0,
        1.8608861,
      ],
      [
        800,
        464.4394759,
        0,
        -121.0252409,
        0,
        1.5809487,
      ],
      [
        800,
        635.6394759,
        0,
        117.8547097,
        0,
        1.7200626,
      ],
    ]
  `);
});

test("traffic rebounds and takes damage when only the first and third of four cars collide", () => {
  const { game, third } = world();
  const first = { ...parkedCar(800, 300), vz: 655, hitPoints: 2 };
  const second = { ...parkedCar(1040, 300), hitPoints: 2 };
  const thirdCar = { ...parkedCar(800, 466), vz: -480, hitPoints: 2 };
  const fourth = { ...parkedCar(1040, 800), hitPoints: 2 };
  third.traffic = [first, second, thirdCar, fourth].map((car, i) => ({ ...spawnTraffic(0, 600, seeded(i + 4)), car, loose: true }));
  tick(game);
  expect(first.vz).toBeLessThan(0);
  expect(thirdCar.vz).toBeGreaterThan(0);
  expect(first.hitPoints).toBeLessThan(2);
  expect(thirdCar.hitPoints).toBeLessThan(2);
  expect([second.vz, fourth.vz, second.hitPoints, fourth.hitPoints]).toEqual([0, 0, 2, 2]);
});

test("a traffic car squeezed between two others is pushed off each neighbor once an update", () => {
  const { game, third } = world();
  const width = 2 * HALF_WIDTH;
  // Side by side and at rest: the middle car is 8 into the left one and 4 into the right one.
  const middle = parkedCar(800, 300);
  const left = parkedCar(800 - width + 8, 300);
  const right = parkedCar(800 + width - 4, 300);
  third.traffic = [middle, left, right].map((car, i) => ({ ...spawnTraffic(0, 600, seeded(i + 4)), car, loose: true }));
  game["updateTraffic"]();
  // The left pair parts by 4 each. That puts the middle car 8 into the right one, and they part by 4 each.
  // The middle car is back in the left one, which waits for the next update.
  expect(numbers(left.x - (800 - width), middle.x - 800, right.x - (800 + width))).toEqual([4, 0, 0]);
  expect(numbers(left.z, middle.z, right.z)).toEqual([300, 300, 300]);
  expect([left, middle, right].map((car) => [car.hitPoints, car.wrecked])).toEqual(Array(3).fill([parkedCar(0, 0).hitPoints, -1]));
});

test("a resting ball is left alone at exactly its radius from the sedan, and pushed out any closer", () => {
  const corner = Math.hypot(HALF_WIDTH, HALF_LENGTH + CENTER_AHEAD);
  for (const [place, gap, touched] of [
    ["side", 0, false], ["side", -0.5, true],
    ["rear corner", 1e-9, false], ["rear corner", -1e-9, true],
  ] as const) {
    const { game, third } = world();
    third.traffic = [];
    const car = Object.assign(third.car, { x: 0, z: 600, heading: 0, vx: 0, vz: 0 });
    // Beside the sedan the sums are exact, so the ball is a whole radius away to the last bit.
    const x = HALF_WIDTH + 16;
    const radius = x - HALF_WIDTH;
    // Behind a rear corner the ball is on the line from the car's middle through that corner.
    const scale = (corner + radius + gap) / corner;
    const [startX, startZ] = place === "side" ? [x + gap, car.z] : [HALF_WIDTH * scale, car.z - (HALF_LENGTH + CENTER_AHEAD) * scale];
    const ball = restingBall(`test-${place}`, startX, startZ, radius, [1, 1, 1]);
    third.balls.set(ball.id, ball);
    tick(game);
    expect([place, gap, ball.x !== startX || ball.z !== startZ]).toEqual([place, gap, touched]);
    if (place === "side") expect(ball.x).toBe(x);
    // Pushed out, the ball ends a radius from the corner. The gap is a thousand times this tolerance.
    else expect(Math.abs(Math.hypot(ball.x - HALF_WIDTH, ball.z - (car.z - HALF_LENGTH - CENTER_AHEAD)) - (touched ? radius : radius + gap))).toBeLessThan(1e-12);
  }
});

test("running, flying and walking change speed by one frame's step and stop exactly at the wanted speed", async () => {
  const anySpeed = fc.double({ min: -400, max: 400, noNaN: true });
  // The rule, with its last step spelled out: all the way when the wanted speed is within one frame's change.
  const toward = (speed: number, wanted: number, change: number) => (Math.abs(wanted - speed) <= change ? wanted : speed + Math.sign(wanted - speed) * change);
  // Stopping and turning brake harder than speeding up.
  const run = (speed: number, wanted: number) => toward(speed, wanted, (wanted === 0 || Math.sign(wanted) === -Math.sign(speed) ? RUN_BRAKING : RUN_ACCELERATION) * DT);

  // The room: braking from 400 takes 6 frames, then the shoes' 960 takes 20.
  const runner = room();
  Object.assign(runner, { warning: Infinity });
  runner.virus.visible = false;
  await fc.assert(fc.property(anySpeed, fc.boolean(), fc.boolean(), fc.boolean(), (speed, left, right, shoes) => {
    const wanted = left === right ? 0 : (left ? -1 : 1) * PLAYER_SPEED * (shoes ? SHOES_SPEED : 1);
    runner.vx = speed;
    for (let i = 0; i < 28; i++) {
      runner.powers.shoes = shoes ? 5 : 0;
      runner.player.setXY(0, GROUND_Y);
      const next = run(runner.vx, wanted);
      tick(runner, { left, right });
      expect(runner.vx).toBe(next);
    }
    expect(runner.vx).toBe(wanted);
  }), { numRuns: 40 });

  // The jetpack reaches its speed in 0.1 s: from 400 one way to 300 the other takes 28 frames.
  const flyer = room();
  Object.assign(flyer, { warning: Infinity });
  flyer.virus.visible = false;
  await fc.assert(fc.property(anySpeed, fc.boolean(), fc.boolean(), (speed, jump, down) => {
    const wanted = jump === down ? 0 : jump ? FLY_SPEED : -FLY_SPEED;
    Object.assign(flyer, { vy: speed, onGround: false });
    for (let i = 0; i < 30; i++) {
      flyer.powers.jetpack = 5;
      flyer.player.setXY(-200, 0);
      const next = toward(flyer.vy, wanted, FLY_SPEED * 10 * DT);
      tick(flyer, { jump, down });
      expect(flyer.vy).toBe(next);
    }
    expect(flyer.vy).toBe(wanted);
  }), { numRuns: 40 });

  // On foot in 3D: 6 frames to brake from 400, then 6 to reach 300. A diagonal splits 300 between both axes.
  const { game, third } = world();
  const p = third.player;
  await fc.assert(fc.property(anySpeed, anySpeed, fc.constantFrom(-1, 0, 1), fc.constantFrom(-1, 0, 1), (vx, vz, across, ahead) => {
    const length = Math.hypot(across, ahead) || 1;
    const wanted = [(across / length) * 300, (ahead / length) * 300] as const;
    Object.assign(p, { vx, vz });
    for (let i = 0; i < 14; i++) {
      third.time = THIRD_IN;
      Object.assign(p, { x: 570, y: 0, z: 135 });
      const next = [run(p.vx, wanted[0]), run(p.vz, wanted[1])];
      tick(game, { left: across < 0, right: across > 0, down: ahead < 0, forward: ahead > 0 });
      expect([p.vx, p.vz]).toEqual(next);
    }
    expect([p.vx, p.vz]).toEqual([...wanted]);
  }), { numRuns: 20 });
});

test("a virus can pass through the portal once, only at a side and inside both endpoints", () => {
  for (const [x, y, power, crosses] of [[238, -155, 5, false], [238, -154, 0, false], [238, -45, 5, false], [203, -100, 5, false], [204, -100, 5, true]] as const) {
    const game = room();
    game.warning = 0;
    game.virus.size = 500;
    game.virus.setDirection(90);
    game.virus.setXY(x, y);
    game.speed = 120;
    game.powers.portal = power;
    tick(game);
    expect(game.events.some((event) => event.type === "portal")).toBe(crosses);
    if (!crosses) continue;
    expect(game.virus.x).toBe(-210);
    game.virus.setXY(238, -100);
    game.speed = 120;
    game.events.length = 0;
    tick(game);
    expect(game.events.some((event) => event.type === "portal")).toBe(false);
    expect(game.warning).toBeGreaterThan(0);
  }
});

test("a jetpack dives into the real screen only when its costume reaches the screen", () => {
  for (const [side, gap, dives] of [
    ["left", -0.01, true], ["left", 0.01, false],
    ["right", -0.01, true], ["right", 0.01, false],
    ["below", -0.01, true], ["below", 0.01, false],
  ] as const) {
    const game = room();
    game.cheat("jetpack");
    game.onGround = false;
    game.virus.visible = false;
    game.player.setCostume("jump");
    game.player.x = game.player.y = 0;
    const { left, right, top } = game.player.bounds();
    game.player.x = side === "left" ? -51 - right - gap : side === "right" ? 51 - left + gap : 0;
    game.player.y = side === "below" ? SCREEN.top - SCREEN.height - top - gap : 100;
    game.events.length = 0;
    tick(game);
    expect(game.events.some((event) => event.type === "dive")).toBe(dives);
    expect(game.third !== null).toBe(dives);
  }
});

test("3D kicks hit at either end of the contact window and send the virus along the foot's heading", () => {
  for (const [time, gap, freeze, hits] of [
    [0.099, 0, false, false], [0.1, 0, false, true],
    [0.45, 0, false, true], [0.451, 0, false, false],
    [0.2, 12, false, true], [0.2, 41.59, false, true], [0.2, 41.61, false, false],
    [0.2, 0, true, true],
  ] as const) {
    const { game, third } = world();
    const p = third.player;
    p.y = 70;
    p.vy = 512 * DT;
    p.facing = 0.73;
    p.kick = time - DT;
    const [sin, cos] = [Math.sin(p.facing), Math.cos(p.facing)];
    Object.assign(third.virus, { x: p.x + (19.2 + gap) * sin, y: 95.6, z: p.z + (19.2 + gap) * cos });
    if (freeze) game.powers.freeze = 5;
    tick(game);
    expect(game.events.some((event) => event.type === (freeze ? "shatter" : "smash"))).toBe(hits);
    if (hits && !freeze) {
      expect(numbers(third.virus.dx, third.virus.dy, third.virus.dz)).toEqual([0.6294305, 0.3303504, 0.7033391]);
    }
  }
});

test("the driver can hit the tall ramp wall, nudge a prop, or wreck a smoking traffic car", () => {
  const ramp = world("drive");
  Object.assign(ramp.third.car, { x: 150, z: 1226, heading: Math.PI, vz: -800 });
  tick(ramp.game);
  expect(ramp.third.car.vz).toBeGreaterThan(-300);
  expect(ramp.game.events.some((event) => event.type === "crash")).toBe(true);

  const nudge = world("drive");
  Object.assign(nudge.third.car, { x: -110, z: 811, heading: 0, vz: 100 });
  tick(nudge.game);
  expect(nudge.game.events).toContainEqual({ type: "crash", power: 0 });
  expect(nudge.third.sparks).toEqual([]);

  const traffic = world("drive");
  Object.assign(traffic.third.car, { x: 570, z: 200, heading: 0, vz: 800 });
  const target = spawnTraffic(0, 600, seeded(2));
  Object.assign(target, { car: { ...parkedCar(570, 350), hitPoints: 0.01 }, loose: true });
  traffic.third.traffic = [target];
  tick(traffic.game);
  expect(target.car.wrecked).toBe(0);
  expect(traffic.third.car.hitPoints).toBeLessThan(3);
});

test("a centered prop contact makes a sound and shakes the camera only above their impulse thresholds", () => {
  // Measure the collision step on its own so tire drag cannot move the exact endpoints.
  for (const [impulse, y, drive, power] of [
    [2999, 0, true, null],
    [3000, 0, true, null],
    [3001, 0, true, 0],
    [19000, 0, true, 0],
    [19001, 0, true, 0.19001],
    [130000, 0, true, 1],
    [19001, 0, false, null],
    [19001, 69.999, true, 0.19001],
    [19001, 70, true, null],
    [19001, 70.001, true, null],
  ] as const) {
    const { game, third } = world("drive");
    const vz = ((impulse * (1 / 1500)) / 1.25) * 32;
    Object.assign(third.car, { x: -110, y, z: 811, heading: 0, vz });
    game["crashes"](third.car, drive);
    const crash = game.events.filter((event) => event.type === "crash");
    if (power === null) expect(crash).toHaveLength(0);
    else {
      expect(crash).toHaveLength(1);
      expect(crash[0]?.power).toBeCloseTo(power, 10);
    }
  }
});

test("either front or rear corner can hit the ramp wall, but not when the car clears its top", () => {
  for (const [x, z, heading] of [[72, 1226, Math.PI], [228, 1226, Math.PI], [72, 1266, 0], [228, 1266, 0]] as const) {
    for (const y of [0, 42]) {
      const { game, third } = world("drive");
      Object.assign(third.car, { x, y, z, heading, vz: -800, airborne: y > 0 });
      tick(game);
      const hit = game.events.some((event) => event.type === "crash");
      expect(hit).toBe(y === 0);
      expect(third.car.vz > -300).toBe(y === 0);
    }
  }
});

test("a ramp wall only hits the corner whose axle and body are both low enough", () => {
  for (const x of [59.8, 240.2]) {
    for (const [axle, z, tip] of [["front", 1076, 0.3], ["rear", 1247.2, -0.3]] as const) {
      for (const [rear, front, pitch, hits] of [
        [0, 0, 0, true],
        [0, 0, tip, axle === "front"],
        [axle === "rear" ? 38 : 0, axle === "front" ? 38 : 0, 0, false],
        [axle === "front" ? 38 : 0, axle === "rear" ? 38 : 0, 0, true],
      ] as const) {
        const { game, third } = world("drive");
        const car = third.car;
        Object.assign(car, { x, z, y: 0, heading: 0, pitch, wheelY: [rear, 0, front, 0] });
        game["crashes"](car, true);
        expect(car.x !== x || car.z !== z).toBe(hits);
      }
    }
  }
});

test("virus contact stays inside terrain, scenery and the car and nudges a ball along its flight", () => {
  const { game, third } = world("drive");
  expect(game["virusHits"](570, -0.001, 135)).toBe(true);
  expect(game["virusHits"](570, 0, 135)).toBe(false);
  expect(game["virusHits"](-110, 69.999, 920)).toBe(true);
  expect(game["virusHits"](-110, 70, 920)).toBe(false);
  expect(game["virusHits"](-58.001, 45, 920)).toBe(true);
  expect(game["virusHits"](-58, 45, 920)).toBe(false);

  Object.assign(third.car, { x: 0, y: 90, z: 0, heading: 0, driving: false });
  expect(game["virusHits"](35.199, 100, 0)).toBe(true);
  expect(game["virusHits"](35.2, 100, 0)).toBe(false);
  expect(game["virusHits"](0, 100, 63.999)).toBe(true);
  expect(game["virusHits"](0, 100, 64)).toBe(false);
  third.car.driving = true;
  expect(game["virusHits"](0, 100, 0)).toBe(false);

  const ball = restingBall("flight", 570, 135, 20, [230, 30, 20]);
  third.balls.set(ball.id, ball);
  Object.assign(third.virus, { dx: 0.6, dy: 0.8, dz: 0 });
  expect(game["virusHits"](ball.x, ball.y + ball.r, ball.z)).toBe(true);
  expect(numbers(ball.vx, ball.vy, ball.vz)).toEqual([57.6, 76.8, 0]);
  expect(ball.asleep).toBe(false);
});

test("a live or frozen virus at exactly the player contact radius does not touch them", () => {
  for (const freeze of [false, true]) {
    for (const gap of [33.999, 34, 34.001]) {
      const { game, third } = world();
      Object.assign(third.virus, { x: third.player.x + gap, y: 40, z: third.player.z, dx: 0, dy: 0, dz: 0, warning: 0 });
      if (freeze) game.powers.freeze = 1;
      game["moveThirdVirus"]();
      expect(game.events.some((event) => event.type === (freeze ? "shatter" : "hit"))).toBe(gap < 34);
    }
  }
});

test("a ball makes a sound only above the bounce threshold and caps the sound for hard impacts", () => {
  for (const [impact, heard] of [[63.999, false], [64, false], [64.001, true], [500, true]] as const) {
    const { game, third } = world();
    const ball = { ...restingBall("fall", 570, 135, 10, [230, 30, 20]), y: 0.1, vy: 512 * DT - impact, asleep: false };
    third.balls.set(ball.id, ball);
    game["updateBalls"]();
    const sound = game.events.find((event) => event.type === "bounce");
    if (heard) expect(sound?.power).toBeCloseTo(Math.min(1, impact / 480), 12);
    else expect(sound).toBeUndefined();
    expect(ball.y).toBe(0);
    expect(ball.vy).toBeGreaterThan(0);
  }
});

test("a hop includes the exact step height and only one kick sound is emitted for a moving ball", () => {
  for (const [y, double] of [[11.2, false], [11.201, true]] as const) {
    const { game, third } = world();
    Object.assign(third.player, { y, vy: 0, jumps: 0 });
    game["hop"]();
    expect(game.events).toEqual([{ type: "hop", double }]);
  }

  const { game, third } = world();
  Object.assign(third.player, { x: 0, y: 0, z: 0, facing: 0, kick: 0.1 });
  const ball = restingBall("foot", 0, 19.2, 20, [230, 30, 20]);
  third.balls.set(ball.id, ball);
  game["kickBalls"]();
  game["kickBalls"]();
  expect(game.events).toEqual([{ type: "bounce", power: 1 }]);
  expect(ball.vz).toBeGreaterThan(0);
  for (const [x, hits] of [[41.6, true], [41.601, false]] as const) {
    game.events.length = 0;
    Object.assign(third.virus, { x, y: 25.6, z: 19.2, kicked: false });
    game["kickVirus"]();
    expect(game.events).toEqual(hits ? [{ type: "smash" }] : []);
  }
});

test("a row of three balls passes the impact from the first ball through the others in order", () => {
  const { game, third } = world();
  const balls = [620, 650, 680].map((x) => restingBall(String(x), x, 170, 16, [230, 30, 20]));
  const first = balls[0];
  if (!first) throw new Error("Expected the first ball");
  Object.assign(first, { vx: 120, asleep: false });
  for (const ball of balls) third.balls.set(ball.id, ball);
  game["updateBalls"]();
  expect(numbers(...balls.map((ball) => ball.vx))).toEqual([11.8937766, 10.7043989, 96.3395904]);
});

test("a parked car shoves along its length when the two directions are equally close", () => {
  const { game, third } = world();
  const car = parkedCar(0, 0);
  car.heading = 0;
  const shove = (z: number) => {
    Object.assign(third.player, { x: 10, y: 0, z });
    game["shove"](car);
    return numbers(third.player.x, third.player.z);
  };
  const tie = (99.6 - (49.2 - 10)) - 21.6;
  expect(shove(tie - 0.001)).toEqual([49.2, 38.799]);
  expect(shove(tie)).toEqual([10, 78]);
  expect(shove(tie + 0.001)).toEqual([10, 78]);

  car.heading = -0;
  Object.assign(third.player, { x: 49.2, y: 0, z: -0 });
  game["shove"](car);
  expect(Object.is(third.player.z, -0)).toBe(true);
  car.heading = 0;
  Object.assign(third.player, { x: -0, y: 0, z: 99.6 - 21.6 });
  game["shove"](car);
  expect(Object.is(third.player.x, -0)).toBe(true);
});

test("a walk against a ramp can slide on the free axis but cannot slide into a second wall", () => {
  const { game, third } = world();
  Object.assign(third.player, { x: 95, y: 0, z: 1030 });
  game["walkTo"](100, 1045);
  expect([third.player.x, third.player.z]).toEqual([100, 1030]);
  Object.assign(third.player, { x: 100, y: 0, z: 1035 });
  game["walkTo"](105, 1050);
  expect([third.player.x, third.player.z]).toEqual([100, 1035]);
});

test("a round prop steers the walker along its diagonal, but not from its exact top", () => {
  for (const [y, moved] of [[0, true], [70 - 1e-6, false], [70, false]] as const) {
    const { game, third } = world();
    Object.assign(third.player, { x: -80, y, z: 950 });
    game["walkTo"](-95, 939);
    const { x, z } = third.player;
    if (moved) {
      const distance = Math.hypot(15, 19);
      expect(x).toBeCloseTo(-110 + (15 * 64.8) / distance, 9);
      expect(z).toBeCloseTo(920 + (19 * 64.8) / distance, 9);
    } else expect([x, z]).toEqual([-95, 939]);
  }
});

test("the walker at the exact reach of a generated prop does not move a fraction of a pixel", () => {
  const { game, third } = world();
  const x = 22.074521837233764, z = 4173.309587129392;
  Object.assign(third.player, { x, z, step: 0 });
  game["walkTo"](x, z);
  expect([third.player.x, third.player.z, third.player.step]).toEqual([x, z, 0]);
});

test("traffic watches both a sedan and a walking player but ignores the player inside the sedan", () => {
  for (const [driving, sedanZ, gas] of [[false, -300, false], [true, 135, false], [true, -300, true]] as const) {
    const { game, third } = world();
    const car = parkedCar(856, 0);
    Object.assign(car, { speed: 170, vz: 170 });
    const driver = { ...spawnTraffic(0, 600, seeded(1)), car, line: 800, along: "z" as const, way: 1 as const };
    third.traffic = [driver];
    Object.assign(third.car, { x: 856, z: sedanZ, driving });
    Object.assign(third.player, { x: 856, z: 135 });
    game["updateTraffic"]();
    expect(car.gas).toBe(gas);
  }
});

test("traffic impact wrecks a weak driver this update and expires effects at their exact limits", () => {
  const { game, third } = world();
  const sedan = parkedCar(-110, 811);
  Object.assign(sedan, { vz: 800, speed: 800, hitPoints: 0.01 });
  const hit = { ...spawnTraffic(0, 600, seeded(1)), car: sedan, loose: true };
  const old = { ...spawnTraffic(0, 600, seeded(2)), car: parkedCar(800, 4000), loose: true };
  third.traffic = [hit, old];
  third.time = 0.6;
  const expires = { x: 10, y: 20, z: 30, time: 0, power: 1 };
  const stays = { ...expires, time: 1e-10 };
  third.sparks = [{ ...expires }, { ...stays }];
  third.splats = [{ ...expires }, { ...stays }];
  game["updateTraffic"]();
  expect(sedan.husk).toBe(true);
  expect(hit.loose).toBe(true);
  expect(third.blasts).toMatchObject([{ x: sedan.x, z: sedan.z, time: 0.6 }]);
  expect(third.traffic).toHaveLength(5);
  expect(third.traffic).toContain(hit);
  expect(third.traffic).not.toContain(old);
  expect(third.sparks).toEqual([stays]);
  expect(third.splats).toEqual([stays]);
});

test("a burning sedan throws the player out on the first eligible frame and on the driver's side", () => {
  const { game, third } = world("drive");
  const car = third.car;
  Object.assign(car, { wrecked: WRECK_BURN - DT, heading: 0.65 });
  tick(game);
  expect(car.driving).toBe(false);
  expect(car.husk).toBe(true);
  expect(car.wrecked).toBe(-1);
  expect(numbers(third.player.x - car.x, third.player.y, third.player.z - car.z)).toEqual([-59.8655017, 0, 45.5100177]);
  expect(game.events).toContainEqual({ type: "explode" });
});

test("a landing sedan clamps the sound level and carries the driver's step and heading", () => {
  for (const [falling, expectedSound] of [[-63.99, null], [-64, null], [-64.01, 64.01 / 256], [-768, 1]] as const) {
    const { game, third } = world("drive");
    const { car, player } = third;
    Object.assign(car, { y: 0, vx: 0, vy: falling, vz: 190, airborne: true, heading: 0 });
    tick(game, { left: true });
    expect(car.airborne).toBe(false);
    const sound = game.events.find((event) => event.type === "carLand");
    if (expectedSound === null) expect(sound).toBeUndefined();
    else expect(sound?.power).toBeCloseTo(expectedSound, 9);
    expect(car.steer).toBeLessThan(0);
    expect([player.x, player.y, player.z, player.facing]).toEqual([car.x, car.y, car.z, car.heading]);
    expect(player.step).toBeCloseTo(Math.abs(car.speed) / 120, 9);
  }
  const { game, third } = world("drive");
  tick(game, { left: true, right: true });
  expect(third.car.steer).toBe(0);
});

test("a walker must be moving into a powered portal, and can enter at its top", () => {
  for (const [side, y, power, beyond, movesIn, crosses] of [
    [1, -55, 5, 0.2, true, true], [-1, -55, 5, 0.2, true, true],
    [1, -54.999, 5, 0.2, true, false], [-1, -100, 0, 0.2, true, false],
    [1, -55, 5, 0.2, false, false], [-1, -55, 5, 0, true, false], [1, -55, 5, 0, true, false],
  ] as const) {
    const game = room();
    game.virus.visible = false;
    game.powers.portal = power;
    game.player.size = 100;
    const { left, right } = game.player.bounds();
    const half = (right - left) / 2;
    game.player.setXY(side * (PORTAL_X - half - RUN_ACCELERATION * DT * DT + beyond), y);
    tick(game, { left: movesIn && side === -1, right: movesIn && side === 1 });
    expect(game.events.some((event) => event.type === "portal")).toBe(crosses);
    if (crosses) {
      expect(game.player.x).toBeCloseTo(-side * (234 - half - 2), 9);
      expect(game.player.y).toBe(y);
      expect(game.player.direction).toBe(side * 90);
    }
  }
});

test("standing in either portal plane does not cross it and walking in the room still works", () => {
  for (const side of [-1, 1]) {
    const game = room();
    game.virus.visible = false;
    game.powers.portal = 5;
    game.player.size = 100;
    const { left, right } = game.player.bounds();
    const x = side * (PORTAL_X - (right - left) / 2 + 0.5);
    game.player.setXY(x, GROUND_Y);
    tick(game);
    expect(game.events).toEqual([]);
    expect(game.player.x).toBe(x);
    game.player.setXY(0, GROUND_Y);
    tick(game, { right: true });
    expect(game.player.x).toBeCloseTo(RUN_ACCELERATION * DT * DT, 12);
  }
});

test("the dive screen needs overlap rather than exact contact on all four sides", () => {
  const game = room();
  game.player.size = 100;
  game.player.setXY(0, 0);
  const { left, right, top, bottom } = game.player.bounds();
  const middleX = SCREEN.left + SCREEN.width / 2;
  const middleY = SCREEN.top - SCREEN.height / 2;
  for (const [x, y, dx, dy] of [
    [SCREEN.left - right, middleY, 0.001, 0],
    [SCREEN.left + SCREEN.width - left, middleY, -0.001, 0],
    [middleX, SCREEN.top - bottom, 0, -0.001],
    [middleX, SCREEN.top - SCREEN.height - top, 0, 0.001],
  ] as const) {
    game.player.setXY(x, y);
    expect(game["touchesScreen"]()).toBe(false);
    game.player.setXY(x + dx, y + dy);
    expect(game["touchesScreen"]()).toBe(true);
  }
});

test("escape requires upward jetpack input past the ceiling, not just exact contact or remaining speed", () => {
  for (const [start, jump, escaped] of [[CEILING_Y - FLY_SPEED * DT, true, false], [CEILING_Y, false, false], [CEILING_Y, true, true]] as const) {
    const game = room();
    game.virus.visible = false;
    game.cheat("jetpack");
    game.player.setXY(180, start);
    game.onGround = false;
    game.vy = FLY_SPEED;
    tick(game, { jump });
    expect(game.events.some((event) => event.type === "escape")).toBe(escaped);
    if (!escaped) expect(game.player.y).toBe(CEILING_Y);
  }
  const game = room();
  game.virus.visible = false;
  tick(game, { jump: true, jumpPressed: true });
  expect(game.onGround).toBe(false);
  expect(game.replay.at(-1)?.flying).toBe(false);
});

test("a shield cannot rearm an already used jetpack", () => {
  const game = room();
  game.cheat("jetpack");
  game.player.setXY(180, CEILING_Y);
  tick(game, { jump: true });
  expect(game.events.some(({ type }) => type === "escape")).toBe(true);
  game.escapeTime = ESCAPE_STUCK - DT;
  tick(game);
  expect(game.powers.jetpack).toBeGreaterThan(0);
  game.cheat("shield");
  game.player.setXY(180, CEILING_Y);
  tick(game, { jump: true });
  expect(game.events.filter(({ type }) => type === "escape")).toHaveLength(1);
});

test("the screen does not catch a player after their jetpack expires", () => {
  const game = room();
  game.cheat("jetpack");
  game.powers.jetpack = DT;
  tick(game);
  expect(game.powers.jetpack).toBe(0);
  game.player.setXY(0, 110);
  game.onGround = false;
  expect(game["touchesScreen"]()).toBe(true);
  tick(game);
  expect(game.third).toBeNull();
});

test("the screen only draws in a player who is flying, even with a fresh jetpack", () => {
  const game = room();
  game.cheat("escape");
  for (let i = 0; i < 2 / DT; i++) tick(game);
  expect(game.escapeTime).toBe(Infinity);
  expect(game.onGround).toBe(true);
  expect(game["touchesScreen"]()).toBe(true);
  game.cheat("jetpack");
  tick(game);
  expect(game.third).toBeNull();
});

test("screen-changing cheats leave a running bonus round or escape intact and cannot stop a death", () => {
  for (const mode of ["ball", "escape"] as const) {
    const game = room();
    game.cheat(mode);
    const round = game.breakout, time = game.escapeTime;
    game.events.length = 0;
    for (const cheat of ["dive", "drive", "escape", "ball"] as const) game.cheat(cheat);
    expect(game.third).toBeNull();
    expect(game.breakout).toBe(round);
    expect(game.escapeTime).toBe(time);
    expect(game.events).toEqual([]);
  }
  const dying = room();
  dying.health = 0;
  tick(dying);
  dying.cheat("heart");
  dying.cheat("god");
  expect([dying.phase, dying.health, dying.god, dying.cheated]).toEqual(["playing", 0, false, false]);
});

test("escape lets the player move after the last burst frame and frees the virus at the stuck limit", () => {
  const burstEnd = ESCAPE_BURST + 1e-9;
  for (const [time, costume] of [[burstEnd, "normal"], [burstEnd + 1e-10, "crouch"]] as const) {
    const game = room();
    game.cheat("escape");
    game.escapeTime = time - DT;
    tick(game, { down: true });
    expect(game.player.currentCostume.name).toBe(costume);
    expect(game.virus.visible).toBe(false);
  }
  const stuckEnd = ESCAPE_STUCK - 1e-9;
  for (const [time, freed] of [[stuckEnd - 1e-10, false], [stuckEnd, true]] as const) {
    const game = room();
    game.cheat("escape");
    game.escapeTime = time - DT;
    tick(game, { down: true });
    expect(game.virus.visible).toBe(freed);
    expect(game.escapeTime).toBe(freed ? Infinity : time);
    expect(game.player.currentCostume.name).toBe("crouch");
  }
  const game = room();
  game.cheat("escape");
  game.escapeTime = ESCAPE_STUCK;
  tick(game);
  expect(game.escapeTime).toBe(ESCAPE_STUCK);
});

test("the first quarter of the escape uses the smooth curve out of the monitor", () => {
  const game = room();
  const startSize = game.player.size;
  game.cheat("escape");
  const start = game.player.size;
  expect(start).toBe(startSize * SCREEN_ROOM.scale);
  game.escapeTime = ESCAPE_BURST / 4 - DT;
  tick(game);
  expect(game.player.size).toBeCloseTo(start + (startSize - start) * 0.15625, 10);
  expect(game.virus.visible).toBe(false);
});

test("walking kicks become available again at their exact cooldown", () => {
  for (const [kick, canKick] of [[KICK_TIME - 1e-9, false], [KICK_TIME, true]] as const) {
    const { game, third } = world();
    third.player.kick = kick;
    tick(game, { kickPressed: true });
    expect(game.events.some((event) => event.type === "kick")).toBe(canKick);
    expect(third.player.kick).toBe(canKick ? DT : kick + DT);
  }
});

test("the player can enter a parked car at the same elevation above the floor", () => {
  const { game, third } = world();
  Object.assign(third.player, { x: third.car.x, y: 30, z: third.car.z, vy: -DT });
  third.car.y = 30;
  tick(game);
  expect(third.car.driving).toBe(true);
  expect(game.events).toContainEqual({ type: "drive" });
});

test("a parked car exactly a step above the walker is too high to enter", () => {
  for (const [height, enters] of [[32 * 0.35 - 1e-9, true], [32 * 0.35, false]] as const) {
    const { game, third } = world();
    Object.assign(third.player, { x: third.car.x, z: third.car.z });
    third.car.y = height;
    tick(game);
    expect(third.car.driving).toBe(enters);
  }
});

test("the hit pose wears off while walking inside the monitor", () => {
  const { game } = world();
  game["hitTime"] = 0;
  tick(game);
  expect(game.player.currentCostume.name).toBe("hit");
  for (let i = 0; i < 36; i++) tick(game);
  expect(game.player.currentCostume.name).not.toBe("hit");
});

test("the hit costume and virus aim change on their exact frames", () => {
  for (const [end, costume] of [[0.3 - 1e-10, "hit"], [0.3, "crouch"]] as const) {
    const game = room();
    game.virus.visible = false;
    game["hitTime"] = end - DT;
    tick(game, { down: true });
    expect(game.player.currentCostume.name).toBe(costume);
  }

  const lock = AIM_LOCK + 1e-9;
  for (const [warning, x] of [[lock - 1e-10, -65], [lock, -65], [lock + 1e-10, 65]] as const) {
    const game = room();
    game.warning = warning;
    game.target = { x: -65, y: GROUND_Y };
    game.player.setXY(65, GROUND_Y);
    tick(game);
    expect(game.target).toEqual({ x, y: GROUND_Y });
    expect(game.events.some((event) => event.type === "launch")).toBe(false);
  }
});

test("power-up countdowns stay active outside the room without grabbing its pickup", () => {
  for (const mode of ["dive", "ball"] as const) {
    const game = room();
    game.cheat(mode);
    game.powerUp.setCostume("shield");
    game.powerUp.setXY(game.player.x, game.player.y);
    game.powerUp.visible = true;
    game.powers.portal = 3 + 1e-9 + DT;
    game.powers.jetpack = 3 + 1e-9;
    game.events.length = 0;
    tick(game);
    expect(game.events.filter((event) => event.type === "ending")).toEqual([{ kind: "portal", left: 3, type: "ending" }]);
    expect(game.powers.shield).toBe(0);
    expect(game.powerUp.visible).toBe(true);
    expect(game.grabbed).toEqual([]);
  }
});

test("a queued pickup appears only when the 3D world or bonus round returns to the room", () => {
  for (const mode of ["dive", "ball"] as const) {
    const game = room();
    game.cheat(mode);
    game.cheat("powerUpNow");
    tick(game);
    expect(game.powerUp.visible).toBe(false);
    expect(game.events.some((event) => event.type === "appear")).toBe(false);
    if (game.third) game.third.time = THIRD_TIME + THIRD_OUT - DT;
    else game.powers.ball = 0;
    tick(game);
    expect(game.powerUp.visible).toBe(true);
    expect(game.events.filter((event) => event.type === "appear")).toHaveLength(1);
  }
});

test("a shield survives a virus hit in god mode, but takes the same hit with god mode off", () => {
  for (const god of [true, false]) {
    const game = room();
    if (god) game.cheat("god");
    game.virus.setXY(game.player.x, game.player.y);
    game.warning = 0;
    game.powers.shield = 5;
    tick(game);
    expect(game.health).toBe(1);
    expect(game.powers.shield).toBe(god ? 5 - DT : 0);
    expect(game.events.map(({ type }) => type)).toEqual(god ? [] : ["shield"]);
    expect(game.warning).toBeGreaterThan(0);
  }
});

test("shield cheats work in the 3D room without starting the bonus round", () => {
  const { game } = world();
  game.cheat("shield");
  expect(game.powers.shield).toBeGreaterThan(0);
  expect(game.events.some((event) => event.type === "powerUp" && event.kind === "shield")).toBe(true);
  expect(game.breakout).toBeNull();
});

test("the power-up disappears on its last visible frame and the next deck reshuffles", () => {
  const game = room(123);
  game.virus.visible = false;
  const shown = game as unknown as { powerUpShown: number };
  const deck = [];
  for (let i = 0; i < 14; i++) {
    game.cheat("powerUpNow");
    tick(game);
    expect(game.powerUp.visible).toBe(true);
    deck.push(game.powerUpKind);
    shown.powerUpShown = 5 - 1e-9 - DT;
    tick(game);
    expect(game.powerUp.visible).toBe(false);
    expect(game.powerUpLeft).toBe(0);
  }
  expect(deck).toMatchInlineSnapshot(`
    [
      "pill",
      "shield",
      "portal",
      "ball",
      "freeze",
      "shoes",
      "jetpack",
      "shoes",
      "portal",
      "jetpack",
      "freeze",
      "shield",
      "pill",
      "ball",
    ]
  `);
});
