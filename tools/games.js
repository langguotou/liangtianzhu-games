/**
 * 游戏解包 / 打包工具
 * ------------------------------------------------------------
 * index.html 里的两个游戏是 base64 内嵌在 GAMES 对象里的，
 * 直接手改那一行是改不动的。所以用这个脚本在两者之间来回转换：
 *
 *   node tools/games.js extract   把 index.html 里的游戏解成 games/a.html、games/b.html
 *   node tools/games.js pack      把 games/*.html 的内容重新打包回 index.html
 *
 * 日常流程：extract 一次 → 之后只改 games/a.html 或 b.html → pack → git push
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const INDEX = path.join(ROOT, 'index.html');
const GAMES_DIR = path.join(ROOT, 'games');

// 匹配：  a: { name: 'xxx',   payload: 'base64...' },
const ENTRY_RE = /(\b[A-Za-z0-9_]+)\s*:\s*\{\s*name\s*:\s*'([^']*)'\s*,\s*payload\s*:\s*'([A-Za-z0-9+/=]+)'\s*\}/g;

function readIndex() {
  return fs.readFileSync(INDEX, 'utf8');
}

function extract() {
  const html = readIndex();
  if (!fs.existsSync(GAMES_DIR)) fs.mkdirSync(GAMES_DIR, { recursive: true });

  let count = 0;
  const meta = {};
  let m;
  ENTRY_RE.lastIndex = 0;
  while ((m = ENTRY_RE.exec(html)) !== null) {
    const [, key, name, payload] = m;
    const buf = Buffer.from(payload, 'base64');
    const file = path.join(GAMES_DIR, key + '.html');
    fs.writeFileSync(file, buf);
    meta[key] = name;
    count++;
    console.log(`解出 ${file}  (${(buf.length / 1024).toFixed(1)} KB)  name="${name}"`);
  }

  if (count === 0) {
    console.error('没找到任何内嵌游戏，index.html 结构可能变了。');
    process.exit(1);
  }
  fs.writeFileSync(path.join(GAMES_DIR, '_meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  console.log(`\n完成：共 ${count} 个游戏 -> games/ 目录`);
}

function pack() {
  let html = readIndex();
  if (!fs.existsSync(GAMES_DIR)) {
    console.error('games/ 目录不存在，请先运行 node tools/games.js extract');
    process.exit(1);
  }

  const meta = fs.existsSync(path.join(GAMES_DIR, '_meta.json'))
    ? JSON.parse(fs.readFileSync(path.join(GAMES_DIR, '_meta.json'), 'utf8'))
    : {};

  let count = 0;
  html = html.replace(ENTRY_RE, (whole, key, name, payload) => {
    const file = path.join(GAMES_DIR, key + '.html');
    if (!fs.existsSync(file)) {
      console.log(`跳过 ${key}：games/${key}.html 不存在`);
      return whole;
    }
    const b64 = fs.readFileSync(file).toString('base64');
    const finalName = meta[key] || name;
    // 保留原来 name 与 payload 之间的空格对齐，让 diff 只显示真正的改动
    const gapMatch = whole.match(/name\s*:\s*'[^']*'(\s*,\s*payload\s*:\s*')/);
    const gap = gapMatch ? gapMatch[1] : ", payload: '";
    const headMatch = whole.match(/^(\s*\b[A-Za-z0-9_]+\s*:\s*\{\s*)name/);
    const head = headMatch ? headMatch[1] : key + ': { ';
    console.log(`打包 ${key} <- games/${key}.html  (${(b64.length / 1024).toFixed(1)} KB -> base64)`);
    count++;
    return `${head}name: '${finalName}'${gap}${b64}' }`;
  });

  if (count === 0) {
    console.error('没有可打包的游戏。');
    process.exit(1);
  }
  fs.writeFileSync(INDEX, html, 'utf8');
  console.log(`\n完成：${count} 个游戏已写回 index.html`);
}

const cmd = process.argv[2];
if (cmd === 'extract') extract();
else if (cmd === 'pack') pack();
else {
  console.log('用法：');
  console.log('  node tools/games.js extract   解包游戏到 games/');
  console.log('  node tools/games.js pack      把 games/ 打包回 index.html');
}
