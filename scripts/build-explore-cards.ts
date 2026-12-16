/**
 * Builds the Explore page card images: an icon on the card's own background
 * colour and a photo cut on a diagonal, in a light and a dark WebP each.
 *
 * Photos: the Taxon List and Taxonomy Table photos are Heru Handika's, taken
 * losslessly from the original PNG cards in git (commit SOURCE_COMMIT). The
 * Tree View and unassigned names photos come from the Mammal Image Library
 * (MIL); its burned-in credit is cropped off. Every card carries its
 * photographer's credit.
 *
 * Images are 1200 × 800, the 3:2 shape the card shows at 600 × 400, so the
 * card crops nothing; MIL photos are stored at 540 px wide, so a larger file
 * would add bytes, not detail.
 *
 * Usage: bun scripts/build-explore-cards.ts
 */
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "src/assets/images/explore-cards");
const SOURCE_COMMIT = "d74a58c68ebed566471e7ae3d0cfd98d70c947ae";

const W = 1200;
const H = 800;
const TOP_X = 675; // diagonal: x at the top and the bottom edge
const BOTTOM_X = 441;
const STROKE = 20;

// Tailwind spectra colours, matching the card's gradient.
const THEMES = {
  light: { bg: "#f4f9f8", fg: "#131f20", accent: "#4d7f7e" },
  dark: { bg: "#273a39", fg: "#f4f9f8", accent: "#8ebab6" },
};
type Theme = (typeof THEMES)["light"];

// ── Icons, drawn in a 360 × 300 box placed left of the diagonal ──────────

const line = (d: string, color: string, width = STROKE) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bar = (x: number, y: number, w: number, color: string, h = 22) =>
  `<rect x="${x}" y="${y - h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${color}"/>`;

/** Taxon List: an indented hierarchy, order → family → genus. */
function listIcon({ fg, accent }: Theme): string {
  const rows: [number, number, string][] = [
    // [indent x, y, colour]; every bar ends at the same right edge
    [0, 30, fg],
    [80, 110, fg],
    [160, 190, accent],
    [80, 270, fg],
  ];
  return [
    line("M20 50V270H58M20 110H58", fg, 16),
    line("M100 130V190H138", accent, 16),
    ...rows.map(
      ([x, y, c]) => `<circle cx="${x + 20}" cy="${y}" r="20" fill="${c}"/>${bar(x + 62, y, 350 - (x + 62), c, 26)}`,
    ),
  ].join("");
}

/** Taxonomy Table: a table with a header, one sorted column highlighted. */
function tableIcon({ fg, accent, bg }: Theme): string {
  return [
    `<rect x="${STROKE / 2}" y="${STROKE / 2}" width="${360 - STROKE}" height="${300 - STROKE}" rx="30" fill="none" stroke="${fg}" stroke-width="${STROKE}"/>`,
    `<path d="M0 40a40 40 0 0 1 40-40H320a40 40 0 0 1 40 40V80H0Z" fill="${fg}"/>`,
    // Fills the last column inside the border, following its rounded corner.
    `<path d="M240 80H340V260a20 20 0 0 1-20 20H240Z" fill="${accent}" fill-opacity="0.28"/>`,
    line("M300 32l-14 14m14-14 14 14", bg, 9),
    bar(32, 40, 80, bg, 18),
    bar(132, 40, 70, bg, 18),
    line("M10 150H350M10 220H350", fg, 12),
    line("M120 80V290M240 80V290", fg, 12),
  ].join("");
}

/** Tree View: a cladogram with five tips. */
function treeIcon({ fg, accent }: Theme): string {
  const tips: [number, number, string][] = [
    [140, 20, fg],
    [140, 90, fg],
    [110, 160, accent],
    [200, 225, fg],
    [200, 290, fg],
  ];
  return [
    line("M0 128H46M46 55V200M46 55H140M140 20V90M46 200H110M110 160V258M110 258H200M200 225V290", fg),
    ...tips.map(([x, y, c]) => line(`M${x} ${y}H318`, c) + `<circle cx="336" cy="${y}" r="18" fill="${c}"/>`),
  ].join("");
}

/** Unassigned names: a name tag (slanted, italic-like lines) and a broken link. */
function namesIcon({ fg, accent }: Theme): string {
  const unlink = [
    "m18.84 12.25 1.72-1.71h-.02a5 5 0 0 0-.12-7.07 5 5 0 0 0-6.95 0l-1.72 1.71",
    "m5.17 11.75-1.71 1.71a5 5 0 0 0 .12 7.07 5 5 0 0 0 6.95 0l1.71-1.71",
    "M8 2v3", "M2 8h3", "M16 19v3", "M19 16h3",
  ];
  const s = 6.2;
  return [
    `<path d="M80 10H320a30 30 0 0 1 30 30V170a30 30 0 0 1-30 30H80L10 105Z" fill="none" stroke="${fg}" stroke-width="${STROKE}" stroke-linejoin="round"/>`,
    `<circle cx="72" cy="105" r="15" fill="none" stroke="${fg}" stroke-width="14"/>`,
    `<g transform="skewX(-14)">${bar(150, 75, 170, fg)}${bar(165, 135, 115, fg)}</g>`,
    `<g transform="translate(205 222) scale(${s})">${unlink.map((d) => line(d, accent, STROKE / s)).join("")}</g>`,
  ].join("");
}

// ── Cards ─────────────────────────────────────────────────────────────────

interface Card {
  name: string;
  icon: (theme: Theme) => string;
  photo: () => Promise<Buffer>;
  /** "right" keeps the subject on the photo side for wide sources. */
  position: string;
  credit?: string;
}

interface MilRecord { milId: string; photographer: string; milSciName: string }
const mil = JSON.parse(fs.readFileSync(path.join(root, "db/data/mil.json"), "utf8")) as MilRecord[];

function milCard(name: string, milId: string, icon: Card["icon"]): Card {
  const record = mil.find((r) => r.milId === milId);
  if (!record) throw new Error(`MIL ${milId} not found`);
  return {
    name,
    icon,
    photo: async () => {
      // Crop off the credit MIL burns into the lower left; the card adds its own.
      const file = path.join(root, "public/mil-images", `${milId}.webp`);
      const { width = 0, height = 0 } = await sharp(file).metadata();
      return sharp(file).extract({ left: 0, top: 0, width, height: height - 48 }).toBuffer();
    },
    position: "centre",
    credit: `© ${record.photographer} / ASM-MIL`,
  };
}

/** The photo side of an original 1920 × 1080 card, read from git. */
function gitCard(name: string, icon: Card["icon"], credit: string): Card {
  return {
    name,
    icon,
    photo: async () => {
      const png = execFileSync(
        "git",
        ["show", `${SOURCE_COMMIT}:src/assets/images/explore-cards/${name}.png`],
        { cwd: root, maxBuffer: 16 * 1024 * 1024 },
      );
      return sharp(png).extract({ left: 705, top: 0, width: 1215, height: 1080 }).toBuffer();
    },
    position: "right",
    credit,
  };
}

const cards: Card[] = [
  gitCard("list", listIcon, "© H Handika"),
  gitCard("table", tableIcon, "© H Handika"),
  milCard("phylo", "2071", treeIcon), // olinguito, Bassaricyon neblina, by M Gurney
  milCard("names", "7049", namesIcon), // sea otter and pup, Enhydra lutris, by J Hall
];

const svg = (body: string) => Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);

async function build(card: Card, mode: keyof typeof THEMES) {
  const theme = THEMES[mode];
  const photo = await sharp(await card.photo())
    .resize(W - BOTTOM_X, H, { fit: "cover", position: card.position })
    .toBuffer();
  const photoLayer = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: photo, left: BOTTOM_X, top: 0 },
      { input: svg(`<polygon points="${TOP_X},0 ${W},0 ${W},${H} ${BOTTOM_X},${H}" fill="#fff"/>`), blend: "dest-in" },
    ])
    .png()
    .toBuffer();
  const layers = [
    { input: svg(`<g transform="translate(80 250)">${card.icon(theme)}</g>`) },
    { input: photoLayer },
  ];
  if (card.credit) {
    // A dark pill keeps the credit readable on any photo at card size.
    const fontSize = 30;
    const padX = 18;
    const textWidth = Math.ceil(card.credit.length * fontSize * 0.56);
    const pillW = textWidth + padX * 2;
    const pillH = fontSize + 20;
    const x = W - pillW - 20;
    const y = H - pillH - 20;
    layers.push({
      input: svg(`<rect x="${x}" y="${y}" width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="#000" fill-opacity="0.6"/>
        <text x="${x + pillW / 2}" y="${y + pillH / 2 + fontSize * 0.36}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${fontSize}" fill="#fff">${card.credit}</text>`),
    });
  }
  const file = path.join(outDir, `${card.name}${mode === "dark" ? "-dark" : ""}.webp`);
  await sharp({ create: { width: W, height: H, channels: 3, background: theme.bg } })
    .composite(layers)
    .webp({ quality: 78, effort: 6 })
    .toFile(file);
  console.log(`${path.relative(root, file)} (${Math.round(fs.statSync(file).size / 1024)} KB)`);
}

for (const card of cards) {
  await build(card, "light");
  await build(card, "dark");
}
