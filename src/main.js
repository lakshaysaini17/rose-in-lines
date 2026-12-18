import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './styles.css';
import { FLIRTY_LINES, ILOVEYOU_LANGUAGES, PALETTES } from './flirtyLines.js';
import { buildLineRose } from './roseGeometry.js';
import { buildFlirtyTextRibbons } from './textRibbons.js';

const canvas = document.getElementById('rose-canvas');
const appShell = document.querySelector('.app-shell');
const lineCounterEl = document.getElementById('line-counter');
const lineLovePhraseEl = document.getElementById('line-love-phrase');
const lineTagEl = document.getElementById('line-tag');
const lineQuoteEl = document.getElementById('line-quote');
const languageChipsEl = document.getElementById('language-chips');
const prevBtn = document.getElementById('prev-line-btn');
const nextBtn = document.getElementById('next-line-btn');
const copyBtn = document.getElementById('copy-line-btn');
const bloomRange = document.getElementById('bloom-range');
const toggleMotionBtn = document.getElementById('toggle-motion-btn');
const openLinesBtn = document.getElementById('open-lines-btn');
const closeDialogBtn = document.getElementById('close-dialog-btn');
const linesDialog = document.getElementById('lines-dialog');
const linesList = document.getElementById('lines-list');
const paletteButtons = Array.from(document.querySelectorAll('[data-palette]'));
const zoomInBtn = document.getElementById('zoom-in-btn');
const zoomOutBtn = document.getElementById('zoom-out-btn');
const inspectBtn = document.getElementById('inspect-btn');
const resetViewBtn = document.getElementById('reset-view-btn');

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isAutoRotating = !reducedMotionQuery.matches;
let currentLineIndex = 0;
let currentPaletteKey = 'crimson';
let currentBloom = parseFloat(bloomRange.value);

// --- Three.js Scene Setup ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.minDistance = 1.15;
controls.maxDistance = 13.5;
controls.target.set(0, -0.05, 0);

let cameraGoal = null;
let isInspecting = false;

function getDefaultCameraState() {
  const isPortrait = window.innerWidth < window.innerHeight;
  return {
    target: new THREE.Vector3(0, -0.05, 0),
    position: new THREE.Vector3(0.45, 1.65, isPortrait ? 9.2 : 7.4),
  };
}

let lastIsPortrait = null;
function updateViewportFraming() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(h, 1);

  const isPortrait = w < h;
  if (lastIsPortrait === null || lastIsPortrait !== isPortrait) {
    lastIsPortrait = isPortrait;
    if (!isInspecting) {
      const def = getDefaultCameraState();
      controls.target.copy(def.target);
      camera.position.copy(def.position);
    }
  }
  camera.updateProjectionMatrix();
}

const initCam = getDefaultCameraState();
camera.position.copy(initCam.position);
controls.target.copy(initCam.target);
updateViewportFraming();
window.addEventListener('resize', updateViewportFraming);

// --- Build 3D Line Rose + 3D Flirty Text Ribbons ---
const stageGroup = new THREE.Group();
scene.add(stageGroup);

const rose = buildLineRose(PALETTES[currentPaletteKey], currentBloom);
stageGroup.add(rose.root);

const textRibbons = buildFlirtyTextRibbons(FLIRTY_LINES, PALETTES[currentPaletteKey]);
stageGroup.add(textRibbons.container);

// --- UI Sync Helpers ---
function selectFlirtyLine(index) {
  currentLineIndex = ((index % FLIRTY_LINES.length) + FLIRTY_LINES.length) % FLIRTY_LINES.length;
  const item = FLIRTY_LINES[currentLineIndex];
  const padded = String(currentLineIndex + 1).padStart(2, '0');

  lineCounterEl.textContent = `Petal ${padded} / ${FLIRTY_LINES.length}`;
  lineLovePhraseEl.textContent = `${item.lovePhrase} · ${item.language}`;
  lineTagEl.textContent = item.tag;
  lineQuoteEl.textContent = item.line;

  rose.setActiveStoryPetal(currentLineIndex);
  textRibbons.setFeaturedLine(currentLineIndex, PALETTES[currentPaletteKey]);

  if (isInspecting) {
    focusActivePetalWriting();
  }
}

function stepZoom(factor) {
  cameraGoal = null;
  const offset = camera.position.clone().sub(controls.target);
  const nextDist = THREE.MathUtils.clamp(
    offset.length() * factor,
    controls.minDistance,
    controls.maxDistance,
  );
  offset.normalize().multiplyScalar(nextDist);
  cameraGoal = {
    target: controls.target.clone(),
    position: controls.target.clone().add(offset),
  };
}

function focusActivePetalWriting() {
  isInspecting = true;
  inspectBtn.classList.add('is-active');
  inspectBtn.setAttribute('aria-pressed', 'true');
  isAutoRotating = false;
  syncMotionButton();

  rose.root.updateMatrixWorld(true);
  const focus = rose.getStoryPetalWorldFocus(currentLineIndex, currentBloom);
  const camPos = focus.target.clone().addScaledVector(focus.outward, 1.45);
  camPos.y += 0.12;
  cameraGoal = {
    target: focus.target,
    position: camPos,
  };
}

function resetCameraView() {
  isInspecting = false;
  inspectBtn.classList.remove('is-active');
  inspectBtn.setAttribute('aria-pressed', 'false');
  const def = getDefaultCameraState();
  cameraGoal = {
    target: def.target,
    position: def.position,
  };
  if (!reducedMotionQuery.matches) {
    isAutoRotating = true;
    syncMotionButton();
  }
}

function setPalette(key) {
  if (!PALETTES[key]) return;
  currentPaletteKey = key;
  const palette = PALETTES[key];
  appShell.dataset.theme = key;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', palette.bgTop);

  paletteButtons.forEach((btn) => {
    const active = btn.dataset.palette === key;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  rose.applyPalette(palette);
  textRibbons.applyPalette(palette);
}

function syncMotionButton() {
  toggleMotionBtn.textContent = isAutoRotating ? 'Pause' : 'Play';
  toggleMotionBtn.setAttribute(
    'aria-label',
    isAutoRotating ? 'Pause rose rotation' : 'Play rose rotation',
  );
}

// Populate native <dialog> language chips + list of all healthy flirty lines
function renderLinesDialogList() {
  languageChipsEl.textContent = '';
  ILOVEYOU_LANGUAGES.forEach((item) => {
    const chip = document.createElement('span');
    chip.className = 'lang-chip';
    chip.textContent = `${item.phrase} (${item.language})`;
    languageChipsEl.appendChild(chip);
  });

  linesList.textContent = '';
  FLIRTY_LINES.forEach((entry, idx) => {
    const li = document.createElement('li');
    li.className = 'lines-list-item';

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'lines-list-btn';
    selectBtn.textContent = `${String(idx + 1).padStart(2, '0')}. ${entry.lovePhrase} (${entry.language}) — “${entry.line}”`;
    selectBtn.addEventListener('click', () => {
      selectFlirtyLine(idx);
      linesDialog.close();
    });

    const copyItemBtn = document.createElement('button');
    copyItemBtn.type = 'button';
    copyItemBtn.className = 'pill-btn';
    copyItemBtn.textContent = 'Copy';
    copyItemBtn.setAttribute('aria-label', `Copy line ${idx + 1}`);
    copyItemBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(entry.line);
        copyItemBtn.textContent = 'Copied';
        setTimeout(() => {
          copyItemBtn.textContent = 'Copy';
        }, 1400);
      } catch {
        copyItemBtn.textContent = 'Select';
      }
    });

    li.append(selectBtn, copyItemBtn);
    linesList.appendChild(li);
  });
}

// --- Event Listeners ---
prevBtn.addEventListener('click', () => selectFlirtyLine(currentLineIndex - 1));
nextBtn.addEventListener('click', () => selectFlirtyLine(currentLineIndex + 1));

copyBtn.addEventListener('click', async () => {
  const currentText = FLIRTY_LINES[currentLineIndex].line;
  try {
    await navigator.clipboard.writeText(currentText);
    copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyBtn.textContent = 'Copy';
    }, 1500);
  } catch {
    copyBtn.textContent = 'Use All Lines';
    setTimeout(() => {
      copyBtn.textContent = 'Copy';
    }, 1500);
  }
});

bloomRange.addEventListener('input', (e) => {
  currentBloom = parseFloat(e.target.value);
  rose.setBloom(currentBloom);
});

toggleMotionBtn.addEventListener('click', () => {
  isAutoRotating = !isAutoRotating;
  syncMotionButton();
});

zoomInBtn.addEventListener('click', () => stepZoom(0.72));
zoomOutBtn.addEventListener('click', () => stepZoom(1.38));
inspectBtn.addEventListener('click', () => {
  if (isInspecting) {
    resetCameraView();
  } else {
    focusActivePetalWriting();
  }
});
resetViewBtn.addEventListener('click', resetCameraView);

canvas.addEventListener('pointerdown', () => {
  // User manual orbit/zoom cancels automated camera tween
  cameraGoal = null;
});

reducedMotionQuery.addEventListener('change', (e) => {
  isAutoRotating = !e.matches;
  syncMotionButton();
});

paletteButtons.forEach((btn) => {
  btn.addEventListener('click', () => setPalette(btn.dataset.palette));
});

openLinesBtn.addEventListener('click', () => {
  linesDialog.showModal();
});

closeDialogBtn.addEventListener('click', () => {
  linesDialog.close();
});

linesDialog.addEventListener('click', (e) => {
  if (e.target === linesDialog) {
    linesDialog.close();
  }
});

window.addEventListener('keydown', (e) => {
  if (linesDialog.open || document.activeElement === bloomRange) return;
  if (e.key === 'ArrowRight') {
    selectFlirtyLine(currentLineIndex + 1);
  } else if (e.key === 'ArrowLeft') {
    selectFlirtyLine(currentLineIndex - 1);
  }
});

// Raycasting for tapping/clicking directly on glowing petals
const raycaster = new THREE.Raycaster();
const pointerDownPos = new THREE.Vector2();
let pointerDownTime = 0;

canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos.set(e.clientX, e.clientY);
  pointerDownTime = performance.now();
});

canvas.addEventListener('pointerup', (e) => {
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  const elapsed = performance.now() - pointerDownTime;
  if (dist > 8 || elapsed > 380) return; // Ignore orbit drags

  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(rose.interactiveMeshes, false);
  if (hits.length > 0) {
    const { lineIndex } = hits[0].object.userData;
    if (typeof lineIndex === 'number') {
      selectFlirtyLine(lineIndex);
    }
  }
});

// Initialize UI & active petal
renderLinesDialogList();
syncMotionButton();
selectFlirtyLine(0);

// --- Render Loop ---
let prevTime = performance.now();
let driftPhase = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - prevTime) / 1000, 0.05);
  prevTime = now;

  if (isAutoRotating) {
    driftPhase += dt;
    rose.root.rotation.y += dt * 0.22;
    textRibbons.container.rotation.y -= dt * 0.14;
    textRibbons.sparks.rotation.y += dt * 0.08;
    stageGroup.position.y = Math.sin(driftPhase * 1.15) * 0.06;
  }

  if (cameraGoal) {
    const lerpAlpha = 1 - Math.exp(-dt * 6.5);
    camera.position.lerp(cameraGoal.position, lerpAlpha);
    controls.target.lerp(cameraGoal.target, lerpAlpha);
    if (
      camera.position.distanceTo(cameraGoal.position) < 0.015 &&
      controls.target.distanceTo(cameraGoal.target) < 0.015
    ) {
      camera.position.copy(cameraGoal.position);
      controls.target.copy(cameraGoal.target);
      cameraGoal = null;
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
