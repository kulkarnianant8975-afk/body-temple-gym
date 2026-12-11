// Public static files for the website and the login page: the 3D scene
// (three.js + our dumbbell) and the Anton display font. Long cache; the
// proxy compresses them (Caddy `encode gzip`).
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const THREE_DIR = path.resolve(path.dirname(require.resolve('three')), '..');
const ANTON_DIR = path.dirname(require.resolve('@fontsource/anton/index.css'));
const HERE = path.dirname(fileURLToPath(import.meta.url));

const FILES = {
  '3d/three.module.js': path.join(THREE_DIR, 'build/three.module.js'),
  '3d/three.core.js': path.join(THREE_DIR, 'build/three.core.js'),
  '3d/RoomEnvironment.js': path.join(THREE_DIR, 'examples/jsm/environments/RoomEnvironment.js'),
  '3d/dumbbell.js': path.join(HERE, 'dumbbell.js'),
  'img/logo.png': path.join(HERE, 'img/logo.png'),
  'fonts/anton.woff2': path.join(ANTON_DIR, 'files/anton-latin-400-normal.woff2'),
  'fonts/anton-ext.woff2': path.join(ANTON_DIR, 'files/anton-latin-ext-400-normal.woff2'),
};

export function serveAssets(app) {
  app.get('/assets/:dir/:file', (req, res) => {
    const file = FILES[`${req.params.dir}/${req.params.file}`];
    if (!file) return res.sendStatus(404);
    res.set('Cache-Control', 'public, max-age=86400');
    res.sendFile(file);
  });
}

export const IMPORT_MAP = '<script type="importmap">{"imports":{"three":"/assets/3d/three.module.js","three/addons/environments/RoomEnvironment.js":"/assets/3d/RoomEnvironment.js"}}</script>';

export const FONT_FACE = `@font-face{font-family:Anton;font-style:normal;font-weight:400;font-display:swap;src:url(/assets/fonts/anton.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:Anton;font-style:normal;font-weight:400;font-display:swap;src:url(/assets/fonts/anton-ext.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}`;
