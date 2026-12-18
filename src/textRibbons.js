import * as THREE from 'three';

/**
 * Draws crisp glowing calligraphic text onto a transparent high-DPI canvas texture.
 */
function renderRibbonTexture(text, textColor, glowColor) {
  const width = 2048;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, width, height);

  // Subtle translucent line flourish under-glow
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Choose elegant serif italic stack available across macOS/iOS/Android/Windows
  let fontSize = 50;
  const fontFamily = '"Georgia", "Palatino Linotype", "Times New Roman", serif';
  ctx.font = `italic 500 ${fontSize}px ${fontFamily}`;

  // Shrink font slightly if a line is extra long so it never clips
  const maxTextWidth = width * 0.88;
  while (ctx.measureText(text).width > maxTextWidth && fontSize > 28) {
    fontSize -= 2;
    ctx.font = `italic 500 ${fontSize}px ${fontFamily}`;
  }

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 16;
  ctx.fillStyle = textColor;
  ctx.fillText(text, width / 2, height / 2);

  // Crisp second pass for legibility on mobile screens
  ctx.shadowBlur = 4;
  ctx.fillText(text, width / 2, height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a single 3D curved text ribbon with flanking glowing guide-lines.
 */
function createCurvedTextRibbon({
  text,
  radiusTop,
  radiusBot,
  yTop,
  yBot,
  thetaStart,
  thetaSpan,
  ribbonHeight,
  tiltX,
  tiltZ,
  palette,
  opacity = 0.94,
}) {
  const group = new THREE.Group();
  group.rotation.set(tiltX, 0, tiltZ);

  const segments = 96;
  const positions = [];
  const uvs = [];
  const indices = [];

  const topLinePts = [];
  const botLinePts = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const theta = thetaStart + u * thetaSpan;
    const r = THREE.MathUtils.lerp(radiusTop, radiusBot, u);
    const yCenter = THREE.MathUtils.lerp(yTop, yBot, u);

    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    const x = r * sinT;
    const z = r * cosT;

    const halfH = ribbonHeight * 0.5;
    positions.push(x, yCenter + halfH, z);
    positions.push(x, yCenter - halfH, z);

    uvs.push(u, 1);
    uvs.push(u, 0);

    topLinePts.push(new THREE.Vector3(x, yCenter + halfH * 1.12, z));
    botLinePts.push(new THREE.Vector3(x, yCenter - halfH * 1.12, z));

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const texture = renderRibbonTexture(text, palette.ribbonText, palette.ribbonLine);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    side: THREE.FrontSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geometry, material);
  group.add(mesh);

  // Delicate flanking guide-lines so the text feels woven directly from the rose's lines
  const borderMat = new THREE.LineBasicMaterial({
    color: palette.ribbonLine,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const topLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(topLinePts), borderMat);
  const botLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(botLinePts), borderMat);
  group.add(topLine, botLine);

  return {
    group,
    mesh,
    material,
    borderMat,
    setText(nextText, nextPalette) {
      const oldMap = material.map;
      material.map = renderRibbonTexture(nextText, nextPalette.ribbonText, nextPalette.ribbonLine);
      material.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    },
    applyPalette(nextPalette, currentText) {
      borderMat.color.set(nextPalette.ribbonLine);
      this.setText(currentText, nextPalette);
    },
  };
}

/**
 * Builds 3 spiraling 3D calligraphic flirty-text ribbons orbiting the rose,
 * plus subtle ambient floating line flourishes.
 */
export function buildFlirtyTextRibbons(flirtyLines, palette) {
  const container = new THREE.Group();

  const ribbonConfigs = [
    {
      // Primary featured ribbon wrapping gracefully around the bloom equator (16:1 aspect match)
      text: flirtyLines[0].line,
      radiusTop: 1.92,
      radiusBot: 1.96,
      yTop: 1.38,
      yBot: 0.86,
      thetaStart: -Math.PI * 0.56,
      thetaSpan: Math.PI * 1.15,
      ribbonHeight: 0.44,
      tiltX: 0.14,
      tiltZ: -0.1,
      opacity: 0.98,
    },
    {
      // Upper crown ribbon floating softly above the inner petals
      text: flirtyLines[2].line,
      radiusTop: 1.62,
      radiusBot: 1.68,
      yTop: 2.28,
      yBot: 1.9,
      thetaStart: Math.PI * 0.4,
      thetaSpan: Math.PI * 1.15,
      ribbonHeight: 0.37,
      tiltX: -0.16,
      tiltZ: 0.12,
      opacity: 0.86,
    },
    {
      // Lower stem-embrace ribbon circling below the sepals
      text: flirtyLines[4].line,
      radiusTop: 1.54,
      radiusBot: 1.44,
      yTop: 0.14,
      yBot: -0.4,
      thetaStart: -Math.PI * 0.15,
      thetaSpan: Math.PI * 1.15,
      ribbonHeight: 0.34,
      tiltX: 0.1,
      tiltZ: 0.14,
      opacity: 0.82,
    },
  ];

  const ribbons = ribbonConfigs.map((cfg) => {
    const ribbon = createCurvedTextRibbon({ ...cfg, palette });
    ribbon.currentText = cfg.text;
    container.add(ribbon.group);
    return ribbon;
  });

  // Ambient floating calligraphic line dashes around the rose
  const sparkCount = 42;
  const sparkPositions = new Float32Array(sparkCount * 6);
  for (let i = 0; i < sparkCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.6 + Math.random() * 2.1;
    const y = -1.6 + Math.random() * 4.4;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const len = 0.05 + Math.random() * 0.09;
    const pitch = (Math.random() - 0.5) * 0.7;

    sparkPositions[i * 6] = x;
    sparkPositions[i * 6 + 1] = y;
    sparkPositions[i * 6 + 2] = z;
    sparkPositions[i * 6 + 3] = x - Math.sin(angle) * len;
    sparkPositions[i * 6 + 4] = y + pitch * len;
    sparkPositions[i * 6 + 5] = z + Math.cos(angle) * len;
  }

  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMat = new THREE.LineBasicMaterial({
    color: palette.highlight,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparks = new THREE.LineSegments(sparkGeo, sparkMat);
  container.add(sparks);

  return {
    container,
    ribbons,
    sparks,
    setFeaturedLine(index, currentPalette) {
      const primary = flirtyLines[index % flirtyLines.length].line;
      const secondary = flirtyLines[(index + 4) % flirtyLines.length].line;
      const tertiary = flirtyLines[(index + 8) % flirtyLines.length].line;
      const texts = [primary, secondary, tertiary];
      ribbons.forEach((r, idx) => {
        r.currentText = texts[idx];
        r.setText(texts[idx], currentPalette);
      });
    },
    applyPalette(nextPalette) {
      sparkMat.color.set(nextPalette.highlight);
      ribbons.forEach((r) => r.applyPalette(nextPalette, r.currentText));
    },
  };
}
