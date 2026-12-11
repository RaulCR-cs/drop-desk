// Copies the engine block from engine.js into index.html so the page stays one file.  node tools/inline.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const eng = fs.readFileSync(path.join(root, 'engine.js'), 'utf8');
const block = eng.slice(eng.indexOf('/* ENGINE START */'), eng.indexOf('/* ENGINE END */') + '/* ENGINE END */'.length);
const htmlPath = path.join(root, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const a = html.indexOf('/* ENGINE START */'), b = html.indexOf('/* ENGINE END */') + '/* ENGINE END */'.length;
if (a < 0 || b < a) throw new Error('markers missing in index.html');
fs.writeFileSync(htmlPath, html.slice(0, a) + block + html.slice(b));
console.log('engine inlined,', block.length, 'chars');
