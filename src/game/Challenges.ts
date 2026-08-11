import * as THREE from 'three';

interface Drone {
  root: THREE.Group;
  pivot: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
  height: number;
}

export class Challenges {
  readonly root = new THREE.Group();
  readonly checkpointPosition = new THREE.Vector3(17, 9.35, -12);
  private readonly drones: Drone[] = [];
  private readonly beaconCore: THREE.Mesh;

  constructor() {
    this.root.name = 'GameplayChallenges';
    this.beaconCore = this.createBeacon();
    this.createDrone(new THREE.Vector3(2, 1.8, -4), 3.2, 0.72, 0);
    this.createDrone(new THREE.Vector3(-18, 5.2, -8), 3.7, -0.62, 2.1);
    this.createDrone(new THREE.Vector3(17, 8.8, -12), 4.9, 0.48, 4.2);
  }

  update(elapsed: number, delta: number): void {
    this.beaconCore.rotation.y += delta * 1.25;
    this.beaconCore.position.y = this.checkpointPosition.y + 1.7 + Math.sin(elapsed * 2.1) * 0.18;
    for (const drone of this.drones) {
      const angle = elapsed * drone.speed + drone.phase;
      drone.root.position.set(
        drone.pivot.x + Math.cos(angle) * drone.radius,
        drone.height + Math.sin(elapsed * 2.5 + drone.phase) * 0.28,
        drone.pivot.z + Math.sin(angle) * drone.radius,
      );
      drone.root.rotation.y += delta * 4.2;
      drone.root.rotation.z = Math.sin(elapsed * 3 + drone.phase) * 0.14;
    }
  }

  touchesHazard(position: THREE.Vector3): boolean {
    return this.drones.some((drone) => drone.root.position.distanceToSquared(position) < 1.4);
  }

  private createBeacon(): THREE.Mesh {
    const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x3a5660, metalness: 0.72, roughness: 0.3 });
    const glowMaterial = new THREE.MeshStandardMaterial({ color: 0x9ffff6, emissive: 0x1df4e7, emissiveIntensity: 3, metalness: 0.4, roughness: 0.18 });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 0.5, 10), baseMaterial);
    pedestal.position.copy(this.checkpointPosition);
    pedestal.castShadow = true;
    this.root.add(pedestal);
    const rings = new THREE.Mesh(new THREE.TorusKnotGeometry(0.45, 0.07, 48, 8), glowMaterial);
    rings.position.set(this.checkpointPosition.x, this.checkpointPosition.y + 1.7, this.checkpointPosition.z);
    rings.castShadow = true;
    this.root.add(rings);
    const light = new THREE.PointLight(0x56fff3, 8, 8, 2);
    light.position.set(this.checkpointPosition.x, this.checkpointPosition.y + 1.7, this.checkpointPosition.z);
    this.root.add(light);
    return rings;
  }

  private createDrone(pivot: THREE.Vector3, radius: number, speed: number, phase: number): void {
    const drone = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.46, 1),
      new THREE.MeshStandardMaterial({ color: 0xff5f73, emissive: 0x9d1029, emissiveIntensity: 0.8, metalness: 0.62, roughness: 0.26 }),
    );
    shell.castShadow = true;
    drone.add(shell);
    for (let index = 0; index < 4; index += 1) {
      const fin = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.72, 4),
        new THREE.MeshStandardMaterial({ color: 0xffc557, emissive: 0x863200, emissiveIntensity: 0.35, metalness: 0.68, roughness: 0.3 }),
      );
      fin.position.set(Math.cos(index * Math.PI / 2) * 0.62, 0, Math.sin(index * Math.PI / 2) * 0.62);
      fin.rotation.z = Math.PI / 2;
      fin.rotation.y = -index * Math.PI / 2;
      drone.add(fin);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eye.position.z = 0.46;
    drone.add(eye);
    const light = new THREE.PointLight(0xff365c, 2.2, 3.2, 2);
    drone.add(light);
    this.root.add(drone);
    this.drones.push({ root: drone, pivot, radius, speed, phase, height: pivot.y + 1.15 });
  }
}
