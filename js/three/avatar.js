// 한겨레중학교 3D 반탈출 — 3D 학생 아바타 (교복 · 걷기/계단 오르기/앉기/일어서기/손 흔들기)
import { THREE } from './engine.js?v=20261222-autowalk1';

const SKIN = '#f5cba7';
const HAIR = '#2b1d16';
const PANTS = '#27324d';
const SHOE = '#1f1a17';

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
const mat = (color, opts = {}) => {
  const { rough, metal, ...rest } = opts;
  return new THREE.MeshStandardMaterial({ color, roughness: rough ?? 0.75, metalness: metal ?? 0.02, ...rest });
};

export function createAvatar(opts = {}) {
  const skin = opts.skin || SKIN;
  const shirt = opts.shirt || '#ffffff';
  const vest = opts.vest || '#2f4f8f';
  const hairColor = opts.hair || HAIR;

  const mSkin = mat(skin, { rough: 0.86 });
  const mHair = mat(hairColor, { rough: 0.75 });
  const mShirt = mat(shirt, { rough: 0.82 });
  const mVest = mat(vest, { rough: 0.8 });
  const mPants = mat(PANTS, { rough: 0.86 });
  const mShoe = mat(SHOE, { rough: 0.75 });
  const mDark = mat('#241c16', { rough: 0.6 });
  const mWhite = mat('#ffffff', { rough: 0.5 });
  const mRed = mat('#e2564a', { rough: 0.7 });
  const mYellow = mat('#ffcf5a', { rough: 0.6 });

  const root = new THREE.Group();
  const bob = new THREE.Group();
  root.add(bob);
  const hips = new THREE.Group();
  hips.position.y = 0.86;
  bob.add(hips);

  // 몸통 (교복: 흰 셔츠 + 남색 조끼)
  const torso = new THREE.Group();
  hips.add(torso);
  torso.add(mesh(new THREE.CapsuleGeometry(0.2, 0.33, 6, 12), mShirt, 0, 0.3, 0));
  torso.add(mesh(new THREE.CapsuleGeometry(0.208, 0.2, 6, 12), mVest, 0, 0.22, 0));
  // 목
  torso.add(mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.09, 10), mSkin, 0, 0.56, 0));
  // 넥타이/교표
  torso.add(mesh(new THREE.BoxGeometry(0.06, 0.2, 0.02), mRed, 0, 0.36, 0.2));
  torso.add(mesh(new THREE.CircleGeometry(0.035, 12), mYellow, 0.1, 0.42, 0.2));

  // 머리
  const head = new THREE.Group();
  head.position.set(0, 0.66, 0);
  torso.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.185, 22, 18), mSkin, 0, 0.02, 0);
  skull.scale.set(1, 1.05, 0.98);
  head.add(skull);
  const hairCap = mesh(new THREE.SphereGeometry(0.196, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mHair, 0, 0.04, -0.012);
  hairCap.scale.set(1, 1.02, 1.02);
  head.add(hairCap);
  head.add(mesh(new THREE.SphereGeometry(0.07, 12, 10), mHair, 0, 0.07, -0.165));
  const bangs = mesh(new THREE.SphereGeometry(0.12, 14, 10), mHair, 0, 0.135, 0.09);
  bangs.scale.set(1.05, 0.42, 0.75);
  head.add(bangs);
  head.add(mesh(new THREE.ConeGeometry(0.02, 0.045, 8), mSkin, 0, -0.005, 0.185)).rotation.x = Math.PI / 2;
  head.add(mesh(new THREE.SphereGeometry(0.026, 10, 8), mDark, -0.066, 0.03, 0.168));
  head.add(mesh(new THREE.SphereGeometry(0.026, 10, 8), mDark, 0.066, 0.03, 0.168));
  const blushL = mesh(new THREE.SphereGeometry(0.03, 8, 6), mat('#f0998f', { rough: 1 }), -0.115, -0.03, 0.14);
  const blushR = mesh(new THREE.SphereGeometry(0.03, 8, 6), mat('#f0998f', { rough: 1 }), 0.115, -0.03, 0.14);
  blushL.scale.set(1, 0.7, 0.4); blushR.scale.set(1, 0.7, 0.4);
  head.add(blushL, blushR);
  const mouth = mesh(new THREE.SphereGeometry(0.024, 8, 6), mat('#a4402f', { rough: 1 }), 0, -0.055, 0.172);
  mouth.scale.set(1.5, 0.7, 0.5);
  head.add(mouth);

  // 팔
  function makeArm(side) {
    const sh = new THREE.Group();
    sh.position.set(0.24 * side, 0.47, 0);
    torso.add(sh);
    sh.add(mesh(new THREE.CapsuleGeometry(0.06, 0.19, 5, 10), mShirt, 0, -0.12, 0));
    const el = new THREE.Group();
    el.position.set(0, -0.25, 0);
    sh.add(el);
    el.add(mesh(new THREE.CapsuleGeometry(0.05, 0.18, 5, 10), mSkin, 0, -0.1, 0));
    const hand = new THREE.Group();
    hand.position.set(0, -0.23, 0);
    el.add(hand);
    hand.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), mSkin, 0, 0, 0));
    return { sh, el, hand };
  }
  const armR = makeArm(1);
  const armL = makeArm(-1);

  // 다리
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(0.092 * side, -0.02, 0);
    hips.add(hip);
    hip.add(mesh(new THREE.CapsuleGeometry(0.072, 0.2, 5, 10), mPants, 0, -0.14, 0));
    const knee = new THREE.Group();
    knee.position.set(0, -0.3, 0);
    hip.add(knee);
    knee.add(mesh(new THREE.CapsuleGeometry(0.06, 0.19, 5, 10), mPants, 0, -0.13, 0));
    knee.add(mesh(new THREE.BoxGeometry(0.11, 0.07, 0.2), mShoe, 0, -0.27, 0.035));
    return { hip, knee };
  }
  const legR = makeLeg(1);
  const legL = makeLeg(-1);

  // ---------- 포즈 ----------
  const IDLE = {
    hipY: 0.86, torsoX: 0, torsoY: 0, headX: 0, headY: 0, headZ: 0,
    shRX: 0.06, shRZ: 0.12, shLX: 0.06, shLZ: -0.12, elRX: -0.12, elLX: -0.12,
    thighRX: 0, thighLX: 0, kneeRX: 0, kneeLX: 0, rootY: 0,
  };
  let pose = { ...IDLE };
  let anim = { name: 'idle', t: 0, dur: 0, onEnd: null, loop: true, startT: null };
  let faceTargetY = null;

  const ANIMS = {
    idle(p, ph, t) {
      p.torsoX = Math.sin(t * 1.6) * 0.02;
      p.headY = Math.sin(t * 0.7) * 0.12;
      p.shRX = 0.06 + Math.sin(t * 1.4) * 0.03;
      p.shLX = 0.06 - Math.sin(t * 1.4) * 0.03;
      p.rootY = Math.sin(t * 1.8) * 0.008;
    },
    walk(p, ph, t) {
      const s = Math.sin(t * 10.5), c = Math.cos(t * 10.5);
      p.thighRX = s * 0.62; p.thighLX = -s * 0.62;
      p.kneeRX = Math.max(0, -c * 0.7 + 0.15); p.kneeLX = Math.max(0, c * 0.7 + 0.15);
      p.shRX = -s * 0.55; p.shLX = s * 0.55;
      p.elRX = -0.25; p.elLX = -0.25;
      p.torsoX = 0.05; p.rootY = Math.abs(c) * 0.035;
      p.headY = Math.sin(t * 5) * 0.04;
    },
    listen(p, ph, t) {
      p.headZ = 0.12 + Math.sin(t * 6) * 0.03;
      p.headY = Math.sin(t * 3) * 0.15;
      p.shRX = 0.1; p.elRX = -0.6;
      p.rootY = Math.sin(t * 4) * 0.01;
    },
    greet(p, ph, t) {
      p.shRZ = 2.2 + Math.sin(t * 12) * 0.3;
      p.shRX = -0.2;
      p.headZ = Math.sin(t * 12) * 0.06;
      p.rootY = Math.abs(Math.sin(t * 8)) * 0.02;
    },
    point(p, ph, t) {
      p.shRX = -1.35; p.shRZ = 0.05; p.elRX = -0.05;
      p.torsoX = 0.04;
    },
    sit(p) {
      // lift: 좌판 높이만큼 root.y 를 올린 만큼 엉덩이를 그만큼 내려 좌판에 정확히 붙임
      p.hipY = 0.52 - (anim.lift || 0); p.thighRX = -1.45; p.thighLX = -1.45;
      p.kneeRX = 1.4; p.kneeLX = 1.4;
      p.shRX = 0.35; p.shLX = 0.35; p.elRX = -0.7; p.elLX = -0.7;
      p.torsoX = 0.06;
    },
    stand(p, ph, t) {
      p.hipY = 0.86 + Math.sin(ph * Math.PI) * 0.02;
      p.torsoX = -0.06 * (1 - ph);
    },
    bow(p, ph) {
      p.torsoX = Math.sin(ph * Math.PI) * 0.7;
      p.headX = Math.sin(ph * Math.PI) * 0.3;
      p.shRX = 0.2; p.shLX = 0.2;
    },
    celebrate(p, ph, t) {
      p.rootY = Math.abs(Math.sin(t * 6)) * 0.16;
      p.shRZ = 2.5 + Math.sin(t * 6) * 0.25;
      p.shLZ = -2.5 - Math.sin(t * 6) * 0.25;
      p.shRX = -0.1; p.shLX = -0.1;
      p.headZ = Math.sin(t * 4) * 0.12;
      p.thighRX = -0.2 * Math.abs(Math.sin(t * 6)); p.thighLX = -0.2 * Math.abs(Math.sin(t * 6));
    },
  };
  const ANIM_META = {
    idle: { dur: 0, loop: true }, walk: { dur: 0, loop: true }, listen: { dur: 2.4 }, greet: { dur: 1.8 },
    point: { dur: 1.6 }, sit: { dur: 0.5, loop: true }, stand: { dur: 0.5 }, bow: { dur: 1.2 },
    celebrate: { dur: 0, loop: true },
  };

  function play(name, { onEnd = null, lift = 0, hold = false } = {}) {
    const meta = ANIM_META[name] || ANIM_META.idle;
    anim = { name: ANIMS[name] ? name : 'idle', t: 0, dur: meta.dur, onEnd, loop: !!meta.loop, startT: null, lift, hold: !!hold };
  }
  function stop() {
    anim = { name: 'idle', t: 0, dur: 0, onEnd: null, loop: true, startT: null, lift: 0, hold: false };
  }

  // ---------- 좌판 높이 정확 착석 / 일어서기 ----------
  // sitOn: root.y = 좌판 윗면(y) 에 두고, lift(앉은 자세에서 엉덩이 높이 보정 0.455m)만큼 hipY 를 내려
  //        시각적으로 엉덩이가 좌판에 딱 닿게 합니다. (바닥 무릎 꿇기 0 · y > 0)
  let rise = null;
  let seated = false;
  function sitOn({ x, y, z, rotY = null, lift = 0.455, faceX = null, faceZ = null }) {
    move.active = false; rise = null; faceTargetY = null;
    root.position.set(x, y, z);
    if (rotY != null) root.rotation.y = rotY;
    else if (faceX != null) root.rotation.y = Math.atan2(faceX - x, faceZ - z);
    seated = true;
    play('sit', { lift, hold: true });
  }
  function standUp(floorY = 0, dur = 0.42) {
    if (!seated) { rise = null; play('stand'); return; }
    seated = false;
    rise = { from: root.position.y, to: floorY, t: 0, dur };
    play('stand', { lift: 0 });
  }
  function forceStand(floorY = 0) {
    seated = false; rise = null; root.position.y = floorY;
    if (anim.name === 'sit' || anim.name === 'stand') stop();
  }

  // ---------- 경로 따라 걷기 (계단의 Y 상승 포함) ----------
  const move = { active: false, pts: [], segLens: [], total: 0, dist: 0, speed: 2.3, onArrive: null };
  function walkPath(points, { speed = 2.3, onArrive = null, onStep = null } = {}) {
    const pts = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p.x, p.y ?? 0, p.z)));
    if (!pts.length) { onArrive && onArrive(); return; }
    rise = null; seated = false;
    const cur = root.position.clone();
    const route = [cur, ...pts];
    const segLens = []; let tot = 0;
    for (let i = 1; i < route.length; i++) { const d = route[i].distanceTo(route[i - 1]); segLens.push(d); tot += d; }
    if (tot < 0.06) { root.position.copy(pts[pts.length - 1]); onArrive && onArrive(); return; }
    move.active = true; move.pts = route; move.segLens = segLens; move.total = tot; move.dist = 0;
    move.speed = speed; move.onArrive = onArrive; move.onStep = onStep;
    play('walk');
  }
  function cancelWalk() { move.active = false; }
  function faceTo(x, z, smooth = true) {
    const a = Math.atan2(x - root.position.x, z - root.position.z);
    if (!smooth) { root.rotation.y = a; faceTargetY = null; return; }
    faceTargetY = a;
  }
  function turn(rad) { faceTargetY = null; root.rotation.y = rad; }

  function update(dt, t, realDt = null) {
    if (move.active) {
      move.dist += move.speed * (realDt == null ? dt : realDt);
      let d = move.dist;
      let i = 1;
      while (i < move.pts.length && d > move.segLens[i - 1]) { d -= move.segLens[i - 1]; i++; }
      if (i >= move.pts.length) {
        root.position.copy(move.pts[move.pts.length - 1]);
        move.active = false;
        const cb = move.onArrive; move.onArrive = null;
        play('idle');
        if (cb) cb();
      } else {
        const a = move.pts[i - 1], b = move.pts[i];
        const k = move.segLens[i - 1] > 0 ? Math.min(1, d / move.segLens[i - 1]) : 1;
        root.position.lerpVectors(a, b, k);
        const dx = b.x - a.x, dz = b.z - a.z;
        if (Math.hypot(dx, dz) > 0.01) root.rotation.y = lerpAngle(root.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 9));
        if (anim.name !== 'walk') play('walk');
      }
    }
    if (anim.startT == null) anim.startT = t;
    const at = Math.max(0, t - anim.startT);
    const p = { ...IDLE };
    const fn = ANIMS[anim.name] || ANIMS.idle;
    const ph = anim.dur ? Math.min(1, at / anim.dur) : (at * 0.5) % 1;
    fn(p, ph, t);
    const s = Math.min(1, dt * (anim.name === 'walk' ? 14 : 9));
    Object.keys(p).forEach((k) => { pose[k] = pose[k] == null ? p[k] : pose[k] + (p[k] - pose[k]) * s; });

    hips.position.y = pose.hipY;
    torso.rotation.x = pose.torsoX; torso.rotation.y = pose.torsoY;
    head.rotation.x = pose.headX; head.rotation.y = pose.headY; head.rotation.z = pose.headZ;
    armR.sh.rotation.x = pose.shRX; armR.sh.rotation.z = pose.shRZ;
    armL.sh.rotation.x = pose.shLX; armL.sh.rotation.z = pose.shLZ;
    armR.el.rotation.x = pose.elRX; armL.el.rotation.x = pose.elLX;
    legR.hip.rotation.x = pose.thighRX; legL.hip.rotation.x = pose.thighLX;
    legR.knee.rotation.x = pose.kneeRX; legL.knee.rotation.x = pose.kneeLX;
    bob.position.y = pose.rootY;
    if (rise) {
      rise.t += dt;
      const rk = Math.min(1, rise.t / rise.dur);
      root.position.y = rise.from + (rise.to - rise.from) * rk;
      if (rk >= 1) rise = null;
    }
    if (faceTargetY != null && !move.active) root.rotation.y = lerpAngle(root.rotation.y, faceTargetY, Math.min(1, dt * 6));

    if (anim.dur && at >= anim.dur && !anim.hold) {
      const cb = anim.onEnd;
      anim = { name: 'idle', t: 0, dur: 0, onEnd: null, loop: true, startT: null, lift: 0, hold: false };
      if (cb) cb();
    }
    anim.t = at;
  }

  function lerpAngle(a, b, k) {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * k;
  }

  root.position.set(0, 0, 0);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  return {
    root, play, stop, walkPath, cancelWalk, faceTo, turn, update, sitOn, standUp, forceStand,
    get animName() { return anim.name; }, get isMoving() { return move.active; },
    get isSeated() { return seated; },
    get position() { return root.position; }, setVestColor(c) { mVest.color.set(c); },
  };
}
