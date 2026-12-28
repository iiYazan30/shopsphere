// Turns the vector drawings into 32 x 32 stitch grids: node scripts/build-sprites.mjs
import { writeFileSync } from 'node:fs';
import { drawings } from './drawings.mjs';

const GRID = 32;
const SAMPLES = 8; // per side of one stitch
const BOX = 200;
const LETTER = { main: 'm', shade: 's', light: 'l', dark: 'd', accent: 'x', leaf: 'g' };

function flatten(d) {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g);
  const polygons = [];
  let points = [];
  let i = 0;
  let command;
  let x = 0, y = 0, controlX = 0, controlY = 0;
  const next = () => Number(tokens[i++]);
  const curve = (at) => { for (let step = 1; step <= 16; step++) points.push(at(step / 16)); };
  const quadratic = (cx, cy, ex, ey) => {
    const [sx, sy] = [x, y];
    curve((t) => [(1 - t) ** 2 * sx + 2 * t * (1 - t) * cx + t * t * ex, (1 - t) ** 2 * sy + 2 * t * (1 - t) * cy + t * t * ey]);
    [controlX, controlY, x, y] = [cx, cy, ex, ey];
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) command = tokens[i++];
    if (command === 'Z') { polygons.push(points); points = []; continue; }
    if (command === 'M') { if (points.length) polygons.push(points); points = []; x = next(); y = next(); points.push([x, y]); command = 'L'; }
    else if (command === 'L') { x = next(); y = next(); points.push([x, y]); }
    else if (command === 'H') { x = next(); points.push([x, y]); }
    else if (command === 'V') { y = next(); points.push([x, y]); }
    else if (command === 'Q') quadratic(next(), next(), next(), next());
    else if (command === 'T') quadratic(2 * x - controlX, 2 * y - controlY, next(), next());
    else if (command === 'C') {
      const [sx, sy, ax, ay, bx, by, ex, ey] = [x, y, next(), next(), next(), next(), next(), next()];
      curve((t) => [sx, ax, bx, ex].reduce(([px, py], _, n) => {
        const w = [1, 3, 3, 1][n] * (1 - t) ** (3 - n) * t ** n;
        return [px + w * [sx, ax, bx, ex][n], py + w * [sy, ay, by, ey][n]];
      }, [0, 0]));
      x = ex; y = ey;
    } else throw new Error(`Path command ${command} is not supported: ${d}`);
    if (command !== 'Q' && command !== 'T') { controlX = x; controlY = y; }
  }
  if (points.length) polygons.push(points);
  return polygons;
}

function winding(polygons, px, py) {
  let count = 0;
  for (const polygon of polygons) {
    for (let i = 0; i < polygon.length; i++) {
      const [ax, ay] = polygon[i];
      const [bx, by] = polygon[(i + 1) % polygon.length];
      if ((ay <= py) === (by <= py)) continue;
      if (ax + ((py - ay) / (by - ay)) * (bx - ax) > px) count += by > ay ? 1 : -1;
    }
  }
  return count;
}

function toGrid(shapes) {
  const prepared = shapes.map((shape) => ({ ...shape, polygons: shape.d ? flatten(shape.d) : null })).reverse();
  const letterAt = (px, py) => {
    const top = prepared.find(({ circle, polygons }) => circle
      ? (px - circle[0]) ** 2 + (py - circle[1]) ** 2 <= circle[2] ** 2
      : winding(polygons, px, py) !== 0);
    return top ? LETTER[top.role] : '.';
  };
  return Array.from({ length: GRID }, (_, row) => Array.from({ length: GRID }, (_, column) => {
    const votes = {};
    for (let v = 0; v < SAMPLES; v++) for (let u = 0; u < SAMPLES; u++) {
      const letter = letterAt((column + (u + 0.5) / SAMPLES) * BOX / GRID, (row + (v + 0.5) / SAMPLES) * BOX / GRID);
      votes[letter] = (votes[letter] ?? 0) + (letter === 'd' ? 1.5 : 1); // thin dark lines survive
    }
    return Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0];
  }).join(''));
}

const sprites = Object.fromEntries(Object.entries(drawings).map(([name, shapes]) => [name, toGrid(shapes)]));
writeFileSync(new URL('../src/theme/sprites.json', import.meta.url), `${JSON.stringify(sprites, null, 1)}\n`);
console.log(`${Object.keys(sprites).length} sprites written`);
