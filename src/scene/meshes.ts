import * as THREE from 'three';
import {
  BEAM_HEIGHT_Y,
  getLensSpec,
  getPrismVertices,
  LASER_BEAM_OFFSETS,
  LASER_BODY_LENGTH,
  LASER_BODY_WIDTH,
  LENS_HALF_H,
  OPTIC_HEIGHT_Y,
  TABLE_HALF_D,
  TABLE_HALF_W,
} from '../optics/raytracer';
import { OpticalDeviceType } from '../optics/types';
import {
  createContactShadowTexture,
  createLaserTopPlateTexture,
  createRockerSwitchTexture,
} from './textures';

export interface OpticalBenchRig {
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  surfaceMat: THREE.MeshStandardMaterial;
}

export function createOpticalBench(): OpticalBenchRig {
  const group = new THREE.Group();

  // Seamless dark obsidian base slab beneath the smooth black optical surface
  const slabGeo = new THREE.BoxGeometry(TABLE_HALF_W * 2 + 0.6, 0.7, TABLE_HALF_D * 2 + 0.6);
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.5,
    metalness: 0.2,
  });
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.set(0, -0.36, 0);
  slab.receiveShadow = true;
  group.add(slab);

  // Smooth matte-satin black optical surface (no grid lines)
  const surfaceGeo = new THREE.PlaneGeometry(TABLE_HALF_W * 2, TABLE_HALF_D * 2);
  const surfaceMat = new THREE.MeshStandardMaterial({
    color: 0x07090d,
    roughness: 0.38,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.rotation.x = -Math.PI / 2;
  surfaceMesh.position.set(0, 0.0, 0);
  surfaceMesh.receiveShadow = true;
  group.add(surfaceMesh);

  return { group, surfaceMesh, surfaceMat };
}

export interface FlatRotationRing {
  group: THREE.Group;
  ringMat: THREE.LineBasicMaterial;
  tickMat: THREE.LineBasicMaterial;
  hitRing: THREE.Mesh;
}

function createFlatRotationRing(radius: number, target: 'laser' | 'optic'): FlatRotationRing {
  const group = new THREE.Group();

  const pts: THREE.Vector3[] = [];
  const segs = 72;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0.025, Math.sin(a) * radius));
  }
  const ringMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
  });
  const circle = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), ringMat);
  circle.renderOrder = 5;
  group.add(circle);

  // 12 precision 30-degree vernier tick marks + 4 small cardinal ticks
  const tickPts: THREE.Vector3[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0 ? radius - 0.36 : radius - 0.2;
    tickPts.push(
      new THREE.Vector3(Math.cos(a) * inner, 0.026, Math.sin(a) * inner),
      new THREE.Vector3(Math.cos(a) * radius, 0.026, Math.sin(a) * radius),
    );
  }
  const tickMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.0,
  });
  const ticks = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), tickMat);
  ticks.renderOrder = 5;
  group.add(ticks);

  // Invisible flat ring collider on table surface so dragging the ring rotates 360°
  const hitGeo = new THREE.RingGeometry(Math.max(0.5, radius - 0.72), radius + 0.72, 48);
  hitGeo.rotateX(-Math.PI / 2);
  const hitRing = new THREE.Mesh(
    hitGeo,
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
  );
  hitRing.position.y = 0.03;
  hitRing.userData = { kind: 'rotate', target };
  group.add(hitRing);

  return { group, ringMat, tickMat, hitRing };
}

export interface LaserDeviceRig {
  group: THREE.Group;
  switchMeshes: THREE.Mesh[];
  switchMaterials: THREE.MeshStandardMaterial[];
  apertureMaterials: THREE.MeshStandardMaterial[];
  rotationRing: FlatRotationRing;
}

export function createLaserDevice(maxAnisotropy: number): LaserDeviceRig {
  const group = new THREE.Group();

  // Contact shadow
  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(LASER_BODY_LENGTH + 3.4, LASER_BODY_WIDTH + 2.8),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0.2, 0.005, 0);
  group.add(shadowPlane);

  // Clean rounded white plastic enclosure matching reference photo
  const hw = LASER_BODY_LENGTH / 2;
  const hd = LASER_BODY_WIDTH / 2;
  const r = 0.55;
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-hw + r, -hd);
  bodyShape.lineTo(hw - 0.15, -hd);
  bodyShape.quadraticCurveTo(hw, -hd, hw, -hd + 0.15);
  bodyShape.lineTo(hw, hd - 0.15);
  bodyShape.quadraticCurveTo(hw, hd, hw - 0.15, hd);
  bodyShape.lineTo(-hw + r, hd);
  bodyShape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  bodyShape.lineTo(-hw, -hd + r);
  bodyShape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.08,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.09,
    bevelSegments: 5,
  });
  bodyGeo.rotateX(-Math.PI / 2);

  const whitePlasticMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.26,
    metalness: 0.02,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
  });

  const bodyMesh = new THREE.Mesh(bodyGeo, whitePlasticMat);
  bodyMesh.position.y = 0.09;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyMesh.userData = { kind: 'move', target: 'laser' };
  group.add(bodyMesh);

  // Seamless white top markings (TIA 1, TIA 2, TIA 3) directly on white housing
  const topLabelTex = createLaserTopPlateTexture(maxAnisotropy);
  const topLabelGeo = new THREE.PlaneGeometry(LASER_BODY_LENGTH - 0.5, LASER_BODY_WIDTH - 0.45);
  const topLabelMat = new THREE.MeshStandardMaterial({
    map: topLabelTex,
    roughness: 0.28,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const topLabel = new THREE.Mesh(topLabelGeo, topLabelMat);
  topLabel.rotation.x = -Math.PI / 2;
  topLabel.position.set(0, 1.262, 0);
  topLabel.userData = { kind: 'move', target: 'laser' };
  group.add(topLabel);

  // Molded white bridge rib connecting the 3 front white cylindrical barrels (as in photo)
  const bridgeGeo = new THREE.BoxGeometry(0.62, 0.72, 3.6);
  const bridge = new THREE.Mesh(bridgeGeo, whitePlasticMat);
  bridge.position.set(hw + 0.28, 0.42, 0);
  bridge.castShadow = true;
  bridge.userData = { kind: 'move', target: 'laser' };
  group.add(bridge);

  // 3 Independent Red Rocker Switches (black bezel + red rocker with I/O) & 3 White Cylindrical Nozzles
  const switchMeshes: THREE.Mesh[] = [];
  const switchMaterials: THREE.MeshStandardMaterial[] = [];
  const apertureMaterials: THREE.MeshStandardMaterial[] = [];

  const bezelGeo = new THREE.BoxGeometry(1.12, 0.14, 0.74);
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.55,
    metalness: 0.1,
  });

  const rockerTex = createRockerSwitchTexture(maxAnisotropy);
  const rockerGeo = new THREE.BoxGeometry(0.86, 0.24, 0.54);

  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.92, 28);
  barrelGeo.rotateZ(Math.PI / 2);

  const tipCapGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.04, 20);
  tipCapGeo.rotateZ(Math.PI / 2);
  const tipCapMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.2,
  });

  const apertureGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.05, 20);
  apertureGeo.rotateZ(Math.PI / 2);

  LASER_BEAM_OFFSETS.forEach((zOff, i) => {
    // Black switch bezel
    const bezel = new THREE.Mesh(bezelGeo, bezelMat);
    bezel.position.set(0.42, 1.28, zOff);
    bezel.castShadow = true;
    bezel.userData = { kind: 'switch', switchIndex: i };
    group.add(bezel);

    // Red rocker switch with crisp white I / O markings
    const sMat = new THREE.MeshStandardMaterial({
      map: rockerTex,
      color: 0xffffff,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.22,
      roughness: 0.3,
      metalness: 0.05,
    });
    const rocker = new THREE.Mesh(rockerGeo, sMat);
    rocker.position.set(0.42, 1.37, zOff);
    rocker.rotation.z = 0.18;
    rocker.castShadow = true;
    rocker.userData = { kind: 'switch', switchIndex: i };
    group.add(rocker);
    switchMeshes.push(rocker);
    switchMaterials.push(sMat);

    // Larger invisible hit box over switch for effortless clicking
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.55, 0.95),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitBox.position.set(0.42, 1.4, zOff);
    hitBox.userData = { kind: 'switch', switchIndex: i };
    group.add(hitBox);

    // Molded white cylindrical laser barrel (matching reference photo)
    const barrel = new THREE.Mesh(barrelGeo, whitePlasticMat);
    barrel.position.set(hw + 0.39, BEAM_HEIGHT_Y, zOff);
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    barrel.userData = { kind: 'move', target: 'laser' };
    group.add(barrel);

    // Recessed dark front ring
    const tipCap = new THREE.Mesh(tipCapGeo, tipCapMat);
    tipCap.position.set(hw + 0.84, BEAM_HEIGHT_Y, zOff);
    group.add(tipCap);

    // Glowing laser aperture dot
    const apMat = new THREE.MeshStandardMaterial({
      color: 0xff1e56,
      emissive: 0xff1e56,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    const aperture = new THREE.Mesh(apertureGeo, apMat);
    aperture.position.set(hw + 0.85, BEAM_HEIGHT_Y, zOff);
    group.add(aperture);
    apertureMaterials.push(apMat);
  });

  // Flat 360° compass rotation ring around laser device
  const rotationRing = createFlatRotationRing(4.85, 'laser');
  group.add(rotationRing.group);

  return {
    group,
    switchMeshes,
    switchMaterials,
    apertureMaterials,
    rotationRing,
  };
}

export interface OpticDeviceRig {
  group: THREE.Group;
  glassMaterial: THREE.MeshPhysicalMaterial;
  rotationRing: FlatRotationRing;
}

function buildOptic2DShape(type: OpticalDeviceType): THREE.Shape {
  const shape = new THREE.Shape();
  if (type === 'prism') {
    const [A, B, C] = getPrismVertices();
    shape.moveTo(A.x, -A.z);
    shape.lineTo(C.x, -C.z);
    shape.lineTo(B.x, -B.z);
    shape.closePath();
    return shape;
  }

  const spec = getLensSpec(type);
  const steps = 40;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lz = spec.halfH - t * (2 * spec.halfH);
    const x =
      spec.left.kind === 'flat'
        ? spec.left.x
        : spec.left.cx +
          spec.left.bulgeSign * Math.sqrt(Math.max(0, spec.left.r * spec.left.r - lz * lz));
    if (i === 0) shape.moveTo(x, -lz);
    else shape.lineTo(x, -lz);
  }

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lz = -spec.halfH + t * (2 * spec.halfH);
    const x =
      spec.right.kind === 'flat'
        ? spec.right.x
        : spec.right.cx +
          spec.right.bulgeSign * Math.sqrt(Math.max(0, spec.right.r * spec.right.r - lz * lz));
    shape.lineTo(x, -lz);
  }

  shape.closePath();
  return shape;
}

export function createOpticDevice(type: OpticalDeviceType): OpticDeviceRig {
  const group = new THREE.Group();

  // Contact shadow
  const shadowTex = createContactShadowTexture();
  const shadowW = type === 'prism' ? 10.5 : 4.2;
  const shadowD = type === 'prism' ? 9.5 : 10.2;
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowW, shadowD),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.005;
  group.add(shadowPlane);

  const shape = buildOptic2DShape(type);
  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: OPTIC_HEIGHT_Y - 0.06,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 32,
  });
  extrudeGeo.rotateX(-Math.PI / 2);

  // Pure, clean crystal-clear optical glass block (no protruding pins or side knobs)
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.22,
    roughness: 0.04,
    metalness: 0.0,
    ior: 1.5,
    reflectivity: 0.94,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const glassMesh = new THREE.Mesh(extrudeGeo, glassMaterial);
  glassMesh.position.y = 0.03;
  glassMesh.renderOrder = 3;
  glassMesh.userData = { kind: 'move', target: 'optic' };
  group.add(glassMesh);

  // Crisp optical edge contours glowing subtly on the smooth black surface
  const edgesGeo = new THREE.EdgesGeometry(extrudeGeo, 24);
  const edgesMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.55,
  });
  const edges = new THREE.LineSegments(edgesGeo, edgesMat);
  edges.position.y = 0.03;
  edges.renderOrder = 4;
  group.add(edges);

  // Invisible solid hit proxy so raycasting & dragging crystal-clear glass is rock-solid
  const hitProxy = new THREE.Mesh(
    extrudeGeo,
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
  );
  hitProxy.position.y = 0.03;
  hitProxy.userData = { kind: 'move', target: 'optic' };
  group.add(hitProxy);

  // For lenses: add subtle etched center axis hairline & Quang tâm O dot
  if (type !== 'prism') {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, OPTIC_HEIGHT_Y + 0.012, -LENS_HALF_H + 0.12),
      new THREE.Vector3(0, OPTIC_HEIGHT_Y + 0.012, LENS_HALF_H - 0.12),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.42,
    });
    const midLine = new THREE.Line(lineGeo, lineMat);
    midLine.renderOrder = 6;
    group.add(midLine);

    const oDotGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24);
    const oDotMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const oDot = new THREE.Mesh(oDotGeo, oDotMat);
    oDot.position.set(0, OPTIC_HEIGHT_Y + 0.014, 0);
    oDot.renderOrder = 6;
    group.add(oDot);
  }

  // Flat 360° compass rotation ring around optical block
  const ringRadius = type === 'prism' ? 5.35 : 5.15;
  const rotationRing = createFlatRotationRing(ringRadius, 'optic');
  group.add(rotationRing.group);

  return { group, glassMaterial, rotationRing };
}
