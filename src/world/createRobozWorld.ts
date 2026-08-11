import {
  AmbientLight,
  Box3,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RingGeometry,
  Scene,
  SphereGeometry,
  Texture,
  Vector3,
} from 'three';
import { createWorldMaterials, WORLD_COLORS, type WorldMaterials } from './materials';
import { SeededRandom } from './random';
import type { RobozWorld, RobozWorldOptions, WorldCollectible, WorldSurface } from './types';

interface AnimatedPart {
  object: Object3D;
  baseY: number;
  phase: number;
  speed: number;
  amplitude: number;
  spin?: number;
}

interface IslandSpec {
  id: string;
  x: number;
  z: number;
  radius: number;
  top: number;
  depth: number;
}

/**
 * Build Skygear Atoll, an original compact 3D platforming playground.
 * The group is self-contained, while surfaces expose controller-friendly AABBs.
 */
export function createRobozWorld(options: RobozWorldOptions = {}): RobozWorld {
  const random = new SeededRandom(options.seed ?? 0x524f424f);
  const quality = options.quality ?? 'high';
  const root = new Group();
  root.name = 'SkygearAtoll';
  const materials = createWorldMaterials();
  const surfaces: WorldSurface[] = [];
  const collectibles: WorldCollectible[] = [];
  const animated: AnimatedPart[] = [];
  const generatedTextures: Texture[] = [];

  addLighting(root);
  addOcean(root, materials, animated);

  const islands: IslandSpec[] = [
    { id: 'meadow', x: 0, z: 0, radius: 12, top: 1.8, depth: 6.2 },
    { id: 'orchard', x: -18, z: -8, radius: 7.2, top: 5.2, depth: 4.8 },
    { id: 'workshop', x: 17, z: -12, radius: 8.2, top: 8.8, depth: 7.4 },
    { id: 'summit', x: 6, z: -29, radius: 7.6, top: 13.4, depth: 8.8 },
    { id: 'lagoon', x: 20, z: 8, radius: 5.8, top: 4.3, depth: 4.2 },
  ];

  for (const island of islands) {
    addIsland(root, island, materials, random, surfaces);
  }

  addBridge(root, new Vector3(-8.4, 2.8, -4), new Vector3(-13, 5.55, -6), materials, surfaces);
  addBridge(root, new Vector3(7.5, 2.8, -8), new Vector3(11.6, 9.15, -10.4), materials, surfaces);
  addSteppingStones(root, materials, surfaces, animated);
  addGroundDetails(root, islands, materials, random, quality);
  addTrees(root, materials, random, quality, animated);
  addWorkshopRuins(root, materials, surfaces, animated);
  addSummitShrine(root, materials, animated);
  addWaterfall(root, materials, animated);
  addCollectibles(root, materials, collectibles, animated);
  addClouds(root, materials, random, quality, animated);
  addAtmosphere(root, random, quality);

  const spawnPoint = new Vector3(0, 3.15, 4.5);

  return {
    group: root,
    spawnPoint,
    surfaces,
    collectibles,
    sampleSurface(x: number, z: number) {
      // Reverse order gives authored platforms precedence over broad islands.
      for (let index = surfaces.length - 1; index >= 0; index -= 1) {
        const surface = surfaces[index];
        if (!surface) continue;
        if (x < surface.bounds.min.x || x > surface.bounds.max.x || z < surface.bounds.min.z || z > surface.bounds.max.z) continue;
        if (surface.center && surface.radius && Math.hypot(x - surface.center.x, z - surface.center.z) > surface.radius) continue;
        return {
          height: surface.top,
          normal: new Vector3(0, 1, 0),
          walkable: surface.kind !== 'hazard',
          surface,
        };
      }
      return null;
    },
    update(elapsedSeconds: number, deltaSeconds: number) {
      for (const item of animated) {
        item.object.position.y = item.baseY + Math.sin(elapsedSeconds * item.speed + item.phase) * item.amplitude;
        if (item.spin) item.object.rotation.y += deltaSeconds * item.spin;
      }

      const ocean = root.getObjectByName('Ocean');
      if (ocean) {
        ocean.rotation.z = Math.sin(elapsedSeconds * 0.12) * 0.004;
        ocean.position.y = -0.18 + Math.sin(elapsedSeconds * 0.55) * 0.09;
      }

      const waterfall = root.getObjectByName('Waterfall');
      if (waterfall) {
        waterfall.scale.y = 1 + Math.sin(elapsedSeconds * 3.3) * 0.014;
      }

      root.getObjectByName('WindmillBlades')?.rotateZ(deltaSeconds * 0.65);
      root.getObjectByName('CloudRing')?.rotateY(deltaSeconds * 0.006);
    },
    dispose() {
      const geometries = new Set<BufferGeometry>();
      const disposableMaterials = new Set<Material>();
      root.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        geometries.add(object.geometry);
        const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of meshMaterials) disposableMaterials.add(material);
      });
      geometries.forEach((geometry) => geometry.dispose());
      disposableMaterials.forEach((material) => {
        if ('map' in material && material.map instanceof Texture) material.map.dispose();
        material.dispose();
      });
      generatedTextures.forEach((texture) => texture.dispose());
    },
  };
}

function addLighting(root: Group): void {
  const skyFill = new AmbientLight('#a9ddff', 1.35);
  root.add(skyFill);
  const sun = new DirectionalLight('#fff1c9', 3.1);
  sun.name = 'Sun';
  sun.position.set(-18, 32, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -38;
  sun.shadow.camera.right = 38;
  sun.shadow.camera.top = 38;
  sun.shadow.camera.bottom = -38;
  sun.shadow.bias = -0.00015;
  root.add(sun);
}

function addOcean(root: Group, materials: WorldMaterials, animated: AnimatedPart[]): void {
  const ocean = new Mesh(new CircleGeometry(76, 96), materials.water);
  ocean.name = 'Ocean';
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.18;
  ocean.receiveShadow = true;
  root.add(ocean);

  const rings = new Group();
  rings.position.y = -0.12;
  for (let i = 0; i < 10; i += 1) {
    const ring = new Mesh(
      new RingGeometry(8 + i * 5.8, 8.08 + i * 5.8, 96),
      new MeshBasicMaterial({ color: i % 2 ? '#b2f0ee' : '#71d7e5', transparent: true, opacity: 0.11, side: DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    rings.add(ring);
  }
  root.add(rings);
  animated.push({ object: rings, baseY: rings.position.y, phase: 0, speed: 0.55, amplitude: 0.035, spin: 0.004 });
}

function addIsland(root: Group, spec: IslandSpec, materials: WorldMaterials, random: SeededRandom, surfaces: WorldSurface[]): void {
  const island = new Group();
  island.name = `Island_${spec.id}`;
  island.position.set(spec.x, 0, spec.z);

  const sides = 12;
  const stone = new Mesh(new CylinderGeometry(spec.radius * 0.5, spec.radius * 0.82, spec.depth, sides, 3), materials.stone);
  stone.position.y = spec.top - spec.depth / 2 - 0.32;
  stone.rotation.y = random.range(0, Math.PI);
  stone.castShadow = true;
  stone.receiveShadow = true;
  island.add(stone);

  const soil = new Mesh(new CylinderGeometry(spec.radius * 0.9, spec.radius * 0.68, 1.05, sides, 1), materials.soil);
  // Keep the earthen layer visibly beneath the turf. Matching top faces here
  // causes z-fighting and makes the island read as a flat brown placeholder.
  soil.position.y = spec.top - 0.68;
  soil.rotation.y = stone.rotation.y;
  soil.castShadow = true;
  island.add(soil);

  const turf = new Mesh(new CylinderGeometry(spec.radius, spec.radius * 0.9, 0.44, sides, 1), materials.grass);
  turf.position.y = spec.top - 0.18;
  turf.rotation.y = stone.rotation.y;
  turf.castShadow = true;
  turf.receiveShadow = true;
  island.add(turf);

  const rimCount = Math.max(8, Math.round(spec.radius * 1.2));
  const rimGeometry = new ConeGeometry(0.28, 0.75, 4);
  const rim = new InstancedMesh(rimGeometry, materials.grassDark, rimCount);
  const dummy = new Object3D();
  for (let i = 0; i < rimCount; i += 1) {
    const angle = (i / rimCount) * Math.PI * 2 + random.range(-0.12, 0.12);
    dummy.position.set(Math.cos(angle) * spec.radius * 0.94, spec.top + 0.22, Math.sin(angle) * spec.radius * 0.94);
    dummy.rotation.set(random.range(-0.2, 0.2), -angle, Math.PI);
    dummy.scale.setScalar(random.range(0.7, 1.3));
    dummy.updateMatrix();
    rim.setMatrixAt(i, dummy.matrix);
  }
  rim.castShadow = true;
  island.add(rim);
  root.add(island);

  const bounds = new Box3(
    new Vector3(spec.x - spec.radius * 0.94, spec.top - 0.35, spec.z - spec.radius * 0.94),
    new Vector3(spec.x + spec.radius * 0.94, spec.top + 0.12, spec.z + spec.radius * 0.94),
  );
  surfaces.push({ id: spec.id, kind: 'ground', bounds, top: spec.top, center: { x: spec.x, z: spec.z }, radius: spec.radius * 0.94 });
}

function addBridge(root: Group, from: Vector3, to: Vector3, materials: WorldMaterials, surfaces: WorldSurface[]): void {
  const bridge = new Group();
  const bridgeNumber = root.children.filter((child) => child.name.startsWith('RopeBridge_')).length;
  bridge.name = `RopeBridge_${bridgeNumber}`;
  const distance = from.distanceTo(to);
  const direction = to.clone().sub(from);
  const steps = Math.max(8, Math.ceil(distance / 0.62));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const p = from.clone().lerp(to, t);
    p.y -= Math.sin(Math.PI * t) * 0.65;
    const plank = new Mesh(new BoxGeometry(1.75, 0.22, 0.72), materials.wood);
    plank.position.copy(p);
    plank.rotation.y = Math.atan2(direction.x, direction.z);
    plank.rotation.z = Math.sin(t * 16) * 0.035;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
    plank.updateWorldMatrix(true, false);
    surfaces.push({
      id: `bridge-${bridgeNumber}-plank-${i}`,
      kind: 'bridge',
      bounds: new Box3().setFromObject(plank).expandByScalar(0.08),
      top: p.y + 0.11,
    });
  }
  root.add(bridge);
}

function addSteppingStones(root: Group, materials: WorldMaterials, surfaces: WorldSurface[], animated: AnimatedPart[]): void {
  const positions = [
    new Vector3(9, 1, 4), new Vector3(12, 1.5, 5.5), new Vector3(15.2, 2.2, 7),
  ];
  positions.forEach((position, index) => {
    const stone = new Mesh(new CylinderGeometry(1.15, 1.35, 0.55, 8), index === 1 ? materials.crystal : materials.stoneLight);
    stone.name = `SteppingStone_${index}`;
    stone.position.copy(position);
    stone.rotation.y = index * 0.7;
    stone.castShadow = true;
    stone.receiveShadow = true;
    root.add(stone);
    surfaces.push({ id: `stepping-${index}`, kind: 'platform', bounds: new Box3().setFromObject(stone), top: position.y + 0.275, bouncy: index === 1 });
    if (index === 1) animated.push({ object: stone, baseY: stone.position.y, phase: 1.3, speed: 1.8, amplitude: 0.15 });
  });
}

function addTrees(root: Group, materials: WorldMaterials, random: SeededRandom, quality: 'low' | 'high', animated: AnimatedPart[]): void {
  const treePositions = [
    [-6, 2.1, 1, 1.2], [-3, 2.1, -6, 0.9], [5.7, 2.1, 4, 1],
    [-20, 5.5, -8, 1.25], [-16, 5.5, -10, 0.95], [-18, 5.5, -4.5, 0.8],
    [21, 4.6, 10, 0.75], [17.5, 4.6, 7.5, 0.85],
  ] as const;
  const visible = quality === 'high' ? treePositions : treePositions.filter((_, i) => i % 2 === 0);
  for (const [x, y, z, scale] of visible) {
    const tree = createTree(materials, random);
    tree.position.set(x, y, z);
    tree.scale.setScalar(scale);
    root.add(tree);
    const crown = tree.getObjectByName('TreeCrown');
    if (crown) animated.push({ object: crown, baseY: crown.position.y, phase: random.range(0, 6), speed: random.range(0.55, 0.8), amplitude: 0.05 });
  }
}

function addGroundDetails(
  root: Group,
  islands: IslandSpec[],
  materials: WorldMaterials,
  random: SeededRandom,
  quality: 'low' | 'high',
): void {
  const detailRoot = new Group();
  detailRoot.name = 'GroundDetails';
  const grassCount = quality === 'high' ? 190 : 72;
  const grass = new InstancedMesh(new ConeGeometry(0.13, 0.62, 3), materials.grassDark, grassCount);
  const flowerCount = quality === 'high' ? 52 : 18;
  const flowers = new InstancedMesh(new DodecahedronGeometry(0.12, 0), materials.coral, flowerCount);
  const rockCount = quality === 'high' ? 34 : 15;
  const rocks = new InstancedMesh(new DodecahedronGeometry(0.42, 0), materials.stoneLight, rockCount);
  const dummy = new Object3D();

  for (let i = 0; i < grassCount; i += 1) {
    const island = islands[i % islands.length];
    if (!island) continue;
    const angle = random.range(0, Math.PI * 2);
    const radius = Math.sqrt(random.next()) * island.radius * 0.78;
    dummy.position.set(island.x + Math.cos(angle) * radius, island.top + 0.3, island.z + Math.sin(angle) * radius);
    dummy.rotation.set(random.range(-0.12, 0.12), random.range(0, Math.PI * 2), random.range(-0.16, 0.16));
    dummy.scale.set(random.range(0.65, 1.25), random.range(0.7, 1.45), random.range(0.65, 1.25));
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
  }

  for (let i = 0; i < flowerCount; i += 1) {
    const island = islands[(i * 3 + 1) % islands.length];
    if (!island) continue;
    const angle = random.range(0, Math.PI * 2);
    const radius = random.range(island.radius * 0.25, island.radius * 0.74);
    dummy.position.set(island.x + Math.cos(angle) * radius, island.top + 0.36, island.z + Math.sin(angle) * radius);
    dummy.rotation.set(random.next(), random.next(), random.next());
    dummy.scale.setScalar(random.range(0.75, 1.35));
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
  }

  for (let i = 0; i < rockCount; i += 1) {
    const island = islands[(i * 2 + 2) % islands.length];
    if (!island) continue;
    const angle = random.range(0, Math.PI * 2);
    const radius = random.range(island.radius * 0.5, island.radius * 0.84);
    dummy.position.set(island.x + Math.cos(angle) * radius, island.top + 0.2, island.z + Math.sin(angle) * radius);
    dummy.rotation.set(random.next(), random.next(), random.next());
    dummy.scale.set(random.range(0.45, 1.35), random.range(0.35, 0.9), random.range(0.45, 1.3));
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }

  grass.castShadow = true;
  flowers.castShadow = true;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  detailRoot.add(grass, flowers, rocks);
  root.add(detailRoot);
}

function createTree(materials: WorldMaterials, random: SeededRandom): Group {
  const tree = new Group();
  const trunk = new Mesh(new CylinderGeometry(0.3, 0.52, 3.1, 7), materials.wood);
  trunk.position.y = 1.52;
  trunk.rotation.z = random.range(-0.08, 0.08);
  trunk.castShadow = true;
  tree.add(trunk);
  const crown = new Group();
  crown.name = 'TreeCrown';
  crown.position.y = 3.25;
  for (let i = 0; i < 5; i += 1) {
    const leaf = new Mesh(new DodecahedronGeometry(random.range(0.82, 1.16), 0), i % 2 ? materials.leavesLight : materials.leaves);
    const angle = (i / 5) * Math.PI * 2;
    leaf.position.set(Math.cos(angle) * 0.75, i === 4 ? 0.75 : random.range(-0.1, 0.32), Math.sin(angle) * 0.75);
    leaf.rotation.set(random.next(), random.next(), random.next());
    leaf.castShadow = true;
    crown.add(leaf);
  }
  tree.add(crown);
  return tree;
}

function addWorkshopRuins(root: Group, materials: WorldMaterials, surfaces: WorldSurface[], animated: AnimatedPart[]): void {
  const workshop = new Group();
  workshop.name = 'ClockworkWorkshop';
  workshop.position.set(17, 9, -12);
  const base = new Mesh(new CylinderGeometry(4.5, 4.9, 0.65, 10), materials.stoneLight);
  base.castShadow = true;
  base.receiveShadow = true;
  workshop.add(base);
  surfaces.push({ id: 'workshop-dais', kind: 'platform', bounds: new Box3(new Vector3(12.5, 8.65, -16.5), new Vector3(21.5, 9.35, -7.5)), top: 9.32 });

  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const column = new Mesh(new CylinderGeometry(0.38, 0.5, i % 3 === 0 ? 3.8 : 2.5, 7), materials.stone);
    column.position.set(Math.cos(angle) * 3.7, column.geometry.parameters.height / 2, Math.sin(angle) * 3.7);
    column.rotation.z = i === 2 ? 0.18 : 0;
    column.castShadow = true;
    workshop.add(column);
  }

  const gear = createGear(materials.gold, 2.3, 12);
  gear.position.set(0, 2.3, 0);
  gear.rotation.x = Math.PI / 2;
  workshop.add(gear);
  animated.push({ object: gear, baseY: gear.position.y, phase: 0.4, speed: 1.25, amplitude: 0.16, spin: 0.23 });

  const windmill = new Group();
  windmill.name = 'WindmillBlades';
  windmill.position.set(0, 4.5, -3.6);
  for (let i = 0; i < 4; i += 1) {
    const blade = new Mesh(new BoxGeometry(0.42, 3.4, 0.18), materials.wood);
    blade.position.y = 1.6;
    blade.rotation.z = i * Math.PI / 2;
    blade.geometry.translate(0, 1.25, 0);
    windmill.add(blade);
  }
  workshop.add(windmill);
  root.add(workshop);
}

function createGear(material: MeshStandardMaterial, radius: number, teeth: number): Group {
  const gear = new Group();
  const ring = new Mesh(new RingGeometry(radius * 0.42, radius * 0.72, teeth * 2), material);
  gear.add(ring);
  for (let i = 0; i < teeth; i += 1) {
    const tooth = new Mesh(new BoxGeometry(radius * 0.26, radius * 0.28, 0.22), material);
    const angle = (i / teeth) * Math.PI * 2;
    tooth.position.set(Math.cos(angle) * radius * 0.82, Math.sin(angle) * radius * 0.82, 0);
    tooth.rotation.z = angle;
    gear.add(tooth);
  }
  return gear;
}

function addSummitShrine(root: Group, materials: WorldMaterials, animated: AnimatedPart[]): void {
  const shrine = new Group();
  shrine.name = 'SignalShrine';
  shrine.position.set(6, 13.65, -29);
  const pedestal = new Mesh(new CylinderGeometry(2.2, 2.65, 0.85, 8), materials.stoneLight);
  pedestal.castShadow = true;
  shrine.add(pedestal);
  const crystal = new Mesh(new IcosahedronGeometry(1.4, 0), materials.crystal);
  crystal.position.y = 2.6;
  crystal.scale.y = 1.55;
  crystal.rotation.z = 0.16;
  crystal.castShadow = true;
  shrine.add(crystal);
  const light = new PointLight('#48eaff', 13, 12, 1.8);
  light.position.y = 2.7;
  shrine.add(light);
  const halo = new Mesh(new RingGeometry(1.7, 1.82, 36), materials.glow);
  halo.position.y = 2.6;
  halo.rotation.x = -Math.PI / 2;
  shrine.add(halo);
  animated.push({ object: crystal, baseY: crystal.position.y, phase: 0, speed: 1.35, amplitude: 0.28, spin: 0.35 });
  animated.push({ object: halo, baseY: halo.position.y, phase: Math.PI / 2, speed: 1.35, amplitude: 0.12, spin: -0.24 });
  root.add(shrine);
}

function addWaterfall(root: Group, materials: WorldMaterials, animated: AnimatedPart[]): void {
  const waterfall = new Group();
  waterfall.name = 'Waterfall';
  waterfall.position.set(23.2, 1.9, 9.2);
  const sheet = new Mesh(new PlaneGeometry(3.2, 5.2, 12, 16), materials.waterfall);
  sheet.rotation.y = -0.36;
  waterfall.add(sheet);
  for (let i = 0; i < 7; i += 1) {
    const foam = new Mesh(new SphereGeometry(0.32 + i * 0.025, 7, 5), materials.cloud);
    foam.position.set((i - 3) * 0.43, -2.5 + Math.sin(i) * 0.08, 0.25);
    foam.scale.y = 0.35;
    waterfall.add(foam);
    animated.push({ object: foam, baseY: foam.position.y, phase: i * 0.7, speed: 2.2, amplitude: 0.12 });
  }
  root.add(waterfall);
}

function addCollectibles(root: Group, materials: WorldMaterials, collectibles: WorldCollectible[], animated: AnimatedPart[]): void {
  const placements = [
    [0, 3.1, -3], [-5.5, 3.25, 4], [-18, 6.6, -8], [17, 10.8, -12],
    [6, 17.1, -29], [12, 3.2, 5.5], [20, 6, 8],
  ] as const;
  placements.forEach(([x, y, z], index) => {
    const bolt = new Group();
    bolt.name = `Gearbit_${index}`;
    const core = new Mesh(new CylinderGeometry(0.48, 0.48, 0.22, 8), materials.gold);
    core.rotation.x = Math.PI / 2;
    bolt.add(core);
    const halo = new Mesh(new RingGeometry(0.7, 0.76, 28), materials.glow);
    halo.position.z = 0.03;
    bolt.add(halo);
    const beacon = new Mesh(
      new CylinderGeometry(0.08, 0.32, 2.3, 12, 1, true),
      new MeshBasicMaterial({ color: '#fff0a8', transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide }),
    );
    beacon.position.y = 1.15;
    bolt.add(beacon);
    for (let i = 0; i < 8; i += 1) {
      const tooth = new Mesh(new BoxGeometry(0.2, 0.2, 0.24), materials.gold);
      const angle = (i / 8) * Math.PI * 2;
      tooth.position.set(Math.cos(angle) * 0.57, Math.sin(angle) * 0.57, 0);
      tooth.rotation.z = angle;
      bolt.add(tooth);
    }
    bolt.position.set(x, y, z);
    root.add(bolt);
    const position = bolt.position.clone();
    collectibles.push({ id: `gearbit-${index}`, object: bolt, position, value: index === 4 ? 5 : 1 });
    animated.push({ object: bolt, baseY: y, phase: index * 0.83, speed: 2.1, amplitude: 0.22, spin: 1.25 });
  });
}

function addClouds(root: Group, materials: WorldMaterials, random: SeededRandom, quality: 'low' | 'high', animated: AnimatedPart[]): void {
  const cloudRing = new Group();
  cloudRing.name = 'CloudRing';
  const count = quality === 'high' ? 14 : 8;
  for (let i = 0; i < count; i += 1) {
    const cloud = new Group();
    const lobes = random.integer(3, 6);
    for (let j = 0; j < lobes; j += 1) {
      const lobe = new Mesh(new DodecahedronGeometry(random.range(1.2, 2.4), 1), materials.cloud);
      lobe.position.set(j * 1.25, random.range(-0.25, 0.45), random.range(-0.35, 0.35));
      lobe.scale.y = random.range(0.45, 0.7);
      cloud.add(lobe);
    }
    const angle = (i / count) * Math.PI * 2;
    const radius = random.range(36, 58);
    cloud.position.set(Math.cos(angle) * radius, random.range(18, 30), Math.sin(angle) * radius);
    cloud.rotation.y = -angle;
    cloud.scale.setScalar(random.range(0.6, 1.35));
    cloudRing.add(cloud);
    animated.push({ object: cloud, baseY: cloud.position.y, phase: random.range(0, 6), speed: random.range(0.07, 0.18), amplitude: random.range(0.35, 0.85) });
  }
  root.add(cloudRing);
}

function addAtmosphere(root: Group, random: SeededRandom, quality: 'low' | 'high'): void {
  const particleCount = quality === 'high' ? 240 : 100;
  const positions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i += 1) {
    const angle = random.range(0, Math.PI * 2);
    const radius = random.range(4, 42);
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = random.range(1.2, 17);
    positions[i * 3 + 2] = Math.sin(angle) * radius - 7;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const motes = new Points(geometry, new PointsMaterial({ color: '#fff6ac', size: 0.11, transparent: true, opacity: 0.7, depthWrite: false }));
  motes.name = 'SunMotes';
  root.add(motes);
}

/** Optional scene polish kept separate so hosts remain in control of global state. */
export function applyRobozWorldSceneStyle(scene: Scene): void {
  scene.background = WORLD_COLORS.sky.clone();
  scene.fog = new Fog(WORLD_COLORS.mist.clone(), 24, 94);
}
