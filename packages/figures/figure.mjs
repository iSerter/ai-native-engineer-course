/**
 * Drawing helpers for tutorial figures, so every lesson's SVGs share one look.
 *
 *   import { C, arrow, box, figures, text } from "../../../../../../packages/figures/figure.mjs";
 *
 *   const save = figures(import.meta.dirname);
 *   save("name.svg", 1200, 500, "What the figure shows", [box(40, 50, 220, 120), text(68, 100, "Code")]);
 *
 * Draw 1200 wide and keep text at 19 or larger: the website shows figures at about 60%.
 * Solid outlines are deterministic. `dash: true` is the model, and nothing else.
 */

import fs from "node:fs";
import path from "node:path";

/** Light-theme colours from packages/design-tokens/tokens.json. Blue code, violet model, teal context, amber action, red failure. */
export const C = {
  ink: "#1D1D1F", text: "#55555B", muted: "#6E6E73", line: "#C7C7CE", panel: "#F5F5F7",
  blue: "#009CE0", blueInk: "#0077AB", blueSoft: "#EEF8FD",
  violet: "#8B5CF6", violetInk: "#6D3FD1", violetSoft: "#F5F1FE",
  teal: "#12A594", tealInk: "#0B7567", tealSoft: "#EAF8F5",
  amber: "#F08C00", amberInk: "#A05000", amberSoft: "#FFF6E8",
  red: "#E5484D", redInk: "#C02A3C", redSoft: "#FFF1F2",
};

const SANS = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export const text = (x, y, s, { size = 24, fill = C.text, weight = 400, anchor = "start", mono = false } = {}) =>
  `<text x="${x}" y="${y}" font-family="${mono ? MONO : SANS}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" xml:space="preserve">${esc(s)}</text>`;

export const box = (x, y, w, h, { r = 20, fill = "#fff", stroke = C.line, width = 3, dash = false } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"${dash ? ' stroke-dasharray="12 10" stroke-linecap="round"' : ""}/>`;

export const arrow = (x1, y1, x2, y2, color = C.ink) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p = (d) => `${(x2 - 13 * Math.cos(a - d)).toFixed(1)} ${(y2 - 13 * Math.sin(a - d)).toFixed(1)}`;
  return `<path d="M${x1} ${y1}L${x2} ${y2}M${p(0.7)}L${x2} ${y2}L${p(-0.7)}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
};

/** Returns save(name, width, height, title, parts), which writes an SVG next to the build script. */
export const figures = (dir) => (name, w, h, title, parts) =>
  fs.writeFileSync(
    path.join(dir, name),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}">\n<rect width="${w}" height="${h}" rx="24" fill="#fff"/>\n${parts.flat(9).join("\n")}\n</svg>\n`
  );
