import * as THREE from 'three';
import { ILOVEYOU_LANGUAGES } from './flirtyLines.js';

/**
 * Draws crisp glowing calligraphic text onto a transparent high-DPI canvas texture
 * using a multi-script font stack for Latin, Devanagari, CJK, Hangul, Arabic, Cyrillic & Greek.
 */
function renderRibbonTexture(text, textColor, glowColor) {
  const width = 2048;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, width, height);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let fontSize = 48;
  const fontFamily =
    '"Georgia", "Hiragino Mincho ProN", "Apple SD Gothic Neo", "PingFang SC", "Kohinoor Devanagari", "Geeza Pro", "Segoe UI", system-ui, sans-serif';
  ctx.font = `italic 600 ${fontSize}px ${fontFamily}`;

  const maxTextWidth = width * 0.9;
  while (ctx.measureText(text).width > maxTextWidth && fontSize > 26) {
    fontSize -= 2;
    ctx.font = `italic 600 ${fontSize}px ${fontFamily}`;
  }

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 16;
  ctx.fillStyle = textColor;
  ctx.fillText(text, width / 2, height / 2);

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

function buildMultilingualChain(offset, count = 6) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    parts.push(ILOVEYOU_LANGUAGES[(offset + i) % ILOVEYOU_LANGUAGES.length].phrase);
  }
  return parts.join('  ·  ');
}

/**
 * Builds 3 spiraling 3D calligraphic ribbons orbiting the rose with repeated
 * multilingual "I love you" phrases and flirty lines, plus ambient line sparks.
 */
export function buildFlirtyTextRibbons(flirtyLines, palette) {
  const container = new THREE.Group();

  const ribbonConfigs = [
    {
      text: `${flirtyLines[0].lovePhrase}  ·  ${flirtyLines[0].line}`,
      radiusTop: 1.94,
      radiusBot: 1.98,
      yTop: 1.38,
      yBot: 0.86,
      thetaStart: -Math.PI * 0.56,
      thetaSpan: Math.PI * 1.15,
      ribbonHeight: 0.44,
      tiltX: 0.14,
      tiltZ: -0.1,
      opacity: 0.96,
    },
    {
      text: buildMultilingualChain(0, 7),
      radiusTop: 1.64,
      radiusBot: 1.7,
      yTop: 2.28,
      yBot: 1.9,
      thetaStart: Math.PI * 0.4,
      thetaSpan: Math.PI * 1.15,
      ribbonHeight: 0.37,
      tiltX: -0.16,
      tiltZ: 0.12,
      opacity: 0.9,
    },
    {
      text: buildMultilingualChain(8, 7),
      radiusTop: 1.54,
      radiusBot: 1.44,
      yTop: 0.14,
      yBot: -0.4,
      thetaStart: -Math.PI * 0.15,
      thetaSpan: Math.PI * 1.15,
      ribbonHeight: 0.34,
      tiltX: 0.1,
      tiltZ: 0.14,
      opacity: 0.88,
    },
  ];

  const ribbons = ribbonConfigs.map((cfg) => {
    const ribbon = createCurvedTextRibbon({ ...cfg, palette });
    ribbon.currentText = cfg.text;
    container.add(ribbon.group);
    return ribbon;
  });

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
      const entry = flirtyLines[index % flirtyLines.length];
      const texts = [
        `${entry.lovePhrase}  ·  ${buildMultilingualChain(index + 1, 5)}`,
        buildMultilingualChain(index * 2 + 5, 7),
        buildMultilingualChain(index * 3 + 12, 7),
      ];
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
