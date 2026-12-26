/**
 * Island Survival — bootstrap.
 * Wires core (renderer/physics/loop/input), world (terrain/water/vegetation),
 * player and UI together. Gameplay logic runs at a fixed 30 Hz on GameState
 * via actions; rendering runs at display rate (CLAUDE.md architecture).
 */
import * as THREE from 'three';
import './ui/styles.css';
import { createRenderer } from './core/renderer';
import { initPhysics, PhysicsDebugRenderer } from './core/physics';
import { GameLoop } from './core/loop';
import { Input } from './core/input';
import { ActionBus } from './core/actions';
import { createInitialState, FIRE_TYPES, isNight } from './core/GameState';
import { DayNightCycle } from './core/daynight';
import { Terrain } from './world/terrain';
import { Water } from './world/water';
import { Vegetation } from './world/vegetation';
import { Benchmark } from './dev/benchmark';
import { ModMenu } from './dev/modmenu';
import { PlayerController } from './player/controller';
import { InteractionSystem } from './player/interaction';
import { ArrowSystem } from './player/archery';
import { Viewmodel } from './player/viewmodel';
import { TorchSystem } from './player/torch';
import { ResortMap } from './ui/resortMap';
import { Landmarks } from './world/landmarks';
import { Birds } from './world/birds';
import { Journal } from './ui/journal';
import { LevelBanner } from './ui/levelBanner';
import { Fishing, SPECIES } from './player/fishing';
import { Tutorial } from './ui/tutorial';
import { Surf, nearestSea } from './world/surf';
import { BeachFinds } from './world/beachFinds';
import { Landing } from './world/landing';
import { Resort } from './world/resort';
import { Trails } from './world/trails';
import { Deadwood } from './world/deadwood';
import { STAGES, BOAT_WAIT_SECONDS, boatMoment, boatWatchOpen, navGoal } from './survival/story';
import { StatsSystem } from './survival/stats';
import { Structures } from './building/structures';
import { PlacementSystem } from './building/placement';
import { AnimalSystem } from './enemies/animals';
import { HollowSystem } from './enemies/hollows';
import { RaiderSystem } from './enemies/raiders';
import { NightGuard } from './npc/nightGuard';
import { CaveMouths } from './world/caves';
import { BackpackView } from './ui/backpack';
import { RecipeBook } from './ui/recipebook';
import { ChestPanel } from './ui/chestPanel';
import { FirePanel } from './ui/firePanel';
import { Hud } from './ui/hud';
import { Menus } from './ui/menus';
import { hasSavedSettings, loadSettings, saveSettings, type Settings } from './core/settings';
import { autoStartFor, hardwareTier, readHardware, TIER_KEY } from './core/hardware';
import { AUTO, AUTO_KEY, autoStep, recallAuto, rememberAuto } from './core/quality';
import { STRINGS, resolveLocale, setLocale } from './i18n';
import { hasItem, RECIPES } from './survival/crafting';
import { BLOCK_ENERGY_COST, isBow } from './survival/items';
import { LootCrates } from './world/lootCrates';
import { Weather } from './world/weather';
import { TRADES, tradeLevel } from './survival/trades';
import { SEA_LEVEL } from './world/terrain';
import { AudioSystem } from './core/audio';
import { Footsteps } from './player/footsteps';
import {
  AUTOSAVE_SLOT, clearActiveSlot, deleteSlot, loadActive, saveToSlot, setActiveSlot,
} from './save/persistence';

const DEFAULT_SEED = 1987; // the year the island vanished from the maps (LORE.md)

const loadingEl = document.getElementById('loading')!;
const loadingText = document.getElementById('loading-text')!;

function setLoading(text: string): void {
  loadingText.textContent = text;
}

async function main(): Promise<void> {
  const app = document.getElementById('app')!;

  // Language first: everything below reads STRINGS, and a non-English locale
  // is a lazily fetched chunk that must land before the first label renders.
  const settings = loadSettings();
  // First visit on this browser: guess from the graphics chip where Auto
  // starts (see core/hardware.ts). Players who already chose keep their choice.
  const firstVisit = !hasSavedSettings();
  if (firstVisit) {
    const tier = hardwareTier(readHardware());
    settings.quality = 'auto';
    saveSettings(settings);
    localStorage.setItem(TIER_KEY, tier);
    localStorage.setItem(AUTO_KEY, rememberAuto(autoStartFor(tier)));
  }
  await setLocale(resolveLocale(settings.language));

  setLoading(STRINGS.loading);
  const { renderer, backend } = await createRenderer(app);
  if (import.meta.env.DEV) await (await import('./dev/inspector')).maybeAttachInspector(renderer);

  setLoading(STRINGS.loadingPhysics);
  const { rapier, world: physicsWorld } = await initPhysics();
  physicsWorld.timestep = 1 / 30;

  setLoading(STRINGS.loadingWorld);
  // Continue from the last active save slot, or start fresh.
  const loaded = loadActive();
  const state = loaded?.state ?? createInitialState(DEFAULT_SEED);
  const isFresh = !loaded;
  const bus = new ActionBus(state);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__bus = bus;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 1600);
  camera.rotation.order = 'YXZ';

  const terrain = new Terrain(state.seed);
  scene.add(terrain.mesh);
  terrain.createCollider(rapier, physicsWorld);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__terrain = terrain;

  const water = new Water(terrain);
  scene.add(water.group);

  const vegetation = new Vegetation(state.seed, terrain, rapier, physicsWorld);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__veg = vegetation;
  scene.add(vegetation.group);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__vegetation = vegetation;
  vegetation.applyRemovedIds(state.world.removedObjectIds);
  const landing = new Landing(terrain, rapier, physicsWorld);
  scene.add(landing.group);
  vegetation.clearAround(landing.group.position.x, landing.group.position.z, 7);
  vegetation.clearAround(landing.center.x, landing.center.z, 4);
  for (const c of landing.clearings) vegetation.clearAround(c.x, c.z, c.r);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__landing = landing;
  const resort = new Resort(terrain, landing, vegetation, rapier, physicsWorld);
  scene.add(resort.group);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__resort = resort;
  const buildStart = performance.now();
  const trails = new Trails(state.seed, terrain, landing, vegetation, rapier, physicsWorld);
  scene.add(trails.group);
  vegetation.clearTrail((x, z) => terrain.trailAt(x, z) > 0.25, (x, z) => terrain.trailAt(x, z) > 0.45);
  const deadwood = new Deadwood(state.seed, terrain, vegetation.treePositions(), rapier, physicsWorld);
  scene.add(deadwood.group);
  const crates = new LootCrates(state.seed, terrain, landing, resort, trails, vegetation, bus, rapier, physicsWorld);
  scene.add(crates.group);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__crates = crates;
  if (import.meta.env.DEV) {
    console.info(`[world] trails + dead wood built in ${(performance.now() - buildStart).toFixed(0)} ms`);
    (window as unknown as Record<string, unknown>).__trails = trails;
    (window as unknown as Record<string, unknown>).__deadwood = deadwood;
  }
  if (import.meta.env.DEV) setTimeout(() => ((window as unknown as Record<string, unknown>).__player = player), 0);
  bus.subscribe((action) => {
    if (action.type === 'REMOVE_WORLD_OBJECT') vegetation.removeObject(action.objectId);
  });

  const dayNight = new DayNightCycle(scene, bus, state.seed);

  const input = new Input(renderer.domElement);
  if (isFresh) {
    const spawn = terrain.findBeachSpawn();
    state.spawn = [spawn.x, spawn.y, spawn.z];
    state.player.pos = [spawn.x, spawn.y, spawn.z];
    // Sitting on the sand, looking out to sea (Chris, Dec 26). Forward is (-sin yaw, -cos yaw).
    const sea = nearestSea(terrain, spawn.x, spawn.z);
    state.player.yaw = sea ? Math.atan2(-(sea.x - spawn.x), -(sea.z - spawn.z)) : Math.atan2(-spawn.x, -spawn.z);
    state.player.pitch = -0.04; // the eye rests a touch below the horizon, on the waterline
  }
  const player = new PlayerController(
    rapier, physicsWorld, input, bus, new THREE.Vector3(...state.player.pos),
  );

  player.groundHeight = (x, z) => terrain.heightAt(x, z);
  if (isFresh) player.sitDown();
  let seatedFor = 0; // seconds sat looking at the sea, for the get-up hint

  const structures = new Structures(rapier, physicsWorld, bus);
  scene.add(structures.group);

  const animals = new AnimalSystem(terrain, structures, bus, state.seed, rapier, physicsWorld);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__animals = animals;
  scene.add(animals.group);

  const caves = new CaveMouths(terrain, rapier, physicsWorld, state.seed);
  scene.add(caves.group);
  const landmarks = new Landmarks(state.seed, terrain, trails, caves, vegetation, rapier, physicsWorld);
  scene.add(landmarks.group);
  const birds = new Birds(landmarks);
  scene.add(birds.group);
  const finds = new BeachFinds(state.seed, terrain, vegetation, bus, rapier, physicsWorld);
  scene.add(finds.group);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__finds = finds;
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__landmarks = landmarks;
  const hollows = new HollowSystem(
    terrain, structures, caves, bus, state.seed, rapier, physicsWorld,
  );
  scene.add(hollows.group);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__hollows = hollows;
  const raiders = new RaiderSystem(terrain, structures, bus, state.seed, rapier, physicsWorld);
  scene.add(raiders.group);
  const guard = new NightGuard(terrain, bus, trails.paths, state.seed);
  scene.add(guard.group);
  const weather = new Weather(state.seed, bus, rapier, physicsWorld, () => player.body);
  scene.add(weather.group);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__weather = weather;

  const archery = new ArrowSystem(terrain, animals, hollows, raiders);
  scene.add(archery.group);

  const interaction = new InteractionSystem(
    rapier, physicsWorld, vegetation, structures, animals, hollows, raiders, archery,
    terrain, player, input, bus,
  );
  if (import.meta.env.DEV) Object.assign(window, { __interaction: interaction, __archery: archery, __camera: camera });
  const stats = new StatsSystem(bus, player);
  const placement = new PlacementSystem(scene, terrain, player, input, bus);

  const hud = new Hud(document.body, backend);
  const physicsDebug = new PhysicsDebugRenderer(scene, physicsWorld);
  const backpack = new BackpackView(terrain, player, input, bus);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__backpack = backpack;
  const recipeBook = new RecipeBook(bus);
  const chestPanel = new ChestPanel(bus);
  chestPanel.onClose = () => {
    input.requestPointerLock();
    audio.play('chest_close');
  };
  const firePanel = new FirePanel(bus);
  firePanel.onClose = () => input.requestPointerLock();
  firePanel.onRelight = () => audio.play('fire_light');
  if (import.meta.env.DEV) Object.assign(window, { __firePanel: firePanel });
  // A fire ran out of wood near you: say so (far away, you find it cold).
  structures.onFireOut = (_id, pos) => {
    const p = state.player.pos;
    if (Math.hypot(p[0] - pos.x, p[2] - pos.z) < 25) hud.showToast(STRINGS.fire.wentOut);
  };

  // ---- Game shell: settings + title/intro/death screens ----
  const audio = new AudioSystem(settings.volume);
  const footsteps = new Footsteps(rapier, physicsWorld, terrain, player, audio);
  const surf = new Surf(terrain, audio);
  if (import.meta.env.DEV) Object.assign(window, { __audio: audio, __footsteps: footsteps });
  let fovKick = 0; // sprint FOV offset, in degrees
  const tutorial = new Tutorial(bus);
  let walked = 0; // metres this session, for the tutorial key
  let boatWait = 0; // seconds stood on the jetty while the boat is due
  let lastX = state.player.pos[0];
  let lastZ = state.player.pos[2];
  // Auto graphics: judges fps every couple of seconds of play and eases shadows and resolution.
  let autoQ = recallAuto(localStorage.getItem(AUTO_KEY));
  let autoFrames = 0;
  let autoTime = 0;
  const applyGraphics = (s: Settings) => {
    const auto = s.quality === 'auto';
    dayNight.shadowsEnabled = auto ? autoQ.shadows : s.shadows;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * (auto ? autoQ.scale : s.pixelRatio));
  };
  const judgeAuto = (fps: number) => {
    const next = autoStep(autoQ, fps);
    const changed = next.scale !== autoQ.scale || next.shadows !== autoQ.shadows;
    autoQ = next;
    if (changed) {
      applyGraphics(settings);
      localStorage.setItem(AUTO_KEY, rememberAuto(autoQ));
    }
  };
  if (import.meta.env.DEV) Object.assign(window, { __autoQuality: { get state() { return autoQ; }, get counted() { return autoTime; }, judge: judgeAuto } });
  const applySettings = (s: Settings) => {
    tutorial.enabled = s.tutorialHints;
    player.sensitivity = s.sensitivity;
    camera.fov = s.fov;
    fovKick = 0;
    camera.updateProjectionMatrix();
    applyGraphics(s);
    audio.setVolume(s.volume);
    const hudRoot = document.getElementById('hud');
    if (hudRoot) {
      hudRoot.style.setProperty('--hud-scale', String(s.hudScale));
      hudRoot.style.setProperty('--hud-opacity', String(s.hudOpacity));
      hudRoot.classList.toggle('reduce-motion', s.reducedMotion);
    }
  };
  const menus = new Menus(settings, applySettings);
  if (import.meta.env.DEV) Object.assign(window, { __perf: () => hud.perf, __renderer: renderer, __dayNight: dayNight, __applyGraphics: applyGraphics, __settings: settings });
  const benchmark = new Benchmark(
    terrain, vegetation, player, state,
    // The speed test always measures High (shadows on, full resolution) so
    // results stay comparable whatever the player picked; after, theirs returns.
    (mult) => {
      dayNight.shadowsEnabled = true;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * mult);
    },
    () => backend,
    () => applyGraphics(settings),
    () => `${settings.quality}${settings.quality === 'auto' ? ` (first guess for this computer: ${localStorage.getItem(TIER_KEY) ?? 'none'}; now ${Math.round(autoQ.scale * 100)}% resolution, shadows ${autoQ.shadows ? 'on' : 'off'})` : ''}`,
  );
  applySettings(settings);
  const modMenu = new ModMenu(bus, {
    teleportTo: (x, z) => player.teleport(new THREE.Vector3(x, terrain.heightAt(x, z) + 1.5, z)),
    toSpawn: () => player.teleport(new THREE.Vector3(...state.spawn)),
    toBeach: () => {
      const b = terrain.findBeachSpawn();
      player.teleport(new THREE.Vector3(b.x, b.y + 0.5, b.z));
    },
    notify: (msg) => hud.showToast(msg),
  });

  // ---- Quests/XP + first-person viewmodel ----
  scene.add(camera); // the held item is a child of the camera
  const viewmodel = new Viewmodel(camera);
  const torch = new TorchSystem(camera, bus);
  const journal = new Journal();
  const brochure = new ResortMap(terrain, trails, landing, resort, landmarks);
  const levelBanner = new LevelBanner();
  levelBanner.onShow = (big) => audio.play('level_up', big ? 0.9 : 0.6, big ? 1 : 1.25);
  interaction.onSwing = () => {
    viewmodel.swing();
    audio.play(isBow(state.player.equippedWeapon) ? 'bow_release' : 'swing', 0.6);
  };
  interaction.onDrawStart = () => audio.play('bow_draw', 0.45);
  animals.onKill = (kind, at) => {
    bus.dispatch({ type: 'RECORD_KILL', kind });
    hud.showToast(`${STRINGS.animals[kind]} — ${STRINGS.toasts.kill.toLowerCase()}`);
    audio.playAt('animal_die', at, 0.7, 1, 8);
  };
  hollows.onKill = (at) => {
    bus.dispatch({ type: 'RECORD_KILL', kind: 'hollow' });
    audio.playAt('hollow_dissolve', at, 1, 1, 8);
  };
  raiders.onKill = (at) => {
    bus.dispatch({ type: 'RECORD_KILL', kind: 'raider' });
    audio.playAt('animal_die', at, 0.7, 1, 8);
  };
  // Quest completion & level-up toasts: compare progress after every action.
  let storyCount = state.story.done.length;
  let knownLevel = state.progress.level;
  const tradeLevels = Object.fromEntries(TRADES.map((t) => [t, tradeLevel(state, t)])) as Record<string, number>;

  // The raft: a few lashed logs under the player while paddling.
  const raftMesh = new THREE.Group();
  {
    const logMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1, flatShading: true });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xa98653, roughness: 1, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.4, 7), logMat);
      log.rotation.x = Math.PI / 2;
      log.position.set(-0.68 + i * 0.27, 0, 0);
      raftMesh.add(log);
    }
    for (const z of [-0.8, 0.8]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.05, 0.08), ropeMat);
      band.position.set(0, 0.12, z);
      raftMesh.add(band);
    }
    raftMesh.visible = false;
    scene.add(raftMesh);
  }
  bus.subscribe(() => {
    // Story beats: the journal quietly updates; some beats play a moment.
    // (The old objectives list is replaced by the journal, so no quest toasts.)
    if (storyCount > state.story.done.length) storyCount = state.story.done.length;
    while (storyCount < state.story.done.length) {
      const id = state.story.done[storyCount++];
      const beat = STAGES.flatMap((s) => s.beats).find((b) => b.id === id);
      if (beat?.moment) {
        journal.showMoment(beat.moment, 2);
        audio.play('morning', 0.8);
      } else {
        journal.noteUpdated();
      }
    }
    if (state.progress.level > knownLevel) {
      knownLevel = state.progress.level;
      levelBanner.push(STRINGS.quests.levelUpLabel, `${STRINGS.quests.levelUp} ${knownLevel}`, STRINGS.quests.levelUpPerk, true);
    }
    // Trade level-ups (cooking, carpentry...): a toast and a refreshed recipe book.
    for (const t of TRADES) {
      const lvl = tradeLevel(state, t);
      if (lvl > tradeLevels[t]) {
        tradeLevels[t] = lvl;
        const T = STRINGS.trades;
        const fresh = RECIPES.filter((r) => r.trade === t && r.level === lvl).length;
        const line = fresh === 1 ? T.newRecipe : fresh > 1 ? T.newRecipes.replace('{n}', String(fresh)) : T.skillUpPlain;
        levelBanner.push(T.skillUpLabel, T.skillUpTitle.replace('{trade}', T.names[t]).replace('{level}', String(lvl)), line, false);
        recipeBook.refresh();
      }
    }
  });

  stats.onDeath = () => {
    // Any open modal dies with you.
    backpack.close(false);
    chestPanel.close();
    firePanel.close();
    placement.cancel();
    player.teleport(new THREE.Vector3(...state.spawn));
    document.exitPointerLock();
    menus.showDeath(state.day, () => input.requestPointerLock());
  };
  interaction.onNotify = (msg) => hud.showToast(msg);
  interaction.onPlaceRequest = (kit) => placement.begin(kit);
  interaction.crates = crates;
  interaction.signAt = (h) => landmarks.readAt(h);
  interaction.finds = finds;
  const fishing = new Fishing(scene, camera, terrain, bus);
  interaction.fishing = fishing;
  if (import.meta.env.DEV) Object.assign(window, { __fishing: fishing, __birds: birds, __interaction: interaction });
  fishing.onNotify = (msg) => hud.showToast(msg);
  fishing.onSound = (id, v) => audio.play(id === 'cast' ? 'fish_cast' : id === 'nibble' ? 'fish_plop' : 'fish_splash', v);
  fishing.onCatch = (sp, kg, isNew, best) => {
    const F = STRINGS.fishing;
    const line = isNew ? `${kg} kg · ${F.newKind}` : `${kg} kg · ${F.best} ${best} kg`;
    levelBanner.push(F.caughtLabel, F.names[sp.id as keyof typeof F.names], line, false, isNew);
  };
  if (import.meta.env.DEV) Object.assign(window, { __fishing: fishing, __fishSpecies: SPECIES });
  interaction.onCrateOpened = (found) => {
    audio.play('chest_open', 0.8);
    // Factory gear gets its own line, so a rare find does not slip past in the feed.
    const gear = found.find((f) => f.item === 'bow_recurve' || f.item === 'arrow_sport');
    if (gear) hud.showToast(`${STRINGS.toasts.found} ${STRINGS.items[gear.item]}`);
  };
  interaction.onOpenChest = (chestId) => {
    chestPanel.open(chestId);
    audio.play('chest_open');
  };
  interaction.onOpenFire = (fireId) => firePanel.open(fireId);
  animals.onPlayerHit = () => hud.damageFlash();
  hollows.onPlayerHit = () => hud.damageFlash();
  raiders.onPlayerHit = () => hud.damageFlash();

  // ---- Audio pass: action-driven one-shots (SOUNDS.md ids) ----
  bus.subscribe((action, s) => {
    switch (action.type) {
      case 'ADD_ITEM': audio.play('pickup', 0.7); break;
      case 'TAKE_ITEM':
      case 'STORE_ITEM':
      case 'FIRE_FUEL':
      case 'FIRE_PUT':
      case 'FIRE_TAKE':
      case 'FIRE_STEW': audio.play('pickup', 0.4); break;
      case 'CRAFT': {
        audio.play('craft_done');
        const rid = action.recipeId;
        if (s.knowledge[rid]?.uses === 1) {
          const made = RECIPES.find((r) => r.id === rid)?.result.itemId;
          if (made) hud.showToast(STRINGS.knowledge.toast.replace('{name}', STRINGS.items[made]));
        }
        recipeBook.refresh();
        break;
      }
      case 'BUILD': audio.play('build_place'); break;
      case 'PLACE_OBJECT':
        audio.play(FIRE_TYPES.includes(action.objectType) ? 'fire_light' : 'build_place');
        break;
      case 'TOGGLE_DOOR':
        audio.play(s.world.doorOpen[action.objectId] ? 'door_open' : 'door_close');
        break;
      case 'DEMOLISH': audio.play('demolish'); break;
      case 'REPAIR_STRUCTURE': audio.play('repair'); break;
      case 'DAMAGE_STRUCTURE':
        audio.play(
          s.world.placedObjects.some((o) => o.id === action.objectId)
            ? 'structure_hit' : 'structure_break',
        );
        break;
      case 'DAMAGE_WORLD_OBJECT':
        audio.play(action.objectId.startsWith('tree') ? 'chop_wood' : 'hit_stone');
        break;
      case 'REMOVE_WORLD_OBJECT':
        audio.play(
          action.objectId.startsWith('tree') ? 'tree_fall'
            : action.objectId.startsWith('bush') ? 'bush_rustle' : 'hit_stone',
        );
        break;
      case 'HURT_PLAYER': audio.play('hurt'); break;
      case 'RESPAWN': audio.play('death'); break;
      case 'SLEEP': audio.play('morning'); break;
      case 'MODIFY_STATS':
        // Hotbar consumption feedback (heals/food/drink come through here).
        if ((action.health ?? 0) > 10) audio.play('bandage_use');
        else if ((action.hunger ?? 0) > 5) audio.play('eat');
        else if ((action.thirst ?? 0) > 10) audio.play('drink');
        break;
    }
  });
  // Wooden shield: hold RIGHT mouse to raise. A hit from the front cone is
  // absorbed at an energy cost instead of dealing damage.
  const tryBlock = (ex: number, ez: number): boolean => {
    if (!input.rightHeld || !input.pointerLocked) return false;
    if (!hasItem(state, 'shield_wood') || state.survival.energy < BLOCK_ENERGY_COST) return false;
    const dx = ex - state.player.pos[0];
    const dz = ez - state.player.pos[2];
    const dist = Math.hypot(dx, dz) || 1;
    // Player forward is (-sin yaw, -cos yaw); only frontal (~150°) hits block.
    const facing = (-Math.sin(state.player.yaw) * dx - Math.cos(state.player.yaw) * dz) / dist;
    if (facing < 0.25) return false;
    bus.dispatch({ type: 'MODIFY_STATS', energy: -BLOCK_ENERGY_COST });
    return true;
  };
  animals.playerBlock = tryBlock;
  hollows.playerBlock = tryBlock;
  raiders.playerBlock = tryBlock;
  animals.onBlocked = () => {
    hud.showToast(STRINGS.toasts.blocked);
    audio.play('shield_block');
  };
  hollows.onBlocked = () => {
    hud.showToast(STRINGS.toasts.blocked);
    audio.play('shield_block');
  };
  raiders.onBlocked = () => {
    hud.showToast(STRINGS.toasts.blocked);
    audio.play('shield_block');
  };
  hollows.onHolidayNight = (id) => {
    hud.showToast(STRINGS.holidays[id]);
    audio.play('hollow_whisper', 0.6);
  };
  hollows.onFirstStalk = () => {
    hud.showToast(STRINGS.toasts.stalked);
    audio.play('hollow_whisper', 0.9);
  };
  raiders.onRaidStart = () => {
    hud.showToast(STRINGS.toasts.raid);
    audio.play('raid_start');
  };
  // Bush regrowth: re-show restored vegetation when the day rolls over.
  let lastDay = state.day;
  bus.subscribe(() => {
    if (state.day !== lastDay) {
      lastDay = state.day;
      vegetation.syncRegrown(state.world.removedObjectIds);
    }
  });
  // Every item gain in the game is an ADD_ITEM — one hook feeds the pickup log.
  bus.subscribe((action) => {
    if (action.type === 'ADD_ITEM') {
      hud.pushPickup(action.itemId, STRINGS.items[action.itemId], action.count);
    }
  });
  interaction.isCaptured = () => placement.isBusy;
  player.bowDraw = () => interaction.drawAmount;
  interaction.onSleep = () => {
    hud.sleepFade();
    hud.showToast(STRINGS.toasts.morning);
  };

  // ---- Saves (Phase 4, localStorage stage) ----
  let playedSeconds = 0;
  let autosaveTimer = 0;
  let wasNight = false;
  const earDir = new THREE.Vector3();
  hud.onSaveSlot = (slot) => {
    const ok = saveToSlot(state, slot);
    hud.showToast(ok ? STRINGS.saves.saved : STRINGS.saves.saveFailed);
    hud.refreshSaves();
  };
  hud.onLoadSlot = (slot) => {
    if (window.confirm(STRINGS.saves.confirmLoad)) {
      setActiveSlot(slot);
      window.location.reload();
    }
  };
  hud.onDeleteSlot = (slot) => {
    deleteSlot(slot);
    hud.refreshSaves();
  };
  // Set when the player starts a new game, so the exit-save below doesn't
  // write the old game straight back as the active save.
  let skipExitSave = false;
  hud.onNewGame = () => {
    if (window.confirm(STRINGS.saves.confirmNew)) {
      skipExitSave = true;
      clearActiveSlot();
      window.location.reload();
    }
  };
  // Don't clobber the autosave slot from a fresh game the player abandoned
  // immediately — only persist once they have actually played a bit.
  window.addEventListener('beforeunload', () => {
    if (!skipExitSave && (!isFresh || playedSeconds > 60)) saveToSlot(state, AUTOSAVE_SLOT);
  });

  const eyePos = new THREE.Vector3();
  let menuOrbit = 0;
  const loop = new GameLoop(
    (cb) => renderer.setAnimationLoop(cb),
    (renderDt, alpha) => {
      if (brochure.isOpen) return;
      if (menus.cinematic) {
        // Title/intro: slow cinematic orbit high above the island.
        menuOrbit += renderDt;
        const a = menuOrbit * 0.04;
        camera.position.set(Math.sin(a) * 110, 52, Math.cos(a) * 110);
        camera.lookAt(0, 10, 0);
      } else {
        if (input.pointerLocked) player.applyLook();
        camera.rotation.y = player.yaw;
        camera.rotation.x = player.pitch;
        camera.position.copy(player.getEyePosition(alpha, eyePos));
      }
      raftMesh.visible = !menus.cinematic && player.onRaft;
      if (raftMesh.visible) {
        raftMesh.position.set(camera.position.x, SEA_LEVEL + 0.02 + Math.sin(performance.now() / 700) * 0.03, camera.position.z);
        raftMesh.rotation.y = player.yaw;
      }

      water.updateVisual(renderDt);
      dayNight.updateVisual(camera.position);
      structures.updateVisual(renderDt);
      animals.updateVisual(renderDt, camera);
      hollows.updateVisual(renderDt, camera);
      raiders.updateVisual(renderDt, camera);
      guard.update(renderDt, camera, !menus.cinematic && !loop.paused);
      landing.update(renderDt, camera);
      physicsDebug.update();

      // Held torch: burn fuel, drive the light, and expose it to the enemy
      // fire-fear as a mobile firelight at the player's position.
      torch.update(renderDt);
      const torchFire = torch.lit ? { x: state.player.pos[0], z: state.player.pos[2] } : null;
      animals.litTorch = torchFire;
      hollows.litTorch = torchFire;

      const nearFire =
        torch.lit ||
        structures.nearestDistance(state.player.pos[0], state.player.pos[2], FIRE_TYPES) < 9;

      // Ambience & fire loops (idempotent per frame) + footsteps + nightfall howl.
      const night = isNight(state);
      const inGame = !menus.cinematic && !loop.paused;
      if (inGame && settings.quality === 'auto' && !document.hidden && !benchmark.running) {
        autoFrames++;
        autoTime += renderDt;
        if (autoTime >= AUTO.window) {
          judgeAuto(autoFrames / autoTime);
          autoFrames = 0;
          autoTime = 0;
        }
      } else {
        autoFrames = 0; // menus, pauses and loading hitches are not judged
        autoTime = 0;
      }
      weather.update(renderDt, camera.position, nearFire, inGame);
      dayNight.gloom = weather.amount;
      hud.wet = weather.wet;
      audio.setLoop('amb_rain', inGame && weather.amount > 0.05, 0.7 * weather.amount * (weather.sheltered ? 0.55 : 1));
      audio.setLoop('amb_waves', inGame, 0.5);
      // Soft, so the nature sits behind everything else (Chris, Dec 26: was 0.6 and 0.7).
      audio.setLoop('amb_day_cicadas', inGame && !night, 0.3);
      audio.setLoop('amb_night', inGame && night, 0.35);
      surf.update(renderDt, state.player.pos[0], state.player.pos[2], inGame);
      birds.update(renderDt, state.player.pos[0], state.player.pos[2], inGame);
      finds.update(renderDt, state.player.pos[0], state.player.pos[2]);
      audio.setLoop('campfire_loop', inGame && nearFire && !torch.lit, 0.8);
      audio.setLoop('torch_loop', inGame && torch.lit, 0.6);
      // Sound with direction (S1): the ears follow the camera every frame.
      camera.getWorldDirection(earDir);
      audio.setListener(camera.position.x, camera.position.y, camera.position.z, earDir.x, earDir.y, earDir.z);
      if (inGame && night && !wasNight) {
        // The nightfall howl comes from the nearest wolf, so you know which way the danger is.
        // No wolf out yet: from a random far direction, like a pack across the island.
        const p = state.player.pos;
        const wolf = animals.nearest('wolf', p[0], p[2]);
        const a = Math.random() * Math.PI * 2;
        const from = wolf ?? { x: p[0] + Math.sin(a) * 60, y: p[1] + 8, z: p[2] + Math.cos(a) * 60 };
        audio.playAt('wolf_howl', from, 0.9, 1, 25); // a wolf at 60 m sounds a bit quieter than the old flat 0.5, a close one louder
      }
      wasNight = night;
      if (player.seated && inGame && input.pointerLocked) {
        seatedFor += renderDt;
        // Space gets you up, once the hint has had its moment (an early press still works).
        if (input.consumeKey('Space')) player.standUp();
      }
      const moving =
        input.pointerLocked && !player.sitting &&
        (input.isDown('KeyW') || input.isDown('KeyA') || input.isDown('KeyS') || input.isDown('KeyD'));
      footsteps.update(renderDt, moving);
      const sign = animals.playerSign; // what the animals can see and hear of you
      sign.crouching = player.crouching;
      sign.sprinting = player.isSprinting;
      sign.moving = moving;
      sign.torchLit = torchFire !== null;
      animals.rain = weather.amount;
      hud.update(
        renderDt, dayNight.clockText, state, interaction.target,
        interaction.canSleep, placement.hudInfo(), nearFire,
      );
      journal.update(renderDt, state, inGame && !backpack.isOpen && !menus.anyOpen);
      levelBanner.update(renderDt, inGame && !menus.anyOpen);
      fishing.update(renderDt, inGame && !menus.anyOpen);
      {
        const p = bus.state.player.pos;
        const step = Math.hypot(p[0] - lastX, p[2] - lastZ);
        if (step < 5) walked += step; // ignore teleports (load, respawn)
        lastX = p[0];
        lastZ = p[2];
        const t = interaction.target?.kind;
        const nearStation =
          structures.nearestDistance(p[0], p[2], ['workbench', 'drying_rack', 'forge', 'electronics_bench']) < 4.5;
        if (nearStation && backpack.isOpen) tutorial.learn('workspace');
        tutorial.update(renderDt, {
          moved: walked,
          nearFire,
          canSleep: interaction.canSleep,
          lookingAtWater: t === 'drink' || t === 'fill',
          nearStation,
          seated: player.seated,
          seatedFor,
        }, inGame && !backpack.isOpen && !menus.anyOpen && !journal.isOpen && !hud.helpOpen && !placement.isBusy);

        // Stage 2 set piece: the empty horizon. Wait on the jetty while the
        // boat is due; the sea stays empty and the journal gives up a little.
        const waiting = inGame && boatWatchOpen(bus.state) && landing.onJetty(p[0], p[2]);
        boatWait = waiting ? boatWait + renderDt : 0;
        if (boatWait > BOAT_WAIT_SECONDS) {
          boatWait = 0;
          bus.dispatch({ type: 'NOTE', counter: 'boat_wait' });
          journal.showMoment(boatMoment(bus.state.progress.counters.boat_wait ?? 0), 0.5);
        }
        hud.navTarget = navGoal(bus.state) === 'landing' ? { x: landing.end.x, z: landing.end.z } : null;
      }

      if (input.consumeKey('F3')) physicsDebug.toggle();
      if (input.consumeKey('F4')) hud.toggleDevStats();
      if (input.consumeKey('Backquote') && (input.pointerLocked || modMenu.isOpen)) {
        modMenu.toggle();
        if (!modMenu.isOpen) input.requestPointerLock();
      }
      if (modMenu.isOpen && input.consumeKey('Escape')) {
        modMenu.close();
        input.requestPointerLock();
      }
      if (input.consumeKey('KeyH')) {
        hud.toggleHelp();
        tutorial.learn('help');
      }
      if (input.consumeKey('KeyJ')) {
        journal.toggle(state);
        tutorial.learn('journal');
      }
      if (journal.isOpen) {
        if (input.consumeKey('ArrowRight')) journal.turnPage(1, state);
        if (input.consumeKey('ArrowLeft')) journal.turnPage(-1, state);
      }
      if (placement.menuOpen) tutorial.learn('build');

      viewmodel.setItem(state.player.equippedWeapon);
      viewmodel.draw = interaction.drawAmount;
      viewmodel.update(
        renderDt,
        input.pointerLocked &&
          (input.isDown('KeyW') || input.isDown('KeyA') || input.isDown('KeyS') || input.isDown('KeyD')),
      );

      if (!loop.paused) {
        playedSeconds += renderDt;
        autosaveTimer += renderDt;
        if (autosaveTimer >= 120) {
          autosaveTimer = 0;
          saveToSlot(state, AUTOSAVE_SLOT);
          hud.showToast(STRINGS.saves.autoSaved);
        }
      }
      // Tab only toggles in-game or inside the Σακίδιο — not at the pause menu.
      if (input.consumeKey('Tab') && (input.pointerLocked || backpack.isOpen)) {
        backpack.toggle(camera);
        audio.play(backpack.isOpen ? 'backpack_open' : 'backpack_close', 0.7);
        if (backpack.isOpen) tutorial.learn('backpack');
      }
      if (backpack.isOpen && input.consumeKey('KeyK')) recipeBook.toggle();
      if (!backpack.isOpen && recipeBook.isOpen) recipeBook.close();
      recipeBook.setTab(backpack.isOpen);
      if (backpack.isOpen && input.consumeKey('Escape')) {
        recipeBook.close();
        backpack.close(true);
        audio.play('backpack_close', 0.7);
      }
      // The chest might be destroyed (raid) while its panel is open.
      if (
        chestPanel.isOpen &&
        chestPanel.currentChestId &&
        !state.world.placedObjects.some((o) => o.id === chestPanel.currentChestId)
      ) {
        chestPanel.close();
      }
      // The fire might be taken down or destroyed (raid) while its panel is open.
      if (firePanel.isOpen && !state.world.placedObjects.some((o) => o.id === firePanel.currentFireId)) {
        firePanel.close();
      }
      firePanel.update(renderDt);
      backpack.update(renderDt, camera);

      // Small FOV kick while sprinting, a small zoom at full bow pull (look
      // only; both off with Reduce HUD motion).
      if (!backpack.isOpen) {
        const want = settings.reducedMotion ? 0 : player.isSprinting ? 5 : -6 * interaction.drawAmount;
        const next = fovKick + (want - fovKick) * Math.min(1, renderDt * 6);
        if (Math.abs(next - fovKick) > 0.01) {
          camera.fov += next - fovKick;
          fovKick = next;
          camera.updateProjectionMatrix();
        }
      }

      vegetation.updateCulling(camera.position.x, camera.position.z);
      renderer.render(scene, camera);

      // Live renderer stats for the dev HUD (WebGPU and WebGL name them
      // differently). Read before the overlay pass resets the counters.
      const info = renderer.info as unknown as {
        render?: { drawCalls?: number; calls?: number; triangles?: number };
      };
      hud.perf = {
        calls: info.render?.drawCalls ?? info.render?.calls ?? 0,
        triangles: info.render?.triangles ?? 0,
      };
      benchmark.onFrame(renderDt, hud.perf.calls, hud.perf.triangles);
      // F9: speed test (see src/dev/benchmark.ts). Only while playing.
      if (input.consumeKey('F9') && input.pointerLocked && !benchmark.running) benchmark.start();

      // Σακίδιο overlay pass: same camera, depth cleared, so the cloth draws
      // over any world geometry (the classic viewmodel/UI-layer technique).
      if (backpack.isOpen) {
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(backpack.overlayScene, camera);
        renderer.autoClear = true;
      }
    },
  );
  // E/Esc closes the chest and fire panels. A game step, and the first one:
  // the interaction step drops stray E presses while the cursor is free, so
  // a check after it (in the frame) only caught the press now and then.
  loop.addSystem({
    update: () => {
      if (chestPanel.isOpen && (input.consumeKey('Escape') || input.consumeKey('KeyE'))) chestPanel.close();
      if (firePanel.isOpen && (input.consumeKey('Escape') || input.consumeKey('KeyE'))) firePanel.close();
    },
  });
  loop.addSystem(player);
  loop.addSystem({ update: () => physicsWorld.step() });
  loop.addSystem(placement); // before interaction: owns E/click while placing
  loop.addSystem(interaction);
  loop.addSystem(animals);
  loop.addSystem(hollows);
  loop.addSystem(raiders);
  loop.addSystem(archery);
  loop.addSystem(stats);
  loop.addSystem(dayNight);

  // Pause is tied to pointer lock: Esc releases the lock → menu appears.
  // Exception: the Σακίδιο needs a free cursor while the game keeps running.
  function stowBrochure() {
    brochure.close();
    input.clearPending();
    viewmodel.setVisible(true);
    loop.paused = false;
  }

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'KeyM' || event.repeat || !input.pointerLocked) return;
    if (brochure.isOpen) {
      stowBrochure();
    } else if (!player.sitting && !loop.paused && !menus.anyOpen && !modMenu.isOpen && !backpack.isOpen &&
        !chestPanel.isOpen && !firePanel.isOpen && !journal.isOpen && !hud.helpOpen && !placement.isBusy) {
      brochure.open();
      tutorial.learn('map');
      input.clearPending();
      viewmodel.setVisible(false);
      renderer.render(scene, camera);
      footsteps.update(0, false);
      loop.paused = true;
    }
  });

  input.onLockChange = (locked) => {
    if (!locked) {
      // Player feedback: Esc should CANCEL whatever is active — the pause
      // menu only appears when nothing was open. (Esc always drops pointer
      // lock at browser level; a click resumes, as with the Σακίδιο.)
      if (brochure.isOpen) stowBrochure();
      const hadActivity = placement.isBusy || hud.helpOpen || journal.isOpen;
      if (placement.isBusy) placement.cancel();
      hud.closeHelp();
      journal.close();
      if (hadActivity || backpack.isOpen || chestPanel.isOpen || firePanel.isOpen || menus.anyOpen || modMenu.isOpen) return;
    }
    loop.paused = !locked;
    hud.setPaused(!locked);
  };
  hud.onResume = () => input.requestPointerLock();
  hud.onSettings = (open) => menus.setSettings(open, true);
  menus.onSettingsClosed = () => hud.settingsClosed();
  hud.onMainMenu = () => {
    if (!isFresh || playedSeconds > 60) saveToSlot(state, AUTOSAVE_SLOT);
    window.location.reload();
  };
  const startPlay = () => {
    menus.hideTitle();
    if (isFresh && playedSeconds < 1) menus.showIntro(() => input.requestPointerLock());
    else input.requestPointerLock();
  };
  menus.onPlay = startPlay;
  menus.onNewGame = () => {
    if (!isFresh) {
      if (!window.confirm(STRINGS.saves.confirmNew)) return;
      skipExitSave = true;
      clearActiveSlot();
      window.location.reload();
      return;
    }
    startPlay();
  };
  renderer.domElement.addEventListener('click', () => {
    if (!input.pointerLocked && !backpack.isOpen && !chestPanel.isOpen && !firePanel.isOpen && !menus.anyOpen && !modMenu.isOpen) {
      input.requestPointerLock();
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Boot into the title screen over the cinematic island orbit.
  loop.paused = true;
  hud.setPaused(false);
  menus.showTitle(!isFresh);
  if (import.meta.env.DEV) Object.assign(window, { __loop: loop });
  loop.start();
  loadingEl.classList.add('hidden');
  setTimeout(() => loadingEl.remove(), 600); // gone for good after the fade

  // Shader warm-up. The title orbit never sees the ground up close, so the
  // first gameplay frame used to build GPU programs for hundreds of pieces and
  // freeze. Build them in the background while the title and story are up,
  // looking all four ways from the player's eyes. The intro holds a loading
  // bar while the first frames settle (menus.ts); it does not wait for the
  // warm-up, since the real frame builds whatever is still missing anyway.
  // Measured on a desktop GPU: the freeze after the last line drops from
  // about 8 s to about 2 s once the warm-up has finished (it takes ~35 s,
  // so it is usually done by the end of the story).
  const warmup = { progress: 0 };
  menus.warmup = warmup;
  const warmFirstView = async (): Promise<void> => {
    const savedPos = camera.position.clone();
    const savedRot = camera.rotation.clone();
    const eye = player.getEyePosition(1, new THREE.Vector3());
    vegetation.updateCulling(eye.x, eye.z); // the next frame restores the orbit's
    camera.position.copy(eye);
    const loaded = [0, 0, 0, 0];
    const totals = [0, 0, 0, 0];
    const sum = (a: number[]): number => a.reduce((s, v) => s + v, 0);
    const jobs: Promise<void>[] = [];
    for (let i = 0; i < 4; i++) {
      camera.rotation.set(0, player.yaw + (i * Math.PI) / 2, 0);
      camera.updateMatrixWorld(true);
      // compileAsync gathers what this view sees right away, then builds it
      // a piece at a time, so moving the camera for the next view is safe.
      jobs.push(
        renderer.compileAsync(scene, camera, null, (e) => {
          loaded[i] = e.loaded;
          totals[i] = e.total;
          warmup.progress = Math.min(0.99, sum(loaded) / Math.max(1, sum(totals)));
        }),
      );
    }
    camera.position.copy(savedPos);
    camera.rotation.copy(savedRot);
    camera.updateMatrixWorld(true);
    await Promise.all(jobs);
  };
  const warmStart = performance.now();
  void new Promise<void>((resolve) => setTimeout(resolve, 1000)) // let the title settle first
    .then(warmFirstView)
    .catch((err) => console.warn('[warmup] skipped:', err))
    .finally(() => {
      warmup.progress = 1;
      if (import.meta.env.DEV) console.info(`[warmup] done in ${Math.round(performance.now() - warmStart)} ms`);
    });
}

main().catch((err) => {
  console.error('Boot failed:', err);
  setLoading(`${STRINGS.bootFailed} ${err instanceof Error ? err.message : String(err)}`);
});
