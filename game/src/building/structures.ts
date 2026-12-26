/**
 * Placed structures: builds meshes + colliders from GameState.world
 * .placedObjects, keeps a handle→id map for interaction raycasts, and
 * reacts to actions (PLACE_OBJECT/BUILD add, DEMOLISH remove, TOGGLE_DOOR
 * swings the leaf and toggles its collider). Never mutates state itself.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ActionBus } from '../core/actions';
import { FIRE_TYPES, type PlacedObject, type PlacedObjectType } from '../core/GameState';
import { buildCookRig, buildPieceMesh, PIECE_COLLIDERS, PIECE_SHARED_MATERIALS, type PieceType } from './pieces';
import { COOK_RIG_KEYS, CROP_MODEL_KEYS, hasPieceModel, onPieceModel, pieceModel, PLOT_SOIL_Y, type PieceModelKey } from './pieceModels';
import { GROW_DAYS } from '../core/actions';
import { disposeObject3D } from '../core/three-utils';

const DOOR_OPEN_ANGLE = -1.9; // ~110°, swings inward

interface DoorParts {
  leaf: THREE.Object3D;
  colliderHandle: number | null;
  targetAngle: number;
}

interface StructureInstance {
  id: string;
  type: PlacedObjectType;
  pos: THREE.Vector3;
  group: THREE.Group;
  colliderHandles: number[];
  door?: DoorParts;
  fire?: { flames: THREE.Mesh[]; light: THREE.PointLight; flickerSeed: number; lit: boolean };
  rotY: number;
  /** Garden plots: the crop shown on top, and which stage it shows. */
  crop?: { group: THREE.Group | null; stage: string };
}

/** Young shoots, or a full crop with fruit (red berries / pale herb leaves). */
function buildCropMesh(ready: boolean, crop: string): THREE.Group {
  const g = new THREE.Group();
  // Carrots and potatoes: four real plants, small while young.
  const key = CROP_MODEL_KEYS[crop];
  const first = key ? pieceModel(key) : null;
  if (key && first) {
    const s = ready ? 0.95 : 0.45;
    for (let i = 0; i < 4; i++) {
      const plant = i === 0 ? first : pieceModel(key)!;
      plant.scale.multiplyScalar(s);
      plant.position.set(((i % 2) - 0.5) * 0.5, CROP_BASE_Y, (Math.floor(i / 2) - 0.5) * 0.5);
      plant.rotation.y = i * 1.7;
      g.add(plant);
    }
    return g;
  }
  const leaf = new THREE.MeshStandardMaterial({ color: 0x4f7a32, roughness: 1, flatShading: true });
  const fruit = new THREE.MeshStandardMaterial({
    color: crop === 'herbs' ? 0xa9c97a : 0x9b2d4f, roughness: 0.7, flatShading: true,
  });
  const h = ready ? 0.38 : 0.14;
  for (let i = 0; i < 9; i++) {
    const x = ((i % 3) - 1) * 0.42;
    const z = (Math.floor(i / 3) - 1) * 0.42;
    const plant = new THREE.Mesh(new THREE.ConeGeometry(ready ? 0.14 : 0.05, h, 5), leaf);
    plant.position.set(x, 0.18 + h / 2, z);
    g.add(plant);
    if (ready) {
      const dot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), fruit);
      dot.position.set(x + 0.07, 0.3, z + 0.05);
      g.add(dot);
    }
  }
  return g;
}

/** The built crop shapes stand on this height; the plot model's soil is higher. */
const CROP_BASE_Y = 0.18;

function cropLift(): number {
  return hasPieceModel('garden_plot') ? PLOT_SOIL_Y - CROP_BASE_Y : 0;
}

const CAMPFIRE_BODY = 'campfire-body';
const COOK_RIG = 'cook-rig';

/** The ring of stones and the logs, without the flames: the Meshy model once it loads, else built shapes. */
function buildCampfireBody(ghost: boolean): THREE.Group {
  const model = pieceModel('campfire');
  if (model) {
    model.name = CAMPFIRE_BODY;
    if (ghost) model.traverse((n) => { n.castShadow = false; });
    return model;
  }
  const g = new THREE.Group();
  g.name = CAMPFIRE_BODY;
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8578, roughness: 1, flatShading: true });
  const logMat = new THREE.MeshStandardMaterial({ color: 0x5c3f24, roughness: 1, flatShading: true });

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), stoneMat);
    stone.position.set(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5);
    stone.rotation.y = a * 2.3;
    g.add(stone);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.55, 6), logMat);
    log.position.set(Math.cos(a) * 0.13, 0.24, Math.sin(a) * 0.13);
    log.rotation.set(Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6);
    log.castShadow = !ghost;
    g.add(log);
  }
  return g;
}

function buildRig(): THREE.Group {
  const rig = buildCookRig();
  rig.name = COOK_RIG;
  return rig;
}

/**
 * Campfire: the stone ring and logs + two crossed flame cones.
 * `ghost` builds the preview variant for the placement system; `rig` adds
 * the cooking fire's tripod, pot and grate.
 */
export function buildCampfireMesh(ghost = false, rig = false): THREE.Group {
  const g = new THREE.Group();
  g.add(buildCampfireBody(ghost));
  if (rig) g.add(buildRig());

  if (!ghost) {
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xff8c2a,
      emissive: 0xff6a00,
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const innerMat = flameMat.clone();
    innerMat.color.setHex(0xffd45c);
    innerMat.emissive.setHex(0xffb400);
    // Under the cooking fire's pot the flames stay low, licking its bottom.
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, rig ? 0.3 : 0.55, 6), flameMat);
    flame.position.y = rig ? 0.33 : 0.5;
    flame.name = 'flame';
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.1, rig ? 0.22 : 0.38, 6), innerMat);
    inner.position.y = rig ? 0.3 : 0.45;
    inner.name = 'flame';
    g.add(flame, inner);
  }
  return g;
}

/** The swinging door leaf, hinged on the left jamb of a wall_door. */
function buildDoorLeaf(): THREE.Group {
  const hinge = new THREE.Group();
  hinge.position.set(-0.5, 0, 0);
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x7a5535, roughness: 1, flatShading: true });
  const leafMesh = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.05, 0.07), plankMat);
  leafMesh.position.set(0.48, 1.075, 0);
  leafMesh.castShadow = true;
  const handle = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 6, 5),
    new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.5 }),
  );
  handle.position.set(0.82, 1.05, 0.08);
  hinge.add(leafMesh, handle);
  hinge.name = 'door-leaf';
  return hinge;
}

export class Structures {
  readonly group = new THREE.Group();
  private structures = new Map<string, StructureInstance>();
  /** Structures bucketed by type, so nearestDistance scans only campfires/beds
   *  (a handful) instead of every wall/foundation each render frame. */
  private byType = new Map<PlacedObjectType, Set<StructureInstance>>();
  private handleToId = new Map<number, string>();
  private time = 0;
  private cropDay = -1;
  /** A fire ran out of wood (main shows a line when you are near it). */
  onFireOut: ((id: string, pos: THREE.Vector3) => void) | null = null;

  constructor(
    private rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
    private bus: ActionBus,
  ) {
    for (const obj of bus.state.world.placedObjects) this.add(obj);
    onPieceModel((key) => this.swapToModel(key));
    bus.subscribe((action, state) => {
      if (action.type === 'PLACE_OBJECT' || action.type === 'BUILD') {
        const newest = state.world.placedObjects[state.world.placedObjects.length - 1];
        if (newest && !this.structures.has(newest.id)) this.add(newest);
      } else if (action.type === 'PLANT' || action.type === 'HARVEST_PLOT' || state.day !== this.cropDay) {
        this.cropDay = state.day;
        this.syncCrops();
      }
      if (action.type === 'TOGGLE_DOOR') {
        this.applyDoorState(action.objectId);
      } else if (action.type === 'DEMOLISH' || action.type === 'DAMAGE_STRUCTURE') {
        // The reducer may refuse (unknown id, non-empty chest) or the damage
        // may not be lethal — only tear down visuals when the object is
        // really gone from the state.
        if (!state.world.placedObjects.some((o) => o.id === action.objectId)) {
          this.remove(action.objectId);
        }
      }
    });
  }

  structureIdByColliderHandle(handle: number): string | undefined {
    return this.handleToId.get(handle);
  }

  typeOf(id: string): PlacedObjectType | undefined {
    return this.structures.get(id)?.type;
  }

  positionOf(id: string): THREE.Vector3 | undefined {
    return this.structures.get(id)?.pos;
  }

  /** Nearest structure of any type to (x, z) within maxDist, or null. */
  nearestStructureTo(x: number, z: number, maxDist: number): string | null {
    let best: string | null = null;
    let bestD = maxDist;
    for (const s of this.structures.values()) {
      const d = Math.hypot(x - s.pos.x, z - s.pos.z);
      if (d < bestD) {
        best = s.id;
        bestD = d;
      }
    }
    return best;
  }

  /**
   * Distance from (x, z) to the nearest structure of the given types. A fire
   * counts only while it burns: wolves, sleep, warmth and the crackle all
   * ask through here.
   */
  nearestDistance(x: number, z: number, types: PlacedObjectType[]): number {
    let best = Infinity;
    const fires = this.bus.state.world.fires;
    for (const t of types) {
      const bucket = this.byType.get(t);
      if (!bucket) continue;
      for (const s of bucket) {
        if (s.fire && !((fires[s.id]?.fuel ?? 0) > 0)) continue;
        best = Math.min(best, Math.hypot(x - s.pos.x, z - s.pos.z));
      }
    }
    return best;
  }

  /** Show each garden plot's crop at its current stage (none, shoots, ready). */
  private syncCrops(): void {
    const state = this.bus.state;
    for (const inst of this.byType.get('garden_plot') ?? []) {
      const plot = state.world.plots[inst.id];
      const stage = !plot ? '' : `${plot.crop}:${state.day - plot.plantedDay >= GROW_DAYS ? 'ready' : 'young'}`;
      inst.crop ??= { group: null, stage: '' };
      if (inst.crop.stage === stage) continue;
      if (inst.crop.group) {
        inst.group.remove(inst.crop.group);
        disposeObject3D(inst.crop.group);
        inst.crop.group = null;
      }
      inst.crop.stage = stage;
      if (plot) {
        inst.crop.group = buildCropMesh(stage.endsWith('ready'), plot.crop);
        inst.crop.group.position.y = cropLift();
        inst.group.add(inst.crop.group);
      }
    }
  }

  /**
   * A model finished loading: rebuild the look of every standing piece of
   * that kind (a save builds its pieces before the files arrive). Colliders,
   * crops, flames and the fire light stay as they are.
   */
  private swapToModel(key: PieceModelKey): void {
    // Fires: swap only the part that changed (the stones or the iron rig).
    if (key === 'campfire' || COOK_RIG_KEYS.includes(key)) {
      const part = key === 'campfire' ? CAMPFIRE_BODY : COOK_RIG;
      const types: PlacedObjectType[] = key === 'campfire' ? FIRE_TYPES : ['cookfire'];
      for (const t of types) {
        for (const inst of this.byType.get(t) ?? []) {
          const old = inst.group.getObjectByName(part);
          if (old) {
            inst.group.remove(old);
            disposeObject3D(old, PIECE_SHARED_MATERIALS);
          }
          inst.group.add(key === 'campfire' ? buildCampfireBody(false) : buildRig());
        }
      }
      return;
    }
    if (Object.values(CROP_MODEL_KEYS).includes(key)) {
      // A crop plant model arrived: rebuild every planted crop on the next sync.
      for (const inst of this.byType.get('garden_plot') ?? []) if (inst.crop) inst.crop.stage = '';
      this.syncCrops();
      return;
    }
    const type = key as PieceType;
    for (const inst of this.byType.get(type) ?? []) {
      const keep = inst.crop?.group;
      for (const child of [...inst.group.children]) {
        if (child === keep) continue;
        inst.group.remove(child);
        disposeObject3D(child, PIECE_SHARED_MATERIALS);
      }
      const fresh = buildPieceMesh(type);
      for (const child of [...fresh.children]) inst.group.add(child);
      if (keep) keep.position.y = cropLift();
    }
  }

  /** Register in the id map and the per-type bucket. */
  private index(inst: StructureInstance): void {
    this.structures.set(inst.id, inst);
    let bucket = this.byType.get(inst.type);
    if (!bucket) {
      bucket = new Set();
      this.byType.set(inst.type, bucket);
    }
    bucket.add(inst);
  }

  /** Per render frame: fire flicker + door swing animation. */
  updateVisual(dt: number): void {
    this.time += dt;
    for (const s of this.structures.values()) {
      if (s.fire) {
        const fuel = this.bus.state.world.fires[s.id]?.fuel ?? 0;
        const lit = fuel > 0;
        if (lit !== s.fire.lit) {
          s.fire.lit = lit;
          for (const flame of s.fire.flames) flame.visible = lit;
          if (!lit) {
            // Light off by intensity, never by removing it: a change in the
            // number of lights makes every material rebuild (a long stall).
            s.fire.light.intensity = 0;
            this.onFireOut?.(s.id, s.pos);
          }
        }
        if (lit) {
          const flicker =
            Math.sin(this.time * 9 + s.fire.flickerSeed) * 0.5 +
            Math.sin(this.time * 23 + s.fire.flickerSeed * 2) * 0.5;
          // The last minute of wood (about an hour of game time) burns low.
          const strength = 0.45 + 0.55 * Math.min(1, fuel / 60);
          s.fire.light.intensity = (7 + flicker * 1.6) * strength;
          for (const flame of s.fire.flames) flame.scale.setScalar((1 + flicker * 0.07) * (0.5 + 0.5 * strength));
        }
      }
      if (s.door) {
        const diff = s.door.targetAngle - s.door.leaf.rotation.y;
        if (Math.abs(diff) > 0.001) {
          s.door.leaf.rotation.y += diff * Math.min(1, dt * 7);
        }
      }
    }
  }

  private add(obj: PlacedObject): void {
    if (FIRE_TYPES.includes(obj.type)) this.addCampfire(obj);
    else this.addPiece(obj);
    if (obj.type === 'garden_plot') this.syncCrops();
    // Restore persisted door state (instant, no swing animation on load).
    const inst = this.structures.get(obj.id);
    if (inst?.door && this.bus.state.world.doorOpen[obj.id]) {
      this.applyDoorState(obj.id);
      inst.door.leaf.rotation.y = inst.door.targetAngle;
    }
  }

  private remove(id: string): void {
    const inst = this.structures.get(id);
    if (!inst) return;
    this.group.remove(inst.group);
    // Free this piece's merged geometry (per-instance) + the door leaf /
    // campfire per-instance materials, but keep the app-lifetime shared
    // piece materials that every other structure still references.
    disposeObject3D(inst.group, PIECE_SHARED_MATERIALS);
    const handles = [...inst.colliderHandles];
    if (inst.door?.colliderHandle !== null && inst.door?.colliderHandle !== undefined) {
      handles.push(inst.door.colliderHandle);
    }
    for (const handle of handles) {
      const collider = this.physicsWorld.getCollider(handle);
      if (collider) this.physicsWorld.removeCollider(collider, false);
      this.handleToId.delete(handle);
    }
    this.structures.delete(id);
    this.byType.get(inst.type)?.delete(inst);
  }

  private applyDoorState(id: string): void {
    const inst = this.structures.get(id);
    if (!inst?.door) return;
    const open = !!this.bus.state.world.doorOpen[id];
    inst.door.targetAngle = open ? DOOR_OPEN_ANGLE : 0;
    if (open && inst.door.colliderHandle !== null) {
      const collider = this.physicsWorld.getCollider(inst.door.colliderHandle);
      if (collider) this.physicsWorld.removeCollider(collider, false);
      this.handleToId.delete(inst.door.colliderHandle);
      inst.door.colliderHandle = null;
    } else if (!open && inst.door.colliderHandle === null) {
      inst.door.colliderHandle = this.createBoxCollider(
        inst, [0.5, 1.05, 0.05], [0, 1.05, 0],
      );
    }
  }

  private addCampfire(obj: PlacedObject): void {
    const mesh = buildCampfireMesh(false, obj.type === 'cookfire');
    mesh.position.set(obj.pos[0], obj.pos[1], obj.pos[2]);
    mesh.rotation.y = obj.rotY;
    this.group.add(mesh);

    const light = new THREE.PointLight(0xff9a3c, 7, 14);
    light.position.set(0, 0.9, 0);
    mesh.add(light);

    const inst: StructureInstance = {
      id: obj.id,
      type: obj.type,
      pos: new THREE.Vector3(...obj.pos),
      group: mesh,
      colliderHandles: [],
      rotY: obj.rotY,
      fire: {
        flames: mesh.children.filter((c): c is THREE.Mesh => c.name === 'flame'),
        light,
        flickerSeed: this.structures.size * 2.7,
        lit: true,
      },
    };
    // A save can hold a cold fire: show it cold from the start, with no "went out" line.
    if (!((this.bus.state.world.fires[obj.id]?.fuel ?? 0) > 0)) {
      inst.fire!.lit = false;
      light.intensity = 0;
      for (const flame of inst.fire!.flames) flame.visible = false;
    }
    this.index(inst);
    inst.colliderHandles.push(
      this.createCollider(
        obj.id,
        this.rapier.ColliderDesc.cylinder(0.2, 0.55).setTranslation(obj.pos[0], obj.pos[1] + 0.2, obj.pos[2]),
      ),
    );
  }

  private addPiece(obj: PlacedObject): void {
    const type = obj.type as PieceType;
    const mesh = buildPieceMesh(type);
    mesh.position.set(obj.pos[0], obj.pos[1], obj.pos[2]);
    mesh.rotation.y = obj.rotY;
    this.group.add(mesh);

    const inst: StructureInstance = {
      id: obj.id,
      type: obj.type,
      pos: new THREE.Vector3(...obj.pos),
      group: mesh,
      colliderHandles: [],
      rotY: obj.rotY,
    };
    this.index(inst);

    for (const boxDef of PIECE_COLLIDERS[type]) {
      inst.colliderHandles.push(this.createBoxCollider(inst, boxDef.half, boxDef.offset));
    }

    if (type === 'wall_door') {
      const leaf = buildDoorLeaf();
      mesh.add(leaf);
      inst.door = {
        leaf,
        colliderHandle: this.createBoxCollider(inst, [0.5, 1.05, 0.05], [0, 1.05, 0]),
        targetAngle: 0,
      };
    }
  }

  private createBoxCollider(
    inst: StructureInstance,
    half: [number, number, number] | readonly number[],
    offset: [number, number, number] | readonly number[],
  ): number {
    const sin = Math.sin(inst.rotY);
    const cos = Math.cos(inst.rotY);
    const [ox, oy, oz] = offset;
    const wx = inst.pos.x + ox * cos + oz * sin;
    const wz = inst.pos.z - ox * sin + oz * cos;
    return this.createCollider(
      inst.id,
      this.rapier.ColliderDesc.cuboid(half[0], half[1], half[2])
        .setTranslation(wx, inst.pos.y + oy, wz)
        .setRotation({ x: 0, y: Math.sin(inst.rotY / 2), z: 0, w: Math.cos(inst.rotY / 2) }),
    );
  }

  private createCollider(id: string, desc: RAPIER.ColliderDesc): number {
    const collider = this.physicsWorld.createCollider(desc);
    this.handleToId.set(collider.handle, id);
    return collider.handle;
  }
}
