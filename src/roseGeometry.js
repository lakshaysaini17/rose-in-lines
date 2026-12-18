import * as THREE from 'three';

const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Computes a 3D point on a single parametric rose petal in local petal space,
 * then places it around the bloom axis according to layer t and bloom amount.
 */
function samplePetalPoint(u, v, layerT, index, bloom, target = new THREE.Vector3()) {
  // Rounded, slightly heart-shouldered petal width profile
  const widthProfile = Math.sin(Math.PI * Math.pow(v, 0.58)) * (0.48 + 0.62 * v);
  const maxW = THREE.MathUtils.lerp(0.36, 1.08, Math.pow(layerT, 0.85));
  const maxH = THREE.MathUtils.lerp(0.92, 1.62, Math.pow(layerT, 0.72));

  const x = u * widthProfile * maxW;

  // Gentle organic top rim contour
  const rimDip = 0.08 * Math.pow(v, 3) * (1 - 0.8 * u * u);
  const yLocal = (v - rimDip) * maxH;

  // Cupping inward around center + signature outward petal-lip curl near the top
  const cup = -0.34 * (1 - u * u) * Math.sin(Math.PI * v) * (0.65 + 0.55 * layerT);
  const lipThreshold = Math.max(0, v - 0.64) / 0.36;
  const lipCurl = 0.34 * Math.pow(lipThreshold, 2.1) * (0.55 + 0.45 * u * u) * (0.4 + 0.85 * bloom);
  const ripple = 0.024 * Math.sin(u * 3.4 + index * 1.17) * v * v;
  const zLocal = cup + lipCurl + ripple;

  // Tilt angle from bud center: inner petals stay tightly upright, outer unfurl with bloom
  const baseTilt = THREE.MathUtils.lerp(0.16, 0.92, Math.pow(layerT, 0.95));
  const tilt = baseTilt * THREE.MathUtils.lerp(0.42, 1.15, bloom);

  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  // Rotate local (x, yLocal, zLocal) outward around X so petal opens radially along +Z
  const yTilted = yLocal * cosT - zLocal * sinT;
  const zTilted = yLocal * sinT + zLocal * cosT;

  // Radial offset & slight vertical stepping down for outer petals
  const radialOffset = THREE.MathUtils.lerp(0.06, 0.36, layerT) * (0.65 + 0.4 * bloom);
  const yOffset = THREE.MathUtils.lerp(0.28, -0.06, layerT);

  const px = x;
  const py = yTilted + yOffset;
  const pz = zTilted + radialOffset;

  // Rotate around bloom Y-axis by golden angle
  const angle = index * GOLDEN_ANGLE;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  target.set(
    px * cosA + pz * sinA,
    py,
    -px * sinA + pz * cosA,
  );
  return target;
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
 * Creates a complete 3D Rose constructed entirely out of luminous lines:
 * - 28 phyllotaxis petals (outline + longitudinal veins + cross-contour arcs)
 * - 5 calyx sepals
 * - Curved multi-strand line stem with ring contours and thorns
 * - 3 serrated veined rose leaves
 */
export function buildLineRose(palette, initialBloom = 0.72) {
  const root = new THREE.Group();

  const lineMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const highlightMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cInner = new THREE.Color(palette.petalInner);
  const cOuter = new THREE.Color(palette.petalOuter);
  const cRim = new THREE.Color(palette.petalRim);
  const cHighlight = new THREE.Color(palette.highlight);
  const cStem = new THREE.Color(palette.stem);
  const cStemGlow = new THREE.Color(palette.stemGlow);

  const bloomGroup = new THREE.Group();
  bloomGroup.position.y = 0.68;
  root.add(bloomGroup);

  const petalCount = 28;
  const petals = [];
  const interactiveMeshes = [];

  for (let i = 0; i < petalCount; i++) {
    const layerT = i / (petalCount - 1);
    const petalGroup = new THREE.Group();
    petalGroup.userData = { index: i, layerT };
    bloomGroup.add(petalGroup);

    const lineEntries = [];
    const uRibs = [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78];
    const vContours = [0.22, 0.38, 0.54, 0.7, 0.84, 0.95];
    const vSamples = 20;
    const uSamples = 18;

    // 1. Outer rim perimeter (left edge -> top -> right edge)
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

    const rimPts = rimSampler(initialBloom);
    const rimLine = createGradientLine(
      rimPts,
      (t, out) => {
        // Brightest along the top curled edge (around t=0.5)
        const edgeGlow = Math.sin(Math.PI * t);
        out.copy(cInner).lerp(cOuter, 0.45 + 0.55 * layerT).lerp(cRim, Math.pow(edgeGlow, 1.5) * 0.95);
      },
      lineMaterial,
    );
    petalGroup.add(rimLine);
    lineEntries.push({
      line: rimLine,
      kind: 'rim',
      sample: rimSampler,
    });

    // 2. Longitudinal radial ribs
    for (const uVal of uRibs) {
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
          out.copy(cInner).lerp(cOuter, t * (0.65 + 0.35 * layerT)).lerp(cRim, Math.pow(t, 2.4) * 0.6);
        },
        lineMaterial,
      );
      petalGroup.add(ribLine);
      lineEntries.push({
        line: ribLine,
        kind: 'rib',
        sample: ribSampler,
      });
    }

    // 3. Latitudinal cross-contour arcs
    for (const vVal of vContours) {
      const arcSampler = (bloom) => {
        const pts = [];
        for (let s = 0; s <= uSamples; s++) {
          const u = -1 + (2 * s) / uSamples;
          pts.push(samplePetalPoint(u, vVal, layerT, i, bloom));
        }
        return pts;
      };
      const arcLine = createGradientLine(
        arcSampler(initialBloom),
        (t, out) => {
          const centerFade = 0.5 + 0.5 * Math.sin(Math.PI * t);
          out
            .copy(cInner)
            .lerp(cOuter, vVal * 0.85)
            .lerp(cRim, Math.pow(vVal, 2.2) * 0.65 * centerFade);
        },
        lineMaterial,
      );
      petalGroup.add(arcLine);
      lineEntries.push({
        line: arcLine,
        kind: 'arc',
        vVal,
        sample: arcSampler,
      });
    }

    // Invisible lightweight hit proxy near petal upper center for tap/click on outer 12 petals
    let hitProxy = null;
    let nodeMarker = null;
    if (i >= petalCount - 12) {
      const lineIdx = i - (petalCount - 12);
      const anchor = samplePetalPoint(0, 0.86, layerT, i, initialBloom);

      // Tiny glowing diamond line marker on the 12 story petals
      const dSize = 0.042;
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
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
      });
      nodeMarker = new THREE.Line(diamondGeo, diamondMat);
      nodeMarker.position.copy(anchor);
      petalGroup.add(nodeMarker);

      hitProxy = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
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
      group: petalGroup,
      lineEntries,
      nodeMarker,
      hitProxy,
      isHighlighted: false,
    });
  }

  // --- Calyx Sepals (5 pointed line sepals cradling the base of the bloom) ---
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
    const outlinePts = [...leftPts, ...rightPts.slice().reverse()];
    sepalGroup.add(
      createGradientLine(outlinePts, (t, out) => out.copy(cStem).lerp(cStemGlow, Math.sin(Math.PI * t) * 0.7), lineMaterial),
    );
    sepalGroup.add(
      createGradientLine(midPts, (t, out) => out.copy(cStem).lerp(cStemGlow, t * 0.85), lineMaterial),
    );
  }

  // --- Curved Stem made of longitudinal spline lines, ring contours, and thorns ---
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
      createGradientLine(pts, (t, out) => out.copy(cStem).lerp(cStemGlow, (1 - t) * 0.55), lineMaterial),
    );
  }

  // Delicate stem contour rings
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
      createGradientLine(ringPts, (_t, out) => out.copy(cStemGlow).lerp(cStem, 0.4), lineMaterial),
    );
  }

  // Thorns (small sculptural line triangles along the stem)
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
        createGradientLine(seg, (t, out) => out.copy(cStem).lerp(cOuter, Math.sin(Math.PI * t) * 0.75), lineMaterial),
      );
    }
  }

  // --- Serrated Veined Rose Leaves made of 3D lines ---
  function addRoseLeaf(uAttach, yaw, scale, pitch) {
    const origin = stemCurve.getPointAt(uAttach);
    const leafGroup = new THREE.Group();
    leafGroup.position.copy(origin);
    leafGroup.rotation.set(pitch, yaw, 0);
    leafGroup.scale.setScalar(scale);
    stemGroup.add(leafGroup);

    // Stem petiole
    leafGroup.add(
      createGradientLine(
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.06, 0.28)],
        (t, out) => out.copy(cStem).lerp(cStemGlow, t * 0.6),
        lineMaterial,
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
        // Subtle serrated edge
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
          lineMaterial,
        ),
      );
      g.add(createGradientLine(mid, (t, out) => out.copy(cStemGlow).lerp(cStem, t * 0.35), lineMaterial));

      // Lateral veins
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
            lineMaterial,
          ),
        );
      }
    };

    // Compound rose leaf: 1 terminal leaflet + 2 side leaflets
    buildLeaflet(new THREE.Vector3(0, 0.06, 0.28), 0, 0.86, 0.29);
    buildLeaflet(new THREE.Vector3(-0.04, 0.05, 0.22), 0.78, 0.56, 0.2);
    buildLeaflet(new THREE.Vector3(0.04, 0.05, 0.22), -0.78, 0.56, 0.2);
  }

  addRoseLeaf(0.32, 0.9, 0.92, -0.22);
  addRoseLeaf(0.58, -2.1, 0.85, -0.18);

  /**
   * Updates petal vertex positions smoothly when the bloom level changes.
   */
  function setBloom(bloom) {
    for (const petal of petals) {
      for (const entry of petal.lineEntries) {
        const pts = entry.sample(bloom);
        const posAttr = entry.line.geometry.getAttribute('position');
        for (let k = 0; k < pts.length; k++) {
          posAttr.setXYZ(k, pts[k].x, pts[k].y, pts[k].z);
        }
        posAttr.needsUpdate = true;
      }
      if (petal.nodeMarker) {
        petal.nodeMarker.position.copy(
          samplePetalPoint(0, 0.86, petal.layerT, petal.index, bloom),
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
   * Highlights a specific story petal (0..11) by coloring its lines in bright highlight gold/blush.
   */
  function setActiveStoryPetal(storyIndex) {
    const targetPetalIndex = petalCount - 12 + storyIndex;
    for (const petal of petals) {
      const active = petal.index === targetPetalIndex;
      petal.isHighlighted = active;
      for (const entry of petal.lineEntries) {
        entry.line.material = active ? highlightMaterial : lineMaterial;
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
          } else if (entry.kind === 'rib') {
            tmp
              .copy(cInner)
              .lerp(cOuter, t * (0.65 + 0.35 * petal.layerT))
              .lerp(cRim, Math.pow(t, 2.4) * 0.6);
          } else {
            const centerFade = 0.5 + 0.5 * Math.sin(Math.PI * t);
            tmp
              .copy(cInner)
              .lerp(cOuter, entry.vVal * 0.85)
              .lerp(cRim, Math.pow(entry.vVal, 2.2) * 0.65 * centerFade);
          }
          colors.setXYZ(k, tmp.r, tmp.g, tmp.b);
        }
        colors.needsUpdate = true;
      }
      if (petal.nodeMarker) {
        petal.nodeMarker.scale.setScalar(active ? 1.85 : 1.0);
        petal.nodeMarker.material.opacity = active ? 1.0 : 0.72;
      }
    }
  }

  function applyPalette(nextPalette) {
    cInner.set(nextPalette.petalInner);
    cOuter.set(nextPalette.petalOuter);
    cRim.set(nextPalette.petalRim);
    cHighlight.set(nextPalette.highlight);
    cStem.set(nextPalette.stem);
    cStemGlow.set(nextPalette.stemGlow);

    const activeIdx = petals.findIndex((p) => p.isHighlighted);
    const storyIdx = activeIdx >= petalCount - 12 ? activeIdx - (petalCount - 12) : 0;
    for (const p of petals) {
      if (p.nodeMarker) {
        p.nodeMarker.material.color.set(nextPalette.highlight);
      }
    }
    setActiveStoryPetal(storyIdx);
  }

  return {
    root,
    bloomGroup,
    petals,
    interactiveMeshes,
    setBloom,
    setActiveStoryPetal,
    applyPalette,
  };
}
