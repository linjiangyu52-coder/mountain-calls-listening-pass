// dump-shot.mjs — runs the game's own render() against a recording
// canvas context and prints every drawing operation as JSON, so
// render-shots.py can rasterise the exact frame the browser draws.
// Usage: node tools/dump-shot.mjs <cover|encounter|return|end> [seed]

import { createGame } from '../game/src/engine.js';
import { render } from '../game/src/render.js';
import { stageShot } from '../game/src/shots.js';

const shot = process.argv[2] || 'cover';
const seed = process.argv[3] || 'listening-pass';
const state = stageShot(createGame(seed), shot);

const ops = [];
const ctx = {
  fillStyle: '#000',
  strokeStyle: '#000',
  lineWidth: 1,
  globalAlpha: 1,
  font: '16px monospace',
  textAlign: 'left',
  textBaseline: 'alphabetic',
  _path: null,
  measureText(text) {
    const size = parseFloat(this.font.match(/([\d.]+)px/)?.[1] || '16');
    return { width: String(text).length * size * 0.6 };
  },
  fillRect(x, y, w, h) {
    ops.push({ op: 'fillRect', x, y, w, h, fill: this.fillStyle, alpha: this.globalAlpha });
  },
  strokeRect(x, y, w, h) {
    ops.push({ op: 'strokeRect', x, y, w, h, stroke: this.strokeStyle, alpha: this.globalAlpha });
  },
  beginPath() {
    this._path = [];
  },
  arc(x, y, r) {
    this._path.push({ op: 'arc', x, y, r });
  },
  ellipse(x, y, rx, ry) {
    this._path.push({ op: 'ellipse', x, y, rx, ry });
  },
  stroke() {
    for (const part of this._path || []) {
      ops.push({ ...part, stroke: this.strokeStyle, lineWidth: this.lineWidth, alpha: this.globalAlpha });
    }
    this._path = null;
  },
  fillText(text, x, y) {
    ops.push({
      op: 'text',
      text: String(text),
      x,
      y,
      font: this.font,
      fill: this.fillStyle,
      alpha: this.globalAlpha,
      align: this.textAlign,
    });
  },
};

render(ctx, state);
process.stdout.write(JSON.stringify({ width: 1280, height: 800, ops }));
