import * as THREE from 'three';
import { ILOVEYOU_LANGUAGES, FLIRTY_LINES } from './flirtyLines.js';

const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Computes a 3D point on a single parametric rose petal in local petal space,
 * then places it around the bloom axis according to layer t and bloom amount.
 */
function samplePetalPoint(u, v, layerT, index, bloom, target = new THREE.Vector3()) {
  const widthProfile =
    Math.sin(Math.PI * (0.08 + 0.78 * Math.pow(v, 0.56))) * (0.55 + 0.5 * v);
  const maxW = THREE.MathUtils.lerp(0.38, 1.08, Math.pow(layerT, 0.85));
  const maxH = THREE.MathUtils.lerp(0.95, 1.66, Math.pow(layerT, 0.72));

  const x = u * widthProfile * maxW;

  const roundedCrown = 0.15 * u * u * Math.pow(v, 2.2);
  const yLocal = (v - roundedCrown) * maxH;

  const cup = -0.34 * (1 - u * u) * Math.sin(Math.PI * v) * (0.65 + 0.55 * layerT);
  const lipThreshold = Math.max(0, v - 0.64) / 0.36;
  const lipCurl =
    0.34 * Math.pow(lipThreshold, 2.1) * (0.55 + 0.45 * u * u) * (0.4 + 0.85 * bloom);
  const ripple = 0.022 * Math.sin(u * 3.4 + index * 1.17) * v * v;
  const zLocal = cup + lipCurl + ripple;

  const baseTilt = THREE.MathUtils.lerp(0.16, 0.92, Math.pow(layerT, 0.95));
  const tilt = baseTilt * THREE.MathUtils.lerp(0.42, 1.15, bloom);

  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  const yTilted = yLocal * cosT - zLocal * sinT;
  const zTilted = yLocal * sinT + zLocal * cosT;

  const radialOffset = THREE.MathUtils.lerp(0.06, 0.36, layerT) * (0.65 + 0.4 * bloom);
  const yOffset = THREE.MathUtils.lerp(0.28, -0.06, layerT);

  const px = x;
  const py = yTilted + yOffset;
  const pz = zTilted + radialOffset;

  const angle = index * GOLDEN_ANGLE;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  target.set(px * cosA + pz * sinA, py, -px * sinA + pz * cosA);
  return target;
}

/**
 * Generates a 1024x1024 transparent canvas texture filled with repeated
 * "I love you" phrases in many languages, forming the visual fabric of each petal.
 */
function createMultilingualPetalTexture(variantIndex, palette, featuredPhrase = null) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Subtle dark-rose petal veil so foreground petals remain crisp when overlapping
  const veilGrad = ctx.createLinearGradient(0, 0, 0, size);
  veilGrad.addColorStop(0.0, 'rgba(32, 6, 18, 0.36)');
  veilGrad.addColorStop(0.6, 'rgba(18, 4, 10, 0.48)');
  veilGrad.addColorStop(1.0, 'rgba(8, 2, 6, 0.62)');
  ctx.fillStyle = veilGrad;
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  if (featuredPhrase) {
    grad.addColorStop(0.0, palette.highlight);
    grad.addColorStop(0.35, palette.petalRim);
    grad.addColorStop(0.72, palette.petalOuter);
    grad.addColorStop(1.0, palette.petalInner);
  } else {
    grad.addColorStop(0.0, palette.petalRim);
    grad.addColorStop(0.42, palette.petalOuter);
    grad.addColorStop(1.0, palette.petalInner);
  }

  const fontStack =
    '"Georgia", "Hiragino Mincho ProN", "Apple SD Gothic Neo", "PingFang SC", "Kohinoor Devanagari", "Geeza Pro", "Segoe UI", system-ui, sans-serif';

  const rows = 16;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1); // 0 at top rim, 1 at petal base
    const y = 46 + t * (size - 102);
    const fontSize = Math.round(THREE.MathUtils.lerp(44, 28, t));
    const isItalic = r % 2 === 0;
    ctx.font = `${isItalic ? 'italic ' : ''}700 ${fontSize}px ${fontStack}`;

    // Build a dense repeating line of "I love you" across different languages
    const segments = [];
    for (let k = 0; k < 6; k++) {
      const idx = (variantIndex * 5 + r * 3 + k) % ILOVEYOU_LANGUAGES.length;
      segments.push(ILOVEYOU_LANGUAGES[idx].phrase);
    }
    if (featuredPhrase && r <= 3) {
      segments[1] = featuredPhrase;
      segments[4] = featuredPhrase;
    }
    const rowText = segments.join('  ·  ');

    // Fade opacity gently near the deep base while keeping upper petal crisp
    const rowAlpha = THREE.MathUtils.lerp(1.0, 0.54, Math.pow(t, 1.35));
    ctx.save();
    ctx.globalAlpha = rowAlpha;
    ctx.fillStyle = grad;
    ctx.shadowColor = featuredPhrase ? palette.highlight : palette.petalOuter;
    ctx.shadowBlur = featuredPhrase ? 10 : 6;

    const shiftX = (r % 2 === 0 ? -1 : 1) * ((r * 29) % 70);
    ctx.fillText(rowText, size / 2 + shiftX, y);

    // Ultra-delicate horizontal calligraphy rule line under alternating rows
    if (r % 2 === 0) {
      ctx.globalAlpha = rowAlpha * 0.28;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(24, y + fontSize * 0.62);
      ctx.lineTo(size - 24, y + fontSize * 0.62);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Soft side/bottom alpha feathering so text merges gracefully with the rim line
  ctx.globalCompositeOperation = 'destination-in';
  const maskGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.42,
    size * 0.14,
    size * 0.5,
    size * 0.48,
    size * 0.55,
  );
  maskGrad.addColorStop(0.0, 'rgba(255,255,255,1)');
  maskGrad.addColorStop(0.78, 'rgba(255,255,255,0.92)');
  maskGrad.addColorStop(1.0, 'rgba(255,255,255,0.22)');
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a Line geometry with smooth per-vertex color interpolation.
 */
function createGradientLine(points, colorAtT, material) {
  const count = points.length;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const p = points[i];
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;

    const t = count > 1 ? i / (count - 1) : 0;
    colorAtT(t, tmpColor);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Line(geometry, material);
}

/**
 * Creates a complete 3D Rose constructed from repeated multilingual "I love you"
 * calligraphy woven across all 28 petals, paired with delicate glowing contour lines,
 * stem, sepals, thorns, and veined leaves.
 */
export function buildLineRose(palette, initialBloom = 0.72) {
  const root = new THREE.Group();

  const rimLineMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const ribLineMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const highlightLineMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const stemLineMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cInner = new THREE.Color(palette.petalInner);
  const cOuter = new THREE.Color(palette.petalOuter);
  const cRim = new THREE.Color(palette.petalRim);
  const cHighlight = new THREE.Color(palette.highlight);
  const cStem = new THREE.Color(palette.stem);
  const cStemGlow = new THREE.Color(palette.stemGlow);

  // Create 6 multilingual "I love you" petal texture variants + 1 active highlight texture
  const variantCount = 6;
  let petalTextures = Array.from({ length: variantCount }, (_, v) =>
    createMultilingualPetalTexture(v, palette),
  );
  let activeTexture = createMultilingualPetalTexture(
    0,
    palette,
    FLIRTY_LINES[0].lovePhrase,
  );

  const outerMaterials = petalTextures.map(
    (tex) =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.96,
        side: THREE.FrontSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
  );

  const innerMaterials = petalTextures.map(
    (tex) =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.62,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
  );

  const activeOuterMat = new THREE.MeshBasicMaterial({
    map: activeTexture,
    transparent: true,
    opacity: 1.0,
    side: THREE.FrontSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const activeInnerMat = new THREE.MeshBasicMaterial({
    map: activeTexture,
    transparent: true,
    opacity: 0.78,
    side: THREE.BackSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const bloomGroup = new THREE.Group();
  bloomGroup.position.y = 0.68;
  root.add(bloomGroup);

  const petalCount = 28;
  const petals = [];
  const interactiveMeshes = [];

  const uSegs = 14;
  const vSegs = 16;

  for (let i = 0; i < petalCount; i++) {
    const layerT = i / (petalCount - 1);
    const variantIdx = i % variantCount;
    const petalGroup = new THREE.Group();
    petalGroup.userData = { index: i, layerT, variantIdx };
    bloomGroup.add(petalGroup);

    // 1. Text-woven curved petal surface (outer FrontSide + inner BackSide with flipped U)
    const vertCount = (uSegs + 1) * (vSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvsOuter = new Float32Array(vertCount * 2);
    const uvsInner = new Float32Array(vertCount * 2);
    const indices = [];

    const tmpPt = new THREE.Vector3();
    let ptr = 0;
    let uvPtr = 0;
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = -1 + (2 * iu) / uSegs;
        samplePetalPoint(u, v, layerT, i, initialBloom, tmpPt);
        positions[ptr] = tmpPt.x;
        positions[ptr + 1] = tmpPt.y;
        positions[ptr + 2] = tmpPt.z;
        ptr += 3;

        const uNorm = (u + 1) * 0.5;
        uvsOuter[uvPtr] = uNorm;
        uvsOuter[uvPtr + 1] = v;
        uvsInner[uvPtr] = 1 - uNorm;
        uvsInner[uvPtr + 1] = v;
        uvPtr += 2;
      }
    }

    for (let iv = 0; iv < vSegs; iv++) {
      for (let iu = 0; iu < uSegs; iu++) {
        const bl = iv * (uSegs + 1) + iu;
        const br = bl + 1;
        const tl = bl + (uSegs + 1);
        const tr = tl + 1;
        indices.push(bl, br, tl, br, tr, tl);
      }
    }

    const posAttr = new THREE.BufferAttribute(positions, 3);
    const outerGeo = new THREE.BufferGeometry();
    outerGeo.setAttribute('position', posAttr);
    outerGeo.setAttribute('uv', new THREE.BufferAttribute(uvsOuter, 2));
    outerGeo.setIndex(indices);

    const innerGeo = new THREE.BufferGeometry();
    innerGeo.setAttribute('position', posAttr);
    innerGeo.setAttribute('uv', new THREE.BufferAttribute(uvsInner, 2));
    innerGeo.setIndex(indices);

    const outerMesh = new THREE.Mesh(outerGeo, outerMaterials[variantIdx]);
    const innerMesh = new THREE.Mesh(innerGeo, innerMaterials[variantIdx]);
    innerMesh.renderOrder = i * 2;
    outerMesh.renderOrder = i * 2 + 1;
    petalGroup.add(outerMesh, innerMesh);

    // 2. Delicate glowing perimeter & sparse ribs to keep line-art silhouette sharp
    const lineEntries = [];
    const vSamples = 20;
    const uSamples = 18;

    const rimSampler = (bloom) => {
      const pts = [];
      for (let s = 0; s <= vSamples; s++) {
        pts.push(samplePetalPoint(-1, s / vSamples, layerT, i, bloom));
      }
      for (let s = 1; s < uSamples; s++) {
        const u = -1 + (2 * s) / uSamples;
        pts.push(samplePetalPoint(u, 1, layerT, i, bloom));
      }
      for (let s = vSamples; s >= 0; s--) {
        pts.push(samplePetalPoint(1, s / vSamples, layerT, i, bloom));
      }
      return pts;
    };

    const rimLine = createGradientLine(
      rimSampler(initialBloom),
      (t, out) => {
        const edgeGlow = Math.sin(Math.PI * t);
        out
          .copy(cInner)
          .lerp(cOuter, 0.45 + 0.55 * layerT)
          .lerp(cRim, Math.pow(edgeGlow, 1.5) * 0.95);
      },
      rimLineMaterial,
    );
    petalGroup.add(rimLine);
    lineEntries.push({ line: rimLine, kind: 'rim', sample: rimSampler });

    for (const uVal of [-0.52, 0, 0.52]) {
      const ribSampler = (bloom) => {
        const pts = [];
        for (let s = 0; s <= vSamples; s++) {
          pts.push(samplePetalPoint(uVal, s / vSamples, layerT, i, bloom));
        }
        return pts;
      };
      const ribLine = createGradientLine(
        ribSampler(initialBloom),
        (t, out) => {
          out
            .copy(cInner)
            .lerp(cOuter, t * (0.65 + 0.35 * layerT))
            .lerp(cRim, Math.pow(t, 2.4) * 0.6);
        },
        ribLineMaterial,
      );
      petalGroup.add(ribLine);
      lineEntries.push({ line: ribLine, kind: 'rib', sample: ribSampler });
    }

    // 3. Interactive glowing diamond marker & tap proxy on the outer 12 story petals
    let hitProxy = null;
    let nodeMarker = null;
    if (i >= petalCount - 12) {
      const lineIdx = i - (petalCount - 12);
      const anchor = samplePetalPoint(0, 0.88, layerT, i, initialBloom);

      const dSize = 0.044;
      const diamondGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, dSize, 0),
        new THREE.Vector3(dSize, 0, 0),
        new THREE.Vector3(0, -dSize, 0),
        new THREE.Vector3(-dSize, 0, 0),
        new THREE.Vector3(0, dSize, 0),
      ]);
      const diamondMat = new THREE.LineBasicMaterial({
        color: palette.highlight,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
      });
      nodeMarker = new THREE.Line(diamondGeo, diamondMat);
      nodeMarker.position.copy(anchor);
      petalGroup.add(nodeMarker);

      hitProxy = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitProxy.position.copy(samplePetalPoint(0, 0.7, layerT, i, initialBloom));
      hitProxy.userData = { petalIndex: i, lineIndex: lineIdx };
      petalGroup.add(hitProxy);
      interactiveMeshes.push(hitProxy);
    }

    petals.push({
      index: i,
      layerT,
      variantIdx,
      group: petalGroup,
      outerMesh,
      innerMesh,
      posAttr,
      lineEntries,
      nodeMarker,
      hitProxy,
      isHighlighted: false,
    });
  }

  // --- Calyx Sepals ---
  const sepalGroup = new THREE.Group();
  bloomGroup.add(sepalGroup);
  for (let s = 0; s < 5; s++) {
    const angle = (s / 5) * Math.PI * 2 + 0.3;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const toWorld = (x, y, z) =>
      new THREE.Vector3(x * cosA + z * sinA, y, -x * sinA + z * cosA);

    const sepalSteps = 14;
    const leftPts = [];
    const rightPts = [];
    const midPts = [];
    for (let k = 0; k <= sepalSteps; k++) {
      const t = k / sepalSteps;
      const w = 0.14 * Math.sin(Math.PI * Math.pow(t, 0.65)) * (1 - t * 0.45);
      const r = 0.14 + t * 0.68;
      const y = -0.12 - Math.pow(t, 1.55) * 0.38 + Math.sin(t * Math.PI) * 0.06;
      leftPts.push(toWorld(-w, y, r));
      rightPts.push(toWorld(w, y, r));
      midPts.push(toWorld(0, y + 0.015, r));
    }
    sepalGroup.add(
      createGradientLine(
        [...leftPts, ...rightPts.slice().reverse()],
        (t, out) => out.copy(cStem).lerp(cStemGlow, Math.sin(Math.PI * t) * 0.7),
        stemLineMaterial,
      ),
    );
    sepalGroup.add(
      createGradientLine(
        midPts,
        (t, out) => out.copy(cStem).lerp(cStemGlow, t * 0.85),
        stemLineMaterial,
      ),
    );
  }

  // --- Curved Stem made of longitudinal spline lines, ring contours, thorns & leaves ---
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.56, 0),
    new THREE.Vector3(0.06, -0.15, 0.04),
    new THREE.Vector3(-0.07, -1.05, -0.05),
    new THREE.Vector3(0.04, -1.95, 0.06),
    new THREE.Vector3(0.0, -2.75, 0.0),
  ]);

  const stemGroup = new THREE.Group();
  root.add(stemGroup);

  const stemStrands = 7;
  const stemSegs = 40;
  const stemFrames = stemCurve.computeFrenetFrames(stemSegs, false);

  for (let st = 0; st < stemStrands; st++) {
    const phi = (st / stemStrands) * Math.PI * 2;
    const pts = [];
    for (let k = 0; k <= stemSegs; k++) {
      const u = k / stemSegs;
      const center = stemCurve.getPointAt(u);
      const radius = THREE.MathUtils.lerp(0.078, 0.048, u);
      const n = stemFrames.normals[k];
      const b = stemFrames.binormals[k];
      const twist = phi + u * 0.85;
      const offset = new THREE.Vector3()
        .addScaledVector(n, Math.cos(twist) * radius)
        .addScaledVector(b, Math.sin(twist) * radius);
      pts.push(center.clone().add(offset));
    }
    stemGroup.add(
      createGradientLine(
        pts,
        (t, out) => out.copy(cStem).lerp(cStemGlow, (1 - t) * 0.55),
        stemLineMaterial,
      ),
    );
  }

  for (let r = 2; r < stemSegs; r += 5) {
    const u = r / stemSegs;
    const center = stemCurve.getPointAt(u);
    const radius = THREE.MathUtils.lerp(0.078, 0.048, u) * 1.04;
    const n = stemFrames.normals[r];
    const b = stemFrames.binormals[r];
    const ringPts = [];
    for (let s = 0; s <= 16; s++) {
      const a = (s / 16) * Math.PI * 2;
      ringPts.push(
        center
          .clone()
          .addScaledVector(n, Math.cos(a) * radius)
          .addScaledVector(b, Math.sin(a) * radius),
      );
    }
    stemGroup.add(
      createGradientLine(
        ringPts,
        (_t, out) => out.copy(cStemGlow).lerp(cStem, 0.4),
        stemLineMaterial,
      ),
    );
  }

  const thornSpecs = [
    { u: 0.24, angle: 0.6 },
    { u: 0.48, angle: 2.7 },
    { u: 0.72, angle: 4.5 },
  ];
  for (const thorn of thornSpecs) {
    const base = stemCurve.getPointAt(thorn.u);
    const dir = new THREE.Vector3(Math.cos(thorn.angle), 0.32, Math.sin(thorn.angle)).normalize();
    const side = new THREE.Vector3(-Math.sin(thorn.angle), 0, Math.cos(thorn.angle));
    const tip = base.clone().addScaledVector(dir, 0.22);
    const topBase = base.clone().add(new THREE.Vector3(0, 0.07, 0)).addScaledVector(dir, 0.04);
    const botBase = base.clone().add(new THREE.Vector3(0, -0.07, 0)).addScaledVector(dir, 0.04);
    const leftBase = base.clone().addScaledVector(side, 0.035).addScaledVector(dir, 0.04);
    const rightBase = base.clone().addScaledVector(side, -0.035).addScaledVector(dir, 0.04);

    for (const seg of [
      [topBase, tip, botBase],
      [leftBase, tip, rightBase],
    ]) {
      stemGroup.add(
        createGradientLine(
          seg,
          (t, out) => out.copy(cStem).lerp(cOuter, Math.sin(Math.PI * t) * 0.75),
          stemLineMaterial,
        ),
      );
    }
  }

  function addRoseLeaf(uAttach, yaw, scale, pitch) {
    const origin = stemCurve.getPointAt(uAttach);
    const leafGroup = new THREE.Group();
    leafGroup.position.copy(origin);
    leafGroup.rotation.set(pitch, yaw, 0);
    leafGroup.scale.setScalar(scale);
    stemGroup.add(leafGroup);

    leafGroup.add(
      createGradientLine(
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.06, 0.28)],
        (t, out) => out.copy(cStem).lerp(cStemGlow, t * 0.6),
        stemLineMaterial,
      ),
    );

    const buildLeaflet = (offset, rotY, len, width) => {
      const g = new THREE.Group();
      g.position.copy(offset);
      g.rotation.y = rotY;
      leafGroup.add(g);

      const steps = 18;
      const left = [];
      const right = [];
      const mid = [];
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const serration = k > 1 && k < steps ? (k % 2 === 0 ? 0.025 : -0.01) : 0;
        const w = width * Math.sin(Math.PI * Math.pow(t, 0.72)) + serration;
        const z = t * len;
        const y = Math.sin(t * Math.PI) * 0.06 - t * t * 0.05;
        left.push(new THREE.Vector3(-w, y + w * 0.14, z));
        right.push(new THREE.Vector3(w, y + w * 0.14, z));
        mid.push(new THREE.Vector3(0, y, z));
      }
      g.add(
        createGradientLine(
          [...left, ...right.slice().reverse()],
          (t, out) => out.copy(cStem).lerp(cStemGlow, Math.sin(Math.PI * t) * 0.85),
          stemLineMaterial,
        ),
      );
      g.add(
        createGradientLine(
          mid,
          (t, out) => out.copy(cStemGlow).lerp(cStem, t * 0.35),
          stemLineMaterial,
        ),
      );

      for (const vFrac of [0.22, 0.4, 0.58, 0.76]) {
        const w = width * Math.sin(Math.PI * Math.pow(vFrac, 0.72)) * 0.92;
        const z0 = vFrac * len;
        const z1 = Math.min(len * 0.96, (vFrac + 0.12) * len);
        const y0 = Math.sin(vFrac * Math.PI) * 0.06 - vFrac * vFrac * 0.05;
        const y1 = y0 + w * 0.14;
        g.add(
          createGradientLine(
            [new THREE.Vector3(-w, y1, z1), new THREE.Vector3(0, y0, z0), new THREE.Vector3(w, y1, z1)],
            (t, out) => out.copy(cStemGlow).lerp(cStem, Math.abs(t - 0.5) * 1.2),
            stemLineMaterial,
          ),
        );
      }
    };

    buildLeaflet(new THREE.Vector3(0, 0.06, 0.28), 0, 0.86, 0.29);
    buildLeaflet(new THREE.Vector3(-0.04, 0.05, 0.22), 0.78, 0.56, 0.2);
    buildLeaflet(new THREE.Vector3(0.04, 0.05, 0.22), -0.78, 0.56, 0.2);
  }

  addRoseLeaf(0.32, 0.9, 0.92, -0.22);
  addRoseLeaf(0.58, -2.1, 0.85, -0.18);

  let currentPaletteRef = palette;
  let currentStoryIndex = 0;

  /**
   * Updates both petal text-mesh vertices and contour line vertices smoothly with bloom.
   */
  function setBloom(bloom) {
    const tmpPt = new THREE.Vector3();
    for (const petal of petals) {
      let ptr = 0;
      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        for (let iu = 0; iu <= uSegs; iu++) {
          const u = -1 + (2 * iu) / uSegs;
          samplePetalPoint(u, v, petal.layerT, petal.index, bloom, tmpPt);
          petal.posAttr.setXYZ(ptr, tmpPt.x, tmpPt.y, tmpPt.z);
          ptr++;
        }
      }
      petal.posAttr.needsUpdate = true;

      for (const entry of petal.lineEntries) {
        const pts = entry.sample(bloom);
        const linePos = entry.line.geometry.getAttribute('position');
        for (let k = 0; k < pts.length; k++) {
          linePos.setXYZ(k, pts[k].x, pts[k].y, pts[k].z);
        }
        linePos.needsUpdate = true;
      }

      if (petal.nodeMarker) {
        petal.nodeMarker.position.copy(
          samplePetalPoint(0, 0.88, petal.layerT, petal.index, bloom),
        );
      }
      if (petal.hitProxy) {
        petal.hitProxy.position.copy(
          samplePetalPoint(0, 0.7, petal.layerT, petal.index, bloom),
        );
      }
    }
  }

  /**
   * Highlights a specific story petal (0..11) and emphasizes its featured language.
   */
  function setActiveStoryPetal(storyIndex) {
    currentStoryIndex = storyIndex;
    const targetPetalIndex = petalCount - 12 + storyIndex;
    const phrase = FLIRTY_LINES[storyIndex]?.lovePhrase || 'I love you';

    const oldActiveTex = activeTexture;
    activeTexture = createMultilingualPetalTexture(storyIndex, currentPaletteRef, phrase);
    activeOuterMat.map = activeTexture;
    activeInnerMat.map = activeTexture;
    activeOuterMat.needsUpdate = true;
    activeInnerMat.needsUpdate = true;
    if (oldActiveTex) oldActiveTex.dispose();

    for (const petal of petals) {
      const active = petal.index === targetPetalIndex;
      petal.isHighlighted = active;

      petal.outerMesh.material = active ? activeOuterMat : outerMaterials[petal.variantIdx];
      petal.innerMesh.material = active ? activeInnerMat : innerMaterials[petal.variantIdx];

      for (const entry of petal.lineEntries) {
        entry.line.material = active
          ? highlightLineMaterial
          : entry.kind === 'rim'
            ? rimLineMaterial
            : ribLineMaterial;

        const colors = entry.line.geometry.getAttribute('color');
        const count = colors.count;
        const tmp = new THREE.Color();
        for (let k = 0; k < count; k++) {
          const t = count > 1 ? k / (count - 1) : 0;
          if (active) {
            tmp.copy(cRim).lerp(cHighlight, 0.55 + 0.45 * Math.sin(Math.PI * t));
          } else if (entry.kind === 'rim') {
            const edgeGlow = Math.sin(Math.PI * t);
            tmp
              .copy(cInner)
              .lerp(cOuter, 0.45 + 0.55 * petal.layerT)
              .lerp(cRim, Math.pow(edgeGlow, 1.5) * 0.95);
          } else {
            tmp
              .copy(cInner)
              .lerp(cOuter, t * (0.65 + 0.35 * petal.layerT))
              .lerp(cRim, Math.pow(t, 2.4) * 0.6);
          }
          colors.setXYZ(k, tmp.r, tmp.g, tmp.b);
        }
        colors.needsUpdate = true;
      }

      if (petal.nodeMarker) {
        petal.nodeMarker.scale.setScalar(active ? 1.85 : 1.0);
        petal.nodeMarker.material.opacity = active ? 1.0 : 0.78;
      }
    }
  }

  function applyPalette(nextPalette) {
    currentPaletteRef = nextPalette;
    cInner.set(nextPalette.petalInner);
    cOuter.set(nextPalette.petalOuter);
    cRim.set(nextPalette.petalRim);
    cHighlight.set(nextPalette.highlight);
    cStem.set(nextPalette.stem);
    cStemGlow.set(nextPalette.stemGlow);

    const oldTextures = petalTextures;
    petalTextures = Array.from({ length: variantCount }, (_, v) =>
      createMultilingualPetalTexture(v, nextPalette),
    );
    for (let v = 0; v < variantCount; v++) {
      outerMaterials[v].map = petalTextures[v];
      innerMaterials[v].map = petalTextures[v];
      outerMaterials[v].needsUpdate = true;
      innerMaterials[v].needsUpdate = true;
      if (oldTextures[v]) oldTextures[v].dispose();
    }

    for (const p of petals) {
      if (p.nodeMarker) {
        p.nodeMarker.material.color.set(nextPalette.highlight);
      }
    }

    setActiveStoryPetal(currentStoryIndex);
  }

  function getStoryPetalWorldFocus(storyIndex, bloom) {
    const petalIndex = petalCount - 12 + storyIndex;
    const layerT = petalIndex / (petalCount - 1);
    const localPoint = samplePetalPoint(0, 0.72, layerT, petalIndex, bloom);
    const worldPoint = localPoint.clone();
    bloomGroup.localToWorld(worldPoint);

    // Outward normal direction from bloom center to petal face
    const outward = new THREE.Vector3(localPoint.x, 0.28, localPoint.z).normalize();
    outward.applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    return { target: worldPoint, outward };
  }

  return {
    root,
    bloomGroup,
    petals,
    interactiveMeshes,
    setBloom,
    setActiveStoryPetal,
    applyPalette,
    getStoryPetalWorldFocus,
  };
}
