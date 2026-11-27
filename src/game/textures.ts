import * as THREE from 'three';

export interface ProceduralTextureSet {
  terrainAlbedo: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  shingle: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 8));

  // 1. Subtle neutral grass/earth micro-grain albedo (multiplied with vertexColors)
  const [tColCanvas, tColCtx] = makeCanvas(256, 256);
  tColCtx.fillStyle = '#e7e8e2';
  tColCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 212 + Math.floor(Math.random() * 38);
    tColCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade - 4})`;
    tColCtx.fillRect(x, y, 2 + Math.random() * 2, 1 + Math.random() * 3);
  }
  const terrainAlbedo = finalizeTexture(tColCanvas, true, aniso, true);

  // 2. Terrain bump map (linear)
  const [tBumpCanvas, tBumpCtx] = makeCanvas(256, 256);
  tBumpCtx.fillStyle = '#808080';
  tBumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 90 + Math.floor(Math.random() * 80);
    tBumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    tBumpCtx.fillRect(x, y, 3, 3);
  }
  const terrainBump = finalizeTexture(tBumpCanvas, false, aniso, true);

  // 3. Timber plank texture
  const [wCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#9a6f47';
  wCtx.fillRect(0, 0, 256, 256);
  const plankCount = 6;
  const plankH = 256 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const py = p * plankH;
    const toneShift = (p % 3 - 1) * 10;
    wCtx.fillStyle = `rgb(${154 + toneShift}, ${111 + toneShift}, ${71 + toneShift})`;
    wCtx.fillRect(0, py + 1, 256, plankH - 2);
    // Grain streaks
    for (let g = 0; g < 18; g++) {
      wCtx.fillStyle = `rgba(62, 39, 20, ${0.06 + Math.random() * 0.08})`;
      wCtx.fillRect(0, py + 2 + Math.random() * (plankH - 4), 256, 1.5);
    }
    // Seam line
    wCtx.fillStyle = 'rgba(42, 26, 14, 0.55)';
    wCtx.fillRect(0, py, 256, 2);
  }
  const woodPlank = finalizeTexture(wCanvas, true, aniso, true);

  // 4. Tree bark texture
  const [bCanvas, bCtx] = makeCanvas(128, 256);
  bCtx.fillStyle = '#5a4332';
  bCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 256;
    const w = 2 + Math.random() * 4;
    const h = 16 + Math.random() * 44;
    bCtx.fillStyle = Math.random() > 0.45 ? 'rgba(38,26,18,0.42)' : 'rgba(110,85,62,0.28)';
    bCtx.fillRect(x, y, w, h);
  }
  const bark = finalizeTexture(bCanvas, true, aniso, true);

  // 5. Stone masonry texture
  const [sCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#686b6d';
  sCtx.fillRect(0, 0, 256, 256);
  const rows = 6;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 28;
    let cx = -offset;
    while (cx < 256) {
      const bw = 42 + Math.floor(Math.random() * 24);
      const v = 122 + Math.floor(Math.random() * 34);
      sCtx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 2})`;
      sCtx.fillRect(cx + 2, r * rowH + 2, bw - 4, rowH - 4);
      sCtx.fillStyle = 'rgba(255,255,255,0.08)';
      sCtx.fillRect(cx + 2, r * rowH + 2, bw - 4, 4);
      cx += bw;
    }
  }
  const stone = finalizeTexture(sCanvas, true, aniso, true);

  // 6. Roof shingle texture
  const [shCanvas, shCtx] = makeCanvas(256, 256);
  shCtx.fillStyle = '#6f4232';
  shCtx.fillRect(0, 0, 256, 256);
  const sRows = 8;
  const sRowH = 256 / sRows;
  for (let r = 0; r < sRows; r++) {
    const offset = (r % 2) * 16;
    for (let x = -offset; x < 256; x += 32) {
      const shift = Math.floor(Math.random() * 22) - 11;
      shCtx.fillStyle = `rgb(${118 + shift}, ${69 + shift}, ${52 + shift})`;
      shCtx.fillRect(x + 1, r * sRowH + 1, 30, sRowH - 2);
      shCtx.fillStyle = 'rgba(35,18,12,0.45)';
      shCtx.fillRect(x, (r + 1) * sRowH - 2, 32, 2);
    }
  }
  const shingle = finalizeTexture(shCanvas, true, aniso, true);

  // 7. Soft radial contact shadow decal
  const [csCanvas, csCtx] = makeCanvas(128, 128);
  const grad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(10, 14, 11, 0.56)');
  grad.addColorStop(0.55, 'rgba(10, 14, 11, 0.24)');
  grad.addColorStop(1, 'rgba(10, 14, 11, 0.0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(csCanvas, false, 1, false);

  return {
    terrainAlbedo,
    terrainBump,
    woodPlank,
    bark,
    stone,
    shingle,
    contactShadow,
    dispose: () => {
      terrainAlbedo.dispose();
      terrainBump.dispose();
      woodPlank.dispose();
      bark.dispose();
      stone.dispose();
      shingle.dispose();
      contactShadow.dispose();
    },
  };
}
