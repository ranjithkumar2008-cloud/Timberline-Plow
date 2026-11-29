import * as THREE from 'three';
import { BuildingDef, UpgradeLevels } from '../game/types';
import { ProceduralTextures } from './textures';

export interface TruckVisualRefs {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bladeGroup: THREE.Group;
  wingLeft: THREE.Mesh;
  wingRight: THREE.Mesh;
  exhaustLeft: THREE.Mesh;
  exhaustRight: THREE.Mesh;
  hopperGlow: THREE.Mesh;
  beaconGroup: THREE.Group;
  wheels: {
    fl: THREE.Group;
    fr: THREE.Group;
    rl: THREE.Group;
    rr: THREE.Group;
    spinMeshes: THREE.Mesh[];
    chainRings: THREE.Mesh[];
  };
  applyUpgrades: (upgrades: UpgradeLevels) => void;
}

export function createSnowplowTruck(textures: ProceduralTextures): TruckVisualRefs {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Materials with explicit roughness/metalness contrast
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x262f3d,
    roughness: 0.62,
    metalness: 0.65,
  });
  const cabMat = new THREE.MeshStandardMaterial({
    color: 0xd95338, // Cozy vermilion-red cab
    roughness: 0.34,
    metalness: 0.15,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.45,
    metalness: 0.1,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1a2838,
    roughness: 0.12,
    metalness: 0.5,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e232a,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd6dde6,
    roughness: 0.25,
    metalness: 0.85,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xf0a626,
    roughness: 0.4,
    metalness: 0.35,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.hazardMap,
    roughness: 0.42,
    metalness: 0.25,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d4,
    emissive: 0xffd27d,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffa020,
    emissive: 0xff8800,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  // 1. Heavy Chassis Frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 2.75), steelMat);
  chassis.position.set(0, 0.48, -0.05);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // 2. Main Cab (forward half)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.88, 1.15), cabMat);
  cab.position.set(0, 1.02, 0.25);
  cab.castShadow = true;
  cab.receiveShadow = true;
  bodyGroup.add(cab);

  // 3. Cream Cab Roof Cap
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.14, 1.08), trimMat);
  cabRoof.position.set(0, 1.5, 0.22);
  cabRoof.castShadow = true;
  bodyGroup.add(cabRoof);

  // 4. Rounded Sloped Engine Hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.56, 0.72), cabMat);
  hood.position.set(0, 0.84, 1.02);
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.38, 0.08), steelMat);
  grille.position.set(0, 0.82, 1.38);
  bodyGroup.add(grille);

  // 5. Windshield & Side Windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.42, 0.08), glassMat);
  windshield.position.set(0, 1.24, 0.82);
  windshield.rotation.x = -0.18;
  bodyGroup.add(windshield);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.36, 0.78), glassMat);
  sideWin.position.set(0, 1.22, 0.22);
  bodyGroup.add(sideWin);

  // 6. Headlights (paired warm emissive lamps)
  [-0.48, 0.48].forEach((x) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, 0.82, 1.38);
    bodyGroup.add(lamp);
  });

  // 7. Rear Salt Spreader Hopper (tapered Extrude/Box silhouette)
  const hopper = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.62, 1.12), hazardMat);
  hopper.position.set(0, 0.92, -0.88);
  hopper.castShadow = true;
  hopper.receiveShadow = true;
  bodyGroup.add(hopper);

  // Thermal salt hopper glow core (scales when Salt Melter upgraded)
  const hopperGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffb347,
    emissive: 0xff7b1c,
    emissiveIntensity: 1.3,
    roughness: 0.3,
  });
  const hopperGlow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.85), hopperGlowMat);
  hopperGlow.position.set(0, 1.25, -0.88);
  hopperGlow.visible = false;
  bodyGroup.add(hopperGlow);

  // 8. Twin Chrome Exhaust Stacks (visible when Engine Boost >= 1)
  const exhaustGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.95, 10);
  const exhaustLeft = new THREE.Mesh(exhaustGeo, rimMat);
  exhaustLeft.position.set(-0.62, 1.32, -0.34);
  exhaustLeft.castShadow = true;
  exhaustLeft.visible = false;
  bodyGroup.add(exhaustLeft);

  const exhaustRight = new THREE.Mesh(exhaustGeo, rimMat);
  exhaustRight.position.set(0.62, 1.32, -0.34);
  exhaustRight.castShadow = true;
  exhaustRight.visible = false;
  bodyGroup.add(exhaustRight);

  // 9. Rotating Amber Roof Beacon
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 1.62, 0.25);
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.08, 12), steelMat);
  const beaconBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.16, 12), beaconMat);
  beaconBulb.position.y = 0.11;
  beaconGroup.add(beaconBase, beaconBulb);
  bodyGroup.add(beaconGroup);

  // 10. Articulated Front Plow Blade + Hydraulic Arms + Upgradeable Side Wings
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.38, 1.68);
  bodyGroup.add(bladeGroup);

  const pushArmGeo = new THREE.BoxGeometry(0.14, 0.12, 0.52);
  [-0.44, 0.44].forEach((x) => {
    const arm = new THREE.Mesh(pushArmGeo, steelMat);
    arm.position.set(x, 0.06, -0.2);
    arm.castShadow = true;
    bladeGroup.add(arm);
  });

  // Curved moldboard via ExtrudeGeometry
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.24);
  bladeShape.quadraticCurveTo(0.24, 0.05, 0.06, 0.42);
  bladeShape.lineTo(-0.08, 0.42);
  bladeShape.quadraticCurveTo(0.08, 0.05, -0.1, -0.24);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 2.6,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  bladeGeo.center();
  // Rotate so extrusion depth spans X-axis
  bladeGeo.rotateY(Math.PI / 2);

  const mainBlade = new THREE.Mesh(bladeGeo, bladeMat);
  mainBlade.castShadow = true;
  mainBlade.receiveShadow = true;
  bladeGroup.add(mainBlade);

  const bladeStrip = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.14, 0.08), hazardMat);
  bladeStrip.position.set(0, 0.3, 0.05);
  bladeGroup.add(bladeStrip);

  // Upgradeable side snow wings
  const wingGeo = new THREE.BoxGeometry(0.62, 0.56, 0.14);
  const wingLeft = new THREE.Mesh(wingGeo, bladeMat);
  wingLeft.position.set(-1.45, 0.04, 0.14);
  wingLeft.rotation.y = 0.36;
  wingLeft.castShadow = true;
  wingLeft.visible = false;
  bladeGroup.add(wingLeft);

  const wingRight = new THREE.Mesh(wingGeo, bladeMat);
  wingRight.position.set(1.45, 0.04, 0.14);
  wingRight.rotation.y = -0.36;
  wingRight.castShadow = true;
  wingRight.visible = false;
  bladeGroup.add(wingRight);

  // 11. 4 Chunky Wheels (front pair steers, all spin)
  const spinMeshes: THREE.Mesh[] = [];
  const chainRings: THREE.Mesh[] = [];

  const makeWheel = (x: number, z: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.36, z);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    pivot.add(tire);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.3, 12), rimMat);
    hub.rotation.z = Math.PI / 2;
    pivot.add(hub);

    const chainRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.04, 8, 16),
      new THREE.MeshStandardMaterial({
        color: 0xffc157,
        emissive: 0xff8a1f,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.7,
      }),
    );
    chainRing.rotation.y = Math.PI / 2;
    chainRing.visible = false;
    pivot.add(chainRing);

    spinMeshes.push(tire);
    chainRings.push(chainRing);
    root.add(pivot);
    return pivot;
  };

  const fl = makeWheel(-0.76, 0.82);
  const fr = makeWheel(0.76, 0.82);
  const rl = makeWheel(-0.78, -0.82);
  const rr = makeWheel(0.78, -0.82);

  // Grounded contact shadow disc beneath truck
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 3.8),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  const applyUpgrades = (upgrades: UpgradeLevels) => {
    const bladeScaleX = 1 + upgrades.bladeWidth * 0.16;
    mainBlade.scale.x = bladeScaleX;
    bladeStrip.scale.x = bladeScaleX;

    const showWings = upgrades.bladeWidth >= 1;
    wingLeft.visible = showWings;
    wingRight.visible = showWings;
    if (showWings) {
      const wingOffset = 1.3 * bladeScaleX + 0.18;
      wingLeft.position.x = -wingOffset;
      wingRight.position.x = wingOffset;
    }

    exhaustLeft.visible = upgrades.engineBoost >= 1;
    exhaustRight.visible = upgrades.engineBoost >= 1;
    const exhaustScale = 1 + upgrades.engineBoost * 0.1;
    exhaustLeft.scale.y = exhaustScale;
    exhaustRight.scale.y = exhaustScale;

    for (const ring of chainRings) {
      ring.visible = upgrades.heatedTires >= 1;
    }

    hopperGlow.visible = upgrades.saltMelter >= 1;
  };

  return {
    root,
    bodyGroup,
    bladeGroup,
    wingLeft,
    wingRight,
    exhaustLeft,
    exhaustRight,
    hopperGlow,
    beaconGroup,
    wheels: { fl, fr, rl, rr, spinMeshes, chainRings },
    applyUpgrades,
  };
}

export function createCozyBuilding(def: BuildingDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c6472, roughness: 0.9, metalness: 0.05 });
  const wallMat = new THREE.MeshStandardMaterial({ color: def.wallColor, roughness: 0.82, metalness: 0.04 });
  const roofMat = new THREE.MeshStandardMaterial({ color: def.roofColor, roughness: 0.72, metalness: 0.08 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.88, metalness: 0.02 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x4c3627, roughness: 0.85, metalness: 0.05 });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xff9d2e,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });

  // 1. Stone foundation plinth
  const plinthH = 0.45;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.22, plinthH, def.d + 0.22), stoneMat);
  plinth.position.y = plinthH * 0.5;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main walls
  const bodyH = def.h - 1.5;
  const body = new THREE.Mesh(new THREE.BoxGeometry(def.w, bodyH, def.d), wallMat);
  body.position.y = plinthH + bodyH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Corner timber trim posts
  const postGeo = new THREE.BoxGeometry(0.24, bodyH + 0.1, 0.24);
  [
    [-def.w * 0.5, -def.d * 0.5],
    [def.w * 0.5, -def.d * 0.5],
    [-def.w * 0.5, def.d * 0.5],
    [def.w * 0.5, def.d * 0.5],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, timberMat);
    post.position.set(px, plinthH + bodyH * 0.5, pz);
    group.add(post);
  });

  // 4. Warm glowing windows on all 4 facades
  const winW = 0.82;
  const winH = 0.92;
  const winY = plinthH + bodyH * 0.54;
  [-def.w * 0.26, def.w * 0.26].forEach((wx) => {
    const winFront = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.08), windowGlowMat);
    winFront.position.set(wx, winY, def.d * 0.5 + 0.02);
    const winBack = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.08), windowGlowMat);
    winBack.position.set(wx, winY, -def.d * 0.5 - 0.02);
    group.add(winFront, winBack);
  });
  [-def.d * 0.24, def.d * 0.24].forEach((wz) => {
    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH, winW), windowGlowMat);
    winL.position.set(-def.w * 0.5 - 0.02, winY, wz);
    const winR = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH, winW), windowGlowMat);
    winR.position.set(def.w * 0.5 + 0.02, winY, wz);
    group.add(winL, winR);
  });

  // 5. Pitched gable roof + thick snow blanket
  const roofH = 1.65;
  const roofBaseY = plinthH + bodyH;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-def.w * 0.56, 0);
  roofShape.lineTo(0, roofH);
  roofShape.lineTo(def.w * 0.56, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: def.d + 0.55,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -(def.d + 0.55) * 0.5);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = roofBaseY;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Thick overhanging snow cap on roof
  const snowShape = new THREE.Shape();
  snowShape.moveTo(-def.w * 0.58, 0.06);
  snowShape.lineTo(0, roofH + 0.22);
  snowShape.lineTo(def.w * 0.58, 0.06);
  snowShape.lineTo(def.w * 0.52, -0.08);
  snowShape.lineTo(0, roofH - 0.06);
  snowShape.lineTo(-def.w * 0.52, -0.08);
  snowShape.closePath();

  const snowGeo = new THREE.ExtrudeGeometry(snowShape, {
    depth: def.d + 0.68,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  snowGeo.translate(0, 0, -(def.d + 0.68) * 0.5);
  const roofSnow = new THREE.Mesh(snowGeo, snowCapMat);
  roofSnow.position.y = roofBaseY + 0.06;
  roofSnow.castShadow = true;
  roofSnow.receiveShadow = true;
  group.add(roofSnow);

  // 6. Brick chimney with snow rim
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 1.4, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x873f33, roughness: 0.85 }),
  );
  chimney.position.set(def.w * 0.24, roofBaseY + roofH * 0.65, -def.d * 0.18);
  chimney.castShadow = true;
  group.add(chimney);

  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.14, 0.82), snowCapMat);
  chimneyCap.position.set(def.w * 0.24, roofBaseY + roofH * 0.65 + 0.72, -def.d * 0.18);
  group.add(chimneyCap);

  // 7. Front wooden porch awning & warm door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.55, 0.12), timberMat);
  door.position.set(0, plinthH + 0.78, def.d * 0.5 + 0.04);
  group.add(door);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 0.9), snowCapMat);
  awning.position.set(0, plinthH + 1.75, def.d * 0.5 + 0.42);
  awning.rotation.x = 0.22;
  group.add(awning);

  return group;
}

export function createStreetLamp(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x252d3a, roughness: 0.55, metalness: 0.75 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffebba,
    emissive: 0xffab3b,
    emissiveIntensity: 2.8,
    roughness: 0.18,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.45, 8), ironMat);
  base.position.y = 0.225;
  base.castShadow = true;

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 2.8, 8), ironMat);
  pole.position.y = 1.7;
  pole.castShadow = true;

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 6), ironMat);
  cap.position.y = 3.4;

  const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 8), glowMat);
  globe.position.y = 3.16;

  g.add(base, pole, globe, cap);
  return g;
}

export function createSnowman(x: number, z: number, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf3f7ff, roughness: 0.85 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd6453a, roughness: 0.8 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.6 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf47b20, roughness: 0.55 });

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), snowMat);
  b1.position.y = 0.4;
  b1.castShadow = true;

  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), snowMat);
  b2.position.y = 0.98;
  b2.castShadow = true;

  const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), snowMat);
  b3.position.y = 1.44;
  b3.castShadow = true;

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.24;

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 8), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.44, 0.28);

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12), hatMat);
  hatBrim.position.y = 1.66;
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.26, 12), hatMat);
  hatTop.position.y = 1.8;

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 1.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;

  g.add(b1, b2, b3, scarf, nose, hatBrim, hatTop, shadow);
  return g;
}

export function createPineTree(x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x573b29, roughness: 0.9 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x264d42, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xedf4ff, roughness: 0.88 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.9, 8), trunkMat);
  trunk.position.y = 0.45;
  trunk.castShadow = true;
  g.add(trunk);

  const tiers = [
    { y: 1.4, r: 1.15, h: 1.35 },
    { y: 2.25, r: 0.9, h: 1.2 },
    { y: 3.0, r: 0.62, h: 1.05 },
  ];
  tiers.forEach((t) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 9), pineMat);
    cone.position.y = t.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.72, t.h * 0.46, 9), snowMat);
    cap.position.y = t.y + t.h * 0.28;
    g.add(cap);
  });

  return g;
}

export function createParkBench(x: number, z: number, rotationY = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotationY;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4f31, roughness: 0.85 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.55, metalness: 0.7 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.5), woodMat);
  seat.position.y = 0.45;
  seat.castShadow = true;

  const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 0.08), woodMat);
  back.position.set(0, 0.74, -0.22);
  back.rotation.x = -0.15;

  [-0.55, 0.55].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.48), ironMat);
    leg.position.set(lx, 0.225, 0);
    g.add(leg);
  });

  g.add(seat, back);
  return g;
}
