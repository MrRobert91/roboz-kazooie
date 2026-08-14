import * as THREE from 'three';
import './style.css';
import {
  CharacterController,
  FixedStepClock,
  FollowCamera,
  HeightFieldCollisionWorld,
  ProgressionTracker,
  TickInputBuffer,
  createSimulationState,
  resetRuntimeTiming,
  stepSimulation,
  type SimulationStepContext,
} from './gameplay';
import { applyRobozWorldSceneStyle, createCameraCollisionProxies, createRobozWorld } from './world';
import { GameAudio } from './game/Audio';
import { Effects } from './game/Effects';
import { Robot } from './game/Robot';
import { Challenges } from './game/Challenges';
import { FrameTimeSampler, readRendererInfo, type QaGameState } from './qa/qualityProbe';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app mount point.');
const urlParameters = new URLSearchParams(window.location.search);
const qaEnabled = import.meta.env.VITE_ENABLE_QA === 'true' && urlParameters.get('qa') === '1';
const qaLowQuality = qaEnabled && urlParameters.get('quality') === 'low';

app.innerHTML = `
  <section class="screen title-screen" id="title-screen" aria-labelledby="game-title">
    <div class="title-content">
      <p class="eyebrow">A clockwork sky adventure</p>
      <h1 id="game-title">Roboz <span>Kazooie</span></h1>
      <p class="tagline">Wake the Skygear Atoll. Leap between cloudborne islands, recover the seven lost Gearbits, and relight the ancient signal.</p>
      <button class="primary" id="start-button">Begin adventure</button>
      <small class="hint">Headphones recommended · Keyboard &amp; gamepad supported</small>
    </div>
  </section>
  <section class="screen pause-screen screen--hidden" id="pause-screen" aria-label="Game paused">
    <div class="pause-card">
      <p class="eyebrow">Systems standing by</p><h2>Paused</h2>
      <div class="pause-actions">
        <button class="primary" id="resume-button">Resume</button>
        <button class="secondary" id="checkpoint-button">Restart checkpoint</button>
        <button class="secondary" id="title-button">Return to title</button>
      </div>
    </div>
  </section>
  <section class="screen win-screen screen--hidden" id="win-screen" aria-labelledby="win-title">
    <div class="pause-card win-card">
      <p class="eyebrow">Signal restored</p><h2 id="win-title">Skygear sings again!</h2>
      <p>Every Gearbit is humming in harmony. The next island is already calling.</p>
      <button class="primary" id="restart-button">Play again</button>
    </div>
  </section>
  <div class="hud" id="hud" aria-live="polite">
    <div class="hud-card hud-left">
      <div class="stat"><span class="stat-icon">✦</span><b id="gear-count">0 / 7</b></div>
      <div class="stat"><span class="stat-icon">⚡</span><b id="charge">READY</b></div>
    </div>
    <div class="hud-card hud-right">
      <span class="quest-label">Current objective</span><strong class="quest-title">Recover the lost Gearbits</strong>
      <div class="progress" aria-label="Gearbit progress"><i id="progress-fill"></i></div>
    </div>
    <div class="controls"><kbd>WASD</kbd> move <kbd>SPACE</kbd> jump <kbd>F</kbd> pulse dash <kbd>DRAG</kbd> camera</div>
    <div class="crosshair" aria-hidden="true"></div>
    <div class="toast" id="toast"></div>
  </div>`;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(qaLowQuality ? 1 : Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.prepend(renderer.domElement);

const scene = new THREE.Scene();
applyRobozWorldSceneStyle(scene);
addSkyDome(scene);
scene.add(new THREE.HemisphereLight(0xd9f8ff, 0x6c4a38, 1.15));
const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.08, 180);
const world = createRobozWorld({ camera, quality: qaLowQuality || window.devicePixelRatio > 2.2 ? 'low' : 'high' });
scene.add(world.group);
const cameraCollisionProxies = createCameraCollisionProxies(world.surfaces);
cameraCollisionProxies.syncTransforms();

const robot = new Robot();
robot.root.position.copy(world.spawnPoint);
scene.add(robot.root);
const effects = new Effects();
scene.add(effects.root);
const audio = new GameAudio();
const challenges = new Challenges();
scene.add(challenges.root);

const collisionWorld = new HeightFieldCollisionWorld({ sampleSurface: world.sampleSurface, maxStepHeight: 0.7 });
const controller = new CharacterController(robot.root, collisionWorld, {
  walkSpeed: 6.2,
  sprintSpeed: 8.6,
  jumpSpeed: 10.8,
  events: {
    onJump: () => { audio.jump(); effects.ring(robot.root.position.clone().add(new THREE.Vector3(0, 0.08, 0)), 0x55fff1); },
    onLand: (impact) => { if (impact > 2) { audio.land(); robot.bounce(Math.min(0.2, impact * 0.013)); effects.burst(robot.root.position.clone().add(new THREE.Vector3(0, 0.12, 0)), 0xffdfa0, 8); } },
  },
});
const followCamera = new FollowCamera(camera, { object: robot.root, focusOffset: new THREE.Vector3(0, 1.25, 0) }, {
  distance: 9.1,
  height: 0.5,
  collisionObjects: cameraCollisionProxies.objects,
});
followCamera.setOrbit(2.85, 0.22);
followCamera.update(0, true);

const progression = new ProgressionTracker();
progression.registerMany(world.collectibles.map((collectible) => ({ id: collectible.id, kind: 'gear', worldId: 'skygear-atoll', value: collectible.value, required: true })));

const frameTimes = new FrameTimeSampler();
const simulationClock = new FixedStepClock({ stepSeconds: 1 / 60, maxFrameSeconds: 0.25, maxSubSteps: 5 });
const inputBuffer = new TickInputBuffer();
const simulationState = createSimulationState();
const keys = new Set<string>();
let playing = false;
let paused = false;
let won = false;
let checkpoint = world.spawnPoint.clone();
let lastTime = performance.now();
let toastTimer = 0;
let gamepadJumpWasHeld = false;
let gamepadDashWasHeld = false;
let gamepadPauseWasHeld = false;
let qaFrozen = false;
let currentTickEndTimestampSeconds: number | undefined;
simulationClock.resetAccumulator(lastTime / 1000);
inputBuffer.clear(lastTime / 1000);

const titleScreen = byId('title-screen');
const pauseScreen = byId('pause-screen');
const winScreen = byId('win-screen');
const hud = byId('hud');
const toast = byId('toast');
const gearCount = byId('gear-count');
const progressFill = byId('progress-fill');
const charge = byId('charge');
const simulationContext: SimulationStepContext = {
  controller,
  camera,
  followCamera,
  actor: robot.root,
  updateWorld: (elapsedSeconds, stepSeconds) => world.update(elapsedSeconds, stepSeconds),
  updateChallenges: (elapsedSeconds, stepSeconds) => challenges.update(elapsedSeconds, stepSeconds),
  syncCollisionTransforms: () => cameraCollisionProxies.syncTransforms(),
  updateEffects: (stepSeconds) => effects.update(stepSeconds),
  updateActor: (stepSeconds, motion) => robot.update(stepSeconds, motion),
  afterMotion: (stepSeconds) => afterSimulationMotion(stepSeconds),
  onDash: () => {
    effects.burst(robot.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 0x56fff0, 20);
    effects.ring(robot.root.position.clone().add(new THREE.Vector3(0, 0.2, 0)), 0x5efff4);
  },
};

byId('start-button').addEventListener('click', startGame);
byId('resume-button').addEventListener('click', resumeGame);
byId('checkpoint-button').addEventListener('click', () => { respawn(); resumeGame(); });
byId('title-button').addEventListener('click', returnToTitle);
byId('restart-button').addEventListener('click', () => window.location.reload());

window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && !event.repeat && playing && !won) {
    togglePause();
    return;
  }
  if (!playing || paused || won) return;
  keys.add(event.code);
  const timestampSeconds = eventTimestampSeconds(event);
  queueHeldInput(timestampSeconds);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  if (event.code === 'Space' && !event.repeat) inputBuffer.enqueuePressed(timestampSeconds, 'jump');
  if ((event.code === 'KeyF' || event.code === 'ShiftLeft') && !event.repeat) inputBuffer.enqueuePressed(timestampSeconds, 'dash');
});
window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
  if (playing && !paused && !won) queueHeldInput(eventTimestampSeconds(event));
});
window.addEventListener('blur', suspendTransientRuntime);
window.addEventListener('mousemove', (event) => {
  if (!playing || paused) return;
  if (event.buttons === 1) inputBuffer.enqueueLookDelta(eventTimestampSeconds(event), event.movementX, event.movementY);
});

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  lastTime = performance.now();
  suspendTransientRuntime();
});
if (qaEnabled) installQaApi();
renderer.setAnimationLoop(frame);

function startGame(): void {
  audio.unlock();
  playing = true;
  suspendTransientRuntime();
  titleScreen.classList.add('screen--hidden');
  hud.classList.add('hud--visible');
  showToast('<strong>Mission:</strong> recover all seven Gearbits');
}

function togglePause(): void { if (paused) resumeGame(); else pauseGame(); }
function pauseGame(): void {
  paused = true;
  suspendTransientRuntime();
  pauseScreen.classList.remove('screen--hidden');
  window.requestAnimationFrame(() => byId('resume-button').focus());
}
function resumeGame(): void {
  audio.unlock();
  paused = false;
  pauseScreen.classList.add('screen--hidden');
  lastTime = performance.now();
  resetRuntimeTiming(simulationClock, inputBuffer, lastTime / 1000);
}

function returnToTitle(): void {
  paused = false;
  playing = false;
  suspendTransientRuntime();
  pauseScreen.classList.add('screen--hidden');
  hud.classList.remove('hud--visible');
  titleScreen.classList.remove('screen--hidden');
  window.requestAnimationFrame(() => byId('start-button').focus());
}

function frame(now: number): void {
  const rawDelta = (now - lastTime) / 1000;
  lastTime = now;
  if (qaEnabled) frameTimes.record(rawDelta * 1000);

  pollGamepadPause();
  if (playing && !paused && !qaFrozen && !document.hidden) {
    pollGamepadInput(now / 1000);
    simulationClock.advance(rawDelta, (fixedDelta, _tickIndex, tickEndTimestampSeconds) => {
      currentTickEndTimestampSeconds = tickEndTimestampSeconds;
      try {
        const input = inputBuffer.consume(tickEndTimestampSeconds);
        stepSimulation(simulationState, input, simulationContext, fixedDelta, !won);
      } finally {
        currentTickEndTimestampSeconds = undefined;
      }
    });
  } else {
    simulationClock.resetAccumulator(now / 1000);
  }
  renderer.render(scene, camera);
}

function afterSimulationMotion(delta: number): void {
  checkCollectibles();
  checkCheckpoint();
  if (simulationState.damageCooldownSeconds <= 0 && challenges.touchesHazard(robot.root.position.clone().add(new THREE.Vector3(0, 0.8, 0)))) hitHazard();
  if (robot.root.position.y < -7) respawn();

  charge.textContent = simulationState.dashCooldownSeconds <= 0 ? 'READY' : `${simulationState.dashCooldownSeconds.toFixed(1)}s`;
  if (toastTimer > 0) {
    toastTimer -= delta;
    if (toastTimer <= 0) toast.classList.remove('toast--show');
  }
}

function checkCollectibles(): void {
  for (const collectible of world.collectibles) {
    if (!collectible.object.visible || robot.root.position.distanceToSquared(collectible.object.position) > 2.25) continue;
    if (!progression.collect(collectible.id)) continue;
    collectible.object.visible = false;
    audio.collect();
    effects.burst(collectible.object.position.clone(), collectible.value > 1 ? 0xff7ef4 : 0xffe363, collectible.value > 1 ? 30 : 18);
    const totals = progression.getTotals({ worldId: 'skygear-atoll' });
    gearCount.textContent = `${totals.collected} / ${totals.available}`;
    progressFill.style.width = `${(totals.collected / totals.available) * 100}%`;
    showToast(collectible.value > 1 ? '<strong>Prismatic Gearbit!</strong> The summit answers.' : `<strong>Gearbit recovered</strong> · ${totals.available - totals.collected} remaining`);
    if (totals.collected === totals.available) win();
  }
}

function checkCheckpoint(): void {
  const shrine = challenges.checkpointPosition;
  if (checkpoint.equals(world.spawnPoint) && robot.root.position.distanceToSquared(shrine) < 16) {
    checkpoint = shrine.clone();
    audio.checkpoint();
    effects.burst(checkpoint.clone().add(new THREE.Vector3(0, 1, 0)), 0x58fff4, 28);
    showToast('<strong>Checkpoint online</strong> · Clockwork Workshop');
  }
}

function hitHazard(): void {
  simulationState.damageCooldownSeconds = 1.5;
  effects.burst(robot.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xff4868, 26);
  controller.teleport(checkpoint.clone().add(new THREE.Vector3(0, 0.6, 0)));
  followCamera.update(0, true);
  showToast('<strong>Hull breach!</strong> · Auto-repair complete');
}

function respawn(): void {
  controller.teleport(checkpoint.clone().add(new THREE.Vector3(0, 0.5, 0)));
  followCamera.update(0, true);
  showToast('<strong>Auto-repaired</strong> · Back to the last beacon');
}

function win(): void {
  won = true;
  if (currentTickEndTimestampSeconds === undefined) suspendTransientRuntime();
  else clearMovementInput(currentTickEndTimestampSeconds);
  winScreen.classList.remove('screen--hidden');
  effects.burst(robot.root.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xffe363, 70);
}

function showToast(html: string): void {
  toast.innerHTML = html;
  toast.classList.add('toast--show');
  toastTimer = 3.2;
  window.setTimeout(() => {
    if (toast.innerHTML === html) {
      toast.classList.remove('toast--show');
      toastTimer = 0;
    }
  }, 3200);
}

function resize(): void {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(qaLowQuality ? 1 : Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function deadzone(value: number): number { return Math.abs(value) < 0.16 ? 0 : value; }
function clampAxis(value: number): number { return THREE.MathUtils.clamp(value, -1, 1); }
function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

function pollGamepadPause(): void {
  const held = Boolean(navigator.getGamepads?.()[0]?.buttons[9]?.pressed);
  if (held && !gamepadPauseWasHeld && playing && !won) togglePause();
  gamepadPauseWasHeld = held;
}

function pollGamepadInput(timestampSeconds: number): void {
  const gamepad = navigator.getGamepads?.()[0];
  const jumpHeld = Boolean(gamepad?.buttons[0]?.pressed);
  const dashHeld = Boolean(gamepad?.buttons[1]?.pressed);
  if (jumpHeld && !gamepadJumpWasHeld) inputBuffer.enqueuePressed(timestampSeconds, 'jump');
  if (dashHeld && !gamepadDashWasHeld) inputBuffer.enqueuePressed(timestampSeconds, 'dash');
  gamepadJumpWasHeld = jumpHeld;
  gamepadDashWasHeld = dashHeld;
  queueHeldInput(timestampSeconds, gamepad);
}

function queueHeldInput(timestampSeconds: number, gamepad = navigator.getGamepads?.()[0]): void {
  const padX = deadzone(gamepad?.axes[0] ?? 0);
  const padY = deadzone(gamepad?.axes[1] ?? 0);
  inputBuffer.enqueueHeld(timestampSeconds, {
    moveX: clampAxis((keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + padX),
    moveY: clampAxis((keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - padY),
    jumpHeld: keys.has('Space') || Boolean(gamepad?.buttons[0]?.pressed),
    sprint: keys.has('ControlLeft') || Boolean(gamepad?.buttons[10]?.pressed),
    lookAxisX: deadzone(gamepad?.axes[2] ?? 0),
    lookAxisY: deadzone(gamepad?.axes[3] ?? 0),
  });
}

function clearMovementInput(timestampSeconds = performance.now() / 1000): void {
  keys.clear();
  inputBuffer.clear(timestampSeconds);
  const gamepad = navigator.getGamepads?.()[0];
  gamepadJumpWasHeld = Boolean(gamepad?.buttons[0]?.pressed);
  gamepadDashWasHeld = Boolean(gamepad?.buttons[1]?.pressed);
}

function suspendTransientRuntime(): void {
  lastTime = performance.now();
  const timestampSeconds = lastTime / 1000;
  resetRuntimeTiming(simulationClock, inputBuffer, timestampSeconds);
  clearMovementInput(timestampSeconds);
}

function eventTimestampSeconds(event: Event): number {
  const timestamp = event.timeStamp > performance.timeOrigin ? event.timeStamp - performance.timeOrigin : event.timeStamp;
  return timestamp / 1000;
}

function installQaApi(): void {
  window.__ROBOZ_QA__ = {
    snapshot: () => {
      const motion = controller.snapshot();
      const totals = progression.getTotals({ worldId: 'skygear-atoll' });
      const state: QaGameState = won ? 'victory' : paused ? 'paused' : playing ? 'playing' : 'title';
      return {
        state,
        frozen: qaFrozen,
        elapsedSeconds: simulationState.elapsedSeconds,
        playerPosition: robot.root.position.toArray(),
        playerVelocity: motion.velocity.toArray(),
        grounded: motion.grounded,
        collected: totals.collected,
        available: totals.available,
        frameTimes: frameTimes.snapshot(),
        simulation: simulationClock.snapshot(),
        renderer: readRendererInfo(renderer),
      };
    },
    freeze: () => {
      qaFrozen = true;
      suspendTransientRuntime();
    },
    unfreeze: () => {
      qaFrozen = false;
      lastTime = performance.now();
      resetRuntimeTiming(simulationClock, inputBuffer, lastTime / 1000);
    },
    resetFrameMetrics: () => frameTimes.reset(),
    activateCheckpoint: () => {
      controller.teleport(challenges.checkpointPosition.clone());
      checkCheckpoint();
    },
    triggerDamage: () => hitHazard(),
    triggerVictory: () => win(),
  };
}

function addSkyDome(target: THREE.Scene): void {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new THREE.Color(0x2b9bd8) },
      horizon: { value: new THREE.Color(0xc9f4ff) },
      sunset: { value: new THREE.Color(0xffe5a6) },
    },
    vertexShader: 'varying vec3 vWorld; void main(){ vec4 world=modelMatrix*vec4(position,1.0); vWorld=world.xyz; gl_Position=projectionMatrix*viewMatrix*world; }',
    fragmentShader: 'varying vec3 vWorld; uniform vec3 zenith; uniform vec3 horizon; uniform vec3 sunset; void main(){ float h=normalize(vWorld).y; float t=smoothstep(-0.08,0.72,h); vec3 base=mix(horizon,zenith,t); float warm=pow(max(0.0,normalize(vWorld).x*0.5+0.5),5.0)*(1.0-t)*0.38; gl_FragColor=vec4(mix(base,sunset,warm),1.0); }',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(130, 32, 18), material);
  dome.name = 'SkyDome';
  target.add(dome);
}
