#!/usr/bin/env node
/* RETAKE SECTOR 7 배포 전 자동 점검 — 사용법은 README.md */
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '../..');
const { values: opt } = parseArgs({ options: { ref: { type: 'string' }, only: { type: 'string' }, jobs: { type: 'string', default: '3' } } });

/* 한 화면씩 끼워 넣는 간격(ms): 음수, 0, 아주 작은 값, 큰 값 */
const GAPS = [-0.4, -16, -30, -500, 0, 0, 0.01, 200, 5000, 60000, -30, 5000, 0];
const ANCHOR = 'window.__booted=true;\n';
const NAMES = ['loop', 'E', 'P', 'SET', 'LEVELS', 'HOST', 'TGT', 'grenades', 'renderer', 'scene', 'camera', 'boomLight', 'damage', 'los', 'navSnap'];
const LIVE = ['running', 'time', 'lastDraw', 'LB', 'FI', 'MI', 'MODE', 'BOMB', 'STAIRS'];
const PROBE = `window.__qa={${NAMES.join(',')},${LIVE.map(n => `get ${n}(){return ${n};}`).join(',')},get last(){return last;},set last(v){last=v;}};\n`;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.png': 'image/png', '.jpg': 'image/jpeg' };
const cache = new Map();
function load(path) {
  if (!cache.has(path)) {
    let b = null;
    if (opt.ref) { try { b = execFileSync('git', ['show', `${opt.ref}:${path}`], { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* 없는 파일 → 404 */ } }
    else if (existsSync(join(ROOT, path))) b = readFileSync(join(ROOT, path));
    if (b && path === 'retake-sector7/index.html') {
      const s = b.toString('utf8');
      if (s.split(ANCHOR).length !== 2) throw new Error('index.html 에서 점검 코드를 끼울 자리(window.__booted=true;)를 찾지 못했습니다.');
      b = Buffer.from(s.replace(ANCHOR, () => ANCHOR + PROBE));
    }
    cache.set(path, b);
  }
  return cache.get(path);
}

async function scenario(browser, base, idx) {
  const fails = [], info = {};
  const ctx = await browser.newContext({ viewport: { width: 400, height: 226 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(60000);
  const errors = new Set();
  page.on('pageerror', e => errors.add(e.message));
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.add(`파일 없음 ${r.status()}: ${new URL(r.url()).pathname}`); });
  await page.addInitScript({ path: join(HERE, 'probe.js') });
  await page.addInitScript(() => localStorage.setItem('cqb_v2', JSON.stringify({ un: 12, st: [], bt: [], sc: [] })));
  /* 조건이 맞으면 true. 시간이 다 되거나, 화면 갱신이 오류로 20번 넘게 깨지면(멈춘 화면) 바로 false */
  const until = (fn, arg, timeout = 90000) => page.waitForFunction(`(() => { if ((${fn})(${JSON.stringify(arg)})) return 'ok'; return window.__t.errs > 20 ? 'dead' : 0; })()`, null, { polling: 50, timeout })
    .then(async h => await h.jsonValue() === 'ok', () => false);
  const frames = async n => {   // 화면이 n장 더 정상으로 그려질 때까지. 멈추면 false
    const f = await page.evaluate(() => __t.frames); return until(v => __t.frames >= v, f + n);
  };
  const check = (ok, msg) => { if (!ok) fails.push(msg); return ok; };

  try {
    await page.goto(base);
    await page.waitForFunction(() => window.__qa && window.INTRO, null, { polling: 100 });
    await page.locator('#intro').click();
    await until(() => /화면을 눌러 시작/.test(document.getElementById('inSt')?.textContent || ''));
    await page.locator('#intro').click();
    await page.locator('#intro').waitFor({ state: 'detached' });

    /* 1. 실제 버튼으로 시작 */
    if (idx < 0) await page.locator('#goPractice').click();
    else { await page.locator(`.mn[data-i="${idx}"]`).click(); await page.locator('#bGo').click(); }
    const st = await page.evaluate(i => { __t.god = true; return { running: __qa.running, mi: __qa.MI, mode: __qa.MODE, floors: i < 0 ? 1 : __qa.LEVELS[i].floors.length }; }, idx);
    check(st.running && st.mi === idx && st.mode === (idx < 0 ? 'practice' : 'mission'), '임무가 시작되지 않음');
    info.floors = [];

    for (let fl = 0; fl < st.floors; fl++) {
      const tag = st.floors > 1 ? `${fl + 1}층: ` : '';
      if (fl) {
        await page.evaluate(() => __t.toStairs());
        if (!check(await until(f => __qa.FI === f, fl), tag + '계단으로 층 이동이 되지 않음')) break;
      }
      const want = await page.evaluate(([i, f]) => i < 0 ? 3 : __qa.LEVELS[i].floors[f].enemies.length, [idx, fl]);
      check(await frames(15), tag + '시작 직후 화면이 멈춤');

      /* 2. 음수·0·큰 간격 */
      const inj0 = await page.evaluate(g => { const n = __t.injected.length; __t.queue.push(...g); return n; }, GAPS);
      check(await until(n => __t.injected.length >= n, inj0 + GAPS.length), tag + '간격 시험을 끝내지 못함');
      check(await frames(10), tag + '간격 시험 뒤 화면이 멈춤');

      /* 3. 적이 실제로 그려지는지 */
      const drawn = await page.evaluate(() => __t.drawnEach());
      const ok = drawn.filter(n => n > 15).length;
      check(drawn.length === want && ok === want, `${tag}적 ${want}명 중 ${ok}명만 그려짐`);
      check(await page.evaluate(() => __t.approach()), tag + '적이 보이는 자리를 찾지 못함');
      await frames(30);
      const seen = await page.evaluate(() => __t.onScreen());
      check(seen > 0, tag + '적 앞에 서도 화면에 적이 보이지 않음');

      /* 4. 수류탄: G 키를 눌렀다 떼서 던짐 */
      const aim = await page.evaluate(() => __t.aimPoint());
      await page.mouse.move(aim.x, aim.y);
      const g0 = await page.evaluate(() => { __t.boom = { done: 0, samples: 0, px: 0, light: 0 }; return __qa.P.gren; });
      await page.keyboard.down('g'); await frames(4); await page.keyboard.up('g');
      check(await until(g => __qa.P.gren < g, g0), tag + '수류탄을 던지지 못함');
      check(await until(() => __t.boom.done && __t.boom.samples >= 6), tag + '수류탄이 터지지 않음');
      const boom = await page.evaluate(() => __t.boom);
      check(boom.px > 200, `${tag}폭발 효과가 화면에 나오지 않음 (바뀐 점 ${boom.px}개)`);
      check(boom.light > 0, tag + '폭발 빛이 켜지지 않음');
      check(await frames(40), tag + '폭발 뒤 화면이 멈춤');

      /* 5. 일시정지 → 계속 (여기서도 시작 때처럼 last 를 다시 잡음) */
      await page.keyboard.press('Escape'); await page.locator('#pGo').click();
      check(await frames(15), tag + '일시정지 뒤 화면이 이어지지 않음');
      info.floors.push({ want, ok, minPx: Math.min(...drawn), seen, boom: boom.px });
    }
  } catch (e) { fails.push('점검 진행 불가: ' + e.message.split('\n')[0]); }
  const t = await page.evaluate(() => ({ p: __t.problems, n: __t.natural, f: __t.frames })).catch(() => ({ p: ['페이지가 응답하지 않음'], n: [], f: 0 }));
  fails.push(...t.p, ...[...errors].filter(m => !t.p.some(p => p.endsWith(m))));
  Object.assign(info, { frames: t.f, min: Math.min(...t.n), max: Math.max(...t.n), neg: t.n.filter(v => v < 0).length });
  await ctx.close();
  return { fails, info };
}

const server = http.createServer((q, r) => {
  try {
    let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^\/+/, ''); if (p.endsWith('/')) p += 'index.html';
    const b = p.startsWith('retake-sector7/') ? load(p) : null;
    r.writeHead(b ? 200 : 404, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b || '');
  } catch (e) { console.error(e.message); r.writeHead(500); r.end(); }
});
if (opt.ref) execFileSync('git', ['rev-parse', '--verify', `${opt.ref}^{commit}`], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
load('retake-sector7/index.html') ?? (() => { throw new Error('retake-sector7/index.html 이 없습니다.'); })();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const all = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];   // -1 = 자유 교전(연습)
const list = opt.only ? opt.only.split(',').map(s => s === 'practice' ? -1 : +s - 1) : all;
if (list.some(i => !all.includes(i))) { console.error('--only 에는 1~12 또는 practice 만 쓸 수 있습니다.'); process.exit(2); }

console.log(`점검 대상: ${opt.ref || '현재 작업 폴더'}\n`);
let bad = 0;
const todo = [...list];
await Promise.all(Array.from({ length: Math.max(1, +opt.jobs || 1) }, async () => {
  while (todo.length) {
    const i = todo.shift(), t0 = Date.now(), { fails, info } = await scenario(browser, `http://127.0.0.1:${server.address().port}/retake-sector7/`, i);
    if (fails.length) bad++;
    const fl = (info.floors || []).map(f => `적 ${f.ok}/${f.want} 화면 ${f.seen} 폭발 ${f.boom}점`).join(' | ');
    console.log([`${fails.length ? '실패' : '통과'}  ${i < 0 ? '연습 모드' : '임무 ' + (i + 1)}  ${fl}  화면 ${info.frames}장, 실제 간격 ${info.min.toFixed(1)}~${info.max.toFixed(1)}ms (음수 ${info.neg}회), ${((Date.now() - t0) / 1000).toFixed(0)}초`,
      ...fails.map(f => '      - ' + f)].join('\n'));
  }
}));
await browser.close(); server.close();
console.log(`\n결과: ${list.length - bad}/${list.length} 통과`);
process.exit(bad ? 1 : 0);
