// Renders assets/hero-light.svg and assets/hero-dark.svg. Run: bun scripts/render-hero.ts
//
// Hercules walks along the top of the name carrying the missing accent of MARTÍN, sets it
// on the I and falls asleep beside it. Then his red bone turns up, and he can only carry
// one thing. Everything is plain SVG and CSS keyframes, because
// GitHub shows the file through <img>: no scripts, no fonts, no external files.
//
// Two files instead of one media query: an SVG inside <img> follows the operating system
// theme, while <picture> on GitHub follows the GitHub theme setting.

type PaletteKey = "coat" | "shade" | "far" | "patch" | "dark" | "muzzle" | "tongue" | "strap" | "ink" | "toy" | "toyShade";
type Palette = Readonly<Record<PaletteKey, string>>;
type Point = readonly [x: number, y: number];
/** a b c d e f, as in SVG matrix(). */
type Matrix = readonly [number, number, number, number, number, number];

const PALETTES: Readonly<Record<"light" | "dark", Palette>> = {
  light: {
    coat: "#ebe5da",
    shade: "#d3cabc",
    far: "#bdb3a4",
    patch: "#a4552a",
    dark: "#242223",
    muzzle: "#6f6965",
    tongue: "#d97c80",
    strap: "#1d1f25",
    ink: "#1f2328",
    toy: "#cf3a30",
    toyShade: "#98231f",
  },
  dark: {
    coat: "#f3eee5",
    shade: "#d2c9bb",
    far: "#a59c8f",
    patch: "#ad5c30",
    dark: "#1c1a1b",
    muzzle: "#6f6965",
    tongue: "#e08a8d",
    strap: "#4a5160",
    ink: "#f0f6fc",
    toy: "#dd4a3e",
    toyShade: "#a32b25",
  },
};

// ---------------------------------------------------------------- the name

const BANNER_WIDTH = 840;
const BANNER_HEIGHT = 166;
const NAME_MARGIN = 4;
const GROUND_Y = 92;
/** Hercules is drawn about 230 units long, then scaled to stand on the letters. */
const DOG_SCALE = 0.46;

const LETTERS: Readonly<Record<string, { width: number; path: string }>> = {
  M: { width: 84, path: "M0 84L2 0H33L43 25L52 0H83L84 84H60L58 40L47 66H37L25 39L24 84Z" },
  A: { width: 78, path: "M0 84L13 0H64L78 84H53L51 68H27L24 84ZM30 49H48L44 20H34Z" },
  T: { width: 64, path: "M0 1L64 0L63 23L44 22L45 84H19L20 22L1 24Z" },
  I: { width: 27, path: "M1 0L26 1L27 84H0Z" },
  S: { width: 62, path: "M8 0H60L58 21L26 20V31L52 32L62 42V75L53 84H1L3 63H37V53L10 52L0 42V9Z" },
  N: { width: 74, path: "M0 84L1 0H29L49 37V0H74L73 84H48L25 43V84Z" },
  R: { width: 72, path: "M1 0H56L68 11V43L57 53L72 84H46L33 57H25V84H0ZM25 20V38H43V20Z" },
};
const LETTER_GAP = 4;
const WORD_GAP = 24;
const ACCENT_PATH = "M0 13L17 0L30 5L9 17Z";
const ACCENT_OFFSET: Point = [-1, -23];
/** Where his mouth holds the accent, in the accent's own units. */
const ACCENT_GRIP: Point = [4, 13];

function layOutName() {
  const letters: { x: number; path: string }[] = [];
  const letterIX: number[] = [];
  const wordGaps: Point[] = [];
  let x = 0;
  for (const word of ["MATIAS", "SAN", "MARTIN"]) {
    if (x > 0) wordGaps.push([x - WORD_GAP - LETTER_GAP, x]);
    for (const character of word) {
      const letter = LETTERS[character]!;
      if (character === "I") letterIX.push(x);
      letters.push({ x, path: letter.path });
      x += letter.width + LETTER_GAP;
    }
    x += WORD_GAP;
  }
  const scale = (BANNER_WIDTH - 2 * NAME_MARGIN) / (x - WORD_GAP - LETTER_GAP);
  return { letters, scale, wordGaps, matiasIX: letterIX[0]!, martinIX: letterIX[1]! };
}
const NAME = layOutName();
/** Name units to dog units. */
const nameToDogX = (x: number): number => (NAME_MARGIN + x * NAME.scale) / DOG_SCALE;
const ACCENT_SCALE = NAME.scale / DOG_SCALE;

// ---------------------------------------------------------------- small maths

const DEGREES = 180 / Math.PI;
const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount;
const smooth = (amount: number): number => (1 - Math.cos(Math.PI * clamp01(amount))) / 2;
const progress = (time: number, start: number, end: number): number => clamp01((time - start) / (end - start));
const round = (value: number, digits = 2): string => String(Number(value.toFixed(digits)));

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}
function place({ x, y, angle = 0 }: { x: number; y: number; angle?: number }): Matrix {
  const cosine = Math.cos(angle / DEGREES);
  const sine = Math.sin(angle / DEGREES);
  return [cosine, sine, -sine, cosine, x, y];
}
const apply = (m: Matrix, [x, y]: Point): Point => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

// ---------------------------------------------------------------- legs

type LegKind = "hind" | "fore";
type LegId = "nearHind" | "nearFore" | "farHind" | "farFore";
const LEG_IDS: readonly LegId[] = ["nearHind", "nearFore", "farHind", "farFore"];

const BONES = {
  hind: { hipY: -70, knee: [-6, 38], shin: 26, sole: 8, kneeRadius: 12.5 },
  fore: { hipY: -56, knee: [0, 28], shin: 21, sole: 9, kneeRadius: 12 },
} as const;
const LEG_PATHS = {
  hind: {
    shin: "M-13 -10C-15 6 -12 18 -10 27L10 27C10 16 14 4 13 -10Z",
    paw: "M-11 -6C-13 2 -12 8 -8 8H18C23 8 23 0 17 -3L9 -8Z",
    thigh: "M-26 -22C-34 2 -26 30 -19 42C-12 48 2 47 8 38C18 24 30 6 26 -20C14 -36 -14 -38 -26 -22Z",
  },
  fore: {
    shin: "M-12 -8C-14 6 -12 14 -10 22L10 22C12 12 14 4 12 -8Z",
    paw: "M-12 -5C-14 3 -13 9 -9 9H17C23 9 23 0 17 -3L9 -8Z",
    thigh: "M-19 -16C-21 6 -15 24 -12 32H12C16 22 21 4 18 -16Z",
  },
} as const;
const LEGS: Readonly<Record<LegId, { kind: LegKind; hipX: number; phase: number; restX: number; fill: PaletteKey }>> = {
  nearHind: { kind: "hind", hipX: -68, phase: 0, restX: -2, fill: "coat" },
  nearFore: { kind: "fore", hipX: 48, phase: 0.25, restX: 0, fill: "coat" },
  farHind: { kind: "hind", hipX: -62, phase: 0.5, restX: 8, fill: "far" },
  farFore: { kind: "fore", hipX: 54, phase: 0.75, restX: 7, fill: "far" },
};

/** A paw relative to its hip: how far forward, and how high off the ground. */
interface Foot { x: number; lift: number }
interface LegAngles { thigh: number; shin: number; paw: number }

/** Works back from the paw to the joint angles, so a planted paw cannot slide. The knee bends forward. */
function solveLeg({ kind, foot, bodyY }: { kind: LegKind; foot: Foot; bodyY: number }): LegAngles {
  const bone = BONES[kind];
  const thighLength = Math.hypot(...bone.knee);
  const targetY = -foot.lift - bone.sole - bone.hipY - bodyY;
  const wanted = Math.hypot(foot.x, targetY);
  const distance = Math.min(wanted, thighLength + bone.shin - 0.01);
  const ankle: Point = [(foot.x * distance) / wanted, (targetY * distance) / wanted];
  const cosine = (thighLength ** 2 + distance ** 2 - bone.shin ** 2) / (2 * thighLength * distance);
  const thigh = Math.atan2(-ankle[0], ankle[1]) - Math.acos(Math.max(-1, Math.min(1, cosine)));
  const knee: Point = [-Math.sin(thigh) * thighLength, Math.cos(thigh) * thighLength];
  const shin = Math.atan2(knee[0] - ankle[0], ankle[1] - knee[1]) * DEGREES;
  const thighAngle = thigh * DEGREES - Math.atan2(-bone.knee[0], bone.knee[1]) * DEGREES;
  return { thigh: thighAngle, shin: shin - thighAngle, paw: -shin + foot.lift * 1.5 };
}

// ---------------------------------------------------------------- the walk

const STRIDE_SECONDS = 0.46;
/** Share of a stride each paw spends on the ground. Above one half, so it is a walk and not a trot. */
const GROUND_SHARE = 0.6;
/** Chosen so that few paws land in the gaps between the words. */
const REACH = 24.5;
const STRIDE_LENGTH = (2 * REACH) / GROUND_SHARE;
const WALK_SPEED = STRIDE_LENGTH / STRIDE_SECONDS;
const PAW_LIFT = 11;

interface Carriage { bodyY: number; roll: number; headX: number; headY: number; headAngle: number }
const STANDING: Carriage = { bodyY: 1, roll: 0, headX: 0, headY: 0, headAngle: 0 };

function walkingFoot({ leg, stride }: { leg: LegId; stride: number }): Foot {
  const phase = (((stride - LEGS[leg].phase) % 1) + 1) % 1;
  if (phase < GROUND_SHARE) return { x: REACH - (2 * REACH * phase) / GROUND_SHARE, lift: 0 };
  const swing = (phase - GROUND_SHARE) / (1 - GROUND_SHARE);
  return { x: mix(-REACH, REACH, smooth(swing)), lift: PAW_LIFT * Math.sin(Math.PI * swing) };
}
function walkingCarriage(stride: number): Carriage {
  const turn = 2 * Math.PI * stride;
  const HEAD_DELAY = 0.9; // the heavy head follows the body a few frames late
  return {
    bodyY: 7 + 1.2 * Math.cos(2 * turn),
    roll: 1.3 * Math.sin(turn),
    headX: 1.2 * Math.sin(2 * turn - HEAD_DELAY),
    headY: 2 * Math.cos(2 * turn - HEAD_DELAY),
    headAngle: 3 + 1.6 * Math.sin(2 * turn - HEAD_DELAY),
  };
}

// ---------------------------------------------------------------- the head

const HEAD_REST: Point = [66, -96];
const MOUTH: Point = [64, 9];
const CARRY_ANGLE = 6;

function drawHead({ palette, id, isAnimated }: { palette: Palette; id: string; isAnimated: boolean }): string {
  const fill = (path: string, key: PaletteKey): string => '<path d="' + path + '" fill="' + palette[key] + '"/>';
  const accent =
    '<g transform="translate(' + MOUTH.join(" ") + ')"><g class="' + id + '-accent"' + (isAnimated ? "" : ' transform="rotate(' + CARRY_ANGLE + ')"') + ">" +
    '<path transform="scale(' + round(ACCENT_SCALE, 4) + ') translate(' + -ACCENT_GRIP[0] + " " + -ACCENT_GRIP[1] + ')" d="' + ACCENT_PATH + '" fill="' + palette.ink + '"/></g></g>';
  const eyeOpen = fill("M33 -27C37 -31 45 -31 48 -26C46 -20 37 -19 33 -23Z", "dark");
  const eyeShut = fill("M31 -22C36 -18 43 -18 48 -23L47 -19C42 -15 35 -15 31 -19Z", "dark");
  const tongue = fill("M64 6C72 2 82 5 82 11C81 16 70 16 63 13Z", "tongue");
  const ear =
    fill("M-12 -38C-18 -50 -8 -57 6 -50C14 -46 14 -40 10 -34C6 -26 0 -18 -6 -20C-12 -23 -8 -30 -12 -38Z", "shade") +
    fill("M-12 -38C-17 -48 -10 -54 -2 -53C-4 -46 -4 -40 -8 -33C-10 -34 -11 -36 -12 -38Z", "patch") +
    fill("M2 -46l5 2l-3 4zM3 -34l4 1l-4 4z", "patch");
  return [
    isAnimated ? '<g class="head-carry">' + accent + "</g>" : accent,
    fill("M46 22C56 30 74 27 80 16C82 10 79 5 74 5L46 8Z", "muzzle"),
    isAnimated ? '<g class="head-tongue">' + tongue + "</g>" : "",
    fill("M-16 -30C-10 -46 8 -54 26 -53C42 -53 55 -46 58 -34C59 -29 62 -28 65 -25C74 -20 78 -8 76 4C75 11 69 13 63 11C62 24 56 38 44 41C33 43 24 36 18 30C6 34 -10 28 -20 16Z", "coat"),
    fill("M61 -25C69 -24 77 -12 76 1C74 8 68 10 61 8C55 6 53 0 54 -7C55 -14 57 -20 61 -25Z", "muzzle"),
    fill("M50 7C58 12 68 12 76 3L77 8C69 16 57 17 49 12Z", "dark"),
    fill("M50 -20C45 -8 44 6 46 18C44 8 38 -2 41 -10C43 -15 46 -18 50 -20Z", "shade"),
    fill("M58 14C58 26 52 38 44 41C34 43 24 37 18 30C30 34 46 34 50 13Z", "shade"),
    fill("M54 -30C58 -36 69 -34 70 -27C70 -21 64 -19 59 -20C54 -21 52 -26 54 -30Z", "dark"),
    isAnimated ? '<g class="eye-open">' + eyeOpen + '</g><g class="eye-shut">' + eyeShut + "</g>" : eyeOpen,
    isAnimated ? '<g transform="translate(0 -30)"><g class="ear"><g transform="translate(0 30)">' + ear + "</g></g></g>" : ear,
  ].join("");
}

// ---------------------------------------------------------------- three drawings of the body

const LEG_PARTS = ["shin", "paw", "thigh"] as const;
type LegPart = (typeof LEG_PARTS)[number];
type PieceId =
  | `${LegId}-${LegPart}`
  | "tail" | "torso" | "torsoShade" | "middlePatch" | "rearPatch" | "fleck" | "haunchShade"
  | "neck" | "frontFold" | "backFold" | "girthStrap" | "chestStrap";
interface Piece { path: string; fill: PaletteKey; matrix?: Matrix }
type Drawing = Readonly<Record<PieceId, Piece>>;

const legPieceIds = (leg: LegId): PieceId[] => LEG_PARTS.map((part): PieceId => `${leg}-${part}`);
/** A leg made of three pieces while he stands, and of one shape when he sits or lies down. */
function repeatForLeg({ leg, piece }: { leg: LegId; piece: Piece }): Record<string, Piece> {
  return Object.fromEntries(legPieceIds(leg).map((id) => [id, piece]));
}
function standingLeg(leg: LegId): Record<string, Piece> {
  const { kind, hipX, restX, fill } = LEGS[leg];
  const bone = BONES[kind];
  const angles = solveLeg({ kind, foot: { x: restX, lift: 0 }, bodyY: STANDING.bodyY });
  const thigh = place({ x: hipX, y: bone.hipY + STANDING.bodyY, angle: angles.thigh });
  const shin = multiply(thigh, place({ x: bone.knee[0], y: bone.knee[1], angle: angles.shin }));
  const paw = multiply(shin, place({ x: 0, y: bone.shin, angle: angles.paw }));
  const matrices: Record<LegPart, Matrix> = { thigh, shin, paw };
  return Object.fromEntries(
    LEG_PARTS.map((part) => [leg + "-" + part, { path: LEG_PATHS[kind][part], fill, matrix: matrices[part] }]),
  );
}

const BODY_PATHS = {
  tail: "M-80 -118C-90 -132 -104 -128 -104 -116C-104 -106 -94 -98 -82 -100Z",
  torso: "M-96 -92C-98 -112 -82 -121 -62 -121C-36 -122 -14 -114 12 -117C34 -120 58 -126 74 -116C90 -104 92 -74 84 -56C74 -36 44 -34 20 -38C-6 -42 -28 -44 -46 -50C-74 -46 -94 -66 -96 -92Z",
  torsoShade: "M84 -56C74 -36 44 -34 20 -38C-6 -42 -28 -44 -46 -50C-20 -54 6 -54 30 -54C54 -54 74 -56 86 -72Z",
  middlePatch: "M-42 -119C-28 -119 -18 -116 -8 -116C0 -100 -6 -80 -22 -79C-40 -80 -48 -104 -42 -119Z",
  fleck: "M-44 -76l7 -3l2 9l-6 4z",
  rearPatch: "M-86 -116C-78 -121 -68 -121 -59 -121C-52 -104 -56 -82 -70 -76C-86 -80 -92 -102 -86 -116Z",
  neck: "M6 -117C28 -120 40 -142 70 -148L98 -128L94 -70C84 -50 62 -48 44 -62L30 -92Z",
  backFold: "M38 -124C46 -112 48 -98 46 -84C43 -98 41 -112 35 -122Z",
  frontFold: "M48 -134C57 -122 59 -106 57 -92C54 -108 52 -120 45 -131Z",
  girthStrap: "M22 -119L38 -122C42 -96 38 -66 32 -38L17 -39C24 -66 26 -94 22 -119Z",
  chestStrap: "M30 -78L38 -86C54 -74 72 -66 88 -64L84 -50C62 -52 44 -62 30 -78Z",
} as const;
const BODY_FILLS: Readonly<Record<keyof typeof BODY_PATHS, PaletteKey>> = {
  tail: "coat",
  torso: "coat",
  torsoShade: "shade",
  middlePatch: "patch",
  fleck: "patch",
  rearPatch: "patch",
  neck: "coat",
  backFold: "shade",
  frontFold: "shade",
  girthStrap: "strap",
  chestStrap: "strap",
};
const lowered: Matrix = [1, 0, 0, 1, 0, STANDING.bodyY];
const STAND_DRAWING = {
  ...Object.assign({}, ...LEG_IDS.map(standingLeg)),
  ...Object.fromEntries(
    Object.entries(BODY_PATHS).map(([id, path]) => [id, { path, fill: BODY_FILLS[id as keyof typeof BODY_PATHS], matrix: lowered }]),
  ),
  haunchShade: { path: "M-62 -3l4 0l-2 2z", fill: "coat" },
} as Drawing;

const SIT_HAUNCH = "M-44 0C-60 -18 -52 -48 -28 -50C-6 -50 8 -30 2 -8H14C20 -6 20 0 14 0Z";
const SIT_DRAWING = {
  ...repeatForLeg({ leg: "farHind", piece: { path: SIT_HAUNCH, fill: "far" } }),
  ...repeatForLeg({
    leg: "farFore",
    piece: { path: "M20 -66C24 -40 26 -22 26 -8C26 -2 28 0 32 0H56C62 0 61 -8 55 -11L46 -14C46 -32 50 -50 48 -66Z", fill: "far" },
  }),
  ...repeatForLeg({ leg: "nearHind", piece: { path: SIT_HAUNCH, fill: "coat" } }),
  ...repeatForLeg({
    leg: "nearFore",
    piece: { path: "M2 -70C6 -40 14 -20 14 -8C14 -2 16 0 20 0H44C50 0 49 -8 43 -11L34 -14C34 -32 40 -50 40 -70Z", fill: "coat" },
  }),
  tail: { path: "M-82 -12C-96 -18 -100 -4 -90 0H-66Z", fill: "coat" },
  torso: { path: "M-78 0C-92 -30 -70 -74 -34 -98C-12 -114 12 -128 34 -124C56 -118 60 -86 50 -62C44 -46 34 -36 24 -28L-10 0Z", fill: "coat" },
  torsoShade: { path: "M50 -62C44 -46 34 -36 24 -28L-10 0H-34C0 -20 30 -44 46 -76Z", fill: "shade" },
  rearPatch: { path: "M-80 -24C-80 -36 -74 -48 -66 -58C-52 -52 -46 -38 -52 -24C-60 -16 -74 -16 -80 -24Z", fill: "patch" },
  middlePatch: { path: "M-56 -72C-48 -82 -36 -92 -28 -98C-14 -90 -10 -72 -20 -60C-34 -54 -50 -58 -56 -72Z", fill: "patch" },
  fleck: { path: "M-26 -24l4 0l0 4l-4 0z", fill: "patch" },
  haunchShade: { path: "M-44 0C-30 -6 -14 -8 2 -8H14C20 -6 20 0 14 0Z", fill: "shade" },
  neck: { path: "M-24 -104C-4 -118 8 -146 36 -160L64 -138L58 -78C46 -64 24 -66 8 -80Z", fill: "coat" },
  backFold: { path: "M0 -128C10 -118 14 -106 13 -94C9 -106 4 -118 -4 -125Z", fill: "shade" },
  frontFold: { path: "M11 -141C21 -130 25 -116 24 -104C20 -118 15 -129 7 -137Z", fill: "shade" },
  girthStrap: { path: "M-2 -114L12 -124C22 -96 18 -62 8 -34L-6 -30C4 -60 6 -92 -2 -114Z", fill: "strap" },
  chestStrap: { path: "M10 -76L18 -84C30 -76 42 -72 54 -72L50 -58C34 -60 20 -66 10 -76Z", fill: "strap" },
} as unknown as Drawing;

const LIE_FORELEG = "M38 -26C52 -28 60 -18 62 -12L156 -12C166 -11 166 0 157 0H48C36 0 30 -14 38 -26Z";
const LIE_FOLD = "M42 -68C50 -58 52 -46 51 -34C47 -46 44 -56 38 -65Z";
const LIE_DRAWING = {
  ...repeatForLeg({ leg: "farHind", piece: { path: "M-78 -14C-92 -20 -116 -14 -128 -8C-136 -4 -134 0 -126 0H-70Z", fill: "far" } }),
  ...repeatForLeg({ leg: "farFore", piece: { path: LIE_FORELEG, fill: "far" } }),
  ...repeatForLeg({ leg: "nearHind", piece: { path: "M-66 0C-78 -10 -92 -14 -104 -10C-116 -8 -128 -6 -130 0Z", fill: "coat" } }),
  ...repeatForLeg({ leg: "nearFore", piece: { path: LIE_FORELEG, fill: "shade" } }),
  tail: { path: "M-98 -44C-112 -58 -122 -46 -114 -36C-108 -28 -98 -28 -92 -32Z", fill: "coat" },
  torso: { path: "M-102 0C-114 -26 -98 -52 -70 -54C-40 -58 -10 -54 20 -58C44 -62 64 -54 72 -34C78 -16 70 0 60 0Z", fill: "coat" },
  torsoShade: { path: "M-102 0H60C66 0 72 -8 73 -18C40 -12 -40 -8 -106 -14C-106 -8 -104 -4 -102 0Z", fill: "shade" },
  rearPatch: { path: "M-90 -46C-82 -54 -72 -55 -62 -55C-54 -42 -58 -26 -70 -20C-84 -22 -92 -34 -90 -46Z", fill: "patch" },
  middlePatch: { path: "M-46 -56C-34 -57 -24 -56 -12 -56C-4 -44 -8 -26 -24 -22C-40 -24 -50 -42 -46 -56Z", fill: "patch" },
  fleck: { path: "M-46 -18l7 -3l1 8l-6 3z", fill: "patch" },
  haunchShade: { path: "M-92 -4l4 0l0 2l-4 0z", fill: "coat" },
  neck: { path: "M8 -57C28 -60 40 -76 62 -84L84 -60L88 0H52C44 -22 40 -40 32 -52Z", fill: "coat" },
  backFold: { path: LIE_FOLD, fill: "shade" },
  frontFold: { path: LIE_FOLD, fill: "shade" },
  girthStrap: { path: "M16 -57L32 -60C40 -40 38 -18 34 0H20C26 -20 26 -40 16 -57Z", fill: "strap" },
  chestStrap: { path: "M27 -44l3 0l0 4l-3 0z", fill: "strap" },
} as unknown as Drawing;

const STAND_ORDER: readonly PieceId[] = [
  ...legPieceIds("farHind"), ...legPieceIds("farFore"),
  "tail", "torso", "torsoShade", "middlePatch", "fleck",
  ...legPieceIds("nearHind"), "haunchShade", "rearPatch", ...legPieceIds("nearFore"),
  "neck", "backFold", "frontFold", "girthStrap", "chestStrap",
];
const SIT_ORDER: readonly PieceId[] = [
  ...legPieceIds("farHind"), ...legPieceIds("farFore"),
  "tail", "torso", "torsoShade", "rearPatch", "middlePatch", "fleck",
  ...legPieceIds("nearHind"), "haunchShade", ...legPieceIds("nearFore"),
  "neck", "backFold", "frontFold", "girthStrap", "chestStrap",
];
const LIE_ORDER: readonly PieceId[] = [
  ...legPieceIds("farHind"), ...legPieceIds("farFore"),
  "tail", "torso", "rearPatch", "middlePatch", "fleck",
  "torsoShade", ...legPieceIds("nearHind"), "haunchShade",
  "girthStrap", "chestStrap", "neck", "backFold", "frontFold", ...legPieceIds("nearFore"),
];

// ---------------------------------------------------------------- in-between drawings

/** Points per in-between outline. Small pieces need fewer. */
const OUTLINE_POINTS = 20;
const SMALL_OUTLINE_POINTS = 11;
const LARGE_PIECES: ReadonlySet<PieceId> = new Set<PieceId>(["torso", "torsoShade", "neck", "nearHind-thigh", "nearFore-thigh"]);
const CURVE_STEPS = 12;

/** Reads the path commands used in this file: M L H V C Z and relative l. */
function flattenPath(path: string): Point[] {
  const points: Point[] = [];
  let [x, y] = [0, 0];
  for (const [, command, body] of path.matchAll(/([MLHVClZz])([^MLHVClZz]*)/g)) {
    const n = (body!.match(/-?[\d.]+/g) ?? []).map(Number);
    if (command === "H") points.push([(x = n[0]!), y]);
    if (command === "V") points.push([x, (y = n[0]!)]);
    if (command === "M" || command === "L") for (let i = 0; i < n.length; i += 2) points.push([(x = n[i]!), (y = n[i + 1]!)]);
    if (command === "l") for (let i = 0; i < n.length; i += 2) points.push([(x += n[i]!), (y += n[i + 1]!)]);
    if (command !== "C") continue;
    for (let i = 0; i < n.length; i += 6) {
      const [x1, y1, x2, y2, x3, y3] = n.slice(i, i + 6) as [number, number, number, number, number, number];
      for (let step = 1; step <= CURVE_STEPS; step++) {
        const t = step / CURVE_STEPS;
        const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
        points.push([a * x + b * x1 + c * x2 + d * x3, a * y + b * y1 + c * y2 + d * y3]);
      }
      [x, y] = [x3, y3];
    }
  }
  return points;
}
/** The outline as evenly spaced points, always in the same direction. */
function traceOutline({ piece, offsetX, pointCount }: { piece: Piece; offsetX: number; pointCount: number }): Point[] {
  const matrix = multiply([1, 0, 0, 1, offsetX, 0], piece.matrix ?? [1, 0, 0, 1, 0, 0]);
  const corners = flattenPath(piece.path).map((point) => apply(matrix, point));
  const next = (index: number): Point => corners[(index + 1) % corners.length]!;
  const area = corners.reduce((sum, [x, y], i) => sum + x * next(i)[1] - next(i)[0] * y, 0);
  if (area < 0) corners.reverse();
  const lengths = corners.map(([x, y], i) => Math.hypot(next(i)[0] - x, next(i)[1] - y));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const outline: Point[] = [];
  let [edge, walked] = [0, 0];
  for (let i = 0; i < pointCount; i++) {
    const target = (total * i) / pointCount;
    while (walked + lengths[edge]! < target) walked += lengths[edge++]!;
    const amount = lengths[edge]! === 0 ? 0 : (target - walked) / lengths[edge]!;
    outline.push([mix(corners[edge]![0], next(edge)[0], amount), mix(corners[edge]![1], next(edge)[1], amount)]);
  }
  return outline;
}
/** Starts the second outline at the point that makes the shapes travel least. */
function alignOutline({ from, to }: { from: Point[]; to: Point[] }): Point[] {
  const centre = (points: Point[]): Point => [
    points.reduce((sum, p) => sum + p[0], 0) / points.length,
    points.reduce((sum, p) => sum + p[1], 0) / points.length,
  ];
  const [a, b] = [centre(from), centre(to)];
  let best = { cost: Infinity, shift: 0 };
  for (let shift = 0; shift < to.length; shift++) {
    const cost = from.reduce((sum, p, i) => {
      const q = to[(i + shift) % to.length]!;
      return sum + (p[0] - a[0] - q[0] + b[0]) ** 2 + (p[1] - a[1] - q[1] + b[1]) ** 2;
    }, 0);
    if (cost < best.cost) best = { cost, shift };
  }
  return to.map((_, i) => to[(i + best.shift) % to.length]!);
}
function writeOutline(points: Point[]): string {
  const whole = points.map(([x, y]): Point => [Math.round(x), Math.round(y)]);
  const steps = whole.slice(1).map(([x, y], i): Point => [x - whole[i]![0], y - whole[i]![1]]);
  const moves = steps.filter(([x, y]) => x !== 0 || y !== 0).map(([x, y]) => x + (y < 0 ? "" : " ") + y);
  return "M" + whole[0]!.join(" ") + "l" + moves.join(" ").replace(/ -/g, "-") + "z";
}
const mixColor = (from: string, to: string, amount: number): string =>
  "#" + [1, 3, 5].map((i) => Math.round(mix(parseInt(from.slice(i, i + 2), 16), parseInt(to.slice(i, i + 2), 16), amount)).toString(16).padStart(2, "0")).join("");

interface Pose { drawing: Drawing; order: readonly PieceId[]; offsetX: number }
function drawInBetween({ from, to, amount, palette }: { from: Pose; to: Pose; amount: number; palette: Palette }): string {
  // Neighbours of one color share a path. All outlines run the same way, so overlaps stay filled.
  const layers: { color: string; outlines: Set<string> }[] = [];
  for (const id of (amount < 0.5 ? from : to).order) {
    const pointCount = LARGE_PIECES.has(id) ? OUTLINE_POINTS : SMALL_OUTLINE_POINTS;
    const start = traceOutline({ piece: from.drawing[id], offsetX: from.offsetX, pointCount });
    const end = alignOutline({ from: start, to: traceOutline({ piece: to.drawing[id], offsetX: to.offsetX, pointCount }) });
    const outline = writeOutline(start.map((p, i): Point => [mix(p[0], end[i]![0], amount), mix(p[1], end[i]![1], amount)]));
    const color = mixColor(palette[from.drawing[id].fill], palette[to.drawing[id].fill], amount);
    const top = layers[layers.length - 1];
    if (top?.color === color) top.outlines.add(outline);
    else layers.push({ color, outlines: new Set([outline]) });
  }
  return layers.map(({ color, outlines }) => '<path d="' + [...outlines].join("") + '" fill="' + color + '"/>').join("");
}

// ---------------------------------------------------------------- where and when

const SET_DOWN = { headX: 18, headAngle: 34, bodyY: 4, roll: 4 } as const;
const accentGripX = nameToDogX(NAME.martinIX + ACCENT_OFFSET[0] + ACCENT_GRIP[0]);
const accentGripY = (ACCENT_OFFSET[1] + ACCENT_GRIP[1]) * ACCENT_SCALE;
const mouthWhenDown = apply(place({ x: 0, y: 0, angle: SET_DOWN.headAngle }), MOUTH);
const STOP_DISTANCE = 40;
/** Where he stands so that the accent in his mouth lands exactly on the I. */
const PLACE_X = accentGripX - mouthWhenDown[0] - HEAD_REST[0] - SET_DOWN.headX;
const SET_DOWN_HEAD_Y = accentGripY - mouthWhenDown[1] - HEAD_REST[1] - SET_DOWN.bodyY;
const STEP_BACK = 50;
const REST_X = PLACE_X - STEP_BACK;
const SLEEP_X = nameToDogX(NAME.martinIX) - 80 / DOG_SCALE;
const OFFSTAGE = 200;

/** The bone lands on the N, clear of the accent. */
const BONE_X = nameToDogX(NAME.martinIX) + 118;
const BONE_REST_Y = -13;
const BONE_HALF_LENGTH = 32;
const NAME_END_X = nameToDogX(NAME.martinIX + LETTERS.I!.width + LETTER_GAP + LETTERS.N!.width);
const mouthReach = HEAD_REST[0] + SET_DOWN.headX + mouthWhenDown[0];
/** Where he stands to have the near end of the bone in his mouth. */
const CHEW_X = BONE_X - BONE_HALF_LENGTH + 9 - mouthReach;
/** Where he stands to push the bone; the last bit is his neck. */
const NUDGE_X = CHEW_X - 26;
const NUDGE_HEAD_X = 28;

const SETTLE_SECONDS = 0.6;
const wholeStrides = (distance: number): number => Math.ceil(distance / STRIDE_LENGTH) * STRIDE_SECONDS;

function planTimeline() {
  const stop = wholeStrides(PLACE_X - STOP_DISTANCE + OFFSTAGE);
  const still = stop + SETTLE_SECONDS;
  const lower = still + 0.15;
  const down = lower + 0.7;
  const release = down + 0.2;
  const up = release + 0.5;
  const back = up + 0.1;
  const admire = back + 1.05;
  const sitStart = admire + 1.2;
  const sit = sitStart + 0.65;
  const lieStart = sit + 1.5;
  const lie = lieStart + 0.8;
  const wake = lie + 6.6;
  const riseStart = wake + 0.8;
  const riseSit = riseStart + 0.8;
  const standStart = riseSit + 0.25;
  const stand = standStart + 0.65;
  const forward = stand + 0.1;
  const atBone = forward + 1.7;
  const bite = atBone + 0.45;
  const remember = bite + 2;
  const glance = remember + 0.65;
  const retreat = glance + 0.8;
  const reach = retreat + 1.2;
  const grab = reach + 0.6;
  const grabbed = grab + 0.15;
  const carry = grabbed + 0.5;
  const approach = carry + 0.1;
  const windUp = approach + 0.8;
  const nudge = windUp + 0.42;
  const walk = Math.ceil((nudge + 0.35 + SETTLE_SECONDS) / STRIDE_SECONDS) * STRIDE_SECONDS;
  const end = walk + wholeStrides(BANNER_WIDTH / DOG_SCALE + 140 - NUDGE_X - STOP_DISTANCE);
  return {
    stop, still, lower, down, release, up, back, admire, sitStart, sit, lieStart, lie, wake,
    riseStart, riseSit, standStart, stand, forward, atBone, bite, remember, glance, retreat,
    reach, grab, grabbed, carry, approach, windUp, nudge, walk, end,
  };
}
const AT = planTimeline();

/** A value that eases between keys: [time, value]. */
function track(keys: readonly (readonly [number, number])[]): (time: number) => number {
  return (time) => {
    const after = keys.findIndex(([keyTime]) => keyTime > time);
    if (after === 0) return keys[0]![1];
    if (after < 0) return keys[keys.length - 1]![1];
    const [[t0, v0], [t1, v1]] = [keys[after - 1]!, keys[after]!];
    return mix(v0, v1, smooth(progress(time, t0, t1)));
  };
}

const { stop, still, lower, down, release, up, back, admire, wake, atBone, bite, remember, glance, retreat, reach, grab, grabbed, carry, windUp, nudge, walk } = AT;
const startWalking = walk - SETTLE_SECONDS;
/** 1 while walking, 0 while standing; eases at both ends of the stay. */
const walkiness = (time: number): number =>
  time < (stop + walk) / 2 ? 1 - smooth(progress(time, stop, still)) : smooth(progress(time, startWalking, walk));

function rootX(time: number): number {
  const slowDown = (amount: number): number => STOP_DISTANCE * (1 - (1 - amount) ** (WALK_SPEED * SETTLE_SECONDS / STOP_DISTANCE));
  if (time < still) return PLACE_X - STOP_DISTANCE + slowDown(progress(time, stop, still));
  if (time >= startWalking) return NUDGE_X + STOP_DISTANCE - slowDown(1 - progress(time, startWalking, walk));
  return track([
    [back + 0.05, PLACE_X], [admire, REST_X], [AT.forward, REST_X], [atBone, CHEW_X],
    [retreat, CHEW_X], [reach, PLACE_X], [AT.approach, PLACE_X], [windUp, NUDGE_X],
  ])(time);
}
/** How far he lifts the bone while chewing: three uneven tugs. */
const tug = track([
  [bite + 0.1, 0], [bite + 0.35, 13], [bite + 0.55, 2], [bite + 0.75, 9], [bite + 0.9, 3],
  [bite + 1.2, 17], [bite + 1.4, 6], [bite + 1.55, 11], [bite + 1.8, 0],
]);
// Small wind-up before each big move: up before down, down before up.
const extraHeadY = track([
  [lower, 0], [lower + 0.2, -5], [down, SET_DOWN_HEAD_Y], [release, SET_DOWN_HEAD_Y], [up, -3], [up + 0.25, 0],
  [admire, 0], [admire + 0.35, 9], [admire + 0.95, 9], [AT.sitStart, 0],
  [atBone - 0.1, 0], [bite, SET_DOWN_HEAD_Y], [remember, SET_DOWN_HEAD_Y], [remember + 0.2, -6], [glance, -6], [glance + 0.3, 20], [retreat, 20], [retreat + 0.4, 4],
  [reach, 0], [grab, SET_DOWN_HEAD_Y], [grabbed, SET_DOWN_HEAD_Y], [carry, -4], [carry + 0.2, 0],
  [windUp - 0.2, 0], [windUp + 0.25, SET_DOWN_HEAD_Y - 4], [nudge, SET_DOWN_HEAD_Y], [nudge + 0.1, SET_DOWN_HEAD_Y - 2], [startWalking + 0.2, 0],
]);
const extraHeadX = track([
  [lower, 0], [lower + 0.2, -3], [down, SET_DOWN.headX], [release, SET_DOWN.headX], [up, -2], [up + 0.25, 0],
  [atBone - 0.1, 0], [bite, SET_DOWN.headX], [remember, SET_DOWN.headX], [remember + 0.2, -3], [glance, -3], [glance + 0.3, -5], [retreat, -5], [retreat + 0.4, 0],
  [reach, 0], [reach + 0.15, -3], [grab, SET_DOWN.headX], [grabbed, SET_DOWN.headX], [carry, 0],
  [windUp - 0.2, 0], [windUp + 0.25, -4], [nudge, NUDGE_HEAD_X], [nudge + 0.1, NUDGE_HEAD_X + 4], [startWalking + 0.2, 0],
]);
const extraHeadAngle = track([
  [lower, 0], [lower + 0.2, -5], [down, SET_DOWN.headAngle], [release, SET_DOWN.headAngle], [up, -3], [up + 0.25, 0],
  [admire, 0], [admire + 0.35, 13], [admire + 0.95, 13], [AT.sitStart, 0],
  [atBone - 0.1, 0], [bite, SET_DOWN.headAngle], [remember, SET_DOWN.headAngle], [remember + 0.2, -6], [glance, -6], [glance + 0.3, 36], [retreat, 36], [retreat + 0.4, 8],
  [reach, 0], [grab, SET_DOWN.headAngle], [grabbed, SET_DOWN.headAngle], [carry, -4], [carry + 0.2, 0],
  [windUp - 0.2, 0], [windUp + 0.25, 38], [nudge, 30], [nudge + 0.1, 22], [startWalking + 0.2, 0],
]);
const extraBodyY = track([
  [lower, 0], [down, SET_DOWN.bodyY - 1], [release, SET_DOWN.bodyY - 1], [up, 0], [back, 0], [back + 0.15, 4], [admire - 0.15, 4], [admire, 0],
  [AT.forward, 0], [AT.forward + 0.2, 5], [atBone - 0.2, 5], [bite, SET_DOWN.bodyY - 1], [remember, SET_DOWN.bodyY - 1], [remember + 0.2, -0.5], [glance + 0.3, 0],
  [retreat, 0], [retreat + 0.2, 5], [reach - 0.1, 3], [grab, SET_DOWN.bodyY - 1], [grabbed, SET_DOWN.bodyY - 1], [carry, 0],
  [AT.approach, 0], [AT.approach + 0.15, 5], [windUp, 4], [nudge, SET_DOWN.bodyY - 1], [startWalking, 0],
]);
const extraRoll = track([[lower, 0], [down, SET_DOWN.roll], [release, SET_DOWN.roll], [up, 0], [atBone, 0], [bite, SET_DOWN.roll], [remember, SET_DOWN.roll], [remember + 0.2, 0], [reach, 0], [grab, SET_DOWN.roll], [grabbed, SET_DOWN.roll], [carry, 0], [windUp, 0], [nudge, SET_DOWN.roll], [startWalking, 0]]);
const accentAngle = track([[lower + 0.2, CARRY_ANGLE], [down, -SET_DOWN.headAngle], [grabbed, -SET_DOWN.headAngle], [carry, CARRY_ANGLE], [windUp - 0.2, CARRY_ANGLE], [windUp + 0.25, -72], [nudge + 0.1, -72], [startWalking + 0.2, CARRY_ANGLE]]);
/** He is pleased twice: with the accent, and for as long as he has the bone. */
function tailAngle(time: number): number {
  const WAGS_PER_SECOND = 4;
  for (const [start, end] of [[admire, admire + 1], [bite, remember]] as const) {
    if (time > start && time < end) return 14 * Math.sin((time - start) * WAGS_PER_SECOND * 2 * Math.PI) * Math.sin(Math.PI * progress(time, start, end));
  }
  return 0;
}

function carriageAt(time: number): Carriage {
  const walking = walkingCarriage(time / STRIDE_SECONDS);
  const amount = walkiness(time);
  return {
    bodyY: mix(STANDING.bodyY, walking.bodyY, amount) + extraBodyY(time),
    roll: walking.roll * amount + extraRoll(time),
    headX: walking.headX * amount + extraHeadX(time),
    headY: walking.headY * amount + extraHeadY(time) - tug(time),
    headAngle: walking.headAngle * amount + extraHeadAngle(time),
  };
}

// ---------------------------------------------------------------- single steps

/** A step to a fixed spot. startLift and endLift join it to a paw that is already in the air. */
interface Step { start: number; end: number; x: number; endLift?: number }
/** Quick diagonal steps under a moving body. Each paw lands where the body will be halfway through its rest. */
function trotSteps({ leg, start, end, to }: { leg: LegId; start: number; end: number; to: number }): Step[] {
  const beats = Math.round((end - start) / 0.21);
  const beat = (end - start) / beats;
  const offset = leg === "nearHind" || leg === "farFore" ? 0 : 1;
  const steps: Step[] = [];
  for (let i = offset; i < beats; i += 2) {
    const lift = start + i * beat;
    const x = i >= beats - 2 ? to : rootX(lift + 1.5 * beat);
    steps.push({ start: lift, end: lift + beat, x: x + LEGS[leg].restX });
  }
  return steps;
}
function planSteps(leg: LegId): { x: number; lift: number; steps: Step[] } {
  const { restX, phase } = LEGS[leg];
  const first = walkingFoot({ leg, stride: 0 });
  const isFirstPair = leg === "nearHind" || leg === "farFore";
  const stopping: Record<LegId, Point> = { nearFore: [0, 0.13], farHind: [0.03, 0.24], farFore: [0.15, 0.36], nearHind: [0.32, 0.54] };
  const starting: Record<LegId, Point> = { farHind: [0.08, 0.28], farFore: [0.24, 0.43], nearHind: [0.38, 0.6], nearFore: [0.43, 0.6] };
  const shuffle = ({ start, from, to }: { start: number; from: number; to: number }): Step[] =>
    isFirstPair
      ? [
          { start, end: start + 0.3, x: mix(from, to, 0.5) + restX },
          { start: start + 0.65, end: start + 0.95, x: to + restX },
        ]
      : [{ start: start + 0.32, end: start + 0.64, x: to + restX }];
  return {
    x: PLACE_X - STOP_DISTANCE + first.x,
    lift: first.lift,
    steps: [
      { start: stop + stopping[leg][0], end: stop + stopping[leg][1], x: PLACE_X + restX },
      ...shuffle({ start: back, from: PLACE_X, to: REST_X }),
      ...trotSteps({ leg, start: AT.forward, end: atBone, to: CHEW_X }),
      ...trotSteps({ leg, start: retreat, end: reach, to: PLACE_X }),
      ...trotSteps({ leg, start: AT.approach, end: windUp, to: NUDGE_X }),
      { start: startWalking + starting[leg][0], end: startWalking + starting[leg][1], x: NUDGE_X + STOP_DISTANCE + first.x, endLift: phase === 0.25 ? first.lift : 0 },
    ],
  };
}
const STEP_PLANS = Object.fromEntries(LEG_IDS.map((leg) => [leg, planSteps(leg)])) as Record<LegId, ReturnType<typeof planSteps>>;

function footAt({ leg, time }: { leg: LegId; time: number }): Foot {
  const plan = STEP_PLANS[leg];
  let [x, startLift] = [plan.x, plan.lift];
  for (const step of plan.steps) {
    if (time < step.start) break;
    const amount = progress(time, step.start, step.end);
    if (amount < 1) {
      const arc = startLift > 0 || step.endLift ? 0 : 8 * Math.sin(Math.PI * amount);
      const joined = startLift * Math.cos((amount * Math.PI) / 2) + (step.endLift ?? 0) * Math.sin((amount * Math.PI) / 2);
      return { x: mix(x, step.x, smooth(amount)) - rootX(time), lift: arc + joined };
    }
    [x, startLift] = [step.x, step.endLift ?? 0];
  }
  return { x: x - rootX(time), lift: startLift };
}

// ---------------------------------------------------------------- the bone

const BONE_FALL_SECONDS = 0.42;
const BONE_FALL_HEIGHT = 240;
const GRAVITY = (2 * BONE_FALL_HEIGHT) / BONE_FALL_SECONDS ** 2;
const BONE_BOUNCES = [
  { height: 34, tilt: -14 },
  { height: 9, tilt: 7 },
] as const;
const BONE_PUSH_SPEED = 250;

function fallingBone(time: number): number[] {
  if (time < wake) {
    const amount = progress(time, wake - BONE_FALL_SECONDS, wake);
    return [BONE_X - 14 * (1 - amount), BONE_REST_Y - BONE_FALL_HEIGHT * (1 - amount ** 2), -100 * (1 - amount)];
  }
  let start: number = wake;
  for (const { height, tilt } of BONE_BOUNCES) {
    const duration = 2 * Math.sqrt((2 * height) / GRAVITY);
    if (time < start + duration) {
      const amount = progress(time, start, start + duration);
      return [BONE_X, BONE_REST_Y - 4 * height * amount * (1 - amount), tilt * Math.sin(Math.PI * amount)];
    }
    start += duration;
  }
  return [BONE_X, BONE_REST_Y, 0];
}
/** x, y and angle of the middle of the bone. */
function boneAt(time: number): number[] {
  if (time < bite) return fallingBone(time);
  if (time < nudge) {
    // The far end stays on the letter while he pulls the near end up.
    const angle = Math.asin(tug(time) / (2 * BONE_HALF_LENGTH));
    return [BONE_X + BONE_HALF_LENGTH * (1 - Math.cos(angle)), BONE_REST_Y - tug(time) / 2, angle * DEGREES];
  }
  const elapsed = time - nudge;
  const x = BONE_X + BONE_PUSH_SPEED * elapsed;
  const airborne = Math.max(0, elapsed - (NAME_END_X - BONE_X) / BONE_PUSH_SPEED);
  return [x, BONE_REST_Y + (GRAVITY / 2) * airborne ** 2, 420 * airborne];
}
function drawBone(palette: Palette): string {
  const fill = (path: string, key: PaletteKey): string => '<path d="' + path + '" fill="' + palette[key] + '"/>';
  return (
    fill("M-13 -8H13C15 -15 26 -16 31 -10C34 -6 33 -3 31 0C33 3 34 6 31 10C26 16 15 15 13 8H-13C-15 15 -26 16 -31 10C-34 6 -33 3 -31 0C-33 -3 -34 -6 -31 -10C-26 -16 -15 -15 -13 -8Z", "toy") +
    fill("M-13 3H13C18 8 27 8 32 3C34 6 33 8 31 10C26 16 15 15 13 8H-13C-15 15 -26 16 -31 10C-33 8 -34 6 -32 3C-27 8 -18 8 -13 3Z", "toyShade") +
    fill("M-27 -5C-24 -7 -20 -5 -20 -1C-20 3 -24 5 -27 3C-29 1 -29 -3 -27 -5ZM27 -5C24 -7 20 -5 20 -1C20 3 24 5 27 3C29 1 29 -3 27 -5Z", "toyShade")
  );
}

// ---------------------------------------------------------------- keyframes

const css: string[] = [];
const percent = (time: number, total: number): string => round((100 * time) / total, total < 1 ? 1 : 2) + "%";
type Sample = readonly [time: number, values: readonly number[]];

/** Drops samples that a straight line between their neighbours already gives. */
function simplify({ samples, tolerance }: { samples: Sample[]; tolerance: number }): Sample[] {
  if (samples.length < 3) return samples;
  const [first, last] = [samples[0]!, samples[samples.length - 1]!];
  let worst = { error: 0, index: 0 };
  samples.forEach(([time, values], index) => {
    const amount = progress(time, first[0], last[0]);
    const error = Math.max(...values.map((value, i) => Math.abs(value - mix(first[1][i]!, last[1][i]!, amount))));
    if (error > worst.error) worst = { error, index };
  });
  if (worst.error <= tolerance) return [first, last];
  const head = simplify({ samples: samples.slice(0, worst.index + 1), tolerance });
  return [...head.slice(0, -1), ...simplify({ samples: samples.slice(worst.index), tolerance })];
}

interface Motion {
  selector: string;
  valuesAt: (time: number) => readonly number[];
  /** Turns the values into one CSS declaration. */
  declare: (values: readonly number[]) => string;
  tolerance: number;
  start?: number;
  end?: number;
  /** Set for the walk cycle, which repeats on its own shorter clock. */
  period?: number;
}
const SAMPLE_SECONDS = 1 / 60;
let motionCount = 0;
function animate({ selector, valuesAt, declare, tolerance, start = stop, end = walk, period = AT.end }: Motion): void {
  const count = Math.max(48, Math.round((end - start) / SAMPLE_SECONDS));
  const samples = Array.from({ length: count + 1 }, (_, i): Sample => {
    const time = mix(start, end, i / count);
    return [time, valuesAt(time)];
  });
  const frames = simplify({ samples, tolerance }).map(([time, values]) => percent(time, period) + "{" + declare(values) + "}");
  if (start > 0) frames.unshift("0%{" + declare(samples[0]![1]) + "}");
  if (end < period) frames.push("to{" + declare(samples[count]![1]) + "}");
  const name = "m" + motionCount++;
  css.push("@keyframes " + name + "{" + frames.join("") + "}" + selector + "{animation:" + name + " " + round(period, 3) + "s linear infinite}");
}
/** Shows an element only inside the given time windows. */
function showDuring({ selector, windows }: { selector: string; windows: readonly Point[] }): void {
  const isShownAtStart = windows.some(([from]) => from <= 0);
  const frames = ["0%{opacity:" + (isShownAtStart ? 1 : 0) + "}"];
  for (const [from, to] of windows) {
    if (from > 0) frames.push(percent(from, AT.end) + "{opacity:1}");
    if (to < AT.end) frames.push(percent(to, AT.end) + "{opacity:0}");
  }
  const name = "s" + motionCount++;
  css.push("@keyframes " + name + "{" + frames.join("") + "}" + selector + "{animation:" + name + " " + round(AT.end, 3) + "s step-end infinite}");
}

const px = (value: number): string => (Math.abs(value) < 0.05 ? "0" : round(value, 1) + "px");
const moveAndTurn = ([x, y, angle]: readonly number[]): string => "translate:" + px(x!) + " " + px(y!) + ";rotate:" + round(angle!, 1) + "deg";
const turn = ([angle]: readonly number[]): string => "rotate:" + round(angle!, 1) + "deg";
const moveX = ([x]: readonly number[]): string => "translate:" + px(x!);

// ---------------------------------------------------------------- the jointed Hercules

const PIVOT_Y = -80;
function bodyValues({ bodyY, roll }: Carriage): number[] {
  const [sine, cosine] = [Math.sin(roll / DEGREES), Math.cos(roll / DEGREES)];
  return [PIVOT_Y * sine, bodyY + PIVOT_Y - PIVOT_Y * cosine, roll];
}
/** Stretches the neck towards the head while the line under the harness stays where it is. */
function neckTransform([headX = 0, headY = 0]: readonly number[]): string {
  const [base, end]: [Point, Point] = [[6, -117], [44, -62]];
  const normal: Point = [end[1] - base[1], base[0] - end[0]];
  const reachToHead = normal[0] * (HEAD_REST[0] - base[0]) + normal[1] * (HEAD_REST[1] - base[1]);
  const [nx, ny] = [normal[0] / reachToHead, normal[1] / reachToHead];
  const baseline = nx * base[0] + ny * base[1];
  const matrix = [1 + headX * nx, headY * nx, headX * ny, 1 + headY * ny, -baseline * headX, -baseline * headY];
  return "transform:matrix(" + matrix.map((value) => round(value, 3)).join(",") + ")";
}

function drawJointedBody({ rig, palette }: { rig: string; palette: Palette }): string {
  const fill = (path: string, key: PaletteKey): string => '<path d="' + path + '" fill="' + palette[key] + '"/>';
  const body = (id: keyof typeof BODY_PATHS): string => fill(BODY_PATHS[id], BODY_FILLS[id]);
  const leg = (id: LegId): string => {
    const { kind, hipX, fill: key } = LEGS[id];
    const { hipY, knee, shin, kneeRadius } = BONES[kind];
    const paths = LEG_PATHS[kind];
    const name = rig + "-" + id;
    return (
      '<g class="' + rig + '-lift"><g transform="translate(' + hipX + " " + hipY + ')"><g class="' + name + '-thigh"><circle cx="' + knee[0] + '" cy="' + knee[1] + '" r="' + kneeRadius + '" fill="' + palette[key] + '"/>' +
      '<g transform="translate(' + knee.join(" ") + ')"><g class="' + name + '-shin">' + fill(paths.shin, key) +
      '<g transform="translate(0 ' + shin + ')"><g class="' + name + '-paw">' + fill(paths.paw, key) + "</g></g></g></g>" + fill(paths.thigh, key) + "</g></g></g>"
    );
  };
  return (
    leg("farHind") + leg("farFore") +
    '<g class="' + rig + '-body"><g transform="translate(-86 -108)"><g class="' + rig + '-tail"><g transform="translate(86 108)">' + body("tail") + "</g></g></g>" +
    body("torso") + body("torsoShade") + body("middlePatch") + body("fleck") + "</g>" +
    leg("nearHind") + '<g class="' + rig + '-body">' + body("rearPatch") + "</g>" + leg("nearFore") +
    '<g class="' + rig + '-lift"><g class="' + rig + '-neck">' + body("neck") + body("backFold") + body("frontFold") + "</g>" + body("girthStrap") + body("chestStrap") + "</g>"
  );
}
function animateJointedBody({ rig, clock, legAt, carriage }: {
  rig: string;
  clock: Pick<Motion, "start" | "end" | "period">;
  legAt: (leg: LegId, time: number) => Foot;
  carriage: (time: number) => Carriage;
}): void {
  for (const leg of LEG_IDS) {
    const { kind } = LEGS[leg];
    const angles = (time: number): LegAngles => solveLeg({ kind, foot: legAt(leg, time), bodyY: carriage(time).bodyY });
    const name = "." + rig + "-" + leg;
    animate({ selector: name + "-thigh", valuesAt: (t) => [angles(t).thigh], declare: turn, tolerance: 0.75, ...clock });
    animate({ selector: name + "-shin", valuesAt: (t) => [angles(t).shin], declare: turn, tolerance: 1.3, ...clock });
    animate({ selector: name + "-paw", valuesAt: (t) => [angles(t).paw], declare: turn, tolerance: 2.5, ...clock });
  }
  animate({ selector: "." + rig + "-body", valuesAt: (t) => bodyValues(carriage(t)), declare: moveAndTurn, tolerance: 0.3, ...clock });
  animate({ selector: "." + rig + "-lift", valuesAt: (t) => [carriage(t).bodyY], declare: ([y]) => "translate:0 " + px(y!), tolerance: 0.3, ...clock });
  animate({ selector: "." + rig + "-neck", valuesAt: (t) => [carriage(t).headX, carriage(t).headY], declare: neckTransform, tolerance: 1, ...clock });
}

// ---------------------------------------------------------------- sit, lie down, sleep

const FRAMES_PER_SECOND = 13;
const POSES = {
  stand: { drawing: STAND_DRAWING, order: STAND_ORDER, offsetX: 0 },
  // The front paws stay where they were when he stood.
  sit: { drawing: SIT_DRAWING, order: SIT_ORDER, offsetX: 19 },
  lie: { drawing: LIE_DRAWING, order: LIE_ORDER, offsetX: SLEEP_X - REST_X },
} satisfies Record<string, Pose>;
const HEAD_STAND = [REST_X + HEAD_REST[0], HEAD_REST[1] + STANDING.bodyY, 0] as const;
const HEAD_SIT = [REST_X + POSES.sit.offsetX + 32, -108, -4] as const;
const HEAD_LIE = [SLEEP_X + 68, -45, 6] as const;

const BREATH_SECONDS = 2.2;
/** 0 to 1 and back; starts and ends flat so nothing jumps when he lies down or wakes. */
const breathAt = (time: number): number =>
  time > AT.lie && time < wake ? (1 - Math.cos((2 * Math.PI * (time - AT.lie)) / BREATH_SECONDS)) / 2 : 0;

function headAt(time: number): number[] {
  const blend = (from: readonly number[], to: readonly number[], amount: number): number[] => from.map((value, i) => mix(value, to[i]!, smooth(amount)));
  if (time < AT.sitStart || time >= AT.stand) {
    const { bodyY, headX, headY, headAngle } = carriageAt(time);
    return [rootX(time) + HEAD_REST[0] + headX, HEAD_REST[1] + bodyY + headY, headAngle];
  }
  if (time < AT.sit) return blend(HEAD_STAND, HEAD_SIT, progress(time, AT.sitStart, AT.sit));
  if (time < AT.lieStart) return [...HEAD_SIT];
  if (time < AT.lie) return blend(HEAD_SIT, HEAD_LIE, progress(time, AT.lieStart, AT.lie));
  if (time < AT.riseStart) {
    const startle = track([[wake + 0.02, 0], [wake + 0.14, 1], [AT.riseStart, 0]])(time);
    return [HEAD_LIE[0], HEAD_LIE[1] - 1.6 * breathAt(time) - 5 * startle, HEAD_LIE[2] - 7 * startle];
  }
  if (time < AT.riseSit) return blend(HEAD_LIE, HEAD_SIT, progress(time, AT.riseStart, AT.riseSit));
  if (time < AT.standStart) return [...HEAD_SIT];
  return blend(HEAD_SIT, HEAD_STAND, progress(time, AT.standStart, AT.stand));
}
const earAngle = track([
  [AT.lie + 3.1, 0], [AT.lie + 3.18, -16], [AT.lie + 3.28, 5], [AT.lie + 3.38, -10], [AT.lie + 3.55, 0],
  [wake + 0.02, 0], [wake + 0.12, -20], [wake + 0.7, 0], [remember, 0], [remember + 0.12, -20], [glance + 0.2, 0],
]);

/** The drawings between two poses. The same set plays backwards when he gets up. */
function drawTransition({ name, from, to, falling, rising, palette }: {
  name: string; from: Pose; to: Pose; falling: Point; rising: Point; palette: Palette;
}): string {
  const count = Math.round((falling[1] - falling[0]) * FRAMES_PER_SECOND);
  return Array.from({ length: count }, (_, i) => {
    const slot = (window: Point, index: number): Point => [mix(window[0], window[1], index / count), mix(window[0], window[1], (index + 1) / count)];
    if (palette === PALETTES.light) showDuring({ selector: "." + name + i, windows: [slot(falling, i), slot(rising, count - 1 - i)] });
    return '<g class="off ' + name + i + '">' + drawInBetween({ from, to, amount: smooth((i + 0.5) / count), palette }) + "</g>";
  }).join("");
}
function drawPose({ pose, palette }: { pose: Pose; palette: Palette }): string {
  const breathing = new Set<PieceId>(["tail", "torso", "rearPatch", "middlePatch", "fleck", "girthStrap", "chestStrap", "neck", "backFold", "frontFold"]);
  const seen = new Set<string>();
  const pieces = pose.order.map((id) => {
    const { path, fill } = pose.drawing[id];
    const svg = '<path d="' + path + '" fill="' + palette[fill] + '"/>';
    if (seen.has(svg)) return "";
    seen.add(svg);
    return pose === POSES.lie && breathing.has(id) ? "<b>" + svg + "</b>" : svg;
  }).join("");
  const grouped = pieces.replaceAll("</b><b>", "").replaceAll("<b>", '<g class="breath">').replaceAll("</b>", "</g>");
  return '<g transform="translate(' + round(pose.offsetX) + ' 0)">' + grouped + "</g>";
}

// ---------------------------------------------------------------- put it together

function animateEverything(): void {
  const cycle = { start: 0, end: STRIDE_SECONDS, period: STRIDE_SECONDS };
  const gaitCarriage = (time: number): Carriage => walkingCarriage(time / STRIDE_SECONDS);
  animateJointedBody({ rig: "walk", clock: cycle, legAt: (leg, t) => walkingFoot({ leg, stride: t / STRIDE_SECONDS }), carriage: gaitCarriage });
  animate({
    selector: ".walk-head",
    valuesAt: (t) => { const c = gaitCarriage(t); return [HEAD_REST[0] + c.headX, HEAD_REST[1] + c.bodyY + c.headY, c.headAngle]; },
    declare: moveAndTurn, tolerance: 0.15, ...cycle,
  });
  // Long enough to stay a separate keyframe once the percentages are rounded.
  const HOP = 0.05;
  const arriveFrom = PLACE_X - STOP_DISTANCE - WALK_SPEED * stop;
  const leaveTo = NUDGE_X + STOP_DISTANCE + WALK_SPEED * (AT.end - walk);
  const walkX = [[0, arriveFrom], [stop, PLACE_X - STOP_DISTANCE], [stop + HOP, NUDGE_X + STOP_DISTANCE], [walk, NUDGE_X + STOP_DISTANCE], [AT.end, leaveTo]] as const;
  css.push("@keyframes walk{" + walkX.map(([t, x]) => percent(t, AT.end) + "{" + moveX([x]) + "}").join("") + "}.walk-x{animation:walk " + round(AT.end, 3) + "s linear infinite}");
  showDuring({ selector: ".walk", windows: [[0, stop], [walk, AT.end]] });

  animateJointedBody({ rig: "act", clock: { start: stop, end: walk }, legAt: (leg, time) => footAt({ leg, time }), carriage: carriageAt });
  animate({ selector: ".act-x", valuesAt: (t) => [rootX(t)], declare: moveX, tolerance: 0.3 });
  animate({ selector: ".act-tail", valuesAt: (t) => [tailAngle(t)], declare: turn, tolerance: 0.5 });
  showDuring({ selector: ".act", windows: [[stop, AT.sitStart], [AT.stand, walk]] });

  animate({ selector: ".head-x", valuesAt: headAt, declare: moveAndTurn, tolerance: 0.5 });
  animate({ selector: ".head-accent", valuesAt: (t) => [accentAngle(t)], declare: turn, tolerance: 0.4 });
  animate({ selector: ".ear", valuesAt: (t) => [earAngle(t)], declare: turn, tolerance: 0.5 });
  animate({ selector: ".breath", valuesAt: (t) => [1 + 0.035 * breathAt(t)], declare: ([y]) => "scale:1 " + round(y!, 4), tolerance: 0.002 });
  showDuring({ selector: ".head", windows: [[stop, walk]] });
  showDuring({ selector: ".head-carry", windows: [[stop, release], [grabbed, walk]] });
  showDuring({ selector: ".head-tongue", windows: [[AT.admire, AT.riseStart]] });
  const shut: Point[] = [[AT.sit + 0.7, AT.sit + 0.82], [AT.lieStart + 0.45, wake], [wake + 0.35, wake + 0.47]];
  showDuring({ selector: ".eye-shut", windows: shut });
  showDuring({ selector: ".eye-open", windows: [[0, shut[0]![0]], [shut[0]![1], shut[1]![0]], [shut[1]![1], shut[2]![0]], [shut[2]![1], AT.end]] });
  showDuring({ selector: ".sit", windows: [[AT.sit, AT.lieStart], [AT.riseSit, AT.standStart]] });
  showDuring({ selector: ".lie", windows: [[AT.lie, AT.riseStart]] });
  showDuring({ selector: ".placed", windows: [[release, atBone - 0.1], [retreat + 0.05, grabbed]] }); // he stands in front of it while he chews

  const boneGone = nudge + 0.6;
  animate({ selector: ".bone-x", valuesAt: boneAt, declare: moveAndTurn, tolerance: 0.7, start: wake - BONE_FALL_SECONDS, end: boneGone });
  showDuring({ selector: ".bone", windows: [[wake - BONE_FALL_SECONDS, boneGone]] });
}

function drawBanner(palette: Palette): string {
  const letters = NAME.letters.map(({ x, path }) => '<path transform="translate(' + x + ')" fill-rule="evenodd" d="' + path + '"/>').join("");
  const accent = (letterX: number): string => '<path transform="translate(' + (letterX + ACCENT_OFFSET[0]) + " " + ACCENT_OFFSET[1] + ')" d="' + ACCENT_PATH + '"/>';
  const transitions =
    drawTransition({ name: "down", from: POSES.stand, to: POSES.sit, falling: [AT.sitStart, AT.sit], rising: [AT.standStart, AT.stand], palette }) +
    drawTransition({ name: "flop", from: POSES.sit, to: POSES.lie, falling: [AT.lieStart, AT.lie], rising: [AT.riseStart, AT.riseSit], palette });
  return (
    '<g transform="translate(' + NAME_MARGIN + " " + GROUND_Y + ") scale(" + round(NAME.scale, 5) + ')" fill="' + palette.ink + '">' + letters + accent(NAME.matiasIX) + '<g class="placed">' + accent(NAME.martinIX) + "</g></g>" +
    '<g transform="translate(0 ' + GROUND_Y + ") scale(" + DOG_SCALE + ')">' +
    '<g class="bone off"><g class="bone-x">' + drawBone(palette) + "</g></g>" +
    '<g class="walk off"><g class="walk-x">' + drawJointedBody({ rig: "walk", palette }) + '<g class="walk-head">' + drawHead({ palette, id: "walking", isAnimated: false }) + "</g></g></g>" +
    '<g class="act off"><g class="act-x">' + drawJointedBody({ rig: "act", palette }) + "</g></g>" +
    '<g transform="translate(' + round(REST_X) + ' 0)">' + transitions + '<g class="sit off">' + drawPose({ pose: POSES.sit, palette }) + '</g><g class="lie">' + drawPose({ pose: POSES.lie, palette }) + "</g></g>" +
    '<g class="head"><g class="head-x">' + drawHead({ palette, id: "head", isAnimated: true }) + "</g></g></g>"
  );
}

/** The walking and the acting Hercules share many shapes. Each is written once and then referenced. */
function shareRepeatedShapes(svg: string): string {
  const shapes = [...svg.matchAll(/<path d="[^"]{40,}" fill="[^"]+"\/>/g)].map(([shape]) => shape);
  const repeated = [...new Set(shapes.filter((shape, i) => shapes.indexOf(shape) !== i))];
  return repeated.reduce((result, shape, i) => {
    const [before, ...rest] = result.split(shape);
    return before + shape.replace("<path", '<path id="p' + i + '"') + rest.join('<use href="#p' + i + '"/>');
  }, svg);
}

/** Without animation the file is the finished picture: the full name, Hercules asleep. */
async function writeBanners(): Promise<void> {
  animateEverything();
  const drawings = (["light", "dark"] as const).map((theme) => ({ theme, drawing: shareRepeatedShapes(drawBanner(PALETTES[theme])) }));
  const style = "<style>.off,.head-carry,.eye-open{opacity:0}.head-x{" + moveAndTurn(HEAD_LIE) + "}@media (prefers-reduced-motion:no-preference){" + css.join("") + "}</style>";
  for (const { theme, drawing } of drawings) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + BANNER_WIDTH + " " + BANNER_HEIGHT + '" role="img" aria-labelledby="title">' +
      '<title id="title">Matías San Martín, with Hercules the bulldog asleep on the letters</title>' + style + drawing + "</svg>\n";
    const path = new URL("../assets/hero-" + theme + ".svg", import.meta.url).pathname;
    await Bun.write(path, svg);
    console.log(path + " " + (svg.length / 1024).toFixed(1) + " KB, loop " + AT.end.toFixed(2) + " s");
  }
}

if (import.meta.main) await writeBanners();
export { AT, LEG_IDS, LEGS, BONES, NAME, STRIDE_LENGTH, footAt, walkingFoot, walkingCarriage, carriageAt, solveLeg, rootX, boneAt, nameToDogX, PLACE_X, STOP_DISTANCE };
