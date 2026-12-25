/* 게임 페이지 안에서 도는 점검용 코드.
   - 게임 파일은 고치지 않는다. check.mjs 가 페이지를 보내 줄 때만 내부 변수를 읽는 창구(__qa)를 끼워 넣는다.
   - requestAnimationFrame 은 브라우저 것을 그대로 쓰고, 넘어온 시각도 바꾸지 않는다.
     간격 시험 때만 게임의 last(직전 화면 시각)를 옮긴다. 임무 시작 때 go()가 last 를 다시 잡는 것과 같은 상황이다. */
(() => {
  const T = window.__t = { frames: 0, errs: 0, natural: [], injected: [], problems: [], queue: [], boom: null, god: false };
  const seen = new Set(), note = (kind, s) => { if (!seen.has(kind)) { seen.add(kind); T.problems.push(s); } };   // 같은 종류는 처음 한 번만 적음
  const num = v => v === undefined || Number.isFinite(v);
  const KEYS = ['x', 'z', 'yaw', 'mx', 'mz', 'vx', 'vz'];
  const broken = e => KEYS.filter(k => !num(e[k])).concat(['x', 'y', 'z'].filter(k => !num(e.s.g.position[k])).map(k => 'model.' + k));

  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(ts => {
    const q = window.__qa;
    if (!q || cb !== q.loop) return cb(ts);
    const active = q.running, will = ts - q.lastDraw >= (q.SET.eco ? 1000 / 30 : 1000 / 60) - 1;
    if (!will || !active) return cb(ts);
    let inj = null;
    if (T.queue.length) { inj = T.queue.shift(); q.last = ts - inj; }
    const raw = ts - q.last, t0 = q.time, nades = q.grenades.length;
    const before = q.E.map(e => [e, e.x, e.z]);
    if (T.god) q.P.hp = 1e4;
    try { cb(ts); } catch (err) {
      T.errs++; note(err.message, '화면 갱신 중 오류: ' + err.message); after(); throw err;
    }
    T.frames++; after();

    function after() {
      (inj === null ? T.natural : T.injected).push(raw);
      const how = `간격 ${raw.toFixed(1)}ms${inj === null ? '' : ' (시험용)'}`;
      const adv = q.time - t0;
      if (!(adv >= 0 && adv <= .0501)) note('time', `게임 시간이 한 화면에 ${adv.toFixed(4)}초 움직임, ${how}`);
      const bad = q.E.filter(e => broken(e).length);
      if (bad.length) note('nan', `적 ${bad.length}/${q.E.length}명 위치값 깨짐 [${broken(bad[0]).join(',')}], ${how}`);
      for (const [e, x, z] of before) {
        const d = Math.hypot(e.x - x, e.z - z);
        if (d > 2.5) note('jump', `적이 한 화면에 ${d.toFixed(1)}m 순간 이동, ${how}`);
        if (!e.dead && !q.E.includes(e) && q.E.length && q.FI === T.fi) note('gone', '살아 있는 적이 목록에서 사라짐');
      }
      T.fi = q.FI;
      if (T.boom) {
        if (!T.boom.done && nades > q.grenades.length) T.boom.done = T.frames;
        if (T.boom.done && T.boom.samples < 6) { T.boom.samples++; T.boom.px = Math.max(T.boom.px, fxPixels()); T.boom.light = Math.max(T.boom.light, q.boomLight.intensity); }
      }
    }
  });

  /* 물체를 숨긴 그림과 보이는 그림을 비교해, 실제로 화면에 찍힌 점의 수를 센다 */
  function pixels(objs) {
    const q = window.__qa, r = q.renderer, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const shot = v => { objs.forEach(o => o.visible = v); r.render(q.scene, q.camera); const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    const keep = objs.map(o => o.visible), a = shot(false), b = shot(true); objs.forEach((o, i) => o.visible = keep[i]);
    let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++;
    return n;
  }
  function fxPixels() {
    const pts = window.__qa.scene.children.filter(o => o.isPoints && o.geometry.drawRange.count > 0 && Number.isFinite(o.geometry.drawRange.count));
    return pts.length ? pixels(pts) : 0;
  }

  Object.assign(T, {
    /* 적마다 카메라를 바로 위쪽에 잠깐 옮겨 실제로 그려지는지 확인 (게임 진행에는 영향 없음) */
    drawnEach() {
      const q = window.__qa, c = q.camera, p = c.position.clone(), u = c.quaternion.clone();
      const out = q.E.filter(e => !e.dead).map(e => { const g = e.s.g.position; c.position.set(g.x, 14, g.z + 5); c.lookAt(g.x, 0, g.z); c.updateMatrixWorld(); return pixels([e.s.g]); });
      c.position.copy(p); c.quaternion.copy(u); c.updateMatrixWorld(); return out;
    },
    /* 게임 카메라 그대로, 게임이 보이게 해 둔 적 가운데 화면에 찍힌 수 */
    onScreen() { const q = window.__qa; return q.E.filter(e => !e.dead && e.s.g.visible && pixels([e.s.g]) > 15).length; },
    /* 적이 보이는 5~8m 자리로 플레이어를 옮김 */
    approach() {
      const q = window.__qa, far = (x, z) => q.HOST.every(h => Math.hypot(h.x - x, h.z - z) > 5);
      let best = null;
      for (const e of q.E) {
        if (e.dead || !Number.isFinite(e.x + e.z)) continue;
        for (let r = 8; r >= 5; r--) for (let k = 0; k < 24; k++) {
          const a = k * Math.PI / 12, x = e.x + Math.sin(a) * r, z = e.z + Math.cos(a) * r;
          if (x < q.LB.x0 || x > q.LB.x1 || z < q.LB.z0 || z > q.LB.z1 || q.navSnap(x, z) < 0 || !q.los(x, z, e.x, e.z)) continue;
          const s = (far(e.x, e.z) ? 10 : 0) + r; if (!best || s > best.s) best = { s, x, z, e };
        }
      }
      if (!best) return false;
      T.target = best.e; q.P.x = best.x; q.P.z = best.z; return true;
    },
    aimPoint() {
      const q = window.__qa, e = T.target, P = q.P;
      let x = e && Number.isFinite(e.x) ? e.x : P.x, z = e && Number.isFinite(e.z) ? e.z : P.z - 6;
      const d = Math.hypot(x - P.x, z - P.z) || 1; if (d < 5) { x = P.x + (x - P.x) / d * 5; z = P.z + (z - P.z) / d * 5; }
      const v = q.camera.position.clone().set(x, 1.2, z).project(q.camera);
      return { x: Math.min(.95, Math.max(.05, (v.x + 1) / 2)) * innerWidth, y: Math.min(.95, Math.max(.05, (1 - v.y) / 2)) * innerHeight };
    },
    /* 1층을 끝낸 상태로 만들고 계단에 세움 → 층 이동은 게임 코드가 함 */
    toStairs() {
      const q = window.__qa; q.grenades.slice().forEach(g => { g.fuse = 99; });
      q.E.forEach(e => { if (!e.dead) q.damage(e, 1e5, 1, 0, e.x, e.z); }); q.HOST.forEach(h => h.state = 'free'); q.TGT.forEach(t => t.done = true); if (q.BOMB) q.BOMB.done = true;
      q.P.x = q.STAIRS.x; q.P.z = q.STAIRS.z;
    },
  });
})();
