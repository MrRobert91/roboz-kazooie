import * as THREE from 'three';
import type { CharacterMotionSnapshot } from '../gameplay/types';

const teal = new THREE.MeshStandardMaterial({ color: 0x0eb7b7, roughness: 0.32, metalness: 0.62 });
const tealDark = new THREE.MeshStandardMaterial({ color: 0x08727d, roughness: 0.42, metalness: 0.65 });
const copper = new THREE.MeshStandardMaterial({ color: 0xd77a3f, roughness: 0.28, metalness: 0.86 });
const joint = new THREE.MeshStandardMaterial({ color: 0x26383b, roughness: 0.22, metalness: 0.9 });
const face = new THREE.MeshStandardMaterial({ color: 0x071b22, roughness: 0.14, metalness: 0.52 });
const eye = new THREE.MeshStandardMaterial({ color: 0xcaffff, emissive: 0x25ffff, emissiveIntensity: 4, roughness: 0.1 });

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, shadows = true): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material);
  result.castShadow = shadows;
  result.receiveShadow = shadows;
  return result;
}

export class Robot {
  readonly root = new THREE.Group();
  readonly visual = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly antennaTip: THREE.Mesh;
  private readonly scarf: THREE.Mesh;
  private time = 0;
  private squash = 0;

  constructor() {
    this.root.name = 'Roboz';
    this.root.add(this.visual);

    const hips = mesh(new THREE.CapsuleGeometry(0.34, 0.16, 5, 12), tealDark);
    hips.position.y = 0.82;
    hips.rotation.z = Math.PI / 2;
    this.visual.add(hips);

    const torso = mesh(new THREE.SphereGeometry(0.48, 24, 16), teal);
    torso.scale.set(1, 0.92, 0.88);
    torso.position.y = 1.23;
    this.visual.add(torso);

    const coreRing = mesh(new THREE.TorusGeometry(0.18, 0.045, 10, 28), copper);
    coreRing.position.set(0, 1.22, 0.405);
    this.visual.add(coreRing);
    const core = mesh(new THREE.CircleGeometry(0.13, 24), eye, false);
    core.position.set(0, 1.22, 0.46);
    this.visual.add(core);

    const backPlate = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), copper);
    backPlate.rotation.x = Math.PI / 2;
    backPlate.position.set(0, 1.25, -0.43);
    this.visual.add(backPlate);
    const backGlow = mesh(new THREE.RingGeometry(0.075, 0.125, 20), eye, false);
    backGlow.rotation.y = Math.PI;
    backGlow.position.set(0, 1.25, -0.468);
    this.visual.add(backGlow);

    this.head.position.y = 1.83;
    this.visual.add(this.head);
    const skull = mesh(new THREE.CapsuleGeometry(0.42, 0.28, 8, 18), teal);
    skull.rotation.z = Math.PI / 2;
    this.head.add(skull);
    const faceplate = mesh(new THREE.CapsuleGeometry(0.29, 0.32, 8, 20), face);
    faceplate.rotation.z = Math.PI / 2;
    faceplate.position.set(0, 0, 0.255);
    faceplate.scale.set(1, 0.7, 0.4);
    this.head.add(faceplate);

    for (const x of [-0.17, 0.17]) {
      const socket = mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 20), copper);
      socket.position.set(x, 0.025, 0.39);
      this.head.add(socket);
      const pupil = mesh(new THREE.SphereGeometry(0.065, 16, 12), eye, false);
      pupil.position.set(x, 0.025, 0.405);
      pupil.scale.y = 1.15;
      this.head.add(pupil);
    }

    const antenna = mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.31, 10), copper);
    antenna.position.y = 0.47;
    this.head.add(antenna);
    this.antennaTip = mesh(new THREE.SphereGeometry(0.075, 14, 10), eye, false);
    this.antennaTip.position.y = 0.65;
    this.head.add(this.antennaTip);

    this.scarf = mesh(new THREE.CapsuleGeometry(0.08, 0.72, 5, 12), new THREE.MeshStandardMaterial({ color: 0xffd15c, roughness: 0.7 }));
    this.scarf.position.set(-0.36, 1.48, -0.26);
    this.scarf.rotation.z = 1.02;
    this.visual.add(this.scarf);

    this.makeLimb(this.leftArm, -0.52, 1.43, false);
    this.makeLimb(this.rightArm, 0.52, 1.43, false);
    this.makeLimb(this.leftLeg, -0.25, 0.69, true);
    this.makeLimb(this.rightLeg, 0.25, 0.69, true);

    const glow = new THREE.PointLight(0x3fffee, 1.6, 3.2, 2);
    glow.position.set(0, 1.55, 0.65);
    this.visual.add(glow);
  }

  update(delta: number, motion: CharacterMotionSnapshot): void {
    this.time += delta;
    const run = Math.min(1, motion.planarSpeed / 7);
    const cycle = this.time * (5.5 + run * 5.5);
    const swing = Math.sin(cycle) * run;
    this.leftArm.rotation.x = swing * 0.72;
    this.rightArm.rotation.x = -swing * 0.72;
    this.leftLeg.rotation.x = -swing * 0.82;
    this.rightLeg.rotation.x = swing * 0.82;

    const idle = Math.sin(this.time * 2.2) * 0.018;
    this.head.position.y = 1.83 + idle + Math.abs(Math.sin(cycle)) * run * 0.035;
    this.head.rotation.z = Math.sin(this.time * 1.25) * 0.018;
    this.antennaTip.scale.setScalar(1 + Math.sin(this.time * 5) * 0.08);
    this.scarf.rotation.y = Math.sin(this.time * 4) * 0.12 - run * 0.35;

    const targetSquash = motion.grounded ? Math.abs(Math.sin(cycle)) * run * 0.035 : motion.phase === 'rising' ? -0.06 : 0.04;
    this.squash = THREE.MathUtils.damp(this.squash, targetSquash, 12, delta);
    this.visual.scale.set(1 + this.squash * 0.45, 1 - this.squash, 1 + this.squash * 0.45);
    this.visual.rotation.z = THREE.MathUtils.damp(this.visual.rotation.z, -motion.velocity.x * 0.012, 8, delta);
    this.visual.rotation.x = THREE.MathUtils.damp(this.visual.rotation.x, motion.velocity.z * 0.01, 8, delta);
  }

  bounce(amount = 0.16): void { this.squash = amount; }

  private makeLimb(group: THREE.Group, x: number, y: number, leg: boolean): void {
    group.position.set(x, y, 0);
    this.visual.add(group);
    const connector = mesh(new THREE.SphereGeometry(0.13, 12, 10), joint);
    group.add(connector);
    const limb = mesh(new THREE.CapsuleGeometry(leg ? 0.105 : 0.09, leg ? 0.31 : 0.27, 5, 10), copper);
    limb.position.y = leg ? -0.3 : -0.25;
    group.add(limb);
    const end = mesh(leg ? new THREE.CapsuleGeometry(0.15, 0.19, 5, 12) : new THREE.SphereGeometry(0.14, 12, 10), tealDark);
    end.position.set(0, leg ? -0.59 : -0.5, leg ? 0.08 : 0);
    if (leg) end.rotation.z = Math.PI / 2;
    group.add(end);
  }
}
