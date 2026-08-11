import * as THREE from 'three';

interface BurstParticle { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; maxLife: number; }

export class Effects {
  readonly root = new THREE.Group();
  private readonly particles: BurstParticle[] = [];
  private readonly ringGeometry = new THREE.TorusGeometry(0.5, 0.035, 8, 32);

  burst(position: THREE.Vector3, color = 0x62fff0, count = 14): void {
    for (let index = 0; index < count; index += 1) {
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
      const particle = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045 + Math.random() * 0.055, 0), material);
      particle.position.copy(position);
      const angle = (index / count) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 1.7 + Math.random() * 2.8;
      const velocity = new THREE.Vector3(Math.cos(angle) * speed, 1.3 + Math.random() * 3.1, Math.sin(angle) * speed);
      const life = 0.55 + Math.random() * 0.35;
      this.root.add(particle);
      this.particles.push({ mesh: particle, velocity, life, maxLife: life });
    }
  }

  ring(position: THREE.Vector3, color = 0xffe269): void {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
    const ring = new THREE.Mesh(this.ringGeometry, material);
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(position);
    this.root.add(ring);
    this.particles.push({ mesh: ring, velocity: new THREE.Vector3(), life: 0.45, maxLife: 0.45 });
  }

  update(delta: number): void {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      particle.life -= delta;
      if (particle.life <= 0) {
        this.root.remove(particle.mesh);
        if (particle.mesh.geometry !== this.ringGeometry) particle.mesh.geometry.dispose();
        (particle.mesh.material as THREE.Material).dispose();
        this.particles.splice(index, 1);
        continue;
      }
      particle.velocity.y -= 7 * delta;
      particle.mesh.position.addScaledVector(particle.velocity, delta);
      const progress = 1 - particle.life / particle.maxLife;
      const material = particle.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = 1 - progress;
      if (particle.mesh.geometry === this.ringGeometry) particle.mesh.scale.setScalar(1 + progress * 3.3);
      else particle.mesh.rotation.x += delta * 6;
    }
  }
}
