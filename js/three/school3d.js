// 한겨레중학교 3D 반탈출 — 1~3층 연결된 실제 학교 건물 (교실 내부 · 복도 · 진짜 계단실 · EXIT 문)
// · 모든 3D 요소 자체 제작 (외부 3D 모델 0개)
// · 계단: 1층 → 2층 → 3층 실제 계단(디딤판·난간·반계단)을 걸어 올라감 (아바타 Y 실제 상승)
import { THREE, canvasTex, labelSprite, roundRect } from './engine.js?v=20261222-autowalk1';

export const H_FLOOR = 4.2;
export const COR_H = 3.3;
export const ROOM_H = 3.05;
export const COR_Z0 = -2.0;
export const COR_Z1 = 2.0;
export const COR_X0 = -14.0;
export const COR_X1 = 13.0;
export const ROOM_D = 6.4;
export const STAIR_X1 = 18.8;

export const floorY = (f) => (Number(f) - 1) * H_FLOOR;

export function createSchool(scene, { rooms = [], roomHasCustom = () => false } = {}) {
  const group = new THREE.Group();
  scene.add(group);
  const updaters = [];
  const interactables = [];
  const doorViews = {};
  const seats = {}; // 반별 대표 의자 — 좌판 윗면 높이(0.4625m)에 정확히 착석
  const stairViews = {};
  let exitView = null;

  // ---------- 공유 기본 도형/재질 ----------
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const darkGlass = new THREE.MeshStandardMaterial({ color: '#cfe9ff', transparent: true, opacity: 0.26, roughness: 0.08, metalness: 0.15, depthWrite: false });
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });

  const M = {
    cream: new THREE.MeshStandardMaterial({ color: '#f6f1e2', roughness: 0.95 }),
    cream2: new THREE.MeshStandardMaterial({ color: '#efe9d8', roughness: 0.95 }),
    wainscot: new THREE.MeshStandardMaterial({ color: '#9fd3b0', roughness: 0.88 }),
    baseboard: new THREE.MeshStandardMaterial({ color: '#4f8a68', roughness: 0.8 }),
    ceil: new THREE.MeshStandardMaterial({ color: '#fafaf6', roughness: 1 }),
    slab: new THREE.MeshStandardMaterial({ color: '#cfd4da', roughness: 0.92 }),
    concrete: new THREE.MeshStandardMaterial({ color: '#c4cad1', roughness: 0.95 }),
    stairStep: new THREE.MeshStandardMaterial({ color: '#d9dde2', roughness: 0.9 }),
    doorWood: new THREE.MeshStandardMaterial({ color: '#c49256', roughness: 0.62, metalness: 0.03 }),
    doorFrame: new THREE.MeshStandardMaterial({ color: '#6e5236', roughness: 0.68 }),
    wood: new THREE.MeshStandardMaterial({ color: '#b07a45', roughness: 0.7 }),
    woodLight: new THREE.MeshStandardMaterial({ color: '#e4cda6', roughness: 0.72 }),
    metal: new THREE.MeshStandardMaterial({ color: '#8e99a6', roughness: 0.42, metalness: 0.55 }),
    white: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
    chair: new THREE.MeshStandardMaterial({ color: '#4f82cf', roughness: 0.62 }),
    dark: new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.6 }),
    rail: new THREE.MeshStandardMaterial({ color: '#5b6672', roughness: 0.45, metalness: 0.5 }),
    blue: new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.7 }),
    green: new THREE.MeshStandardMaterial({ color: '#1e9e63', roughness: 0.6 }),
    red: new THREE.MeshStandardMaterial({ color: '#e2564a', roughness: 0.6 }),
    yellow: new THREE.MeshStandardMaterial({ color: '#f5c542', roughness: 0.6 }),
    lamp: new THREE.MeshBasicMaterial({ color: '#fffef6' }),
    leaf: new THREE.MeshStandardMaterial({ color: '#3f9b57', roughness: 0.85 }),
    pot: new THREE.MeshStandardMaterial({ color: '#b4673a', roughness: 0.9 }),
    board: new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.7 }),
    curtain: new THREE.MeshStandardMaterial({ color: '#cfe6ff', roughness: 0.9, transparent: true, opacity: 0.85 }),
  };

  function box(parent, mat, w, h, d, x, y, z, { rx = 0, ry = 0, rz = 0, cast = true, recv = false } = {}) {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = cast; m.receiveShadow = recv;
    parent.add(m);
    return m;
  }
  function plane(parent, mat, w, h, x, y, z, { rx = 0, ry = 0, rz = 0 } = {}) {
    const m = new THREE.Mesh(unitPlane, mat);
    m.scale.set(w, h, 1); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  }

  // ---------- 캔버스 텍스처 ----------
  const texCorridorFloor = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dcd8ce'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = Math.random() * 2.2 + 0.4;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(160,152,138,.28)' : 'rgba(255,255,255,.4)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(120,115,105,.38)'; ctx.lineWidth = 3;
    for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 128, 0); ctx.lineTo(i * 128, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * 128); ctx.lineTo(w, i * 128); ctx.stroke(); }
  }, { repeat: [13, 2] });
  texCorridorFloor.wrapS = texCorridorFloor.wrapT = THREE.RepeatWrapping;

  const texRoomFloor = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d2b086'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,240,215,.12)' : 'rgba(120,80,40,.07)';
      ctx.fillRect(0, i * 64, w, 64);
      ctx.strokeStyle = 'rgba(110,75,42,.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(w, i * 64); ctx.stroke();
    }
    for (let i = 0; i < 12; i++) { ctx.strokeStyle = 'rgba(110,75,42,.22)'; ctx.beginPath(); const y = Math.floor(Math.random() * 4) * 64; const x = Math.random() * w; ctx.moveTo(x, y); ctx.lineTo(x, y + 64); ctx.stroke(); }
  });
  texRoomFloor.wrapS = texRoomFloor.wrapT = THREE.RepeatWrapping;

  const texOutdoor = canvasTex(1024, 512, (ctx, w, h) => {
    // 하늘
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#5fb2ff'); sky.addColorStop(0.6, '#a9d8ff'); sky.addColorStop(1, '#e7f5ff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.62);
    // 해
    const sunG = ctx.createRadialGradient(w * 0.78, h * 0.16, 4, w * 0.78, h * 0.16, 90);
    sunG.addColorStop(0, 'rgba(255,252,220,1)'); sunG.addColorStop(0.3, 'rgba(255,244,180,.9)'); sunG.addColorStop(1, 'rgba(255,244,180,0)');
    ctx.fillStyle = sunG; ctx.fillRect(w * 0.62, 0, w * 0.32, h * 0.36);
    // 구름
    const cloud = (cx, cy, s) => {
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      [[0, 0, 1], [0.9, 0.12, 0.78], [-0.9, 0.15, 0.7], [0.4, -0.35, 0.7], [-0.4, -0.3, 0.62]].forEach(([dx, dy, r]) => {
        ctx.beginPath(); ctx.arc(cx + dx * 44 * s, cy + dy * 32 * s, r * 34 * s, 0, Math.PI * 2); ctx.fill();
      });
    };
    cloud(130, 110, 1.15); cloud(420, 70, 0.85); cloud(700, 130, 1.0); cloud(900, 80, 0.7); cloud(300, 180, 0.55);
    // 먼 산
    ctx.fillStyle = '#8fc48f';
    ctx.beginPath(); ctx.moveTo(0, h * 0.60);
    for (let x = 0; x <= w; x += 40) ctx.lineTo(x, h * 0.60 - Math.abs(Math.sin(x * 0.013)) * 46 - Math.sin(x * 0.031) * 12);
    ctx.lineTo(w, h * 0.62); ctx.lineTo(0, h * 0.62); ctx.closePath(); ctx.fill();
    // 먼 건물 실루엣 (아파트/학교)
    ctx.fillStyle = '#c9d6e2';
    [[40, 0.47, 70, 110], [120, 0.50, 52, 80], [600, 0.46, 86, 120], [700, 0.48, 60, 100], [840, 0.49, 74, 95]].forEach(([x, top, bw, bh]) => {
      ctx.fillRect(x, h * top, bw, bh);
      ctx.fillStyle = 'rgba(120,150,180,.55)';
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) ctx.fillRect(x + 8 + c * (bw / 3.3), h * top + 10 + r * (bh / 6), bw / 5, bh / 11);
      ctx.fillStyle = '#c9d6e2';
    });
    // 운동장 잔디
    const field = ctx.createLinearGradient(0, h * 0.6, 0, h);
    field.addColorStop(0, '#7fce6c'); field.addColorStop(1, '#4ea85c');
    ctx.fillStyle = field; ctx.fillRect(0, h * 0.6, w, h * 0.4);
    // 트랙
    ctx.strokeStyle = '#d07a52'; ctx.lineWidth = 30; ctx.beginPath(); ctx.ellipse(w * 0.42, h * 0.86, w * 0.36, h * 0.2, 0, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(w * 0.42, h * 0.86, w * 0.33, h * 0.17, 0, Math.PI, Math.PI * 2); ctx.stroke();
    // 나무 줄
    const tree = (x, base, s) => {
      ctx.fillStyle = '#7a5a3a'; ctx.fillRect(x - 4 * s, base - 46 * s, 8 * s, 46 * s);
      [[0, -64, 30], [-22, -52, 22], [22, -54, 22], [0, -88, 22]].forEach(([dx, dy, r]) => { ctx.fillStyle = dy < -60 ? '#3f9a4f' : '#4dae5c'; ctx.beginPath(); ctx.arc(x + dx * s, base + dy * s, r * s, 0, Math.PI * 2); ctx.fill(); });
    };
    [60, 180, 310, 520, 640, 820, 940, 1000].forEach((x, i) => tree(x, h * 0.69 + (i % 2) * 6, 0.9 + (i % 3) * 0.15));
    // 펜스
    ctx.strokeStyle = '#4c7d4f'; ctx.lineWidth = 4;
    for (let x = 0; x < w; x += 26) { ctx.beginPath(); ctx.moveTo(x, h * 0.655); ctx.lineTo(x, h * 0.72); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, h * 0.665); ctx.lineTo(w, h * 0.665); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, h * 0.705); ctx.lineTo(w, h * 0.705); ctx.stroke();
  });
  texOutdoor.wrapS = THREE.RepeatWrapping; texOutdoor.repeat.set(3, 1);

  const texOutdoorRoom = texOutdoor.clone(); texOutdoorRoom.needsUpdate = true; texOutdoorRoom.wrapS = THREE.RepeatWrapping; texOutdoorRoom.repeat.set(0.55, 0.55); texOutdoorRoom.offset.set(0.06, 0.24);

  const texLocker = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d7dde5'; ctx.fillRect(0, 0, w, h);
    const cols = 4, rows = 4, cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * cw, y = r * ch;
      ctx.fillStyle = '#e9edf2'; ctx.fillRect(x + 4, y + 4, cw - 8, ch - 8);
      ctx.strokeStyle = '#8c98a8'; ctx.lineWidth = 3; ctx.strokeRect(x + 4, y + 4, cw - 8, ch - 8);
      ctx.fillStyle = '#aab6c5';
      for (let v = 0; v < 4; v++) ctx.fillRect(x + cw * 0.3, y + ch * 0.18 + v * 9, cw * 0.4, 4);
      ctx.fillStyle = '#5c6b7c'; ctx.font = '800 26px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(r * cols + c + 1).padStart(2, '0'), x + cw / 2, y + ch * 0.74);
      ctx.fillStyle = '#7d8a99'; ctx.fillRect(x + cw - 26, y + ch * 0.48, 10, 22);
    }
  });

  const makePoster = (title, sub, c1, c2, emoji) => canvasTex(512, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.arc(w - 60, 60, 110, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; roundRect(ctx, 18, 18, w - 36, h - 36, 26); ctx.fill();
    ctx.fillStyle = c1; roundRect(ctx, 18, 18, w - 36, 96, 26); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '900 50px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(title, 44, 68);
    ctx.fillStyle = '#33415c'; ctx.font = '900 110px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(emoji, w / 2, 210);
    ctx.fillStyle = '#44506b'; ctx.font = '800 34px "Noto Sans KR","Malgun Gothic",sans-serif';
    String(sub).split('\n').forEach((l, i) => ctx.fillText(l, w / 2, 300 + i * 36));
  });
  const posters = [
    makePoster('동아리 모집', '축구 · 밴드 · 미술 · 코딩', '#3b82f6', '#60a5fa', '🎨'),
    makePoster('12월 학교 소식', '12/22 겨울 축제\n12/24 종업식', '#16a566', '#34d399', '📅'),
    makePoster('급식 메뉴', '월: 카레라이스\n화: 돈까스 · 국', '#f59e0b', '#fbbf24', '🍱'),
    makePoster('도서관 안내', '아침 독서 20분\n대출 3권 · 7일', '#8b5cf6', '#a78bfa', '📚'),
    makePoster('교내 안전 수칙', '계단에서는 뛰지 않기\n우측 통행!', '#e2564a', '#f87171', '🦺'),
    makePoster('체육대회', '줄다리기 · 계주\n반별 장기자랑', '#0ea5e9', '#38bdf8', '🏃'),
  ];

  function makeBlackboardTex(code, roomName, teacher) {
    return canvasTex(1024, 440, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1f5139'); g.addColorStop(1, '#173f2c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 분필 가루 느낌
      for (let i = 0; i < 240; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.05) + ')'; ctx.fillRect(Math.random() * w, Math.random() * h, 24, 2); }
      ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 5; ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.fillStyle = '#fff9e6'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 110px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(`${code} 교실`, 56, 96);
      ctx.fillStyle = '#ffe98a'; ctx.font = '800 40px "Noto Sans KR","Malgun Gothic",sans-serif';
      ctx.fillText(`${roomName}  ·  담임 ${teacher || '선생님'}`, 60, 176);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(56, 208); ctx.lineTo(w - 56, 208); ctx.stroke();
      ctx.fillStyle = '#f3fff2'; ctx.font = '800 42px "Noto Sans KR","Malgun Gothic",sans-serif';
      const timetable = ['1교시 국어', '2교시 영어', '3교시 수학', '4교시 사회', '5교시 과학'];
      timetable.forEach((t, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        ctx.fillStyle = i % 2 ? '#f3fff2' : '#dff6ff';
        ctx.font = '800 40px "Noto Sans KR","Malgun Gothic",sans-serif';
        ctx.fillText(t, 64 + col * 320, 262 + row * 54);
      });
      ctx.fillStyle = '#ffd0a0'; ctx.font = '800 38px "Noto Sans KR","Malgun Gothic",sans-serif';
      ctx.fillText('오늘의 목표:', 720, 262);
      ctx.fillStyle = '#fff'; ctx.font = '900 54px "Noto Sans KR","Malgun Gothic",sans-serif';
      ctx.fillText('반탈출 성공!', 760, 330);
    });
  }

  function makePlateTex(code, roomName) {
    return canvasTex(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 16; ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#1d4ed8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 132px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(code, w / 2, 108);
      ctx.fillStyle = '#3c4a63'; ctx.font = '800 38px "Noto Sans KR","Malgun Gothic",sans-serif';
      ctx.fillText(roomName, w / 2, 206);
    });
  }

  function makeFloorSignTex(f) {
    return canvasTex(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, f === 3 ? '#16a566' : '#2563eb'); g.addColorStop(1, f === 3 ? '#34d399' : '#60a5fa');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 150px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(`${f}층`, w / 2, 112);
      ctx.font = '800 36px sans-serif'; ctx.fillText(`HANGGYEORE MIDDLE SCHOOL · ${f}F`, w / 2, 218);
    });
  }

  const texExitSign = canvasTex(640, 220, (ctx, w, h) => {
    ctx.fillStyle = '#052e1c'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0f7a4b'; roundRect(ctx, 10, 10, w - 20, h - 20, 18); ctx.fill();
    ctx.strokeStyle = '#8dffc4'; ctx.lineWidth = 8; roundRect(ctx, 16, 16, w - 32, h - 32, 14); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 128px system-ui,sans-serif'; ctx.fillText('EXIT', w / 2 - 52, h / 2 + 4);
    ctx.font = '900 84px "Noto Sans KR","Malgun Gothic",sans-serif'; ctx.fillStyle = '#b6ffdc'; ctx.fillText('→', w / 2 + 170, h / 2 + 2);
  });

  function makeStairsSignTex(f) {
    return canvasTex(512, 200, (ctx, w, h) => {
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#bfdbfe'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 84px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(f === 3 ? '옥상 출입문' : `계단  ↑  ${f + 1}층`, w / 2, h / 2 + 4);
    });
  }

  function makeSchoolSignTex() {
    return canvasTex(1024, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 108px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText('한겨레중학교', w / 2, 100);
      ctx.font = '800 42px system-ui,sans-serif'; ctx.fillStyle = '#bfdbfe';
      ctx.fillText('HANGYEORE MIDDLE SCHOOL', w / 2, 196);
    });
  }

  // ---------- 반별 위치 계산 ----------
  const layoutByFloor = {};
  const layout = {};
  [1, 2, 3].forEach((f) => {
    const floorRooms = rooms.filter((r) => Number(r.floor) === f).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.code.localeCompare(b.code));
    const n = Math.max(1, floorRooms.length);
    const SLOT_X0 = -12.6, SLOT_X1 = 12.6; // 좌우 끝 여유(EXIT 문 · 계단 입구)를 남기고 교실 배치
    const slotW = (SLOT_X1 - SLOT_X0) / n;
    const roomW = Math.min(6.4, slotW - 1.8);
    layoutByFloor[f] = floorRooms.map((r, i) => {
      const cx = SLOT_X0 + (i + 0.5) * slotW;
      const off = Math.min(0.95, roomW * 0.26);
      const doorX = cx - roomW / 2 + off;
      const backDoorX = cx + roomW / 2 - off;
      const y = floorY(f);
      const L = {
        code: r.code, name: r.name, teacher: r.teacher || '', floor: f, grade: Number(r.grade) || f, cx, roomW, slotW, y,
        doorX, backDoorX,
        door: new THREE.Vector3(doorX, y, -1.15),
        room: new THREE.Vector3(cx, y, -3.3),
        desk: new THREE.Vector3(cx, y, -4.6),
        board: new THREE.Vector3(cx, y + 1.65, -7.9),
      };
      layout[r.code] = L;
      return L;
    });
  });

  // ---------- 인스턴스 수집 (책상·의자·계단·조명) ----------
  const inst = { deskTop: [], deskFrame: [], chairSeat: [], chairBack: [], chairLeg: [], step: [], corridorLamp: [], roomLamp: [], mullion: [] };
  const dum = new THREE.Object3D();
  const pushM = (arr, x, y, z, sx, sy, sz, ry = 0, rz = 0) => {
    dum.position.set(x, y, z); dum.rotation.set(0, ry, rz); dum.scale.set(sx, sy, sz); dum.updateMatrix();
    arr.push(dum.matrix.clone());
  };

  // ---------- 바닥재(복도 타일) 재질 ----------
  const corridorFloorMat = new THREE.MeshStandardMaterial({ map: texCorridorFloor, roughness: 0.78, metalness: 0.04 });
  const roomFloorMat = new THREE.MeshStandardMaterial({ map: texRoomFloor, roughness: 0.8 });

  // ---------- 각 층 ----------
  [1, 2, 3].forEach((f) => {
    const y = floorY(f);
    const g = new THREE.Group(); g.name = `floor-${f}`;
    group.add(g);
    const floorRooms = layoutByFloor[f];

    // 복도 바닥 (타일)
    const corFloor = plane(g, corridorFloorMat, COR_X1 - COR_X0, COR_Z1 - COR_Z0, (COR_X0 + COR_X1) / 2, y + 0.005, 0, { rx: -Math.PI / 2 });
    corFloor.receiveShadow = true;
    corFloor.userData = { kind: 'corridor', floor: f };
    interactables.push(corFloor);
    // 계단 입구 랜딩 판 (x 13~13.6)
    box(g, M.concrete, 0.6, 0.2, 4.0, 13.3, y - 0.1, 0, { cast: false, recv: true });
    // 복도 천장
    plane(g, M.ceil, COR_X1 - COR_X0, COR_Z1 - COR_Z0, (COR_X0 + COR_X1) / 2, y + COR_H, 0, { rx: Math.PI / 2 });
    // 천장 형광등 (인스턴스)
    for (let lx = -12.5; lx <= 12.0; lx += 3.05) pushM(inst.corridorLamp, lx, y + COR_H - 0.035, 0, 1.7, 0.05, 0.34);

    // ---- 창가 벽 (z = +2.0) + 야외 뷰 ----
    box(g, M.cream, COR_X1 - COR_X0, 0.95, 0.18, (COR_X0 + COR_X1) / 2, y + 0.475, COR_Z1, { cast: false });
    box(g, M.blue, COR_X1 - COR_X0, 0.1, 0.2, (COR_X0 + COR_X1) / 2, y + 0.93, COR_Z1, { cast: false });
    box(g, M.cream, COR_X1 - COR_X0, 0.35, 0.18, (COR_X0 + COR_X1) / 2, y + COR_H - 0.175, COR_Z1, { cast: false });
    const outMat = new THREE.MeshBasicMaterial({ map: texOutdoor });
    const glassBand = plane(g, outMat, COR_X1 - COR_X0, COR_H - 1.3, (COR_X0 + COR_X1) / 2, y + 0.95 + (COR_H - 1.3) / 2, COR_Z1 + 0.11, { ry: Math.PI });
    glassBand.castShadow = false;
    // 창틀 (세로 기둥 + 가로대)
    for (let mx = COR_X0 + 1.35; mx < COR_X1; mx += 2.7) pushM(inst.mullion, mx, y + 0.95 + (COR_H - 1.3) / 2, COR_Z1 - 0.02, 0.1, COR_H - 1.3, 0.12);
    box(g, M.white, COR_X1 - COR_X0, 0.08, 0.14, (COR_X0 + COR_X1) / 2, y + 0.99, COR_Z1 - 0.02, { cast: false });
    box(g, M.white, COR_X1 - COR_X0, 0.08, 0.14, (COR_X0 + COR_X1) / 2, y + COR_H - 0.39, COR_Z1 - 0.02, { cast: false });

    // ---- 복도 왼쪽 끝 벽 (x = -14) + 층 표지판 ----
    box(g, M.cream, 0.18, COR_H, 4.0, COR_X0, y + COR_H / 2, 0, { cast: false });
    if (f !== 3) {
      const sign = plane(g, new THREE.MeshBasicMaterial({ map: makeFloorSignTex(f) }), 1.9, 0.95, COR_X0 + 0.1, y + 2.25, 0, { ry: Math.PI / 2 });
      sign.castShadow = false;
      // 1·2층 현관 안내판 (탈출구 아님 표시)
      const note = plane(g, new THREE.MeshBasicMaterial({ map: posters[4] }), 1.35, 1.0, COR_X0 + 0.1, y + 1.1, 0, { ry: Math.PI / 2 });
      note.castShadow = false;
    }

    // ---- 교실별 (바닥·벽·앞벽·문·칠판·책상·사물함·창문·게시판·천장) ----
    floorRooms.forEach((L) => {
      const { cx, roomW, doorX, backDoorX } = L;
      const x0 = cx - roomW / 2, x1 = cx + roomW / 2;

      // 교실 바닥
      const rf = plane(g, roomFloorMat, roomW, ROOM_D, cx, y + 0.008, COR_Z0 - ROOM_D / 2, { rx: -Math.PI / 2 });
      rf.receiveShadow = true;
      // 교실 천장 — 앞벽(z=-2.08) 안쪽에서 시작해 앞벽 띠와 같은 평면에 겹치지 않게
      plane(g, M.ceil, roomW, ROOM_D - 0.08, cx, y + ROOM_H, COR_Z0 - 0.08 - (ROOM_D - 0.08) / 2, { rx: Math.PI / 2 });

      // 좌·우·뒤 벽 (2단: 초록 하단 + 크림 상단)
      // · 좌우 벽은 z축을 따라(깊이=ROOM_D) 서고, 뒤 벽은 x축을 따라(너비=roomW) 선다.
      const zMid = COR_Z0 - ROOM_D / 2;
      // 좌우 벽은 뒤벽 안쪽 면(z=-8.33)에서 맞닿게 — 뒤벽과 모서리에서 부피가 겹치지 않게
      const addSideWall = (mat, h, yy, xx) => box(g, mat, 0.14, h, ROOM_D - 0.07, xx, yy, zMid + 0.035, { cast: false });
      // 왼쪽 벽
      addSideWall(M.wainscot, 1.1, y + 0.55, x0);
      addSideWall(M.cream, ROOM_H - 1.1, y + 1.1 + (ROOM_H - 1.1) / 2, x0);
      box(g, M.baseboard, 0.16, 0.12, ROOM_D - 0.08, x0, y + 0.06, zMid + 0.04, { cast: false });
      // 오른쪽 벽
      addSideWall(M.wainscot, 1.1, y + 0.55, x1);
      addSideWall(M.cream, ROOM_H - 1.1, y + 1.1 + (ROOM_H - 1.1) / 2, x1);
      box(g, M.baseboard, 0.16, 0.12, ROOM_D - 0.08, x1, y + 0.06, zMid + 0.04, { cast: false });
      // 뒤 벽 (z = -8.4)
      const zBack = COR_Z0 - ROOM_D;
      box(g, M.wainscot, roomW, 1.1, 0.14, cx, y + 0.55, zBack, { cast: false });
      box(g, M.cream, roomW, ROOM_H - 1.1, 0.14, cx, y + 1.1 + (ROOM_H - 1.1) / 2, zBack, { cast: false });
      box(g, M.baseboard, roomW, 0.12, 0.16, cx, y + 0.06, zBack, { cast: false });

      // ---- 앞벽 (복도 쪽 z=-2.0): 앞문 + 뒷문 + 가운데 유리창 ----
      const wallT = 0.16, zW = COR_Z0;
      const dw = 1.04, dh = 2.12, bdw = 0.98;
      // 가운데 유리창 bay 범위를 먼저 계산 — 벽 세그먼트가 창 구간을 채우지 않게(크림 벽 × 초록 wainscot × 유리 z-fighting 원천 차단)
      const gx0 = doorX + dw / 2 + 0.08, gx1 = backDoorX - bdw / 2 - 0.08;
      const hasWindow = gx1 - gx0 > 0.6;
      // 벽 세그먼트는 문틀 기둥(폭 0.08) 바깥에서 시작 — 문틀과 부피·면이 겹치지 않게
      const segs = [
        [x0, doorX - dw / 2 - 0.08], [backDoorX + bdw / 2 + 0.08, x1],
      ];
      if (!hasWindow && gx1 - gx0 > 0.02) segs.push([gx0, gx1]);
      segs.forEach(([a, b]) => { if (b - a > 0.02) box(g, M.cream, b - a, ROOM_H, wallT, (a + b) / 2, y + ROOM_H / 2, zW, { cast: false }); });
      // 문틀 기둥 위(기둥 높이 dh + 가로틀 0.08 위) 띠 — 문틀·상인방과 겹치지 않게 그 위만 채움
      const cheekH = ROOM_H - (dh + 0.08);
      [[doorX - dw / 2 - 0.08, doorX - dw / 2], [doorX + dw / 2, gx0], [gx1, backDoorX - bdw / 2], [backDoorX + bdw / 2, backDoorX + bdw / 2 + 0.08]].forEach(([a, b]) => {
        if (b - a > 0.02 && cheekH > 0.02) box(g, M.cream, b - a, cheekH, wallT, (a + b) / 2, y + dh + 0.08 + cheekH / 2, zW, { cast: false });
      });
      // 문 위 상인방 — 개구부와 정확히 같은 너비(양옆 벽 세그먼트와 겹치지 않게)
      box(g, M.cream, dw, ROOM_H - dh, wallT, doorX, y + dh + (ROOM_H - dh) / 2, zW, { cast: false });
      box(g, M.cream, bdw, ROOM_H - dh, wallT, backDoorX, y + dh + (ROOM_H - dh) / 2, zW, { cast: false });
      // 앞벽 위 복도 천장까지 메우는 띠 (교실 천장 3.05 ↔ 복도 천장 3.3 사이 25cm 빈틈 막기)
      box(g, M.cream, roomW, COR_H - ROOM_H, wallT, cx, y + ROOM_H + (COR_H - ROOM_H) / 2, zW, { cast: false });
      // 문틀 (벽면보다 앞뒤로 3cm 돌출 — 벽면과 같은 z 평면 금지, 세로/가로 기둥은 맞닿게)
      [doorX, backDoorX].forEach((dx, di) => {
        const ww = di === 0 ? dw : bdw;
        box(g, M.doorFrame, 0.08, dh, wallT + 0.06, dx - ww / 2 - 0.04, y + dh / 2, zW);
        box(g, M.doorFrame, 0.08, dh, wallT + 0.06, dx + ww / 2 + 0.04, y + dh / 2, zW);
        box(g, M.doorFrame, ww + 0.16, 0.08, wallT + 0.06, dx, y + dh + 0.04, zW);
      });
      // 가운데 복도 유리창 (교실 들여다보기) — 하단 wainscot + 상단 cream + 흰 창틀 + 유리(5mm 앞)
      if (hasWindow) {
        const gw = gx1 - gx0, gy0 = 1.0, gy1 = 2.4;
        box(g, M.wainscot, gw, gy0, wallT, (gx0 + gx1) / 2, y + gy0 / 2, zW, { cast: false });
        box(g, M.cream, gw, ROOM_H - gy1, wallT, (gx0 + gx1) / 2, y + gy1 + (ROOM_H - gy1) / 2, zW, { cast: false });
        // 가로 창틀(wallT+0.08)이 세로 창틀(wallT+0.04)보다 2cm 더 앞으로 — 서로 같은 z 면에 겹치지 않게
        box(g, M.white, gw, 0.07, wallT + 0.08, (gx0 + gx1) / 2, y + gy0, zW, { cast: false });
        box(g, M.white, gw, 0.07, wallT + 0.08, (gx0 + gx1) / 2, y + gy1, zW, { cast: false });
        box(g, M.white, 0.06, gy1 - gy0, wallT + 0.04, (gx0 + gx1) / 2, y + (gy0 + gy1) / 2, zW, { cast: false });
        plane(g, darkGlass, gw, gy1 - gy0, (gx0 + gx1) / 2, y + (gy0 + gy1) / 2, zW + 0.005, { ry: 0 }).castShadow = false;
      }
      // 뒷문 (닫힌 문짝, 장식)
      box(g, M.doorWood, bdw, dh, 0.06, backDoorX, y + dh / 2, zW + 0.02);
      box(g, M.metal, 0.05, 0.24, 0.05, backDoorX - bdw / 2 + 0.14, y + 1.05, zW + 0.09);
      plane(g, darkGlass, bdw * 0.42, 0.62, backDoorX, y + 1.62, zW + 0.065, { ry: 0 }).castShadow = false;
      const backLabel = labelSprite('뒷문', { size: 26, bg: 'rgba(30,41,59,.8)', pad: 14 });
      backLabel.position.set(backDoorX, y + dh + 0.28, zW + 0.16); backLabel.scale.multiplyScalar(0.7);
      g.add(backLabel);

      // 앞문 (열고 닫는 문짝)
      const hingeX = doorX - dw / 2;
      const pivot = new THREE.Group();
      pivot.position.set(hingeX + 0.02, y, zW + 0.02);
      g.add(pivot);
      const leaf = new THREE.Mesh(unitBox, M.doorWood);
      leaf.scale.set(dw - 0.04, dh - 0.04, 0.07); leaf.position.set((dw - 0.04) / 2, (dh - 0.04) / 2, 0); leaf.castShadow = true; leaf.userData = { kind: 'door', code: L.code };
      pivot.add(leaf);
      const leafGlass = new THREE.Mesh(unitBox, darkGlass);
      leafGlass.scale.set(dw * 0.42, 0.6, 0.05); leafGlass.position.set((dw - 0.04) / 2, dh - 0.62, 0.025);
      pivot.add(leafGlass);
      leaf.userData = { kind: 'door', code: L.code }; leafGlass.userData = { kind: 'door', code: L.code };
      const handle = new THREE.Mesh(unitBox, M.metal);
      handle.scale.set(0.05, 0.26, 0.06); handle.position.set(dw - 0.18, 1.02, 0.07);
      pivot.add(handle);
      // 문 클릭용 히트박스 (복도 앞)
      const hit = new THREE.Mesh(unitBox, hitMat);
      hit.scale.set(dw + 0.35, dh + 0.3, 0.5); hit.position.set(doorX, y + dh / 2, zW + 0.3);
      hit.userData = { kind: 'door', code: L.code };
      g.add(hit); interactables.push(hit, leaf, leafGlass);

      // 반 표지판 (문 위, 복도 쪽)
      const plate = plane(g, new THREE.MeshBasicMaterial({ map: makePlateTex(L.code, L.name) }), 1.45, 0.72, doorX, y + dh + 0.46, zW + 0.1, { ry: 0 });
      plate.castShadow = false;

      // 문 상태 스프라이트 (잠금/열쇠/열림/완료)
      const spLocked = labelSprite('🔒', { size: 30, bg: 'rgba(185,28,28,.92)', pad: 12 });
      const spKey = labelSprite('🔑', { size: 30, bg: 'rgba(245,158,11,.95)', pad: 12 });
      const spOpen = labelSprite('🚪', { size: 30, bg: 'rgba(22,163,74,.95)', pad: 12 });
      const spDone = labelSprite('✅', { size: 30, bg: 'rgba(30,64,175,.92)', pad: 12 });
      [spLocked, spKey, spOpen, spDone].forEach((sp) => { sp.position.set(doorX, y + 1.55, zW + 0.45); sp.scale.multiplyScalar(0.78); g.add(sp); });
      spLocked.visible = true; spKey.visible = false; spOpen.visible = false; spDone.visible = false;
      // 현재 목표 표시 링
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 36), new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(doorX, y + 0.03, -1.15); ring.visible = false; g.add(ring);

      doorViews[L.code] = { L, pivot, leaf, sprites: { locked: spLocked, key: spKey, open: spOpen, done: spDone }, ring, state: 'locked', target: 0 };

      // ---- 교실 내부: 칠판 ----
      const bbW = Math.min(roomW * 0.58, 4.1), bbH = 1.42;
      box(g, M.board, bbW + 0.18, bbH + 0.18, 0.07, cx, y + 1.68, zBack + 0.05, { cast: false });
      const bb = plane(g, new THREE.MeshBasicMaterial({ map: makeBlackboardTex(L.code, L.name, L.teacher) }), bbW, bbH, cx, y + 1.68, zBack + 0.1);
      g.add(bb);
      box(g, M.wood, bbW + 0.12, 0.06, 0.16, cx, y + 0.95, zBack + 0.16);
      [[-0.25, '#fff'], [-0.12, '#ffe066'], [0.02, '#ffb3c7']].forEach(([dx, c], i) => box(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }), 0.1, 0.035, 0.035, cx + dx, y + 0.995, zBack + 0.19, { cast: false }));
      box(g, M.dark, 0.24, 0.07, 0.1, cx + 0.35, y + 1.0, zBack + 0.19, { cast: false }); // 칠판 지우개
      // 게시판 (오른쪽 벽면 안쪽에 붙임) — 판 재질 앞면(x1-0.12)보다 1.5cm 앞에 포스터 평면
      const notice = plane(g, new THREE.MeshBasicMaterial({ map: posters[(Number(L.grade) + (parseInt(String(L.code).slice(-1), 10) || 1)) % posters.length] }), 1.35, 1.0, x1 - 0.135, y + 1.78, -3.0, { ry: -Math.PI / 2 });
      notice.castShadow = false;
      box(g, M.board, 0.05, 1.12, 1.47, x1 - 0.095, y + 1.78, -3.0, { cast: false });

      // ---- 뒤쪽 사물함 (칠판 양옆) ----
      const lockerW = Math.min(1.15, (roomW - bbW) / 2 - 0.25);
      if (lockerW > 0.5) {
        [-1, 1].forEach((s) => {
          const lx = cx + s * (bbW / 2 + 0.18 + lockerW / 2);
          box(g, M.metal, lockerW, 1.85, 0.42, lx, y + 0.925, zBack + 0.26);
          const lp = plane(g, new THREE.MeshBasicMaterial({ map: texLocker }), lockerW - 0.04, 1.8, lx, y + 0.93, zBack + 0.48, { ry: 0 });
          lp.castShadow = false;
        });
      }

      // ---- 교탁 ----
      const tz = -7.35;
      box(g, M.wood, 1.65, 0.86, 0.62, cx, y + 0.43, tz, { recv: true });
      box(g, M.woodLight, 1.78, 0.06, 0.74, cx, y + 0.89, tz, { recv: true });
      box(g, M.dark, 0.52, 0.34, 0.04, cx, y + 1.12, tz - 0.16); // 모니터
      box(g, M.dark, 0.16, 0.12, 0.1, cx, y + 0.98, tz - 0.16);
      box(g, M.white, 0.42, 0.025, 0.15, cx, y + 0.94, tz + 0.1, { cast: false }); // 키보드
      [[0.52, '#e2564a'], [0.52, '#3b82f6'], [0.55, '#16a566']].forEach(([dx, c], i) => box(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }), 0.3, 0.045, 0.22, cx + dx, y + 0.94 + i * 0.045, tz - 0.1, { cast: false }));
      box(g, M.white, 0.09, 0.11, 0.09, cx - 0.62, y + 0.975, tz + 0.05, { cast: false }); // 분필컵
      // 교탁 화분
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 12), M.pot); pot.position.set(cx - 0.72, y + 1.0, tz - 0.2); g.add(pot);
      const leafM = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), M.leaf); leafM.position.set(cx - 0.72, y + 1.16, tz - 0.2); leafM.scale.set(1, 0.8, 1); g.add(leafM);
      // 출석부/분단 표시
      box(g, M.white, 0.3, 0.02, 0.22, cx + 0.3, y + 1.18, tz + 0.1, { cast: false });

      // ---- 학생 책상·의자 (4열 × 4행 = 16개) ----
      const cols = 4, rows = 4;
      const colGap = Math.min(1.25, (roomW - 1.0) / cols);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const dx = cx + (c - (cols - 1) / 2) * colGap;
        const dz = -3.05 - r * 0.98;
        pushM(inst.deskTop, dx, y + 0.72, dz, 0.92, 0.045, 0.44);
        pushM(inst.deskFrame, dx, y + 0.36, dz, 0.82, 0.66, 0.05);
        pushM(inst.deskFrame, dx, y + 0.36, dz - 0.02, 0.06, 0.66, 0.4);
        pushM(inst.chairSeat, dx, y + 0.44, dz + 0.5, 0.42, 0.045, 0.38);
        pushM(inst.chairBack, dx, y + 0.68, dz + 0.67, 0.42, 0.34, 0.045);
        pushM(inst.chairLeg, dx, y + 0.22, dz + 0.5, 0.34, 0.44, 0.05);
        // 대표 의자(2번째 줄·2번째 열) — 좌판 윗면 y = y + 0.4625, 교실 앞(칠판 -z)을 바라보고 앉음
        if (r === 1 && c === 1) {
          seats[L.code] = { code: L.code, x: dx, y: y + 0.4625, z: dz + 0.5, floor: f, rotY: Math.PI, roomCx: cx };
        }
      }

      // ---- 왼쪽 벽 큰 창문 (운동장·나무 뷰) ----
      const outRoomMat = new THREE.MeshBasicMaterial({ map: texOutdoorRoom });
      [ -3.75, -6.15 ].forEach((wz) => {
        const winPlane = plane(g, outRoomMat, 2.05, 1.5, x0 + 0.085, y + 1.78, wz, { ry: Math.PI / 2 });
        winPlane.castShadow = false;
        // 창틀
        box(g, M.white, 0.06, 0.08, 2.15, x0 + 0.1, y + 1.78 + 0.75, wz, { cast: false });
        box(g, M.white, 0.06, 0.08, 2.15, x0 + 0.1, y + 1.78 - 0.75, wz, { cast: false });
        box(g, M.white, 0.05, 1.58, 0.08, x0 + 0.095, y + 1.78, wz - 1.0, { cast: false });
        box(g, M.white, 0.05, 1.58, 0.08, x0 + 0.095, y + 1.78, wz + 0.42, { cast: false });
        box(g, M.white, 0.05, 1.58, 0.08, x0 + 0.095, y + 1.78, wz + 1.0, { cast: false });
        box(g, M.white, 0.05, 1.58, 0.06, x0 + 0.095, y + 1.78, wz - 0.29, { cast: false });
        // 커튼
        box(g, M.curtain, 0.05, 1.6, 0.22, x0 + 0.14, y + 1.78, wz + 1.12, { cast: false });
        box(g, M.curtain, 0.05, 1.6, 0.22, x0 + 0.14, y + 1.78, wz - 1.12, { cast: false });
      });

      // ---- 천장 형광등 4개 + 선풍기 2개 ----
      [[-1.5, -4.0], [1.5, -4.0], [-1.5, -6.2], [1.5, -6.2]].forEach(([dx, dz]) => {
        pushM(inst.roomLamp, cx + dx, y + ROOM_H - 0.035, dz, 1.35, 0.06, 0.3);
      });
      [cx - 1.5, cx + 1.5].forEach((fx) => {
        const fan = new THREE.Group();
        fan.position.set(fx, y + ROOM_H - 0.12, -5.1);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), M.metal); rod.position.y = -0.14; fan.add(rod);
        const blades = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const b = new THREE.Mesh(unitBox, M.woodLight);
          b.scale.set(0.68, 0.02, 0.14); b.position.x = 0.42 * Math.cos(i * Math.PI / 2); b.position.z = 0.42 * Math.sin(i * Math.PI / 2); b.rotation.y = -i * Math.PI / 2;
          blades.add(b);
        }
        blades.position.y = -0.3; fan.add(blades); g.add(fan);
        updaters.push((dt) => { blades.rotation.y += dt * 2.6; });
      });
    });

    // ---- 교실 사이 빈 벽면: 게시판 + 사물함 ----
    const sorted = [...floorRooms].sort((a, b) => a.cx - b.cx);
    const gaps = [];
    if (sorted.length) {
      gaps.push([COR_X0, sorted[0].cx - sorted[0].roomW / 2]);
      for (let i = 0; i < sorted.length - 1; i++) gaps.push([sorted[i].cx + sorted[i].roomW / 2, sorted[i + 1].cx - sorted[i + 1].roomW / 2]);
      gaps.push([sorted[sorted.length - 1].cx + sorted[sorted.length - 1].roomW / 2, COR_X1]);
    } else gaps.push([COR_X0, COR_X1]);
    let posterIdx = f * 2;
    gaps.forEach(([a, b]) => {
      const w = b - a;
      if (w < 0.3) return;
      box(g, M.cream, w, COR_H, 0.16, (a + b) / 2, y + COR_H / 2, COR_Z0, { cast: false });
      box(g, M.blue, w, 0.1, 0.18, (a + b) / 2, y + 0.93, COR_Z0, { cast: false });
      if (w >= 1.3) {
        // 게시판
        const pm = new THREE.MeshBasicMaterial({ map: posters[posterIdx % posters.length] }); posterIdx++;
        const pw = Math.min(1.5, w - 0.45);
        const pp = plane(g, pm, pw, pw * 0.75, (a + b) / 2, y + 1.95, COR_Z0 + 0.105);
        pp.castShadow = false;
        box(g, M.board, pw + 0.1, pw * 0.75 + 0.1, 0.04, (a + b) / 2, y + 1.95, COR_Z0 + 0.07, { cast: false });
        // 복도 사물함
        if (w >= 1.7) {
          box(g, M.metal, pw, 0.95, 0.34, (a + b) / 2, y + 0.48, COR_Z0 + 0.26);
          const lp = plane(g, new THREE.MeshBasicMaterial({ map: texLocker }), pw - 0.04, 0.9, (a + b) / 2, y + 0.48, COR_Z0 + 0.44);
          lp.castShadow = false;
        }
      }
    });

    // ---- 계단실 (오른쪽 끝, x 13 ~ 18.8) ----
    buildStairs(g, f, y);
  });

  // ---------- 계단실 공통 바깥벽 (한 번만) ----------
  buildStairShaft();

  // ---------- 3층 EXIT 문 (복도 왼쪽 끝) ----------
  buildExitGate();

  // ---------- 인스턴스 메쉬 생성 ----------
  function makeInstanced(geo, mat, matrices, { cast = true, recv = false } = {}) {
    if (!matrices.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = cast; im.receiveShadow = recv;
    group.add(im);
    return im;
  }
  makeInstanced(unitBox, M.woodLight, inst.deskTop, { cast: true });
  makeInstanced(unitBox, M.metal, inst.deskFrame, { cast: false });
  makeInstanced(unitBox, M.chair, inst.chairSeat, { cast: false });
  makeInstanced(unitBox, M.chair, inst.chairBack, { cast: false });
  makeInstanced(unitBox, M.metal, inst.chairLeg, { cast: false });
  makeInstanced(unitBox, M.stairStep, inst.step, { cast: true, recv: true });
  makeInstanced(unitBox, M.lamp, inst.corridorLamp, { cast: false });
  makeInstanced(unitBox, M.lamp, inst.roomLamp, { cast: false });
  makeInstanced(unitBox, M.white, inst.mullion, { cast: false });

  // =====================================================================
  // 계단실 (f층 → f+1층, 실제 계단 2개 층계 + 반계단)
  // =====================================================================
  function buildStairs(g, f, y) {
    const laneA = 0.9, laneB = -0.8, stepRise = 0.21, stepRun = 0.32, nSteps = 10;
    const ax0 = 13.6, ax1 = ax0 + nSteps * stepRun;          // 16.8
    // flight A: x 13.6 → 16.8, z laneA, y: y → y+2.1
    for (let k = 0; k < nSteps; k++) {
      const sx = ax0 + stepRun * (k + 0.5), top = y + stepRise * (k + 1);
      pushM(inst.step, sx, top - stepRise / 2, laneA, stepRun + 0.02, stepRise, 1.3);
    }
    // flight B: x 16.8 → 13.6, z laneB, y: y+2.1 → y+4.2
    for (let k = 0; k < nSteps; k++) {
      const sx = ax1 - stepRun * (k + 0.5), top = y + 2.1 + stepRise * (k + 1);
      pushM(inst.step, sx, top - stepRise / 2, laneB, stepRun + 0.02, stepRise, 1.3);
    }
    // 계단 옆 경사판(콘크리트)
    const slopeLen = Math.hypot(ax1 - ax0, 2.1), slopeAng = Math.atan2(2.1, ax1 - ax0);
    box(g, M.concrete, slopeLen, 0.26, 1.34, (ax0 + ax1) / 2, y + 1.05 - 0.22, laneA, { rz: slopeAng, cast: false });
    box(g, M.concrete, slopeLen, 0.26, 1.34, (ax0 + ax1) / 2, y + 3.15 - 0.22, laneB, { rz: -slopeAng, cast: false });
    // 반계단 (x 16.8~18.8, z -3.2~1.8, y+2.1)
    box(g, M.concrete, 2.0, 0.2, 5.0, 17.8, y + 2.1 - 0.1, -0.7, { cast: false, recv: true });
    // 계단실 바닥 (x 13.6~18.8, z -3.2~1.8) 겹치지 않게 아래층계단 발판 주변
    // 난간 (flight A 안쪽 z=0.22, flight B 안쪽 z=-0.12, 반계단 가장자리)
    const railH = 0.92;
    const addRail = (x0, y0, z0, x1, y1, z1) => {
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const len = Math.hypot(dx, dy, dz);
      const bar = new THREE.Mesh(unitBox, M.rail);
      bar.scale.set(len, 0.07, 0.07);
      bar.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      bar.rotation.y = -Math.atan2(dz, dx);
      bar.rotation.z = Math.atan2(dy, Math.hypot(dx, dz));
      bar.castShadow = false; g.add(bar);
    };
    const addPost = (x, yBase, z, h = railH) => box(g, M.rail, 0.06, h, 0.06, x, yBase + h / 2, z, { cast: false });
    // flight A 안쪽 난간
    addRail(ax0, y + railH, 0.22, ax1, y + 2.1 + railH, 0.22);
    [0, 3, 6, 9].forEach((k) => addPost(ax0 + stepRun * (k + 0.5), y + stepRise * (k + 1), 0.22));
    // flight B 안쪽 난간
    addRail(ax1, y + 2.1 + railH, -0.12, ax0, y + 4.2 + railH, -0.12);
    [0, 3, 6, 9].forEach((k) => addPost(ax1 - stepRun * (k + 0.5), y + 2.1 + stepRise * (k + 1), -0.12));
    // 반계단 난간 (열린 가장자리)
    addRail(ax1, y + 2.1 + railH, 1.7, 17.8, y + 2.1 + railH, 1.7);
    addPost(ax1 + 0.05, y + 2.1, 1.7); addPost(17.8, y + 2.1, 1.7);
    // 반계단 위쪽/뒤쪽 난간 (구멍 난 곳)
    addRail(ax1, y + 2.1 + railH, -3.0, ax1, y + 2.1 + railH, -0.4);
    addPost(ax1, y + 2.1, -3.0); addPost(ax1, y + 2.1, -0.4);

    // 계단 입구 표지판 + 잠금 게이트
    const sign = plane(g, new THREE.MeshBasicMaterial({ map: makeStairsSignTex(f) }), 1.9, 0.75, 12.98, y + 2.72, 0.95, { ry: -Math.PI / 2 });
    sign.castShadow = false;
    const gateBar = box(g, M.red, 0.09, 0.14, 3.5, 13.04, y + 1.05, 0.0, { cast: false });
    const spLocked = labelSprite('🔒 계단 잠김', { size: 26, bg: 'rgba(185,28,28,.94)', pad: 14 });
    const spOpen = labelSprite(f === 3 ? '옥상 출입문' : `⬆ ${f + 1}층 계단 열림`, { size: 26, bg: 'rgba(22,163,74,.95)', pad: 14 });
    [spLocked, spOpen].forEach((sp) => { sp.position.set(13.15, y + 1.85, 0.85); sp.scale.multiplyScalar(0.8); g.add(sp); });
    spLocked.visible = true; spOpen.visible = false;
    const arrow = labelSprite('⬆', { size: 44, bg: 'rgba(22,163,74,.95)', pad: 10 });
    arrow.position.set(14.6, y + 1.6, 0.9); arrow.visible = false; arrow.scale.multiplyScalar(0.85); g.add(arrow);
    const glow = new THREE.PointLight('#37e08f', 0, 6, 2); glow.position.set(13.6, y + 1.6, 0.8); glow.visible = false; g.add(glow);

    const hit = new THREE.Mesh(unitBox, hitMat);
    hit.scale.set(1.0, 2.4, 3.6); hit.position.set(13.45, y + 1.2, 0.4);
    hit.userData = { kind: 'stairs', floor: f };
    g.add(hit); interactables.push(hit);

    stairViews[f] = { gateBar, spLocked, spOpen, arrow, glow, sign, open: false };
    updaters.push((dt, t) => {
      if (spOpen.visible) { arrow.position.y = y + 1.6 + Math.sin(t * 3) * 0.12; }
    });
  }

  function buildStairShaft() {
    const gy = new THREE.Group(); group.add(gy);
    const topY = floorY(3) + H_FLOOR; // 옥상 높이까지
    // 바깥 오른쪽 벽 (x = 18.9)
    box(gy, M.cream, 0.2, topY + 0.4, 5.2, 18.9, (topY + 0.4) / 2 - 0.2, -0.7, { cast: false });
    // 계단실 뒤쪽 벽 (z = -3.2, x 13~18.9)
    box(gy, M.cream, 6.0, topY + 0.4, 0.2, 15.95, (topY + 0.4) / 2 - 0.2, -3.2, { cast: false });
    // 계단실 앞쪽(복도 창가 쪽) 벽: 층마다 창문 밴드
    [1, 2, 3].forEach((f) => {
      const y = floorY(f);
      // 복도 창가 밴드(x -14..13)와 맞닿게 x 13.0..18.9 로 정확히 분리 (겹침 0)
      box(gy, M.cream, 5.9, 0.95, 0.18, 15.95, y + 0.475, COR_Z1, { cast: false });
      box(gy, M.blue, 5.9, 0.1, 0.2, 15.95, y + 0.93, COR_Z1, { cast: false });
      box(gy, M.cream, 5.9, 0.35, 0.18, 15.95, y + COR_H - 0.175, COR_Z1, { cast: false });
      const om = new THREE.MeshBasicMaterial({ map: texOutdoor });
      const p = plane(gy, om, 5.86, COR_H - 1.3, 15.95, y + 0.95 + (COR_H - 1.3) / 2, COR_Z1 + 0.11, { ry: Math.PI });
      p.castShadow = false;
      for (let mx = 13.4; mx <= 18.6; mx += 1.3) box(gy, M.white, 0.09, COR_H - 1.3, 0.12, mx, y + 0.95 + (COR_H - 1.3) / 2, COR_Z1 - 0.02, { cast: false });
    });
    // 옥상 판 (계단실 위)
    box(gy, M.slab, 6.2, 0.2, 5.4, 15.9, topY + 0.1, -0.7, { cast: false });
    // 옥상 출입문 (3층 계단 위, 닫힘) — "옥상"
    box(gy, M.doorWood, 1.05, 2.1, 0.08, 15.9, topY + 1.05, -3.05);
    const roofSign = labelSprite('옥상 출입문 (잠김)', { size: 26, bg: 'rgba(30,41,59,.88)', pad: 14 });
    roofSign.position.set(15.9, topY + 2.45, -2.9); gy.add(roofSign);
  }

  function buildExitGate() {
    const y = floorY(3);
    const g = new THREE.Group(); group.add(g);
    const x = COR_X0 + 0.1;
    // 문틀
    box(g, M.doorFrame, 0.16, 2.62, 0.12, x, y + 1.31, -1.0);
    box(g, M.doorFrame, 0.16, 2.62, 0.12, x, y + 1.31, 1.0);
    box(g, M.doorFrame, 0.16, 0.14, 2.12, x, y + 2.66, 0);
    // 문짝 2개 (바깥쪽으로 열림)
    const leafMat = new THREE.MeshStandardMaterial({ color: '#2f8f5b', roughness: 0.55, metalness: 0.1 });
    const l1 = new THREE.Group(); l1.position.set(x + 0.02, y, -0.94); g.add(l1);
    const m1 = new THREE.Mesh(unitBox, leafMat); m1.scale.set(0.08, 2.45, 0.88); m1.position.set(0, 1.25, 0.46); m1.castShadow = true; l1.add(m1);
    box(l1, darkGlass, 0.05, 0.72, 0.46, 0.02, 1.7, 0.46, { cast: false });
    box(l1, M.metal, 0.08, 0.3, 0.06, 0.1, 1.08, 0.8, { cast: false });
    const l2 = new THREE.Group(); l2.position.set(x + 0.02, y, 0.94); g.add(l2);
    const m2 = new THREE.Mesh(unitBox, leafMat); m2.scale.set(0.08, 2.45, 0.88); m2.position.set(0, 1.25, -0.46); m2.castShadow = true; l2.add(m2);
    box(l2, darkGlass, 0.05, 0.72, 0.46, 0.02, 1.7, -0.46, { cast: false });
    box(l2, M.metal, 0.08, 0.3, 0.06, 0.1, 1.08, -0.8, { cast: false });
    // EXIT 사인
    const sign = plane(g, new THREE.MeshBasicMaterial({ map: texExitSign }), 2.1, 0.72, x + 0.155, y + 2.98, 0, { ry: Math.PI / 2 });
    sign.castShadow = false;
    box(g, M.dark, 0.06, 0.82, 2.2, x + 0.11, y + 2.98, 0, { cast: false });
    // 바닥 매트
    box(g, M.green, 1.6, 0.02, 1.7, x + 1.0, y + 0.02, 0, { cast: false });
    const glow = new THREE.PointLight('#2dff9c', 0, 7, 2); glow.position.set(x + 1.2, y + 2.3, 0); glow.visible = false; g.add(glow);
    const spLocked = labelSprite('🔒 잠김', { size: 28, bg: 'rgba(185,28,28,.94)', pad: 14 });
    const spOpen = labelSprite('🏁 탈출!', { size: 28, bg: 'rgba(22,163,74,.95)', pad: 14 });
    [spLocked, spOpen].forEach((sp) => { sp.position.set(x + 0.6, y + 1.5, 0); sp.scale.multiplyScalar(0.85); g.add(sp); });
    spLocked.visible = true; spOpen.visible = false;
    const hit = new THREE.Mesh(unitBox, hitMat); hit.scale.set(0.7, 2.5, 2.3); hit.position.set(x + 0.5, y + 1.25, 0); hit.userData = { kind: 'exit' };
    g.add(hit); interactables.push(hit, m1, m2);
    exitView = { g, l1, l2, spLocked, spOpen, glow, sign, open: false, openT: 0 };
    updaters.push((dt) => {
      if (!exitView) return;
      exitView.openT += ((exitView.open ? 1 : 0) - exitView.openT) * Math.min(1, dt * 3.2);
      const a = exitView.openT * 1.35;
      exitView.l1.rotation.y = -a; exitView.l2.rotation.y = a;
      exitView.glow.visible = exitView.open;
      exitView.glow.intensity = exitView.open ? 16 + Math.sin(exitView.openT * 6) * 6 : 0;
    });
  }

  // ---------- 상태 API ----------
  function setDoorState(code, state) {
    const v = doorViews[code]; if (!v) return;
    v.state = state;
    v.target = (state === 'open' || state === 'done') ? 1.42 : 0;
    v.sprites.locked.visible = state === 'locked';
    v.sprites.key.visible = state === 'key';
    v.sprites.open.visible = state === 'open';
    v.sprites.done.visible = state === 'done';
  }
  function setTarget(code) {
    Object.values(doorViews).forEach((v) => { v.ring.visible = false; });
    if (code && doorViews[code]) doorViews[code].ring.visible = true;
  }
  function setStairsOpen(f, open) {
    const v = stairViews[f]; if (!v) return;
    v.open = !!open && f < 3;
    v.gateBar.visible = !v.open;
    v.spLocked.visible = !v.open;
    v.spOpen.visible = v.open;
    v.arrow.visible = v.open;
    v.glow.intensity = v.open ? 12 : 0;
    v.glow.visible = v.open;
  }
  function setExitOpen(open) {
    if (!exitView) return;
    exitView.open = !!open;
    exitView.spLocked.visible = !open;
    exitView.spOpen.visible = !!open;
  }

  // ---------- 애니메이션 ----------
  updaters.push((dt, t) => {
    Object.values(doorViews).forEach((v) => {
      v.pivot.rotation.y += (v.target - v.pivot.rotation.y) * Math.min(1, dt * 3.6);
      if (v.ring.visible) { const s = 1 + Math.sin(t * 3.2) * 0.1; v.ring.scale.set(s, s, 1); v.ring.material.opacity = 0.65 + Math.sin(t * 3.2) * 0.25; }
    });
  });

  function update(dt, t) { updaters.forEach((fn) => { try { fn(dt, t); } catch (e) { console.warn(e); } }); }

  // ---------- 레이캐스트 ----------
  const _ray = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  function pick(clientX, clientY, camera) {
    const rect = camera.userData?.domRect || { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _ray.setFromCamera(_ndc, camera);
    const hits = _ray.intersectObjects(interactables, false);
    for (const h of hits) {
      const ud = h.object.userData;
      if (ud && ud.kind) return { kind: ud.kind, code: ud.code, floor: ud.floor, point: h.point };
    }
    return null;
  }

  // 계단 경로 노드 (그래프용 좌표)
  function stairsPath(f) {
    const y = floorY(f);
    return {
      entry: new THREE.Vector3(13.15, y, 0.85),
      a: new THREE.Vector3(13.6, y, 0.9),
      b: new THREE.Vector3(16.8, y + 2.1, 0.9),
      c: new THREE.Vector3(17.3, y + 2.1, -0.8),
      d: new THREE.Vector3(13.6, y + 4.2, -0.8),
      top: new THREE.Vector3(12.55, y + 4.2, 0.05),
    };
  }

  return {
    group, layout, layoutByFloor, roomViews: doorViews, stairViews, exitView, seats,
    setDoorState, setTarget, setStairsOpen, setExitOpen, update, pick, stairsPath,
    floorRoomCount: (f) => (layoutByFloor[f] || []).length,
  };
}
