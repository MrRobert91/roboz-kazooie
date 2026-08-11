import {
  Color,
  DataTexture,
  DoubleSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

export const WORLD_COLORS = {
  sky: new Color('#72d7ff'),
  mist: new Color('#bdefff'),
  grass: new Color('#69c858'),
  grassDark: new Color('#2f8550'),
  stone: new Color('#596b7b'),
  stoneLight: new Color('#91a9ad'),
  soil: new Color('#8a5338'),
  wood: new Color('#70462e'),
  leaf: new Color('#37a968'),
  leafLight: new Color('#8bd45a'),
  gold: new Color('#ffd34d'),
  coral: new Color('#ff6f7e'),
  crystal: new Color('#54edff'),
  water: new Color('#169bc2'),
} as const;

export interface WorldMaterials {
  grass: MeshStandardMaterial;
  grassDark: MeshStandardMaterial;
  soil: MeshStandardMaterial;
  stone: MeshStandardMaterial;
  stoneLight: MeshStandardMaterial;
  wood: MeshStandardMaterial;
  leaves: MeshStandardMaterial;
  leavesLight: MeshStandardMaterial;
  gold: MeshStandardMaterial;
  coral: MeshStandardMaterial;
  crystal: MeshPhysicalMaterial;
  water: MeshPhysicalMaterial;
  waterfall: MeshPhysicalMaterial;
  cloud: MeshStandardMaterial;
  glow: MeshBasicMaterial;
}

export function createWorldMaterials(): WorldMaterials {
  const grassMap = createSurfaceTexture(0xffffff, 0xf0f6e8, 0xc4d5b8);
  const soilMap = createSurfaceTexture(0xffffff, 0xe8d0bc, 0xc4a185);
  const stoneMap = createSurfaceTexture(0xffffff, 0xdce3e3, 0xb9c4c6);
  const woodMap = createSurfaceTexture(0xffffff, 0xe6c8aa, 0xbd9677, true);
  return {
    grass: new MeshStandardMaterial({ color: WORLD_COLORS.grass, map: grassMap, roughness: 0.92 }),
    grassDark: new MeshStandardMaterial({ color: WORLD_COLORS.grassDark, roughness: 0.95 }),
    soil: new MeshStandardMaterial({ color: WORLD_COLORS.soil, map: soilMap, roughness: 1 }),
    stone: new MeshStandardMaterial({ color: WORLD_COLORS.stone, map: stoneMap, roughness: 0.86, metalness: 0.06 }),
    stoneLight: new MeshStandardMaterial({ color: WORLD_COLORS.stoneLight, map: stoneMap, roughness: 0.82 }),
    wood: new MeshStandardMaterial({ color: WORLD_COLORS.wood, map: woodMap, roughness: 0.92 }),
    leaves: new MeshStandardMaterial({ color: WORLD_COLORS.leaf, roughness: 0.88, flatShading: true }),
    leavesLight: new MeshStandardMaterial({ color: WORLD_COLORS.leafLight, roughness: 0.85, flatShading: true }),
    gold: new MeshStandardMaterial({ color: WORLD_COLORS.gold, roughness: 0.24, metalness: 0.76, emissive: '#5a3500', emissiveIntensity: 0.22 }),
    coral: new MeshStandardMaterial({ color: WORLD_COLORS.coral, roughness: 0.72 }),
    crystal: new MeshPhysicalMaterial({
      color: WORLD_COLORS.crystal,
      emissive: '#08739a',
      emissiveIntensity: 0.55,
      roughness: 0.1,
      metalness: 0.12,
      transmission: 0.16,
      thickness: 0.8,
      clearcoat: 1,
      clearcoatRoughness: 0.16,
    }),
    water: new MeshPhysicalMaterial({
      color: WORLD_COLORS.water,
      emissive: '#06314d',
      emissiveIntensity: 0.12,
      roughness: 0.18,
      metalness: 0.08,
      transparent: true,
      opacity: 0.84,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      side: DoubleSide,
    }),
    waterfall: new MeshPhysicalMaterial({
      color: '#a7efff',
      emissive: '#287e9d',
      emissiveIntensity: 0.25,
      roughness: 0.08,
      transparent: true,
      opacity: 0.68,
      side: DoubleSide,
    }),
    cloud: new MeshStandardMaterial({ color: '#fffaf0', roughness: 1, transparent: true, opacity: 0.9 }),
    glow: new MeshBasicMaterial({ color: '#c8fbff', transparent: true, opacity: 0.48, depthWrite: false }),
  };
}

function createSurfaceTexture(high: number, middle: number, low: number, bands = false): DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  let state = (high ^ middle ^ low) >>> 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const noise = state / 0xffffffff;
      const stripe = bands ? Math.sin(y * 0.62 + Math.sin(x * 0.3) * 1.4) * 0.18 : 0;
      const mix = Math.max(0, Math.min(1, noise * 0.6 + 0.28 + stripe));
      const from = mix < 0.52 ? low : middle;
      const to = mix < 0.52 ? middle : high;
      const local = mix < 0.52 ? mix / 0.52 : (mix - 0.52) / 0.48;
      const index = (y * size + x) * 4;
      data[index] = ((from >> 16) & 255) * (1 - local) + ((to >> 16) & 255) * local;
      data[index + 1] = ((from >> 8) & 255) * (1 - local) + ((to >> 8) & 255) * local;
      data[index + 2] = (from & 255) * (1 - local) + (to & 255) * local;
      data[index + 3] = 255;
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(bands ? 2 : 5, bands ? 4 : 5);
  texture.needsUpdate = true;
  return texture;
}
