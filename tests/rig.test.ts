import { describe, expect, test } from "bun:test";
import { playerSkin } from "../src/remaster/player-model.ts";
import { BLEND, fromTurn, Moves, nlerp, restingJoints, Rig, toQuat, type Move, type MoveAt, type RigData } from "../src/remaster/rig.ts";
import { VIRUS_HEIGHT, virusMesh } from "../src/remaster/virus.ts";

/** Compact fingerprints of the render buffers, rounded below Float32 precision. */
function bufferDigest(values: ArrayLike<number>): string {
  return new Bun.CryptoHasher("sha256").update(JSON.stringify(Array.from(values, (n) => Number(n.toFixed(6))))).digest("hex");
}

const QUARTER: [number, number, number, number] = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
const STILL: [number, number, number, number] = [0, 0, 0, 1];

const ARM: RigData = {
  bones: [
    { name: "Root", parent: 0, matrix: [...fromTurn(STILL, [0, 0, 0])] },
    { name: "Elbow", parent: 0, matrix: [...fromTurn(STILL, [0, 1, 0])] },
  ],
  animations: {
    loco_walk: { duration: 1, tracks: [{ bone: 1, kind: "quaternion", times: [0, 1], values: [...STILL, ...QUARTER] }] },
    jump_idle_land: { duration: 1, tracks: [{ bone: 1, kind: "quaternion", times: [0, 1], values: [...STILL, ...QUARTER] }] },
  },
};

/** A made-up arm: a root, and an elbow a meter up it that turns a quarter round z over a second. */
function arm(data = ARM): Rig {
  return new Rig(data, {
    // A hand a meter past the elbow, and a foot on the root.
    position: [0, 2, 0, 1, 0, 0],
    normal: [0, 1, 0, 1, 0, 0],
    color: [1, 1, 0, 1, 1, 0],
    joints: [1, 0, 0, 0, 0, 0, 0, 0],
    weights: [1, 0, 0, 0, 1, 0, 0, 0],
    indices: [0, 1, 0],
  });
}

function posed(homer: Rig, now: MoveAt, from: MoveAt | null, blend: number) {
  const [positions, normals] = [new Float32Array(homer.corners * 3), new Float32Array(homer.corners * 3)];
  homer.pose(now, from, blend, positions, normals);
  return { hand: [...positions.slice(0, 3)], handNormal: [...normals.slice(0, 3)], foot: [...positions.slice(3, 6)] };
}

const close = (actual: number[], expected: number[]) => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 5));
};

describe("a skin on the rig", () => {
  test("follows the bones it hangs on, turning with them", () => {
    const homer = arm();
    expect(homer.corners).toBe(2);
    let pose = posed(homer, { move: "loco_walk", time: 0 }, null, 1);
    close(pose.hand, [0, 2, 0]);
    pose = posed(homer, { move: "loco_walk", time: 0.5 }, null, 1);
    // Halfway: an eighth of a turn round the elbow, and its normal turns too.
    close(pose.hand, [-Math.SQRT1_2, 1 + Math.SQRT1_2, 0]);
    close(pose.handNormal, [-Math.SQRT1_2, Math.SQRT1_2, 0]);
    // The foot hangs on the root, which doesn't move.
    close(pose.foot, [1, 0, 0]);
  });

  test("loops the moves that loop, and holds the end of the others", () => {
    const homer = arm();
    close(posed(homer, { move: "loco_walk", time: 1.5 }, null, 1).hand, posed(homer, { move: "loco_walk", time: 0.5 }, null, 1).hand);
    close(posed(homer, { move: "jump_idle_land", time: 5 }, null, 1).hand, [-1, 1, 0]);
    // A move it doesn't have is its resting pose.
    close(posed(homer, { move: "flail", time: 0.3 }, null, 1).hand, [0, 2, 0]);
  });

  test("blends from the last move into the next", () => {
    const homer = arm();
    const pose = posed(homer, { move: "jump_idle_land", time: 1 }, { move: "loco_walk", time: 0 }, 0.5);
    close(pose.hand, [-Math.SQRT1_2, 1 + Math.SQRT1_2, 0]);
  });

  test("a completed blend ignores the old clock and zero-weight joints do not have to exist", () => {
    const homer = new Rig(ARM, {
      position: [0, 2, 0], normal: [0, 1, 0], color: [1, 1, 0],
      joints: [1, 255, 255, 255], weights: [1, 0, 0, 0], indices: [0, 0, 0],
    });
    const pose = posed(homer, { move: "jump_idle_land", time: 1 }, { move: "loco_walk", time: NaN }, 1);
    close(pose.hand, [-1, 1, 0]);
    close(pose.handNormal, [-1, 0, 0]);
  });

  test("the resting elbow follows a root that is not at the origin", () => {
    const bones = [
      { name: "Root", parent: 0, matrix: [...fromTurn(STILL, [1, 2, 3])] },
      { name: "Elbow", parent: 0, matrix: [...fromTurn(STILL, [0, 1, 0])] },
    ];
    expect(restingJoints({ bones, animations: {} })).toEqual({ Root: [1, 2, 3], Elbow: [1, 3, 3] });
  });

  test("moves blend for a moment when the character changes what they're doing, or start over", () => {
    const moves = new Moves();
    moves.update("loco_idle_rest", 0.5);
    expect([moves.now.move, moves.from, moves.blend]).toEqual(["loco_idle_rest", null, 1]);
    moves.update("loco_walk", 0.05, 2);
    expect([moves.now, moves.from?.move]).toEqual([{ move: "loco_walk", time: 0 }, "loco_idle_rest"]);
    expect(moves.blend).toBeCloseTo(1 / 3, 9);
    moves.update("loco_walk", 0.05, 2);
    // Twice as fast.
    expect(moves.now.time).toBeCloseTo(0.1, 9);
    moves.update("loco_walk", BLEND);
    expect([moves.from, moves.blend]).toEqual([null, 1]);
    moves.update("loco_walk", 0.01, 1, true);
    expect([moves.now.time, moves.from?.move]).toEqual([0, "loco_walk"]);
  });

  test("the last blend frame clears the previous move and advances both clocks until then", () => {
    const moves = new Moves();
    moves.update("loco_idle_rest", 0.2);
    moves.update("loco_walk", 0.05);
    expect(moves.from).toEqual({ move: "loco_idle_rest", time: 0.25 });
    moves.update("loco_walk", 0.05, 2);
    expect(moves.from).toEqual({ move: "loco_idle_rest", time: 0.3 });
    moves.update("loco_run", BLEND);
    expect([moves.from, moves.blend]).toEqual([null, 1]);
  });

  test("looping and one-shot moves agree at the duration and the last coincident key", () => {
    const looping: Move[] = ["loco_idle_rest", "loco_walk", "loco_run", "jump_idle_in_air", "flail", "in_car_idle"];
    const once: Move[] = ["jump_kick", "jump_idle_land"];
    const clip = {
      duration: 2, tracks: [{ bone: 1, kind: "position" as const, times: [0, 1, 1, 2], values: [0, 1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }],
    };
    const homer = arm({ ...ARM, animations: Object.fromEntries([...once, ...looping].map((move) => [move, clip])) });
    expect(homer.duration("loco_walk")).toBe(2);
    expect(homer.duration("jump_dash_in_air")).toBe(1);
    for (const move of [...looping, ...once]) {
      close(posed(homer, { move, time: 1 }, null, 1).hand, [4, 6, 6]);
      close(posed(homer, { move, time: 2 }, null, 1).hand, looping.includes(move) ? [0, 2, 0] : [7, 9, 9]);
      close(posed(homer, { move, time: -0.5 }, null, 1).hand, looping.includes(move) ? [5.5, 7.5, 7.5] : [0, 2, 0]);
    }
  });

  test("turns read off a matrix are the turns that made it", () => {
    const turns = [STILL, QUARTER, [0.5, 0.5, 0.5, 0.5], [0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 1, 0],
      [0.19, 0.79, -0.43, -0.2], [-0.9, 0.71, 0.25, 0.1], [0.4, -0.12, -0.88, 0.21], [0.45, 0.38, 0.3, 0.6]] as [number, number, number, number][];
    for (const raw of turns) {
      const q = raw.map((value) => value / Math.hypot(...raw)) as [number, number, number, number];
      const back = toQuat(fromTurn(q, [1, 2, 3]));
      const sign = Math.sign(back.find((c: number) => Math.abs(c) > 1e-6)!) * Math.sign(q.find((c) => Math.abs(c) > 1e-6)!);
      close(back.map((c: number) => c * sign), q);
    }
  });

  test("blending either notation for a turn produces the same shortest rotation", () => {
    const a = [0.5, 0.5, 0.5, 0.5] as [number, number, number, number];
    const b = [0.5, 0.5, -0.5, 0.5] as [number, number, number, number];
    const flipped = b.map((value) => -value) as typeof b;
    close(nlerp(a, b, 0.5), [Math.sqrt(1 / 3), Math.sqrt(1 / 3), 0, Math.sqrt(1 / 3)]);
    close(nlerp(a, flipped, 0.5), nlerp(a, b, 0.5));
    close(nlerp(STILL, [0, 1, 0, 0], 0.5), [0, Math.SQRT1_2, 0, Math.SQRT1_2]);
    const q = nlerp([Math.SQRT1_2, 0, 0, Math.SQRT1_2], [-0.96, 0, 0, 0.28], 0.5);
    expect(q[0]).toBeGreaterThan(q[3]);
    expect(q[0]).toBeGreaterThan(0);
  });

  test("halfway poses choose a stable rotation when two matrix diagonals tie", () => {
    const cases = [
      [[-Math.SQRT1_2, Math.SQRT1_2, 0, 0], [-1, 1, 0, 1]],
      [[-Math.SQRT1_2, 0, Math.SQRT1_2, 0], [-1, 0, 1, 1]],
      [[0, -Math.SQRT1_2, Math.SQRT1_2, 0], [0, -1, 1, 1]],
      [[-0.6, 0, 0.8, 0], [-1, 0, 1, 1]],
      [[-0.6, 0.8, 0, 0], [-1, 1, 0, 1]],
    ] satisfies [[number, number, number, number], number[]][];
    for (const [turn, signs] of cases) {
      expect(nlerp(STILL, toQuat(fromTurn(turn, [0, 0, 0])), 0.5).map((value) => Math.sign(value) || 0)).toEqual(signs);
    }
    const turn = toQuat(fromTurn([-0.5, -0.5, -0.5, 0.5], [0, 0, 0]));
    const halfway = nlerp([Math.SQRT1_2, -Math.SQRT1_2, 0, 0], turn, 0.5);
    expect(halfway[2]).toBeGreaterThan(0);
    expect(halfway[3]).toBeLessThan(0);
  });
});

describe("the player as a Hit & Run character", () => {
  test("the skin's topology and output stay stable through translated and blended poses", async () => {
    const data: RigData = await Bun.file(new URL("../src/assets/player/rig.json", import.meta.url)).json();
    const skin = playerSkin(data);
    const player = new Rig(data, skin);
    expect(Object.fromEntries(Object.entries(skin).map(([name, values]) => [name, bufferDigest(values)]))).toMatchInlineSnapshot(`
      {
        "color": "45f7a12e782e8691b44feb2922bc17466819681ef76226279d51e87f139b4040",
        "indices": "d803ce75b3fe0c36f00da7328fb26da8a821e47809d607f63ed8a934f376869d",
        "joints": "1f0d2189a7fe9ad448af45387c98aadcce03639c1b890245e3561d7073f7cc48",
        "normal": "017583856c59bdf7702e4c3c609aac47016008f786ba4762b97dc00c8ab5f5d4",
        "position": "426b9b0daf165eeffbb8cc4264d6f73c66a9f0286fac10b91dca21a10cbf1898",
        "weights": "05b46ed18ca6a47eba4c55deb672152f4de796074119ae42b1d6c9cb43d71db9",
      }
    `);
    const poses = [
      [{ move: "loco_walk", time: -0.23 }, null, 1],
      [{ move: "jump_kick", time: 0.17 }, { move: "loco_run", time: 0.19 }, 0.32],
      [{ move: "jump_kick", time: 10 }, { move: "flail", time: 0.79 }, 1],
      [{ move: "jump_idle_take_off", time: -1 }, { move: "in_car_idle", time: 0.4 }, 0],
      [{ move: "loco_idle_rest", time: 2.51 }, null, 0.1],
      [{ move: "jump_idle_in_air", time: 4.09 }, null, 1],
    ] satisfies [MoveAt, MoveAt | null, number][];
    expect(poses.map(([now, from, blend]) => {
      const positions = new Float32Array(skin.position.length);
      const normals = new Float32Array(skin.normal.length);
      player.pose(now, from, blend, positions, normals);
      return { move: now.move, positions: bufferDigest(positions), normals: bufferDigest(normals) };
    })).toMatchInlineSnapshot(`
      [
        {
          "move": "loco_walk",
          "normals": "3e6f6a1e31fab4ba175799baa08543a4c27d14becab94f36c754fccab70499ee",
          "positions": "3799964a51dfa791562a2bb6b661b9408435d09ba1773bc067e50a986ecf215d",
        },
        {
          "move": "jump_kick",
          "normals": "3e148985fc94767fa3be499581922ea3a7f49491adce949cb089e91bdff02d12",
          "positions": "91bb14e9566a27c1016eb3eb2b7de7cc46d77f64f3e29d4c967bca1439c44029",
        },
        {
          "move": "jump_kick",
          "normals": "55d2e9f881cdc921f4f201ccdb5a8c111c53531423cf07c5f02b6243923f52ea",
          "positions": "08c00e1ee9e85ffe8e7b2d5d097171ea1a3c2e64b3565bafcfb6335e80835ff1",
        },
        {
          "move": "jump_idle_take_off",
          "normals": "f37ee25c964006421a7e2bcdeb5f09d15bed2d326c10060cd2db3c4cc483ab92",
          "positions": "cd3266f3e6347423840ac9d6a06da242676e586665744d3b5a35b8e01f38584f",
        },
        {
          "move": "loco_idle_rest",
          "normals": "ca7eac381bf138deb62919200c3700baa921e4ee984ff494dfb4b5c2e0ad0340",
          "positions": "38107b56fb7756512864085b595f7f9cc02aef0dd945b1b0bf1489c986bdd96f",
        },
        {
          "move": "jump_idle_in_air",
          "normals": "f452e55a9b428f11753d55d9a89cb594401b425298dcae8550192b58a06654a5",
          "positions": "19277e7189cda2e41cd6bab46d007d7272ec58a6af780dc33840a2df2c10258c",
        },
      ]
    `);
  });

  test("a tube exactly at the near-vertical threshold starts with the stable sideways normal", async () => {
    const asset: RigData = await Bun.file(new URL("../src/assets/player/rig.json", import.meta.url)).json();
    const rest = restingJoints(asset);
    const x = Math.sqrt(1 - 0.9 ** 2);
    // Compensate for the Float32 translations and the 0.02 rise at the top of the tube.
    const neckAt: [number, number, number] = [5.376614709007299e-9, -4.768372363628259e-9, 0];
    const bones = asset.bones.map(({ name }) => {
      const at = rest[name];
      if (!at) throw new Error(`Missing rest pose for ${name}`);
      const [tx, ty, tz]: [number, number, number] = name === "Neck" ? neckAt : name === "Head" ? [x, 0.88, 0] : at;
      return { name, parent: -1, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, tx, ty, tz, 1] };
    });
    const { joints, weights, normal } = playerSkin({ bones, animations: {} });
    const neck = bones.findIndex(({ name }) => name === "Neck");
    const offset = joints.findIndex((joint, i) => i % 4 === 0 && joint === neck && weights[i] === 1);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(normal[3 * (offset / 4) + 2]).toBe(-1);
  });

  test("hangs a whole skin on the game's skeleton, standing on the floor", async () => {
    const rig: RigData = await Bun.file(new URL("../src/assets/player/rig.json", import.meta.url)).json();
    const skin = playerSkin(rig);
    const corners = skin.position.length / 3;
    expect(corners).toBeGreaterThan(500);
    expect(corners).toBeLessThan(65536);
    for (const key of ["normal", "color"] as const) expect(skin[key].length).toBe(corners * 3);
    for (const key of ["joints", "weights"] as const) expect(skin[key].length).toBe(corners * 4);
    for (const i of skin.indices) expect(i).toBeLessThan(corners);
    for (const b of skin.joints) expect(b).toBeLessThan(rig.bones.length);
    for (let c = 0; c < corners; c++) expect(skin.weights.slice(c * 4, c * 4 + 4).reduce((a, b) => a + b)).toBeCloseTo(1, 6);
    const heights = skin.position.filter((_, i) => i % 3 === 1);
    // About 1.8 m tall, with the soles of the shoes on the floor.
    expect(Math.min(...heights)).toBeCloseTo(0, 1);
    expect(Math.max(...heights)).toBeGreaterThan(1.7);
    expect(Math.max(...heights)).toBeLessThan(1.9);
    // The face looks +z, the way the skeleton's feet point.
    expect(restingJoints(rig)["Ball_L"]![2]).toBeGreaterThan(restingJoints(rig)["Ankle_L"]![2]);
    // All the moves the game plays are there, and posing one keeps the skin in one piece.
    const moves = ["loco_idle_rest", "loco_walk", "loco_run", "jump_idle_take_off", "jump_idle_in_air", "jump_dash_in_air", "jump_idle_land", "jump_kick", "flail", "in_car_idle"];
    expect(Object.keys(rig.animations).sort()).toEqual(moves.sort());
    const player = new Rig(rig, skin);
    const [positions, normals] = [new Float32Array(corners * 3), new Float32Array(corners * 3)];
    player.pose({ move: "loco_run", time: 0.2 }, null, 1, positions, normals);
    for (const value of positions) expect(Number.isFinite(value)).toBe(true);
    expect(Math.max(...positions.filter((_, i) => i % 3 === 1))).toBeGreaterThan(1.5);
  });
});

describe("the 3D virus", () => {
  test("waving through a cycle keeps the mesh's topology and pose stable", () => {
    expect([0, 0.17, 0.43].map((time) => {
      const mesh = virusMesh(time);
      return { positions: bufferDigest(mesh.positions.flat()), normals: bufferDigest(mesh.normals.flat()), colors: bufferDigest(mesh.colors.flat()), triangles: bufferDigest(mesh.triangles) };
    })).toMatchInlineSnapshot(`
      [
        {
          "colors": "d094fe3d6a38c3ec2b973d6eb43bdd3ac0aab233e96b961c0772f326073b4d5e",
          "normals": "e360f277b7a0316ce608b905cc35eac0491b888af1e8d9c301dfeb5d95e5e58c",
          "positions": "80e90c6def45354287da3cec73823e32d8d6c0976b77db52c180b3c1d2ec36fd",
          "triangles": "e408b3557939e129c3a512ab2e839ec14d1dc0fd3ca302930349ed863cb56342",
        },
        {
          "colors": "d094fe3d6a38c3ec2b973d6eb43bdd3ac0aab233e96b961c0772f326073b4d5e",
          "normals": "e360f277b7a0316ce608b905cc35eac0491b888af1e8d9c301dfeb5d95e5e58c",
          "positions": "569a14f695f04583b9e8f4dc4bf256632d0813f7e0d671898503e1ef66fa86d5",
          "triangles": "e408b3557939e129c3a512ab2e839ec14d1dc0fd3ca302930349ed863cb56342",
        },
        {
          "colors": "d094fe3d6a38c3ec2b973d6eb43bdd3ac0aab233e96b961c0772f326073b4d5e",
          "normals": "e360f277b7a0316ce608b905cc35eac0491b888af1e8d9c301dfeb5d95e5e58c",
          "positions": "7d7379706259216085bf74b1ba126b88b0c8ca99b7d323b2b3a3310c4bcd9494",
          "triangles": "e408b3557939e129c3a512ab2e839ec14d1dc0fd3ca302930349ed863cb56342",
        },
      ]
    `);
  });

  test("is a whole shape, as tall as its pixel art, with legs that wiggle", () => {
    const mesh = virusMesh(0);
    expect(mesh.normals.length).toBe(mesh.positions.length);
    expect(mesh.colors.length).toBe(mesh.positions.length);
    expect(mesh.triangles.length % 3).toBe(0);
    for (const i of mesh.triangles) expect(i).toBeLessThan(mesh.positions.length);
    for (const normal of mesh.normals) expect(Math.hypot(...normal)).toBeCloseTo(1, 5);
    const heights = mesh.positions.map((p) => p[1]);
    expect(Math.max(...heights)).toBeLessThanOrEqual(VIRUS_HEIGHT + 0.5);
    expect(Math.min(...heights)).toBeGreaterThan(-2);
    // Under 65536 corners, for WebGL's 16-bit triangles.
    expect(mesh.positions.length).toBeLessThan(65536);
    expect(virusMesh(0.2).positions).not.toEqual(mesh.positions);
  });
});
