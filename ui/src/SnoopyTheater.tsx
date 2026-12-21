// @ts-nocheck -- Faithful 56,308-byte legacy Canvas engine; typed React boundary below.
// Provenance: ../provenance/theater-v1.js. Drawing functions/scene pools are byte-identical.
import {forwardRef,useEffect,useImperativeHandle,useRef} from 'react';
export type ConnectionPhase = 'off'|'verifying'|'on'|'failed';
export interface SnoopyTheaterHandle { nextScene():void; setScene(scene:string):void; getState():unknown }
export const SnoopyTheater = forwardRef<SnoopyTheaterHandle,{phase:ConnectionPhase;theme:string;isActive:boolean}>(
  function SnoopyTheater({phase,theme,isActive},ref) {
    const canvasRef=useRef<HTMLCanvasElement>(null);
    const engine=useRef<ReturnType<typeof createTheater>|null>(null);
    useImperativeHandle(ref,()=>({nextScene:()=>engine.current?.nextScene(),setScene:s=>engine.current?.setScene(s),getState:()=>engine.current?.getState()}),[]);
    useEffect(()=>{
      const canvas=canvasRef.current!;
      const host=canvas.parentElement!;
      engine.current=createTheater(host,canvas);
      engine.current.setActive(isActive);
      return()=>{engine.current?.destroy();engine.current=null;};
    },[]);
    useEffect(()=>{engine.current?.setActive(isActive);},[isActive]);
    useEffect(()=>{document.body.classList.toggle('dark',theme==='dark');engine.current?.refresh();},[theme,phase]);
    return <canvas ref={canvasRef} className="snoopy-theater" aria-hidden="true" data-phase={phase}/>;
  });
function createTheater(host:HTMLElement,canvas:HTMLCanvasElement) {
  /* ===== FULL-SCREEN APPLE WATCH SNOOPY-STYLE 120FPS SMOOTH THEATER ===== */
  let mobile, root, homeSec, cv, ctx, swEl, dockEl;
  let stageScale = 1, stageX = 0, viewW = 0, viewH = 0, protectedRects = [];
  function bindSurface() {
    mobile = host.clientWidth < 600;
    root = homeSec = host;
    cv = canvas;
    ctx = cv.getContext('2d', { alpha: true });
    swEl = host.querySelector('.mag-switch');
    dockEl = host.querySelector('.dock');
  }
  bindSurface();

  const OFF_POOL = ['ladder', 'nap', 'rain', 'balloon', 'paint', 'bubbles', 'peek', 'kite', 'camp', 'fish'];
  const ON_POOL  = ['ace', 'surf', 'rocket', 'glider'];
  const ROTATE_SEC = 14;
  const pickRandom = (arr, exclude) => {
    const f = arr.filter(x => x !== exclude);
    return f[Math.floor(Math.random() * f.length)] || arr[0];
  };
  const easeOutCubic = p => 1 - Math.pow(1 - p, 3);
  const easeInOutCubic = p => p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const easeOutBack = p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };

  let W = 800, H = 560;
  let anchor = { cx: 400, roofY: 310, swTop: 310, swBottom: 394, swLeft: 287, swRight: 513, swW: 226, swH: 84, dockTop: 520, dockLeft: 180, dockRight: 620 };
  let mode = 'off'; // 'off' | 'takeoff' | 'on' | 'landing' | 'morph'
  let morphTargetMode = 'off';
  let curScene = pickRandom(OFF_POOL, null);
  let nextScene = null;
  let autoRotate = true;
  let showGuides = false;
  let sceneT = 0;
  let transT = 0;
  let autoRotateT = 0;
  let windVx = 0;
  let pokeT = 0;

  // Living character physics (smooth facing, blink, spring-following bird)
  let actor = { x: 400, y: 310, dir: 1, smoothDir: 1 };
  let birdState = { x: 356, y: 270, vx: 0, vy: 0, dir: 1 };
  let blinkTimer = 2.8, blinkDur = 0;
  let transFrom = { x: 400, y: 310, bx: 356, by: 270, scene: curScene };
  let bubbles = [], rain = [], splashes = [], sparks = [], paintedClouds = [], stars = [], meteors = [], cloudFish = [], embers = [], leaves = [];

  function measure() {
    bindSurface();
    const hr = homeSec.getBoundingClientRect();
    if (!hr.width || !hr.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = hr.width; viewH = hr.height;
    stageScale = mobile ? 0.78 : 1;
    // A centered, narrower world scales actors AND their travel/props together.
    stageX = mobile ? viewW * (1 - stageScale) / 2 : 0;
    W = viewW; H = viewH / stageScale;
    cv.width = Math.round(viewW * dpr); cv.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr * stageScale, 0, 0, dpr * stageScale, dpr * stageX, 0);
    protectedRects = [];
    const sr = swEl ? swEl.getBoundingClientRect() : null;
    const dr = dockEl ? dockEl.getBoundingClientRect() : null;
    if (sr && sr.width) {
      anchor = {
        cx: (sr.left - hr.left - stageX) / stageScale + sr.width / (2 * stageScale),
        roofY: (sr.top - hr.top) / stageScale + (mobile ? -10 : 2),
        swTop: (sr.top - hr.top) / stageScale,
        swBottom: (sr.bottom - hr.top) / stageScale,
        swLeft: (sr.left - hr.left - stageX) / stageScale,
        swRight: (sr.right - hr.left - stageX) / stageScale,
        swW: sr.width / stageScale,
        swH: sr.height / stageScale,
        dockTop: dr && dr.height ? ((dr.top - hr.top) / stageScale) : (H - 76),
        dockLeft: dr && dr.width ? ((dr.left - hr.left - stageX) / stageScale) : (W * 0.25),
        dockRight: dr && dr.width ? ((dr.right - hr.left - stageX) / stageScale) : (W * 0.75)
      };
      if (sceneT < 0.05 && mode === 'off') {
        const sp = getSceneStartPos(curScene);
        actor.x = sp.x; actor.y = sp.y;
        birdState.x = sp.bx; birdState.y = sp.by;
      }
    }
  }
  const surfaceObserver = new ResizeObserver(() => { measure(); wake(); });
  surfaceObserver.observe(host);
  host.querySelectorAll('.home-top,.mag-switch,.status-box,.live-telemetry,.dock').forEach(el => surfaceObserver.observe(el));
  // One source of truth for entry, climbing and debug geometry. World units only.
  function ladderGeometry() {
    const {swRight, swTop, roofY, dockTop, dockRight} = anchor;
    const compact = mobile && W <= 480;
    const safeRight = (viewW - stageX - 22) / stageScale;
    return compact
      ? {topX:swRight + 18, topY:swTop - 8, botX:Math.min(dockRight - 44, safeRight - 28, swRight + 86), botY:dockTop - 7, half:9, scale:0.72}
      : {topX:swRight - 22, topY:roofY + 2, botX:Math.min(dockRight - 26, swRight + 62), botY:dockTop + 1, half:10, scale:0.88};
  }
  function getSceneStartPos(sc) {
    const { cx, roofY, swRight, dockTop, dockLeft, dockRight } = anchor;
    if (sc === 'ladder') {
      const g = ladderGeometry();
      return { x:g.botX, y:g.botY, bx:g.topX + 14, by:g.topY - 48 };
    }
    if (sc === 'nap') return { x: cx - 4, y: roofY + 1, bx: cx - 12, by: roofY - 24 };
    if (sc === 'rain') return { x: cx - 8, y: roofY + 1, bx: cx + 26, by: roofY - 12 };
    if (sc === 'balloon') return { x: cx, y: Math.max(135, roofY - 64), bx: cx - 48, by: Math.max(95, roofY - 106) };
    if (sc === 'paint') return { x: cx, y: roofY + 1, bx: cx - 42, by: roofY - 40 };
    if (sc === 'bubbles') return { x: cx - 18, y: roofY + 1, bx: cx - 58, by: roofY - 28 };
    if (sc === 'peek') return { x: cx - 42, y: roofY + 18, bx: cx + 56, by: roofY + 4 };
    if (sc === 'kite') return { x: Math.max(dockLeft + 44, cx - 100), y: dockTop + 1, bx: cx - 140, by: dockTop - 44 };
    if (sc === 'camp') return { x: Math.min(dockRight - 46, cx + 110), y: dockTop + 1, bx: Math.min(dockRight - 20, cx + 145), by: dockTop - 22 };
    if (sc === 'fish') return { x: swRight - 24, y: roofY + 1, bx: swRight - 66, by: roofY - 26 };
    if (sc === 'ace') return { x: cx - 10, y: Math.max(126, roofY - 72), bx: cx + 68, by: Math.max(82, roofY - 116) };
    if (sc === 'surf') return { x: cx, y: Math.max(128, roofY - 62), bx: cx - 58, by: Math.max(82, roofY - 106) };
    if (sc === 'rocket') return { x: cx, y: Math.max(115, roofY - 96), bx: cx - 64, by: Math.max(85, roofY - 124) };
    if (sc === 'glider') return { x: cx, y: Math.max(132, roofY - 78), bx: cx + 56, by: Math.max(88, roofY - 118) };
    return { x: cx, y: roofY + 1, bx: cx - 44, by: roofY - 30 };
  }

  function clearSceneParticles() {
    bubbles = []; rain = []; splashes = []; paintedClouds = [];
    stars = []; meteors = []; cloudFish = []; embers = []; leaves = [];
  }

  function spawnBurst(x, y, count = 8, isHeart = false) {
    for (let k = 0; k < count; k++) {
      const a = (Math.PI * 2 * k) / count + Math.random() * 0.4;
      const spd = 70 + Math.random() * 110;
      sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 40, life: 1, c: isHeart ? '#ff5c8a' : (k % 2 ? '#38bdf8' : '#facc15'), heart: isHeart && k % 2 === 0 });
    }
  }

  function startMorphTo(targetScene, targetMode = 'off') {
    if (!targetScene) return;
    transFrom = { x: actor.x, y: actor.y, bx: birdState.x, by: birdState.y, scene: curScene };
    nextScene = targetScene;
    morphTargetMode = targetMode;
    mode = 'morph';
    transT = 0;
    autoRotateT = 0;
    spawnBurst(actor.x, actor.y - 26, 8, false);
  }

  function syncMode() {
    // Reuse ResizeObserver geometry: state transitions never measure layout.
    const isOn = root.classList.contains('is-on');
    const isConn = root.classList.contains('is-conn');
    if ((isConn || isOn) && (mode === 'off' || mode === 'landing' || (mode === 'morph' && morphTargetMode === 'off'))) {
      transFrom = { x: actor.x, y: actor.y, bx: birdState.x, by: birdState.y, scene: curScene };
      mode = 'takeoff';
      transT = 0;
      nextScene = pickRandom(ON_POOL, null);
      clearSceneParticles();
    } else if (!isOn && !isConn && (mode === 'on' || mode === 'takeoff' || (mode === 'morph' && morphTargetMode === 'on'))) {
      transFrom = { x: actor.x, y: actor.y, bx: birdState.x, by: birdState.y, scene: curScene };
      mode = 'landing';
      transT = 0;
      nextScene = pickRandom(OFF_POOL, curScene);
      clearSceneParticles();
    }
  }
  // Instance-local controls: no global window API, parent messages or cross-preview state.
  const api = {
    nextScene() {
      const on = root.classList.contains('is-on') || root.classList.contains('is-conn');
      const pool = on ? ON_POOL : OFF_POOL;
      const index = pool.indexOf(nextScene || curScene);
      clearSceneParticles();
      startMorphTo(pool[(index + 1) % pool.length], on ? 'on' : 'off');
      wake();
    },
    setScene(sc) {
      const on = root.classList.contains('is-on') || root.classList.contains('is-conn');
      if (!(on ? ON_POOL : OFF_POOL).includes(sc)) return;
      clearSceneParticles(); startMorphTo(sc, on ? 'on' : 'off'); wake();
    },
    getState() {
      return { actor:{x:actor.x,y:actor.y}, bird:{x:birdState.x,y:birdState.y}, mobile, scale:stageScale,
        viewport:{width:viewW,height:viewH}, protectedRects, mode, curScene, nextScene,
        frames, running:!!raf, particles:sparks.length, W, H, anchor:{...anchor} };
    }
  };
  const modeObserver = new MutationObserver(() => { syncMode(); wake(); });
  modeObserver.observe(host, {attributes:true,attributeFilter:['class']});

  function theaterPointer(e) {
    if (e.currentTarget !== homeSec) return;
    if (e.target.closest('button, .mag-switch, .dock, .top-pill, .quota-pill, .seg')) return;
    const r = homeSec.getBoundingClientRect();
    const px = (e.clientX - r.left - stageX) / stageScale, py = (e.clientY - r.top) / stageScale;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (Math.hypot(px - b.x, py - b.y) < b.r + 18) {
        spawnBurst(b.x, b.y, 7, false);
        bubbles.splice(i, 1);
        return;
      }
    }
    if (curScene === 'camp' && mode === 'off') {
      meteors.push({ x: Math.min(W - 10, px + 140), y: Math.max(24, py - 60), vx: -480, vy: 210, life: 1 });
    } else if (curScene === 'paint' && mode === 'off') {
      const palette = ['rgba(56,189,248,0.22)', 'rgba(20,179,116,0.20)', 'rgba(250,204,21,0.22)', 'rgba(244,114,182,0.20)'];
      paintedClouds.push({ x: px, y: py, r: 20 + Math.random() * 18, born: sceneT, c: palette[paintedClouds.length % palette.length] });
      if (paintedClouds.length > 10) paintedClouds.shift();
    } else if (curScene === 'kite' && mode === 'off') {
      windVx = 22;
      spawnBurst(px, py, 6, false);
    }
    wake();
    pokeT = 0.68;
    spawnBurst(px, py, 6, true);
  }
  host.addEventListener('pointerdown', theaterPointer);

  function drawVectorHeart(x, y, sz, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sz, sz); ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(-5, -2, -5, -6, 0, -3);
    ctx.bezierCurveTo(5, -6, 5, -2, 0, 3);
    ctx.fill();
    ctx.restore();
  }

  function updateAndDrawBird(targetX, targetY, t, dt, sc = 1, gog = false, direct = false) {
    if (direct) {
      birdState.x = targetX; birdState.y = targetY; birdState.vx = 0; birdState.vy = 0;
    } else {
      // Smooth spring-damper physics so Woodstock flies with lively inertia!
      const k = 42, damp = 7.8;
      const ax = (targetX - birdState.x) * k - birdState.vx * damp;
      const ay = (targetY - birdState.y) * k - birdState.vy * damp;
      birdState.vx += ax * dt; birdState.vy += ay * dt;
      birdState.x += birdState.vx * dt; birdState.y += birdState.vy * dt;
    }
    if (Math.abs(birdState.vx) > 8) birdState.dir = birdState.vx >= 0 ? 1 : -1;
    const tilt = Math.max(-0.28, Math.min(0.28, birdState.vy * 0.0012));
    const flapSpeed = Math.hypot(birdState.vx, birdState.vy) > 30 ? 26 : 16;
    const flap = Math.sin(t * flapSpeed) * 3.8;

    ctx.save();
    ctx.translate(birdState.x, birdState.y);
    ctx.scale(birdState.dir * sc, sc);
    ctx.rotate(tilt * birdState.dir);
    ctx.strokeStyle = '#182433'; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(-5, -15); ctx.moveTo(0, -10); ctx.lineTo(1, -16); ctx.moveTo(2, -10); ctx.lineTo(5, -14); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7.5, -1); ctx.lineTo(12.2, 1); ctx.lineTo(7.5, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-2, 1 + flap * 0.22, 4.9, 2.8, -0.3 + flap * 0.07, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (gog) {
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.roundRect(1, -4.5, 7.5, 4.5, 2); ctx.fill();
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.roundRect(2.2, -3.5, 4.8, 2.5, 1.2); ctx.fill();
    } else if (blinkDur > 0) {
      ctx.beginPath(); ctx.moveTo(2.4, -2); ctx.lineTo(5.2, -2); ctx.stroke();
    } else {
      ctx.fillStyle = '#182433'; ctx.beginPath(); ctx.arc(3.8, -2, 1.35, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawHero(x, y, opts = {}) {
    const { dir = 1, pose = 'stand', t = 0, dt = 0.016, scarf = false, goggles = false, tilt = 0, happy = false, scale = (mobile ? 0.72 : 0.88), sx = 1, sy = 1, holdProp = null } = opts;
    actor.x = x; actor.y = y; actor.dir = dir;
    // Smooth horizontal facing flip (eliminates harsh 1-frame mirror snap!)
    actor.smoothDir += (dir - actor.smoothDir) * Math.min(1, dt * 15);
    const faceScale = Math.abs(actor.smoothDir) < 0.14 ? (actor.smoothDir >= 0 ? 0.14 : -0.14) : actor.smoothDir;

    // Lively squash & stretch on poke bounce
    let sqX = sx, sqY = sy;
    if (pokeT > 0) {
      const p = 1 - pokeT / 0.68;
      const wave = Math.sin(p * Math.PI * 2.2) * (1 - p);
      sqX *= 1 - wave * 0.12;
      sqY *= 1 + wave * 0.14;
    }

    const dark = document.body.classList.contains('dark');
    const ink = dark ? '#0f172a' : '#182433';
    const fill = '#ffffff';
    const earCol = '#1e293b';
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(faceScale * scale * sqX, scale * sqY);
    ctx.rotate(tilt);
    ctx.strokeStyle = ink; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const breathe = Math.sin(t * 3.4) * 1.5;

    if (pose === 'nap') {
      ctx.beginPath(); ctx.moveTo(-40, -6); ctx.quadraticCurveTo(-48, -14 + Math.sin(t * 3.2) * 3.5, -44, -20); ctx.stroke();
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.ellipse(-10, -11, 33, 12.5 + breathe * 0.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-29, -23, 5.5, 8.5, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(4, -21, 5.2, 7.5, 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(25, -14, 18.5, 12.5, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = earCol;
      ctx.beginPath(); ctx.ellipse(13, -6, 7.5, 11.5, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(41, -21, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(22, -16); ctx.quadraticCurveTo(26, -13, 30, -16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(27, -7); ctx.quadraticCurveTo(32, -6, 35, -9); ctx.stroke();
      // Cute breathing sleep bubble at nose!
      const bubR = 4.2 + Math.sin(t * 3.4) * 2.4;
      ctx.fillStyle = 'rgba(186,230,253,0.52)'; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(45 + bubR * 0.4, -24 - bubR * 0.4, bubR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(9, -20); ctx.lineTo(12, -3); ctx.stroke();
      ctx.restore(); return;
    }

    if (pose === 'peek') {
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.ellipse(-15, -2, 6.5, 4.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(15, -2, 6.5, 4.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(4, -21, 21, 15.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = earCol;
      ctx.beginPath(); ctx.ellipse(-14, -15, 6.8, 12.5, 0.2 + Math.sin(t * 3) * 0.06, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(23, -22, 4.6, 0, Math.PI * 2); ctx.fill();
      if (blinkDur > 0) {
        ctx.beginPath(); ctx.moveTo(3, -24); ctx.lineTo(9, -24); ctx.stroke();
      } else {
        const ex = Math.sin(t * 1.4) * 1.4;
        ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(6 + ex, -24, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(10, -13); ctx.quadraticCurveTo(15, -11, 19, -14); ctx.stroke();
      ctx.restore(); return;
    }

    const walkCycle = (pose === 'walk' || pose === 'climb') ? Math.sin(t * 11.5) : 0;
    const walkBob = (pose === 'walk') ? Math.abs(Math.cos(t * 11.5)) * 2.8 : 0;
    const step = walkCycle * 6;
    ctx.translate(0, -walkBob);
    // Expressive wagging tail
    ctx.beginPath(); ctx.moveTo(-13, -17); ctx.quadraticCurveTo(-26, -21 + Math.sin(t * 13) * 6, -22, -32); ctx.stroke();
    ctx.fillStyle = fill;
    if (pose === 'sit') {
      const kick = Math.sin(t * 5.8) * 3;
      ctx.beginPath(); ctx.ellipse(8, -4 + kick, 9, 5, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(14, -6 - kick, 9, 5, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(-5 + step, -5 - Math.max(0, -walkCycle) * 2.2, 9.5, 5.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(7 - step, -5 - Math.max(0, walkCycle) * 2.2, 9.5, 5.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.ellipse(0, -23 + breathe * 0.4, 14.5, 19.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = earCol;
    ctx.beginPath(); ctx.ellipse(-9.5, -23 + breathe * 0.4, 4.2, 6.8, 0.2, 0, Math.PI * 2); ctx.fill();

    if (scarf) {
      const sw = Math.sin(t * 17) * 7.5;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-6, -39); ctx.quadraticCurveTo(-28, -46 + sw, -56, -33 + sw);
      ctx.lineTo(-49, -23 + sw * 0.7); ctx.quadraticCurveTo(-24, -34, -2, -32);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-11, -42, 23, 8, 4); ctx.fill(); ctx.stroke();
    } else {
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-9, -39); ctx.lineTo(10, -39); ctx.stroke();
      ctx.strokeStyle = ink; ctx.lineWidth = 2.6;
    }

    // Secondary-motion head bob & ear trail
    ctx.save(); ctx.translate(4, -53 + breathe);
    ctx.rotate(Math.sin(t * 2.5) * 0.03 + (pose === 'walk' ? walkCycle * 0.04 : 0));
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.ellipse(4, 0, 22, 15, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = earCol;
    ctx.save(); ctx.translate(-11.5, -2);
    ctx.rotate(goggles ? (0.88 + Math.sin(t * 22) * 0.16) : (0.15 + Math.sin(t * 3.5) * 0.07 - walkCycle * 0.08));
    ctx.beginPath(); ctx.ellipse(0, 9.5, 7.2, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(25, -3, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(10, 6.5); ctx.quadraticCurveTo(16.5, 9.8, 21, 5); ctx.stroke();
    ctx.fillStyle = 'rgba(255,105,140,0.44)';
    ctx.beginPath(); ctx.ellipse(10, 4, 4.2, 2.3, 0, 0, Math.PI * 2); ctx.fill();

    if (goggles) {
      ctx.fillStyle = '#1e293b'; ctx.fillRect(-15, -9, 19, 3.8);
      ctx.beginPath(); ctx.roundRect(0, -13.5, 17.5, 11.5, 5.5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.roundRect(2.2, -11, 13, 6.8, 3.2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.roundRect(4, -10, 5, 2, 1); ctx.fill();
    } else if (happy || pokeT > 0) {
      ctx.beginPath(); ctx.arc(8, -4, 3.8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    } else if (blinkDur > 0) {
      ctx.beginPath(); ctx.moveTo(5, -5); ctx.lineTo(11, -5); ctx.stroke();
    } else {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(8, -5, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Expressive front arm (holds umbrella / marshmallow / paintbrush / waves)
    ctx.fillStyle = fill;
    const armAng = pose === 'climb' ? (-0.75 + Math.sin(t * 11.5) * 0.45) : (pose === 'wave' ? (-0.75 + Math.sin(t * 9) * 0.22) : (holdProp ? -0.15 : 0.35));
    ctx.beginPath(); ctx.ellipse(11.5, -25 + breathe * 0.4, 7.5, 4.2, armAng, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (holdProp === 'marshmallow') {
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(16, -25); ctx.lineTo(42, -33); ctx.stroke();
      ctx.fillStyle = '#fffbeb'; ctx.strokeStyle = '#182433'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(38, -38, 8, 9, 3); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawContactShadow(x, y, rx = 20) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.13)';
    ctx.beginPath(); ctx.ellipse(x, y, rx, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawSoftCloud(x, y, r, color) {
    if (r < 1) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x - r * 0.62, y, r * 0.68, 0, Math.PI * 2);
    ctx.arc(x, y - r * 0.3, r, 0, Math.PI * 2);
    ctx.arc(x + r * 0.65, y, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  function renderOffScene(sc, t, dt, alpha) {
    ctx.save(); ctx.globalAlpha = alpha;
    const dark = document.body.classList.contains('dark');
    const { cx, roofY, swRight, swTop, swBottom, dockTop, dockLeft, dockRight } = anchor;
    const bounce = pokeT > 0 ? Math.sin((pokeT / 0.68) * Math.PI) * 18 : 0;
    const intro = Math.min(1, t / 0.45);
    const propScale = easeOutBack(intro);

    if (sc === 'ladder') {
      if (leaves.length < 10 && Math.random() < dt * 2.5) {
        leaves.push({ x: Math.random() * W, y: -12, vx: 22 + Math.random() * 24, vy: 34 + Math.random() * 22, rot: Math.random() * 6, c: Math.random() > 0.5 ? '#f59e0b' : '#fb7185' });
      }
      for (let i = leaves.length - 1; i >= 0; i--) {
        const lf = leaves[i];
        lf.x += (lf.vx + Math.sin(t * 2.2 + i) * 20 + windVx * 1.4) * dt;
        lf.y += lf.vy * dt; lf.rot += 2.2 * dt;
        if (lf.y > H + 15 || lf.x > W + 30) { leaves.splice(i, 1); continue; }
        ctx.save(); ctx.translate(lf.x, lf.y); ctx.rotate(lf.rot);
        ctx.fillStyle = lf.c; ctx.globalAlpha = alpha * 0.62;
        ctx.beginPath(); ctx.ellipse(0, 0, 5.8, 3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      const {topX, topY:ladderTop, botX, botY, half, scale:heroScale} = ladderGeometry();
      const rungs = Math.max(6, Math.min(11, Math.round((botY - ladderTop) / 26)));
      ctx.save();
      ctx.globalAlpha = alpha * intro;
      ctx.strokeStyle = dark ? '#d97706' : '#92400e'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath();
      // Short padded shoulder brace joins the safe outside rail to the switch edge.
      if (mobile && W <= 480) { ctx.moveTo(swRight + 5, ladderTop); ctx.lineTo(topX + half, ladderTop); }
      ctx.moveTo(botX - half, botY); ctx.lineTo(topX - half, ladderTop);
      ctx.moveTo(botX + half, botY); ctx.lineTo(topX + half, ladderTop);
      for (let i = 1; i <= rungs; i++) {
        const p = i / (rungs + 1);
        const rx = (botX - half) + (topX - botX) * p;
        const ry = botY + (ladderTop - botY) * p;
        ctx.moveTo(rx, ry); ctx.lineTo(rx + half * 2, ry);
      }
      ctx.stroke();
      ctx.restore();

      const climbDur = 3.2;
      const p = Math.min(1, t / climbDur);
      if (p < 1) {
        const hx = botX + (topX - botX) * p;
        const hy = botY + (ladderTop - botY) * p;
        drawHero(hx, hy - bounce, { dir: -1, pose: 'climb', t, dt, scale:heroScale });
        // Four planted contacts follow actual rung geometry, not a floating walk cycle.
        if (mobile) {
          const rungAt = n => {
            const q = Math.max(1, Math.min(rungs, n)) / (rungs + 1);
            return { x:botX + (topX-botX)*q, y:botY + (ladderTop-botY)*q };
          };
          const step = Math.floor(p*(rungs+1));
          const contacts = [rungAt(step), rungAt(step+1), rungAt(step+2), rungAt(step+3)];
          ctx.save(); ctx.lineCap = 'round';
          contacts.forEach((c,i) => {
            const side = i%2 ? 1 : -1;
            const ex = c.x + side*(half-2);
            const sx = hx + side*5, sy = hy - (i<2 ? 8 : 26)*heroScale;
            ctx.beginPath(); ctx.moveTo(sx,sy); ctx.lineTo(ex,c.y-2);
            ctx.strokeStyle = '#182433'; ctx.lineWidth = 5.5; ctx.stroke();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
          });
          ctx.restore();
        }
      } else {
        const hopP = Math.min(1, (t - climbDur) / 0.72);
        const ease = easeInOutCubic(hopP);
        // Lift clear of the switch BEFORE moving left; no actor clipping on its shoulder.
        const compact = mobile && W <= 480;
        const across = compact ? easeInOutCubic(Math.max(0, (hopP - 0.4) / 0.6)) : ease;
        const hx = topX * (1 - across) + cx * across;
        const lift = easeOutCubic(Math.min(1, hopP / 0.4));
        const hy = compact ? (hopP < 0.4 ? ladderTop + (roofY - 40 - ladderTop) * lift : roofY - 40 + 41 * across) : roofY + 1 - Math.sin(hopP * Math.PI) * 34;
        const sqY = hopP < 1 ? (1 + Math.sin(hopP * Math.PI) * 0.1) : 1;
        const sqX = 1 / sqY;
        if (hopP >= 1) drawContactShadow(hx, roofY + 1, 18);
        drawHero(hx, hy - bounce, { dir: 1, pose: hopP < 1 ? 'wave' : 'sit', t, dt, happy: hopP >= 1, sx: sqX, sy: sqY, scale:heroScale });
      }
      updateAndDrawBird(topX + 14, ladderTop - 48 + Math.sin(t * 4) * 3.5, t, dt, 0.88, false);
    }
    else if (sc === 'nap') {
      // Soft flat warm halo (zero per-frame gradient allocation!)
      ctx.fillStyle = dark ? 'rgba(251,191,36,0.06)' : 'rgba(251,191,36,0.07)';
      ctx.beginPath(); ctx.arc(cx, roofY - 40, Math.min(260, W * 0.28) * Math.min(1, propScale), 0, Math.PI * 2); ctx.fill();
      if (stars.length < 18) stars.push({ x: Math.random() * W, y: 50 + Math.random() * (H - 160), ph: Math.random() * 6, r: 1.5 + Math.random() * 2 });
      for (const s of stars) {
        ctx.fillStyle = `rgba(250,204,21,${0.25 + 0.55 * Math.abs(Math.sin(t * 1.6 + s.ph))})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      drawContactShadow(cx - 4, roofY + 1, 32);
      drawHero(cx - 4, roofY + 1 - bounce, { pose: 'nap', t, dt });
      updateAndDrawBird(cx - 12, roofY - 25 + Math.sin(t * 3.4) * 1.6 - bounce, t * 0.35, dt, 0.85, false, true);
      ctx.font = '700 14px -apple-system, sans-serif';
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.4 + i * 0.33) % 1;
        ctx.save(); ctx.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.78;
        ctx.translate(cx + 36 + p * 32, roofY - 30 - p * 54);
        ctx.scale(0.8 + p * 0.45, 0.8 + p * 0.45);
        ctx.fillStyle = dark ? '#fde68a' : '#536b85';
        ctx.fillText(i % 2 === 0 ? 'z' : 'Z', 0, 0);
        ctx.restore();
      }
    }
    else if (sc === 'rain') {
      ctx.fillStyle = dark ? 'rgba(14,165,233,0.055)' : 'rgba(14,165,233,0.04)';
      if (!mobile) ctx.fillRect(0, 0, W, H); // No narrow tinted panel on the scaled phone stage.
      for (let i = 0; i < 4; i++) {
        const clx = ((t * (16 + i * 4) + i * 280) % (W + 160)) - 80;
        drawSoftCloud(clx, 78 + (i % 2) * 26, (26 + (i % 3) * 8) * intro, dark ? 'rgba(148,163,184,0.16)' : 'rgba(148,163,184,0.22)');
      }
      if (rain.length < 62) rain.push({ x: Math.random() * (W + 100), y: Math.random() * H, vy: 280 + Math.random() * 140 });
      ctx.strokeStyle = dark ? 'rgba(125,211,252,0.38)' : 'rgba(0,113,227,0.24)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const d of rain) {
        d.y += d.vy * dt; d.x -= (28 - windVx * 1.5) * dt;
        const hitUmb = Math.abs(d.x - (cx + 2)) < 43 && d.y > roofY - 92 && d.y < roofY - 72;
        const hitDock = d.x > dockLeft && d.x < dockRight && d.y > dockTop - 4 && d.y < dockTop + 8;
        if (hitUmb || hitDock) {
          if (splashes.length < 28) splashes.push({ x: d.x, y: hitUmb ? roofY - 82 : dockTop, vx: (Math.random()-0.5)*110, vy: -95-Math.random()*60, life: 1 });
          d.y = -10; d.x = Math.random() * (W + 100);
        } else if (d.y > H) {
          d.y = -10; d.x = Math.random() * (W + 100);
        }
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 3, d.y + 12);
      }
      ctx.stroke();
      for (let i = splashes.length - 1; i >= 0; i--) {
        const sp = splashes[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 420 * dt; sp.life -= 3.2 * dt;
        if (sp.life <= 0) { splashes.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(125,211,252,${sp.life * 0.78})`;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      drawContactShadow(cx - 8, roofY + 1, 20);
      drawHero(cx - 10, roofY + 1 - bounce, { pose: 'stand', t, dt, holdProp: 'umbrella' });
      updateAndDrawBird(cx + 24, roofY - 12 - bounce, t * 0.6, dt, 0.85, false);
      ctx.save(); ctx.translate(cx + 3, roofY - 26 - bounce);
      ctx.rotate(Math.sin(t * 2.2) * 0.04 + windVx * 0.004);
      ctx.scale(Math.min(1, propScale), Math.min(1, propScale));
      ctx.strokeStyle = '#182433'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -54); ctx.stroke();
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(0, -50, 44, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    else if (sc === 'balloon') {
      const fx = cx + Math.sin(t * 0.65) * (mobile ? W * 0.23 : Math.min(340, W * 0.36)) + windVx * 1.4;
      const fy = Math.max(138, roofY - 76) + Math.sin(t * 1.55) * 30 - bounce;
      ['#ff5c8a', '#38bdf8', '#facc15', '#34d399', '#a78bfa'].forEach((c, i) => {
        const off = i - 2;
        const bx = fx + off * 14 + Math.sin(t * 2.2 + i) * 4 + windVx * 0.6;
        const by = fy - 98 + Math.abs(off) * 7;
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.42)' : 'rgba(24,36,51,0.34)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(fx + 9, fy - 24); ctx.lineTo(bx, by + 14); ctx.stroke();
        ctx.fillStyle = c; ctx.strokeStyle = '#182433'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(bx, by, 11.5 * Math.min(1, propScale), 14.5 * Math.min(1, propScale), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(bx - 3.5, by - 4, 2.5, 4.5, -0.3, 0, Math.PI * 2); ctx.fill();
      });
      drawHero(fx, fy, { dir: Math.cos(t * 0.65) >= 0 ? 1 : -1, pose: 'wave', t, dt, tilt: Math.cos(t * 0.65) * 0.1 });
      updateAndDrawBird(fx - 50, fy - 50 + Math.sin(t * 4) * 6, t, dt, 0.88, false);
    }
    else if (sc === 'paint') {
      const rGrow = easeOutCubic(Math.min(1, t / 1.8));
      const rbColors = ['rgba(244,114,182,0.16)', 'rgba(250,204,21,0.16)', 'rgba(52,211,153,0.16)', 'rgba(56,189,248,0.18)'];
      rbColors.forEach((c, idx) => {
        ctx.strokeStyle = c; ctx.lineWidth = 10; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, roofY + 30, Math.min(W * 0.36, 260) - idx * 12, Math.PI, Math.PI + Math.PI * rGrow);
        ctx.stroke();
      });
      if (paintedClouds.length < 6 && t > paintedClouds.length * 1.0 + 0.2) {
        const pal = ['rgba(56,189,248,0.20)', 'rgba(20,179,116,0.18)', 'rgba(250,204,21,0.20)', 'rgba(244,114,182,0.18)'];
        paintedClouds.push({ x: 80 + Math.random() * (W - 160), y: 74 + Math.random() * Math.max(80, roofY - 140), r: 22 + Math.random() * 18, born: t, c: pal[paintedClouds.length % pal.length] });
      }
      for (const cl of paintedClouds) {
        const grow = easeOutBack(Math.min(1, (t - cl.born) / 0.65));
        drawSoftCloud(cl.x, cl.y, cl.r * grow, cl.c);
      }
      const walkRange = mobile ? anchor.swW * 0.28 : Math.max(54, anchor.swW * 0.36);
      const hx = cx + Math.sin(t * 1.1) * walkRange;
      const dir = Math.cos(t * 1.1) >= 0 ? 1 : -1;
      drawContactShadow(hx, roofY + 1, 18);
      drawHero(hx, roofY + 1 - bounce, { dir, pose: 'walk', t, dt, happy: true, holdProp: 'brush' });
      ctx.save(); ctx.translate(hx + dir * 20, roofY - 26 - bounce); ctx.rotate(dir * (0.4 + Math.sin(t * 11) * 0.4));
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -18); ctx.stroke();
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(0, -21, 5.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      updateAndDrawBird(hx - dir * 44, roofY - 48 + Math.sin(t * 5) * 5, t, dt, 0.88, false);
    }
    else if (sc === 'bubbles') {
      // Crisp bubble wand held by the dino; bubbles spawn strictly from wand tip with smooth growth & fade
      const heroX = cx - 18;
      const heroY = roofY + 1 - bounce;
      const bob = Math.sin(t * 2.6) * 2.5;
      const wandBaseX = heroX + 12;
      const wandBaseY = heroY - 19;
      const wandTipX = heroX + 26;
      const wandTipY = heroY - 34 + bob;
      const blowPulse = Math.max(0, Math.sin(t * 2.8));

      // Bubble spawn strictly from wand hoop tip (zero random bottom-of-screen clutter)
      if (Math.random() < dt * (2.6 + blowPulse * 2.2) && bubbles.length < 18) {
        const targetR = 7 + Math.random() * 11;
        bubbles.push({
          x: wandTipX + 3,
          y: wandTipY - 1,
          vx: 26 + Math.random() * 34,
          vy: -24 - Math.random() * 26,
          r: Math.max(2.5, targetR * 0.3),
          targetR,
          age: 0,
          maxAge: 4.8 + Math.random() * 2.6,
          phase: Math.random() * Math.PI * 2,
          hue: Math.random() > 0.45 ? 'rgba(56,189,248,0.20)' : 'rgba(167,139,250,0.20)'
        });
      }

      // Draw wand handle & soap hoop behind/near dino mouth
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = dark ? '#94a3b8' : '#475569';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(wandBaseX, wandBaseY);
      ctx.lineTo(wandTipX, wandTipY + 5);
      ctx.stroke();
      ctx.strokeStyle = dark ? 'rgba(226,232,240,0.9)' : '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(wandTipX + 2, wandTipY, 5.2, 6.8, -0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(125,211,252,${(0.18 + blowPulse * 0.22).toFixed(3)})`;
      ctx.fill();
      ctx.restore();

      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.age = (b.age || 0) + dt;
        const maxAge = b.maxAge || 5.5;
        const targetR = b.targetR || b.r;
        b.r += (targetR - b.r) * Math.min(1, dt * 6.5);
        b.vx *= Math.pow(0.42, dt);
        b.x += (b.vx + Math.sin(t * 2.4 + (b.phase || i)) * 14) * dt;
        b.y += b.vy * dt;
        const topFade = Math.max(0, Math.min(1, (b.y - 16) / 68));
        const ageFade = Math.max(0, Math.min(1, (maxAge - b.age) / 1.1));
        const inFade = Math.max(0, Math.min(1, b.age / 0.22));
        const alpha = Math.min(topFade, ageFade, inFade);
        if (b.age >= maxAge || b.y < -28 || b.x < -28 || b.x > W + 28) {
          bubbles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = b.hue;
        ctx.strokeStyle = 'rgba(226,232,240,0.78)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.beginPath();
        ctx.ellipse(b.x - b.r * 0.34, b.y - b.r * 0.34, b.r * 0.24, b.r * 0.13, -0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawContactShadow(heroX, roofY + 1, 18);
      drawHero(heroX, heroY, { pose: 'sit', t, dt, happy: true });
      updateAndDrawBird(cx - 58, roofY - 28 + Math.sin(t * 4) * 4, t, dt, 0.88, false);
    }
    else if (sc === 'peek') {
      const slot = Math.floor(t / 4.4) % 3;
      const cyc = t % 4.4;
      const pop = cyc < 0.25 ? 0 : (cyc < 0.85 ? (cyc - 0.25) / 0.6 : (cyc < 3.6 ? 1 : Math.max(0, 1 - (cyc - 3.6) / 0.6)));
      const ease = easeOutBack(Math.min(1, pop));
      if (slot === 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, swTop + 3); ctx.clip();
        drawHero(cx - 42, swTop + 36 - ease * 34 - bounce, { dir: 1, pose: 'peek', t, dt });
        updateAndDrawBird(cx + 58, swTop + 18 - ease * 26, t, dt, 0.85, false, true);
        ctx.restore();
      } else if (slot === 1) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, dockTop + 3); ctx.clip();
        drawHero((mobile ? dockRight - 44 : cx + 120), dockTop + 36 - ease * 34 - bounce, { dir: -1, pose: 'peek', t, dt });
        updateAndDrawBird((mobile ? dockLeft + 44 : cx - 135), dockTop + 18 - ease * 26, t, dt, 0.85, false, true);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(W + 34 - ease * 38, roofY - 36);
        ctx.rotate(-Math.PI / 2);
        drawHero(0, 0, { dir: 1, pose: 'peek', t, dt });
        ctx.restore();
        updateAndDrawBird(36 * ease - 16, roofY - 64, t, dt, 0.85, false, true);
      }
    }
    else if (sc === 'kite') {
      const runSpan = mobile ? Math.max(24, (dockRight - dockLeft) / 2 - 52) : Math.max(90, (dockRight - dockLeft) * 0.36);
      const hx = cx + Math.sin(t * 0.88) * runSpan;
      const dir = Math.cos(t * 0.88) >= 0 ? 1 : -1;
      const kx = Math.max(72, Math.min(W - 34, cx + Math.sin(t * 0.72 + 0.8) * (mobile ? W * 0.19 : Math.min(310, W * 0.34)) + Math.max(-12, Math.min(12, windVx)) * (mobile ? 1 : 3)));
      const skyTop = mobile ? 68 : 40;
      const skyBottom = Math.max(skyTop + 96, roofY - 12);
      const ky = Math.max(skyTop + 26, Math.min(skyBottom - 72, 122 + Math.sin(t * 1.9) * 18 - Math.abs(windVx) * 0.5));
      const handX = hx + dir * 13;
      const handY = dockTop - 22;
      const ctrlX = handX + (kx - handX) * 0.42;
      const ctrlY = (handY + ky + 14) / 2 + Math.min(34, Math.max(14, Math.abs(handY - ky) * 0.16));
      ctx.strokeStyle = dark ? 'rgba(226,232,240,0.52)' : 'rgba(51,65,85,0.36)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, kx, ky + 14);
      ctx.stroke();
      ctx.strokeStyle = '#ff5c8a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(kx, ky + 18);
      for (let i = 1; i <= 5; i++) ctx.lineTo(kx - i * 11 + Math.sin(t * 9 + i) * 6, ky + 18 + i * 10);
      ctx.stroke();
      ctx.save(); ctx.translate(kx, ky); ctx.scale(Math.min(1, propScale), Math.min(1, propScale)); ctx.rotate(Math.sin(t * 2.4) * 0.22 + 0.25);
      ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#182433'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(16, 0); ctx.lineTo(0, 22); ctx.lineTo(-16, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(16, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5c8a'; ctx.beginPath(); ctx.moveTo(0, 22); ctx.lineTo(-16, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
      drawContactShadow(hx, dockTop + 1, 18);
      drawHero(hx, dockTop + 1 - bounce, { dir, pose: 'walk', t: t * 1.2, dt, happy: true, tilt: dir * 0.06 });
      updateAndDrawBird(kx - 48, ky - 14 + Math.sin(t * 5) * 6, t * 1.2, dt, 0.85, false);
    }
    else if (sc === 'camp') {
      ctx.fillStyle = dark ? 'rgba(15,23,42,0.20)' : 'rgba(30,41,59,0.075)';
      if (!mobile) ctx.fillRect(0, 0, W, H); // Mobile keeps the ambient background seamless around controls.
      if (stars.length < 32) stars.push({ x: Math.random() * W, y: 40 + Math.random() * (H - 180), ph: Math.random() * 6, r: 1.2 + Math.random() * 2 });
      for (const s of stars) {
        ctx.fillStyle = dark ? `rgba(254,240,138,${0.3 + 0.65 * Math.abs(Math.sin(t * 2 + s.ph))})` : `rgba(0,113,227,${0.2 + 0.45 * Math.abs(Math.sin(t * 2 + s.ph))})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      const moonX = W - 110, moonY = 108;
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(moonX, moonY, 18 * Math.min(1, propScale), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = dark ? '#0d1522' : '#e8eef6'; ctx.beginPath(); ctx.arc(moonX + 7, moonY - 5, 16 * Math.min(1, propScale), 0, Math.PI * 2); ctx.fill();
      if (Math.random() < dt * 0.7 && meteors.length < 2) {
        meteors.push({ x: W * (0.45 + Math.random() * 0.5), y: 50 + Math.random() * 100, vx: -460, vy: 200, life: 1 });
      }
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i]; m.x += m.vx * dt; m.y += m.vy * dt; m.life -= 1.45 * dt;
        if (m.life <= 0) { meteors.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(254,240,138,${m.life})`; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 0.13, m.y - m.vy * 0.13); ctx.stroke();
      }
      const tentX = dockLeft + (mobile ? 65 : 54), fireX = cx + (mobile ? 22 : 52);
      ctx.save(); ctx.translate(tentX, dockTop + 1); ctx.scale(Math.min(1, propScale), Math.min(1, propScale));
      ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#182433'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(0, -46); ctx.lineTo(34, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(0, -24); ctx.lineTo(10, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
      const fl = Math.sin(t * 15) * 3;
      ctx.fillStyle = 'rgba(251,146,60,0.16)'; ctx.beginPath(); ctx.arc(fireX, dockTop - 12, 42 + fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.moveTo(fireX - 12, dockTop + 1); ctx.quadraticCurveTo(fireX - 6, dockTop - 22 + fl, fireX, dockTop - 28 - fl); ctx.quadraticCurveTo(fireX + 10, dockTop - 18, fireX + 12, dockTop + 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.moveTo(fireX - 6, dockTop + 1); ctx.quadraticCurveTo(fireX, dockTop - 16 - fl, fireX + 6, dockTop + 1); ctx.closePath(); ctx.fill();
      if (Math.random() < dt * 8 && embers.length < 16) embers.push({ x: fireX + (Math.random()-0.5)*14, y: dockTop - 18, vy: -42 - Math.random()*36, life: 1 });
      for (let i = embers.length - 1; i >= 0; i--) {
        const em = embers[i]; em.y += em.vy * dt; em.x += Math.sin(t * 6 + i) * 26 * dt; em.life -= 1.05 * dt;
        if (em.life <= 0) { embers.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(251,146,60,${em.life})`; ctx.beginPath(); ctx.arc(em.x, em.y, 2, 0, Math.PI * 2); ctx.fill();
      }
      const heroX = Math.min(dockRight - 46, fireX + (mobile ? 72 : 60));
      drawContactShadow(heroX, dockTop + 1, 18);
      drawHero(heroX, dockTop + 1 - bounce, { dir: -1, pose: 'sit', t, dt, happy: true, holdProp: 'marshmallow' });
      updateAndDrawBird(tentX + 42, dockTop - 14 + Math.sin(t * 4) * 3, t, dt, 0.88, false);
    }
    else if (sc === 'fish') {
      const hx = swRight - 24;
      const bite = Math.sin(t * 1.4) > 0.82;
      const rodBend = bite ? 18 : Math.sin(t * 3) * 4;
      const rodTipX = Math.min(W - (mobile ? 30 : 44), hx + (mobile ? 48 : 86));
      const rodTipY = roofY - 56 + rodBend;
      const bobY = Math.min(dockTop - 36, swBottom + 86) + (bite ? Math.sin(t * 26) * 8 : Math.sin(t * 3) * 5);
      if (cloudFish.length < 5) {
        cloudFish.push({ x: Math.random() * W, y: swBottom + 36 + Math.random() * Math.max(40, dockTop - swBottom - 80), vx: (Math.random() > 0.5 ? 1 : -1) * (34 + Math.random() * 26), c: Math.random() > 0.5 ? 'rgba(56,189,248,0.28)' : 'rgba(20,179,116,0.26)' });
      }
      for (const f of cloudFish) {
        f.x += f.vx * dt;
        if (f.x < -40) f.x = W + 40;
        if (f.x > W + 40) f.x = -40;
        ctx.save(); ctx.translate(f.x, f.y + Math.sin(t * 3 + f.x * 0.02) * 5); ctx.scale(f.vx >= 0 ? 1 : -1, 1);
        ctx.fillStyle = f.c;
        ctx.beginPath(); ctx.ellipse(0, 0, 14, 7.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-22, -7); ctx.lineTo(-22, 7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a'; ctx.beginPath(); ctx.arc(7, -1.5, 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx + 12, roofY - 22); ctx.quadraticCurveTo(hx + (rodTipX - hx) * 0.6, roofY - 58, rodTipX, rodTipY); ctx.stroke();
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.45)' : 'rgba(51,65,85,0.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(rodTipX, rodTipY); ctx.lineTo(rodTipX, bobY); ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(rodTipX, bobY, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (bite) {
        ctx.strokeStyle = 'rgba(56,189,248,0.68)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(rodTipX, bobY, 10 + (t * 32) % 16, 0, Math.PI * 2); ctx.stroke();
      }
      drawContactShadow(hx, roofY + 1, 18);
      drawHero(hx, roofY + 1 - bounce, { dir: 1, pose: 'sit', t, dt, happy: bite, tilt: bite ? -0.1 : 0 });
      updateAndDrawBird(hx - 44, roofY - 26 + Math.sin(t * 4) * 4, t, dt, 0.88, false);
    }
    ctx.restore();
  }

  function renderOnScene(sc, t, dt, alpha) {
    ctx.save(); ctx.globalAlpha = alpha;
    const dark = document.body.classList.contains('dark');
    const { cx, roofY } = anchor;
    const bounce = pokeT > 0 ? Math.sin((pokeT / 0.68) * Math.PI) * 18 : 0;

    // Batched high-speed lines + drifting clouds (single stroke call!)
    ctx.strokeStyle = dark ? 'rgba(56,189,248,0.24)' : 'rgba(0,113,227,0.16)';
    ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ly = 54 + i * ((H - 120) / 10);
      const lx = W - ((t * 360 + i * 165) % (W + 180)) + 90;
      ctx.moveTo(lx, ly); ctx.lineTo(lx - 68, ly);
    }
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const clx = W - ((t * (130 + i * 35) + i * 290) % (W + 220)) + 110;
      drawSoftCloud(clx, 82 + i * 64, 20 + (i % 2) * 10, dark ? 'rgba(56,189,248,0.10)' : 'rgba(255,255,255,0.52)');
    }

    if (sc === 'ace') {
      const fx = cx + Math.sin(t * 0.9) * (mobile ? W * 0.18 : Math.min(180, W * 0.22));
      const fy = Math.max(126, roofY - 72) + Math.sin(t * 3.8) * 14 - bounce;
      drawHero(fx, fy, { pose: 'stand', t, dt, scarf: true, goggles: true, tilt: 0.16 });
      updateAndDrawBird(fx + 66, fy - 48 + Math.sin(t * 5 + 1) * 7, t * 1.5, dt, 0.95, true);
    } else if (sc === 'surf') {
      const sx = cx + Math.sin(t * 1.5) * (mobile ? W * 0.22 : Math.min(240, W * 0.28));
      const sy = Math.max(128, roofY - 62) + Math.sin(t * 4.8) * 10 - bounce;
      ctx.strokeStyle = 'rgba(20,179,116,0.42)'; ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 30; x <= W - 30; x += 18) {
        const y = Math.max(138, roofY - 50) + Math.sin(x * 0.025 - t * 8) * 9;
        if (x === 30) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.cos(t * 4.8) * 0.13);
      ctx.fillStyle = '#0ea5e9'; ctx.strokeStyle = '#14b374'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-38, -5, 76, 10, 5); ctx.fill(); ctx.stroke();
      ctx.restore();
      drawHero(sx, sy - 2, { pose: 'stand', t, dt, scarf: true, goggles: true, tilt: Math.cos(t * 4.8) * 0.13 });
      updateAndDrawBird(sx - 58, sy - 50, t * 1.5, dt, 0.92, true);
    } else if (sc === 'rocket') {
      const rx = cx + Math.sin(t * 1.1) * (mobile ? W * 0.22 : Math.min(310, W * 0.34));
      const ry = Math.max(115, roofY - 96) + Math.sin(t * 2.2) * 34 - bounce;
      const vx = Math.cos(t * 1.1), vy = Math.cos(t * 2.2) * 0.35;
      const dir = vx >= 0 ? 1 : -1;
      if (Math.random() < dt * 36 && sparks.length < 40) {
        sparks.push({ x: rx - dir * 32, y: ry - 12 + (Math.random()-0.5)*10, vx: -dir * (160 + Math.random()*140), vy: (Math.random()-0.5)*70, life: 0.72, c: Math.random() > 0.5 ? '#38bdf8' : '#34d399' });
      }
      ctx.save(); ctx.translate(rx, ry - 12); ctx.scale(dir, 1); ctx.rotate(vy * 0.35);
      ctx.fillStyle = '#0ea5e9'; ctx.strokeStyle = '#182433'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.beginPath(); ctx.ellipse(6, -5, 18, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.moveTo(-26, -10); ctx.lineTo(-40, -22); ctx.lineTo(-16, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-26, 10); ctx.lineTo(-40, 22); ctx.lineTo(-16, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.moveTo(-34, -6); ctx.lineTo(-50 - Math.sin(t * 32) * 8, 0); ctx.lineTo(-34, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
      drawHero(rx, ry - 10, { dir, pose: 'sit', t, dt, scarf: true, goggles: true, scale: 0.78 });
      updateAndDrawBird(rx - dir * 64, ry - 42 + Math.sin(t * 6) * 5, t * 1.6, dt, 0.9, true);
    } else {
      const gx = cx + Math.sin(t * 0.85) * (mobile ? W * 0.22 : Math.min(300, W * 0.34));
      const gy = Math.max(132, roofY - 78) + Math.sin(t * 2.1) * 20 - bounce;
      const dir = Math.cos(t * 0.85) >= 0 ? 1 : -1;
      ['rgba(244,114,182,0.16)', 'rgba(250,204,21,0.16)', 'rgba(52,211,153,0.18)', 'rgba(56,189,248,0.20)'].forEach((c, i) => {
        ctx.strokeStyle = c; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.arc(cx, H * 0.92, Math.min(W * 0.48, 420) - i * 14, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      });
      ctx.save(); ctx.translate(gx, gy - 72);
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.45)' : 'rgba(24,36,51,0.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-34, 6); ctx.lineTo(-6, 46); ctx.moveTo(34, 6); ctx.lineTo(6, 46); ctx.stroke();
      ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#182433'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 14, 44, Math.PI * 1.12, Math.PI * 1.88); ctx.quadraticCurveTo(0, -4, -40, 1); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(0, 14, 44, Math.PI * 1.35, Math.PI * 1.65); ctx.lineTo(0, -4); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (Math.random() < dt * 14 && sparks.length < 36) sparks.push({ x: gx, y: gy - 18, vx: -dir * 85, vy: 42, life: 0.75, c: '#facc15' });
      drawHero(gx, gy, { dir, pose: 'wave', t, dt, scarf: true, goggles: true, tilt: dir * 0.08 });
      updateAndDrawBird(gx + dir * 56, gy - 48 + Math.sin(t * 5) * 6, t * 1.4, dt, 0.9, true);
    }
    ctx.restore();
  }

  let last = performance.now();
  function frame(now) {
    raf = 0;
    if (disposed || !active || document.hidden) return;
    frames++;
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    sceneT += dt;
    windVx *= Math.pow(0.08, dt);
    if (pokeT > 0) pokeT = Math.max(0, pokeT - dt);

    // Natural organic eye blink timer
    if (blinkDur > 0) blinkDur = Math.max(0, blinkDur - dt);
    else {
      blinkTimer -= dt;
      if (blinkTimer <= 0) { blinkDur = 0.13; blinkTimer = 2.6 + Math.random() * 3.4; }
    }

    ctx.clearRect(-stageX / stageScale, 0, viewW / stageScale, H);
    const { cx, roofY } = anchor;

    if (showGuides) {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(0,113,227,0.45)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, anchor.swTop); ctx.lineTo(W, anchor.swTop); ctx.stroke();
      ctx.strokeStyle = 'rgba(20,179,116,0.45)';
      ctx.beginPath(); ctx.moveTo(0, anchor.dockTop); ctx.lineTo(W, anchor.dockTop); ctx.stroke();
      ctx.strokeStyle = 'rgba(239,68,68,0.35)';
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    // Canvas already renders behind interactive UI controls (z-index: 0); avoid evenodd hole-punching
    // which sliced blank gaps through mobile kite strings and drifting bubbles.

    if (mode === 'takeoff') {
      transT += dt;
      const p = Math.min(1, transT / 1.05);
      const ease = easeOutCubic(p);
      const target = getSceneStartPos(nextScene || 'ace');
      const curX = transFrom.x + (target.x - transFrom.x) * ease;
      const curY = transFrom.y + (target.y - transFrom.y) * ease - Math.sin(p * Math.PI) * 48;
      const sqY = 1 + Math.sin(p * Math.PI) * 0.12;
      ctx.save();
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.56;
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(cx, roofY - 12, 24 + ease * 135, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      drawHero(curX, curY, { dir: target.x >= transFrom.x ? 1 : -1, pose: 'wave', t: sceneT, dt, scarf: p > 0.28, goggles: p > 0.4, tilt: ease * 0.14, sx: 1 / sqY, sy: sqY });
      updateAndDrawBird(target.bx, target.by - Math.sin(p * Math.PI) * 26, sceneT * 1.6, dt, 0.95, p > 0.4);
      if (p >= 1) {
        mode = 'on'; curScene = nextScene || 'ace'; sceneT = 0; autoRotateT = 0;

      }
    }
    else if (mode === 'landing') {
      transT += dt;
      const p = Math.min(1, transT / 0.85);
      const ease = easeOutCubic(p);
      const target = getSceneStartPos(nextScene || 'nap');
      const curX = transFrom.x + (target.x - transFrom.x) * ease;
      const curY = transFrom.y + (target.y - transFrom.y) * ease - Math.sin(p * Math.PI) * 24;
      drawHero(curX, curY, { dir: target.x >= transFrom.x ? 1 : -1, pose: p < 0.85 ? 'wave' : 'stand', t: sceneT, dt, scarf: p < 0.45, goggles: p < 0.35, tilt: (1 - ease) * 0.12 });
      updateAndDrawBird(target.bx, target.by, sceneT, dt, 0.88, false);
      if (p >= 1) {
        mode = 'off'; curScene = nextScene || pickRandom(OFF_POOL, null); sceneT = 0; autoRotateT = 0;

      }
    }
    else if (mode === 'morph') {
      // Smooth continuous transition for BOTH off->off AND on->on (zero snap!)
      transT += dt;
      const p = Math.min(1, transT / 0.62);
      const ease = easeInOutCubic(p);
      const target = getSceneStartPos(nextScene);
      const curX = transFrom.x + (target.x - transFrom.x) * ease;
      const curY = transFrom.y + (target.y - transFrom.y) * ease - Math.sin(p * Math.PI) * 34;
      const isOnMorph = morphTargetMode === 'on';
      const sqY = 1 + Math.sin(p * Math.PI) * 0.1;
      drawHero(curX, curY, { dir: target.x >= transFrom.x ? 1 : -1, pose: isOnMorph ? 'wave' : 'walk', t: sceneT * 1.4, dt, scarf: isOnMorph, goggles: isOnMorph, happy: true, sx: 1 / sqY, sy: sqY });
      updateAndDrawBird(target.bx, target.by - Math.sin(p * Math.PI) * 18, sceneT * 1.3, dt, isOnMorph ? 0.92 : 0.88, isOnMorph);
      if (p >= 1) {
        mode = morphTargetMode; curScene = nextScene; sceneT = 0; autoRotateT = 0;
        clearSceneParticles();

      }
    }
    else {
      if (autoRotate) {
        autoRotateT += dt;
        if (autoRotateT > ROTATE_SEC) {
          const nxt = pickRandom(mode === 'on' ? ON_POOL : OFF_POOL, curScene);
          startMorphTo(nxt, mode);
        }
      }
      if (mode === 'on') renderOnScene(curScene, sceneT, dt, 1);
      else renderOffScene(curScene, sceneT, dt, 1);
    }

    // Fast vector sparks & hearts (zero ctx.font switches!)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 120 * dt; s.life -= 1.5 * dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = Math.max(0, s.life);
      if (s.heart) drawVectorHeart(s.x, s.y, 1.3 * s.life, s.c);
      else { ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(s.x, s.y, 3.4 * s.life, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.restore();
    if (!reduced.matches || ['takeoff','landing','morph'].includes(mode)) schedule();
  }
    // Scheduling below owns the only rAF. No timers or background frame loop.

  let active = true, disposed = false, raf = 0, frames = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function schedule() { if (!disposed && active && !document.hidden && !raf) raf = requestAnimationFrame(frame); }
  function wake() { last = performance.now(); schedule(); }
  function visibility() { cancelAnimationFrame(raf); raf=0; if (!document.hidden) { measure(); wake(); } }
  document.addEventListener('visibilitychange', visibility);
  reduced.addEventListener('change', wake);
  measure(); syncMode(); wake();
  return { ...api,
    refresh() { syncMode(); wake(); },
    setActive(value) { active = value; cancelAnimationFrame(raf); raf=0; if (active) {measure(); wake();} },
    destroy() { disposed=true; cancelAnimationFrame(raf); raf=0; surfaceObserver.disconnect(); modeObserver.disconnect();
      host.removeEventListener('pointerdown', theaterPointer); document.removeEventListener('visibilitychange', visibility);
      reduced.removeEventListener('change', wake); ctx.clearRect(-stageX/stageScale,0,viewW/stageScale,H); }
  };

}
