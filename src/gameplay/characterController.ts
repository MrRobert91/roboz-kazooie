import { MathUtils, Object3D, Vector2, Vector3 } from 'three';
import type {
  CapsuleShape,
  CharacterCollisionWorld,
  CharacterControllerEvents,
  CharacterInput,
  CharacterMotionPhase,
  CharacterMotionSnapshot,
} from './types';

export interface CharacterControllerOptions {
  walkSpeed?: number;
  sprintSpeed?: number;
  groundAcceleration?: number;
  groundDeceleration?: number;
  airAcceleration?: number;
  gravity?: number;
  terminalVelocity?: number;
  jumpSpeed?: number;
  jumpCutGravityMultiplier?: number;
  coyoteTime?: number;
  jumpBufferTime?: number;
  groundProbeDistance?: number;
  groundSnapDistance?: number;
  turnSharpness?: number;
  footstepDistance?: number;
  capsule?: Partial<CapsuleShape>;
  events?: CharacterControllerEvents;
}

const UP = new Vector3(0, 1, 0);

/** A deterministic, frame-rate-independent third-person platformer motor. */
export class CharacterController {
  readonly velocity = new Vector3();
  readonly capsule: CapsuleShape;

  private readonly actor: Object3D;
  private readonly world: CharacterCollisionWorld;
  private readonly events: CharacterControllerEvents;
  private readonly walkSpeed: number;
  private readonly sprintSpeed: number;
  private readonly groundAcceleration: number;
  private readonly groundDeceleration: number;
  private readonly airAcceleration: number;
  private readonly gravity: number;
  private readonly terminalVelocity: number;
  private readonly jumpSpeed: number;
  private readonly jumpCutGravityMultiplier: number;
  private readonly coyoteTime: number;
  private readonly jumpBufferTime: number;
  private readonly groundProbeDistance: number;
  private readonly groundSnapDistance: number;
  private readonly turnSharpness: number;
  private readonly footstepDistance: number;

  private grounded = false;
  private timeSinceGrounded = Number.POSITIVE_INFINITY;
  private timeSinceJumpPressed = Number.POSITIVE_INFINITY;
  private timeInAir = 0;
  private facingAngle = 0;
  private distanceSinceStep = 0;

  constructor(actor: Object3D, world: CharacterCollisionWorld, options: CharacterControllerOptions = {}) {
    this.actor = actor;
    this.world = world;
    this.events = options.events ?? {};
    this.walkSpeed = options.walkSpeed ?? 5.6;
    this.sprintSpeed = options.sprintSpeed ?? 8.25;
    this.groundAcceleration = options.groundAcceleration ?? 34;
    this.groundDeceleration = options.groundDeceleration ?? 42;
    this.airAcceleration = options.airAcceleration ?? 11;
    this.gravity = options.gravity ?? 25;
    this.terminalVelocity = options.terminalVelocity ?? 36;
    this.jumpSpeed = options.jumpSpeed ?? 10.2;
    this.jumpCutGravityMultiplier = options.jumpCutGravityMultiplier ?? 2.15;
    this.coyoteTime = options.coyoteTime ?? 0.13;
    this.jumpBufferTime = options.jumpBufferTime ?? 0.14;
    this.groundProbeDistance = options.groundProbeDistance ?? 0.18;
    this.groundSnapDistance = options.groundSnapDistance ?? 0.25;
    this.turnSharpness = options.turnSharpness ?? 18;
    this.footstepDistance = options.footstepDistance ?? 1.65;
    this.capsule = {
      radius: options.capsule?.radius ?? 0.38,
      height: options.capsule?.height ?? 1.5,
    };
  }

  update(deltaSeconds: number, input: CharacterInput, camera: Object3D): CharacterMotionSnapshot {
    // A capped substep prevents tunnelling after a background-tab frame while
    // retaining identical controls at common refresh rates.
    let remaining = Math.min(Math.max(deltaSeconds, 0), 0.1);
    const firstStepInput = { ...input };
    let result = this.snapshot();
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 60);
      result = this.step(step, firstStepInput, camera);
      firstStepInput.jumpPressed = false;
      remaining -= step;
    }
    return result;
  }

  teleport(position: Vector3, resetVelocity = true): void {
    this.actor.position.copy(position);
    if (resetVelocity) this.velocity.set(0, 0, 0);
    this.grounded = false;
    this.timeSinceGrounded = Number.POSITIVE_INFINITY;
    this.timeInAir = 0;
  }

  snapshot(): CharacterMotionSnapshot {
    const phase: CharacterMotionPhase = this.grounded ? 'grounded' : this.velocity.y > 0 ? 'rising' : 'falling';
    return {
      velocity: this.velocity.clone(),
      planarSpeed: Math.hypot(this.velocity.x, this.velocity.z),
      grounded: this.grounded,
      phase,
      facingAngle: this.facingAngle,
      timeInAir: this.timeInAir,
    };
  }

  private step(delta: number, input: CharacterInput, camera: Object3D): CharacterMotionSnapshot {
    const wasGrounded = this.grounded;
    const previousAirTime = this.timeInAir;
    const groundBeforeMove = this.world.probeGround(this.actor.position, this.groundProbeDistance, this.capsule);
    this.grounded = groundBeforeMove !== null && this.velocity.y <= 0;
    this.timeSinceGrounded = this.grounded ? 0 : this.timeSinceGrounded + delta;
    this.timeInAir = this.grounded ? 0 : this.timeInAir + delta;
    this.timeSinceJumpPressed = input.jumpPressed ? 0 : this.timeSinceJumpPressed + delta;

    const intent = cameraRelativeIntent(input, camera);
    const topSpeed = input.sprint ? this.sprintSpeed : this.walkSpeed;
    const targetX = intent.x * topSpeed;
    const targetZ = intent.z * topSpeed;
    const hasIntent = intent.lengthSq() > 1e-6;
    const acceleration = this.grounded
      ? hasIntent
        ? this.groundAcceleration
        : this.groundDeceleration
      : this.airAcceleration;

    this.velocity.x = moveTowards(this.velocity.x, targetX, acceleration * delta);
    this.velocity.z = moveTowards(this.velocity.z, targetZ, acceleration * delta);

    if (hasIntent) {
      const desiredFacing = Math.atan2(intent.x, intent.z);
      this.facingAngle = dampAngle(this.facingAngle, desiredFacing, this.turnSharpness, delta);
      this.actor.rotation.y = this.facingAngle;
    }

    const canJump = this.grounded || this.timeSinceGrounded <= this.coyoteTime;
    if (this.timeSinceJumpPressed <= this.jumpBufferTime && canJump) {
      this.velocity.y = this.jumpSpeed;
      this.grounded = false;
      this.timeSinceGrounded = Number.POSITIVE_INFINITY;
      this.timeSinceJumpPressed = Number.POSITIVE_INFINITY;
      this.events.onJump?.();
    } else if (!this.grounded) {
      const gravityScale = !input.jumpHeld && this.velocity.y > 0 ? this.jumpCutGravityMultiplier : 1;
      this.velocity.y = Math.max(-this.terminalVelocity, this.velocity.y - this.gravity * gravityScale * delta);
    } else {
      this.velocity.y = Math.min(this.velocity.y, 0);
    }

    const displacement = this.velocity.clone().multiplyScalar(delta);
    const movementStart = this.actor.position.clone();
    const movement = this.world.moveCapsule(this.actor.position, displacement, this.capsule);
    this.actor.position.copy(movement.position);

    let touchedGround = false;
    for (const contact of movement.contacts) {
      if (contact.normal.y > 0.55) {
        touchedGround = true;
        if (this.velocity.y < 0) this.velocity.y = 0;
      } else if (contact.normal.y < -0.55 && this.velocity.y > 0) {
        this.velocity.y = 0;
      } else {
        const intoWall = this.velocity.dot(contact.normal);
        if (intoWall < 0) this.velocity.addScaledVector(contact.normal, -intoWall);
      }
    }

    if (!touchedGround && this.velocity.y <= 0) {
      const snap = this.world.probeGround(this.actor.position, this.groundSnapDistance, this.capsule);
      if (snap) {
        this.actor.position.y = snap.height;
        this.velocity.y = 0;
        touchedGround = true;
      }
    }

    this.grounded = touchedGround;
    if (!wasGrounded && this.grounded && previousAirTime > 0.04) {
      const impactSpeed = Math.max(0, -displacement.y / Math.max(delta, 1e-6));
      this.events.onLand?.(impactSpeed);
    }

    if (this.grounded) {
      const travelled = Math.hypot(
        this.actor.position.x - movementStart.x,
        this.actor.position.z - movementStart.z,
      );
      this.distanceSinceStep += travelled;
      if (this.distanceSinceStep >= this.footstepDistance) {
        this.events.onStep?.(this.distanceSinceStep);
        this.distanceSinceStep %= this.footstepDistance;
      }
    }

    return this.snapshot();
  }
}

function cameraRelativeIntent(input: CharacterInput, camera: Object3D): Vector3 {
  const axes = new Vector2(input.moveX, input.moveY);
  if (axes.lengthSq() > 1) axes.normalize();

  const forward = new Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  if (forward.lengthSq() < 1e-8) forward.set(0, 0, -1);
  forward.normalize();
  const right = forward.clone().cross(UP).normalize();
  return forward.multiplyScalar(axes.y).addScaledVector(right, axes.x);
}

function moveTowards(current: number, target: number, maximumDelta: number): number {
  if (Math.abs(target - current) <= maximumDelta) return target;
  return current + Math.sign(target - current) * maximumDelta;
}

function dampAngle(current: number, target: number, sharpness: number, delta: number): number {
  const difference = MathUtils.euclideanModulo(target - current + Math.PI, Math.PI * 2) - Math.PI;
  return current + difference * (1 - Math.exp(-sharpness * delta));
}
