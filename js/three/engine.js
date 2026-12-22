// 한겨레중학교 3D 반탈출 — Three.js r160 렌더링 엔진 (로컬 번들 · 외부 CDN 없음)
import * as THREE from '../vendor/three.module.min.js?v=20261222-autowalk1';
export { THREE };

export function createEngine(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfe9ff');
  scene.fog = new THREE.Fog('#d7ecff', 28, 70);

  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 260);
  camera.position.set(0, 3.2, 8.4);

  // 밝은 주광 + 교실 안쪽 보조등
  const hemi = new THREE.HemisphereLight('#ffffff', '#8a8f99', 1.15);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight('#ffffff', 0.42);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#fff4de', 1.7);
  sun.position.set(-10, 16, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -8;
  sun.shadow.bias = -0.0012;
  scene.add(sun);
  scene.add(sun.target);

  const clock = new THREE.Clock();
  const updaters = new Set();
  let raf = 0;
  let running = true;
  let frames = 0, fpsAcc = 0, fps = 60;
  let lowQuality = false;

  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 68 : 56;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  window.addEventListener('resize', resize);
  resize();

  let lastT = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!running) return;
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.05);
    const realDt = Math.min(raw, 0.5); // 느린 기기에서도 걷기 속도가 실제 시간에 맞도록
    lastT += realDt;
    frames++; fpsAcc += raw;
    if (fpsAcc >= 1) { fps = frames / fpsAcc; frames = 0; fpsAcc = 0; }
    updaters.forEach((fn) => { try { fn(dt, lastT, realDt); } catch (e) { console.warn('[updater]', e); } });
    renderer.render(scene, camera);
  }
  loop();

  return {
    renderer, scene, camera, hemi, ambient, sun,
    onUpdate(fn) { updaters.add(fn); return () => updaters.delete(fn); },
    pause() { running = false; },
    resume() { running = true; clock.getDelta(); },
    get fps() { return fps; },
    get lowQuality() { return lowQuality; },
    setLowQuality(on = true) {
      if (lowQuality === on) return;
      lowQuality = on;
      if (on) {
        renderer.shadowMap.enabled = false;
        renderer.setPixelRatio(1);
        sun.castShadow = false;
        scene.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      } else {
        renderer.shadowMap.enabled = true;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        sun.castShadow = true;
      }
      resize();
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', resize);
      updaters.clear();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose?.();
        const m = o.material;
        if (Array.isArray(m)) m.forEach((x) => { x.map?.dispose?.(); x.dispose?.(); });
        else if (m) { m.map?.dispose?.(); m.dispose?.(); }
      });
      try { renderer.forceContextLoss?.(); } catch (_) {}
      renderer.dispose();
      container.innerHTML = '';
    },
  };
}

// ---------- 텍스처 로더 ----------
export function makeTextureLoader() {
  const loader = new THREE.TextureLoader();
  const cache = new Map();
  return {
    load(url, { repeat = null, aniso = 4 } = {}) {
      const key = url + '|' + (repeat ? repeat.join(',') : '');
      if (cache.has(key)) return cache.get(key);
      const tex = loader.load(url, (tx) => { tx.colorSpace = THREE.SRGBColorSpace; }, undefined, () => {});
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = aniso;
      if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
      cache.set(key, tex);
      return tex;
    },
    disposeAll() { cache.forEach((t) => t.dispose()); cache.clear(); },
  };
}

// ---------- 캔버스 텍스처 ----------
export function canvasTex(w, h, draw, { repeat = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
  return tex;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// 한글 라벨 스프라이트 (2~3배 해상도 · 또렷하게)
export function labelSprite(text, { color = '#ffffff', bg = 'rgba(24,34,60,.88)', font = 800, size = 44, pad = 22, border = null, scale = 1 } = {}) {
  const c = document.createElement('canvas');
  const fontStr = `${font} ${size}px "Pretendard","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif`;
  const ctx0 = c.getContext('2d');
  ctx0.font = fontStr;
  const lines = String(text).split('\n');
  const tw = Math.ceil(Math.max(...lines.map((l) => ctx0.measureText(l).width)));
  const lh = Math.round(size * 1.2);
  c.width = tw + pad * 2;
  c.height = lh * lines.length + pad * 2;
  const ctx = c.getContext('2d');
  ctx.font = fontStr;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const r = Math.min(28, c.height / 2);
  ctx.fillStyle = bg;
  roundRect(ctx, 1, 1, c.width - 2, c.height - 2, r); ctx.fill();
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 5; roundRect(ctx, 3, 3, c.width - 6, c.height - 6, r - 2); ctx.stroke(); }
  ctx.fillStyle = color;
  lines.forEach((l, i) => ctx.fillText(l, c.width / 2, pad + lh * (i + 0.5) + 2));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  const k = 0.0072 * (size / 44) * scale;
  sp.scale.set(c.width * k, c.height * k, 1);
  sp.renderOrder = 10;
  return sp;
}

// 스프라이트 최대 화면 크기 제한 (가까이 가도 너무 커지지 않게)
const _capV = new THREE.Vector3();
export function capSpriteSize(sprite, { maxH = 0.16, maxW = 0.5 } = {}) {
  if (!sprite) return sprite;
  const base = sprite.scale.clone();
  sprite.userData.capBase = base;
  sprite.onBeforeRender = function (renderer, scene, camera) {
    if (!camera || !camera.isPerspectiveCamera) return;
    sprite.getWorldPosition(_capV);
    const dist = Math.max(0.4, _capV.distanceTo(camera.position));
    const vh = 2 * Math.tan((camera.fov * Math.PI) / 360) * dist;
    const vw = vh * camera.aspect;
    const k = Math.min(1, (vh * maxH) / base.y, (vw * maxW) / base.x);
    sprite.scale.set(base.x * k, base.y * k, 1);
  };
  return sprite;
}

// ---------- 카메라 컨트롤 (드래그 회전 + 휠 줌 · 터치/마우스/펜 포인터 · 멀티터치 안전) ----------
// · 예전 touchstart/touchmove 의 e.touches[0] 방식은 왼손 D-패드를 먼저 누른 채 오른손으로 드래그하면
//   touches[0] 이 D-패드 손가락이라 시점이 전혀 돌지 않았다 → pointerId 단위 추적으로 교체.
// · 7px 넘게 움직여야 드래그 회전 시작(그 아래는 탭 = 문·계단·바닥 클릭) → 드래그가 바닥 탭으로 새지 않음.
// · autoApply=false 이면 state 만 갱신하고 onRotate 콜백을 부른다(플레이 화면이 lookYaw/lookPitch 로 소유).
export function attachOrbit(camera, dom, {
  target = new THREE.Vector3(0, 1.2, 0), minDist = 2.6, maxDist = 13, minPolar = 0.55, maxPolar = 1.48,
  startTheta = 0, startPolar = 1.3, startDist = 7.6,
  dragThreshold = 7, rotateSpeedX = 0.0060, rotateSpeedY = 0.0042,
  autoApply = true, onRotate = null, onDragStart = null, onDragEnd = null, onTap = null,
} = {}) {
  const state = { theta: startTheta, phi: startPolar, dist: startDist, target: target.clone() };
  let pointerId = null, dragging = false, moved = false, lastX = 0, lastY = 0, startX = 0, startY = 0, downT = 0;

  function apply() {
    const r = state.dist;
    const p = state.phi;
    camera.position.set(
      state.target.x + r * Math.sin(p) * Math.sin(state.theta),
      state.target.y + r * Math.cos(p),
      state.target.z + r * Math.sin(p) * Math.cos(state.theta),
    );
    camera.lookAt(state.target);
  }
  apply();

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pointerId !== null) return; // 이미 시점을 돌리는 손가락이 있으면 다른 손가락은 무시 (D-패드 등은 각자 처리)
    pointerId = e.pointerId;
    dragging = true; moved = false;
    startX = lastX = e.clientX; startY = lastY = e.clientY; downT = performance.now();
    try { dom.setPointerCapture && dom.setPointerCapture(e.pointerId); } catch (_) {}
  }
  function onPointerMove(e) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (!moved) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) <= dragThreshold) return;
      moved = true;
      try { dom.classList.add('is-dragging'); } catch (_) {}
      onDragStart && onDragStart(e, state);
    }
    if (e.pointerType === 'mouse' && pointerId !== null && e.buttons === 0) { finishPointer(e, true); return; }
    state.theta -= dx * rotateSpeedX;
    state.phi = Math.max(minPolar, Math.min(maxPolar, state.phi - dy * rotateSpeedY));
    if (autoApply) apply();
    onRotate && onRotate(state, e);
    if (e.cancelable) e.preventDefault();
  }
  function finishPointer(e, cancelled) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    const wasMoved = moved;
    pointerId = null; dragging = false; moved = false;
    try { dom.classList.remove('is-dragging'); } catch (_) {}
    try { dom.releasePointerCapture && dom.releasePointerCapture(e.pointerId); } catch (_) {}
    if (wasMoved) { onDragEnd && onDragEnd(e, state); return; }
    if (!cancelled) {
      const dt = performance.now() - downT;
      if (dt <= 700) onTap && onTap(e, state);
    }
  }
  const onPointerUp = (e) => finishPointer(e, false);
  const onPointerCancel = (e) => finishPointer(e, true);
  function onWheel(e) {
    state.dist = Math.max(minDist, Math.min(maxDist, state.dist + Math.sign(e.deltaY) * 0.6));
    if (autoApply) apply();
    e.preventDefault();
  }
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('pointercancel', onPointerCancel);
  dom.addEventListener('wheel', onWheel, { passive: false });

  return {
    state, apply,
    isDragging() { return dragging && moved; },
    isPointerDown() { return pointerId !== null; },
    setTarget(v) { state.target.copy(v); apply(); },
    smoothTo(target, { dist = null, phi = null, theta = null, speed = 3.2 } = {}) {
      const from = { t: state.target.clone(), d: state.dist, p: state.phi, th: state.theta };
      const to = { t: target.clone(), d: dist ?? state.dist, p: phi ?? state.phi, th: theta ?? state.theta };
      let k = 0;
      return (dt) => {
        k = Math.min(1, k + dt * speed);
        const e = 1 - Math.pow(1 - k, 3);
        state.target.lerpVectors(from.t, to.t, e);
        state.dist = from.d + (to.d - from.d) * e;
        state.phi = from.p + (to.p - from.p) * e;
        state.theta = from.th + (to.th - from.th) * e;
        apply();
        return k < 1;
      };
    },
    dispose() {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerCancel);
      dom.removeEventListener('wheel', onWheel);
    },
  };
}
