// main.js — boot and keyboard. The game is turn-based: nothing moves
// until a key is pressed, and every key that acts also makes (or
// avoids) a sound. Seed comes from ?seed= so a run can be shared;
// ?shot= stages a screenshot scene through the real engine.
//
// Keys: arrows / WASD move (Q E Z X diagonals), C creep/stride,
// T throw pebble then a direction, F sling then a direction,
// . or Space wait for wind, L lantern, R retry seed, Shift+N new seed.

import { createGame, act } from './engine.js';
import { render, VIEW_W, VIEW_H } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

let seed = params.get('seed') || 'listening-pass';
let state = createGame(seed);
const shot = params.get('shot');
if (shot) stageShot(state, shot);

function draw() {
  render(ctx, state);
  const last = state.log[state.log.length - 1] || '';
  status.textContent = `Region ${state.region + 1} of 9. HP ${state.player.hp}. ${last}`;
}

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  q: [-1, -1], e: [1, -1], z: [-1, 1], x: [1, 1],
};

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'N') {
    seed = 'pass-' + Math.floor(Math.random() * 100000);
    state = createGame(seed);
    draw();
    return;
  }
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === 'r') {
    state = createGame(seed);
  } else if (MOVES[key]) {
    event.preventDefault();
    const [dx, dy] = MOVES[key];
    act(state, { type: 'move', dx, dy });
  } else if (key === 'c') {
    act(state, { type: 'stance' });
  } else if (key === 't') {
    act(state, { type: 'aim', weapon: 'pebble' });
  } else if (key === 'f') {
    act(state, { type: 'aim', weapon: 'sling' });
  } else if (key === 'l') {
    act(state, { type: 'lantern' });
  } else if (key === '.' || key === ' ') {
    event.preventDefault();
    act(state, { type: 'wait' });
  } else if (key === 'Escape') {
    act(state, { type: 'cancel' });
  } else {
    return;
  }
  draw();
});

draw();
