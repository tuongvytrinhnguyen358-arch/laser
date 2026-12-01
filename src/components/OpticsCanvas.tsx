import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BEAM_HEIGHT_Y,
  computeLensFocalLength,
  TABLE_HALF_D,
  TABLE_HALF_W,
} from '../optics/raytracer';
import {
  LaserState,
  OpticalDeviceType,
  OpticState,
  ProjectedLabel,
  SimulationResult,
} from '../optics/types';
import {
  createLaserDevice,
  createOpticDevice,
  createOpticalBench,
  LaserDeviceRig,
  OpticDeviceRig,
  OpticalBenchRig,
} from '../scene/meshes';

interface OpticsCanvasProps {
  laser: LaserState;
  optic: OpticState;
  simulation: SimulationResult;
  showAnnotations: boolean;
  isTopDown: boolean;
  interactionMode: 'move' | 'rotate';
  onLaserChange: (next: LaserState) => void;
  onOpticChange: (next: OpticState) => void;
}

interface ScreenLabel {
  id: string;
  text: string;
  left: number;
  top: number;
  color: string;
  visible: boolean;
}

type DragState =
  | { kind: 'move'; target: 'laser' | 'optic'; offsetX: number; offsetZ: number }
  | { kind: 'rotate'; target: 'laser' | 'optic'; startPointerAngle: number; startObjAngle: number }
  | null;

// Pre-allocated scratch math helpers (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _rayHit = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeGroupResources(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments || obj instanceof THREE.LineLoop) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}

export const OpticsCanvas: React.FC<OpticsCanvasProps> = ({
  laser,
  optic,
  simulation,
  showAnnotations,
  isTopDown,
  interactionMode,
  onLaserChange,
  onOpticChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [screenLabels, setScreenLabels] = useState<ScreenLabel[]>([]);
  const [cursorStyle, setCursorStyle] = useState<string>('grab');

  // Keep latest props & callbacks in refs so the Three.js scene mounts once and never resets
  const laserRef = useRef(laser);
  laserRef.current = laser;
  const opticRef = useRef(optic);
  opticRef.current = optic;
  const simRef = useRef(simulation);
  simRef.current = simulation;
  const showAnnotationsRef = useRef(showAnnotations);
  showAnnotationsRef.current = showAnnotations;
  const interactionModeRef = useRef(interactionMode);
  interactionModeRef.current = interactionMode;
  const onLaserChangeRef = useRef(onLaserChange);
  onLaserChangeRef.current = onLaserChange;
  const onOpticChangeRef = useRef(onOpticChange);
  onOpticChangeRef.current = onOpticChange;

  // Imperative scene sync handles
  const sceneHandlesRef = useRef<{
    requestRender: () => void;
    rebuildOpticMesh: (type: OpticalDeviceType) => void;
    syncOpticsVisuals: () => void;
    triggerCameraPreset: (topDown: boolean) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070b);
    scene.fog = new THREE.Fog(0x05070b, 55, 110);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.2, 200);
    // Initial angled 3D showcase view
    camera.position.set(-1.5, 22.5, 19.5);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // 3-Point Studio Lighting Rig calibrated for smooth black optical surface
    const hemiLight = new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.58);
    hemiLight.position.set(0, 30, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
    keyLight.position.set(-10, 26, 14);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -26;
    keyLight.shadow.camera.right = 26;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.8);
    rimLight.position.set(14, 16, -16);
    scene.add(rimLight);

    const maxAnisotropy = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();

    // Smooth black optical bench
    const benchRig: OpticalBenchRig = createOpticalBench();
    scene.add(benchRig.group);

    // 3-Beam Laser Device
    const laserRig: LaserDeviceRig = createLaserDevice(maxAnisotropy);
    scene.add(laserRig.group);

    // Active Optic Device Container
    let currentOpticType: OpticalDeviceType = opticRef.current.type;
    let opticRig: OpticDeviceRig = createOpticDevice(currentOpticType);
    scene.add(opticRig.group);

    // Dynamic Ray & Guide Groups
    const raysGroup = new THREE.Group();
    const guidesGroup = new THREE.Group();
    scene.add(raysGroup);
    scene.add(guidesGroup);

    // Shared materials/geometries for beam segments
    const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, false);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 12;
    controls.maxDistance = 54;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minPolarAngle = 0.0;
    controls.target.set(0, 0, 0);

    // Smooth camera preset transition state
    let cameraAnimating = false;
    const camTargetPos = new THREE.Vector3();
    const camTargetLook = new THREE.Vector3(0, 0, 0);

    controls.addEventListener('start', () => {
      cameraAnimating = false;
      requestRender();
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    // Switch animation targets
    const switchAngles = [0, 0, 0];

    // Label projection helper (updates React DOM overlay only when needed)
    let lastLabelsSignature = '';
    function updateProjectedLabels(labels: ProjectedLabel[]) {
      const w = container?.clientWidth || window.innerWidth;
      const h = container?.clientHeight || window.innerHeight;
      const next: ScreenLabel[] = labels.map((lbl) => {
        _vec3.set(lbl.x, lbl.y ?? 0.25, lbl.z);
        _vec3.project(camera);
        const visible = _vec3.z < 1 && _vec3.x >= -0.95 && _vec3.x <= 0.95 && _vec3.y >= -0.95 && _vec3.y <= 0.95;
        return {
          id: lbl.id,
          text: lbl.text,
          left: Math.round((( _vec3.x + 1) / 2) * w),
          top: Math.round(((-_vec3.y + 1) / 2) * h),
          color: lbl.color || '#0F172A',
          visible,
        };
      });
      const sig = next.map((l) => `${l.id}:${l.left},${l.top},${l.text},${l.visible}`).join('|');
      if (sig !== lastLabelsSignature) {
        lastLabelsSignature = sig;
        setScreenLabels(next);
      }
    }

    function addBeamCylinder(
      startX: number,
      startZ: number,
      endX: number,
      endZ: number,
      y: number,
      radius: number,
      colorHex: string,
      opacity: number,
      renderOrder: number,
      parent: THREE.Group,
    ) {
      const dx = endX - startX;
      const dz = endZ - startZ;
      const len = Math.hypot(dx, dz);
      if (len < 0.005) return;

      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: opacity < 1,
        opacity,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(unitCylGeo, mat);
      mesh.position.set((startX + endX) * 0.5, y, (startZ + endZ) * 0.5);
      mesh.scale.set(radius, len, radius);
      _vec3B.set(dx / len, 0, dz / len);
      mesh.quaternion.setFromUnitVectors(_upY, _vec3B);
      mesh.renderOrder = renderOrder;
      parent.add(mesh);
    }

    let dragState: DragState = null;
    let hoveredTarget: 'laser' | 'optic' | null = null;

    function updateRingOpacities() {
      const baseRotate = interactionModeRef.current === 'rotate' ? 0.34 : 0.0;
      const activeTarget = dragState ? dragState.target : hoveredTarget;

      const laserOp = activeTarget === 'laser' ? (dragState?.kind === 'rotate' ? 0.9 : 0.55) : baseRotate;
      const opticOp = activeTarget === 'optic' ? (dragState?.kind === 'rotate' ? 0.9 : 0.55) : baseRotate;

      laserRig.rotationRing.ringMat.opacity = laserOp;
      laserRig.rotationRing.tickMat.opacity = laserOp * 0.85;
      opticRig.rotationRing.ringMat.opacity = opticOp;
      opticRig.rotationRing.tickMat.opacity = opticOp * 0.85;
    }

    function syncOpticsVisuals() {
      const l = laserRef.current;
      const o = opticRef.current;
      const sim = simRef.current;

      // Update laser transform (remember ry = -angle to match XZ raytracer!)
      laserRig.group.position.set(l.x, 0, l.z);
      laserRig.group.rotation.y = -l.angle;

      l.beams.forEach((on, i) => {
        const swMat = laserRig.switchMaterials[i];
        const apMat = laserRig.apertureMaterials[i];
        if (on) {
          swMat.color.setHex(0xffffff);
          swMat.emissive.setHex(0x991b1b);
          swMat.emissiveIntensity = 0.28;
          apMat.color.setHex(0xff1e56);
          apMat.emissive.setHex(0xff1e56);
          apMat.emissiveIntensity = 2.0;
        } else {
          swMat.color.setHex(0x888888);
          swMat.emissive.setHex(0x000000);
          swMat.emissiveIntensity = 0;
          apMat.color.setHex(0x1e293b);
          apMat.emissive.setHex(0x000000);
          apMat.emissiveIntensity = 0;
        }
      });

      // Update optic transform & glass IOR visual cue
      opticRig.group.position.set(o.x, 0, o.z);
      opticRig.group.rotation.y = -o.angle;
      opticRig.glassMaterial.ior = o.ior;

      // Rebuild laser ray meshes cleanly
      disposeGroupResources(raysGroup);
      raysGroup.clear();

      for (const seg of sim.segments) {
        const isWhite = seg.color === '#F8FAFC' || seg.color === '#FFFFFF';
        // Crisp bright core at beam height
        addBeamCylinder(
          seg.start.x,
          seg.start.z,
          seg.end.x,
          seg.end.z,
          BEAM_HEIGHT_Y,
          isWhite ? 0.045 : 0.038,
          seg.color,
          0.98,
          7,
          raysGroup,
        );
        // Subtle glow sheath around laser core
        addBeamCylinder(
          seg.start.x,
          seg.start.z,
          seg.end.x,
          seg.end.z,
          BEAM_HEIGHT_Y,
          isWhite ? 0.11 : 0.095,
          seg.color,
          isWhite ? 0.24 : 0.22,
          6,
          raysGroup,
        );
        // Crisp table-surface projected laser trace so top-down & angled views pop on #F8FAFC
        addBeamCylinder(
          seg.start.x,
          seg.start.z,
          seg.end.x,
          seg.end.z,
          0.025,
          0.028,
          seg.color,
          isWhite ? 0.35 : 0.45,
          2,
          raysGroup,
        );
      }

      // Diverging lens virtual backward rays (always drawn automatically)
      for (const vSeg of sim.virtualSegments) {
        const pts = [
          new THREE.Vector3(vSeg.start.x, BEAM_HEIGHT_Y, vSeg.start.z),
          new THREE.Vector3(vSeg.end.x, BEAM_HEIGHT_Y, vSeg.end.z),
        ];
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineDashedMaterial({
          color: 0xf472b6,
          dashSize: 0.45,
          gapSize: 0.3,
          transparent: true,
          opacity: 0.85,
        });
        const line = new THREE.Line(geo, mat);
        line.computeLineDistances();
        line.renderOrder = 7;
        raysGroup.add(line);
      }

      // Rebuild textbook annotations (normals, principal axis Δ, F, F', angle arcs)
      disposeGroupResources(guidesGroup);
      guidesGroup.clear();

      if (showAnnotationsRef.current) {
        // Prism normals & angle arcs
        for (const n of sim.normals) {
          const pts = [
            new THREE.Vector3(n.point.x, BEAM_HEIGHT_Y + 0.02, n.point.z),
            new THREE.Vector3(
              n.point.x + n.normal.x * n.length,
              BEAM_HEIGHT_Y + 0.02,
              n.point.z + n.normal.z * n.length,
            ),
          ];
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const mat = new THREE.LineDashedMaterial({
            color: 0x94a3b8,
            dashSize: 0.3,
            gapSize: 0.22,
          });
          const line = new THREE.Line(geo, mat);
          line.computeLineDistances();
          line.renderOrder = 8;
          guidesGroup.add(line);
        }

        for (const arc of sim.angleArcs) {
          let diff = arc.endAngle - arc.startAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const pts: THREE.Vector3[] = [];
          const steps = 18;
          for (let s = 0; s <= steps; s++) {
            const a = arc.startAngle + (diff * s) / steps;
            pts.push(
              new THREE.Vector3(
                arc.center.x + Math.cos(a) * arc.radius,
                BEAM_HEIGHT_Y + 0.03,
                arc.center.z + Math.sin(a) * arc.radius,
              ),
            );
          }
          const arcLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineBasicMaterial({ color: arc.color }),
          );
          arcLine.renderOrder = 8;
          guidesGroup.add(arcLine);
        }

        // Lens principal axis Δ & focal markers F, F'
        if (o.type !== 'prism') {
          const fLen = computeLensFocalLength(o.type, o.ior);
          const absF = Math.abs(fLen);
          const ax = Math.cos(o.angle);
          const az = Math.sin(o.angle);
          const span = Math.max(18, absF + 5);

          const axisPts = [
            new THREE.Vector3(o.x - ax * span, 0.04, o.z - az * span),
            new THREE.Vector3(o.x + ax * span, 0.04, o.z + az * span),
          ];
          const axisLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(axisPts),
            new THREE.LineDashedMaterial({
              color: 0x94a3b8,
              dashSize: 0.55,
              gapSize: 0.25,
              transparent: true,
              opacity: 0.72,
            }),
          );
          axisLine.computeLineDistances();
          axisLine.renderOrder = 4;
          guidesGroup.add(axisLine);

          const isConv = fLen > 0;
          const fLeft = { x: o.x - ax * absF, z: o.z - az * absF };
          const fRight = { x: o.x + ax * absF, z: o.z + az * absF };

          const addFocusMarker = (pt: { x: number; z: number }, colorHex: number) => {
            if (Math.abs(pt.x) > TABLE_HALF_W || Math.abs(pt.z) > TABLE_HALF_D) return;
            const dot = new THREE.Mesh(
              new THREE.CylinderGeometry(0.18, 0.18, 0.06, 20),
              new THREE.MeshBasicMaterial({ color: colorHex }),
            );
            dot.position.set(pt.x, 0.04, pt.z);
            dot.renderOrder = 8;
            guidesGroup.add(dot);

            const ringPts: THREE.Vector3[] = [];
            for (let k = 0; k <= 24; k++) {
              const a = (k / 24) * Math.PI * 2;
              ringPts.push(new THREE.Vector3(pt.x + Math.cos(a) * 0.36, 0.045, pt.z + Math.sin(a) * 0.36));
            }
            const ring = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(ringPts),
              new THREE.LineBasicMaterial({ color: colorHex }),
            );
            ring.renderOrder = 8;
            guidesGroup.add(ring);
          };

          addFocusMarker(fLeft, isConv ? 0x0284c7 : 0xdb2777);
          addFocusMarker(fRight, isConv ? 0xdc2626 : 0x0284c7);
        }
      }

      updateRingOpacities();
      requestRender();
    }

    function rebuildOpticMesh(type: OpticalDeviceType) {
      if (type === currentOpticType) return;
      scene.remove(opticRig.group);
      disposeGroupResources(opticRig.group);
      currentOpticType = type;
      opticRig = createOpticDevice(type);
      scene.add(opticRig.group);
      syncOpticsVisuals();
    }

    function triggerCameraPreset(topDown: boolean) {
      cameraAnimating = true;
      camTargetLook.set(0, 0, 0);
      if (topDown) {
        camTargetPos.set(0, 35.5, 0.02);
      } else {
        camTargetPos.set(-1.5, 22.5, 19.5);
      }
      requestRender();
    }

    // Raycasting & Direct 3D Drag / Rotate Interaction
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    function updateNdc(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    function getInteractableObjects(): THREE.Object3D[] {
      return [...laserRig.group.children, ...opticRig.group.children];
    }

    function onPointerDown(e: PointerEvent) {
      if (e.button !== 0 && e.button !== 2) return;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(getInteractableObjects(), true);
      if (hits.length === 0) return;

      // Prefer switch hit on left click, otherwise move/rotate hit
      const switchHit = hits.find((h) => h.object.userData?.kind === 'switch')?.object;
      if (e.button === 0 && switchHit && typeof switchHit.userData.switchIndex === 'number') {
        e.stopPropagation();
        const curr = laserRef.current;
        const nextBeams: [boolean, boolean, boolean] = [...curr.beams] as [
          boolean,
          boolean,
          boolean,
        ];
        nextBeams[switchHit.userData.switchIndex] = !nextBeams[switchHit.userData.switchIndex];
        onLaserChangeRef.current({ ...curr, beams: nextBeams });
        return;
      }

      const bodyHit = hits.find((h) => h.object.userData?.kind === 'move')?.object;
      const ringHit = hits.find((h) => h.object.userData?.kind === 'rotate')?.object;
      const hitObj = bodyHit || ringHit || switchHit;
      if (!hitObj) return;

      const { kind, target } = hitObj.userData;
      const effectiveTarget: 'laser' | 'optic' = kind === 'switch' ? 'laser' : target;
      if (effectiveTarget !== 'laser' && effectiveTarget !== 'optic') return;

      e.stopPropagation();
      controls.enabled = false;
      raycaster.ray.intersectPlane(_groundPlane, _rayHit);

      // Rotate if: clicking the flat compass ring, in 'rotate' mode, right-click drag, or Shift+drag
      const isRotate =
        kind === 'rotate' ||
        interactionModeRef.current === 'rotate' ||
        e.button === 2 ||
        e.shiftKey;

      if (isRotate) {
        const obj = effectiveTarget === 'laser' ? laserRef.current : opticRef.current;
        const startPointerAngle = Math.atan2(_rayHit.z - obj.z, _rayHit.x - obj.x);
        dragState = {
          kind: 'rotate',
          target: effectiveTarget,
          startPointerAngle,
          startObjAngle: obj.angle,
        };
        setCursorStyle('crosshair');
      } else {
        const objPos = effectiveTarget === 'laser' ? laserRef.current : opticRef.current;
        dragState = {
          kind: 'move',
          target: effectiveTarget,
          offsetX: objPos.x - _rayHit.x,
          offsetZ: objPos.z - _rayHit.z,
        };
        setCursorStyle('grabbing');
      }

      updateRingOpacities();
      requestRender();
    }

    function onPointerMove(e: PointerEvent) {
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(ndc, camera);

      if (dragState) {
        if (!raycaster.ray.intersectPlane(_groundPlane, _rayHit)) return;

        if (dragState.kind === 'move') {
          const margin = 3.5;
          const nx = THREE.MathUtils.clamp(
            _rayHit.x + dragState.offsetX,
            -TABLE_HALF_W + margin,
            TABLE_HALF_W - margin,
          );
          const nz = THREE.MathUtils.clamp(
            _rayHit.z + dragState.offsetZ,
            -TABLE_HALF_D + margin,
            TABLE_HALF_D - margin,
          );

          if (dragState.target === 'laser') {
            onLaserChangeRef.current({ ...laserRef.current, x: nx, z: nz });
          } else {
            onOpticChangeRef.current({ ...opticRef.current, x: nx, z: nz });
          }
        } else {
          if (dragState.target === 'laser') {
            const curr = laserRef.current;
            const curPointerAngle = Math.atan2(_rayHit.z - curr.z, _rayHit.x - curr.x);
            const newAngle = dragState.startObjAngle + (curPointerAngle - dragState.startPointerAngle);
            onLaserChangeRef.current({ ...curr, angle: newAngle });
          } else {
            const curr = opticRef.current;
            const curPointerAngle = Math.atan2(_rayHit.z - curr.z, _rayHit.x - curr.x);
            const newAngle = dragState.startObjAngle + (curPointerAngle - dragState.startPointerAngle);
            onOpticChangeRef.current({ ...curr, angle: newAngle });
          }
        }
        return;
      }

      // Hover cursor & flat ring feedback
      const hits = raycaster.intersectObjects(getInteractableObjects(), true);
      const bodyOrSwitch = hits.find(
        (h) => h.object.userData?.kind === 'switch' || h.object.userData?.kind === 'move',
      )?.object;
      const ringHit = hits.find((h) => h.object.userData?.kind === 'rotate')?.object;
      const hitObj = bodyOrSwitch || ringHit;

      if (!hitObj) {
        hoveredTarget = null;
        setCursorStyle('default');
        updateRingOpacities();
        requestRender();
        return;
      }
      const { kind, target } = hitObj.userData;
      hoveredTarget = kind === 'switch' ? 'laser' : target;
      if (kind === 'switch') {
        setCursorStyle('pointer');
      } else if (kind === 'rotate' || interactionModeRef.current === 'rotate') {
        setCursorStyle('crosshair');
      } else {
        setCursorStyle('grab');
      }
      updateRingOpacities();
      requestRender();
    }

    function onPointerUp() {
      if (dragState) {
        dragState = null;
        controls.enabled = true;
        setCursorStyle(interactionModeRef.current === 'rotate' ? 'crosshair' : 'grab');
        updateRingOpacities();
        requestRender();
      }
    }

    function onContextMenu(e: MouseEvent) {
      e.preventDefault();
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // Resize handling
    function onResize() {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    }
    window.addEventListener('resize', onResize);

    // On-demand / smooth damping render loop with Software-WebGL guard
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let needsMoreFrames = false;

        // Smooth switch rocker animation ('I' pressed down when ON)
        laserRef.current.beams.forEach((on, i) => {
          const targetRot = on ? 0.2 : -0.2;
          switchAngles[i] = THREE.MathUtils.damp(switchAngles[i], targetRot, 18, delta);
          laserRig.switchMeshes[i].rotation.z = switchAngles[i];
          if (Math.abs(switchAngles[i] - targetRot) > 0.005) {
            needsMoreFrames = true;
          }
        });

        // Smooth camera preset damping
        if (cameraAnimating) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, 7.5, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, 7.5, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, 7.5, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetLook.x, 7.5, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetLook.y, 7.5, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetLook.z, 7.5, delta);
          if (camera.position.distanceTo(camTargetPos) < 0.04) {
            camera.position.copy(camTargetPos);
            controls.target.copy(camTargetLook);
            cameraAnimating = false;
          } else {
            needsMoreFrames = true;
          }
        }

        if (controls.update()) {
          needsMoreFrames = true;
        }

        renderer.render(scene, camera);

        // Project 3D labels + active rotation degree badge
        const activeLabels: ProjectedLabel[] = showAnnotationsRef.current
          ? [...simRef.current.labels]
          : [];
        if (dragState?.kind === 'rotate') {
          const obj = dragState.target === 'laser' ? laserRef.current : opticRef.current;
          let deg = Math.round((obj.angle * 180) / Math.PI) % 360;
          if (deg < 0) deg += 360;
          activeLabels.push({
            id: 'active-rotate-deg',
            text: `${deg}°`,
            x: obj.x,
            z: obj.z,
            y: 1.85,
            color: '#38BDF8',
          });
        }
        if (activeLabels.length > 0) {
          updateProjectedLabels(activeLabels);
        } else if (lastLabelsSignature !== '') {
          lastLabelsSignature = '';
          setScreenLabels([]);
        }

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    // Pre-warm shaders once on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneHandlesRef.current = {
      requestRender,
      rebuildOpticMesh,
      syncOpticsVisuals,
      triggerCameraPreset,
    };

    // Initial render
    syncOpticsVisuals();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      unitCylGeo.dispose();
      disposeGroupResources(scene);
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneHandlesRef.current = null;
    };
  }, []);

  // Sync optic geometry when type changes
  useEffect(() => {
    sceneHandlesRef.current?.rebuildOpticMesh(optic.type);
  }, [optic.type]);

  // Sync positions, angles, beams, and ray segments
  useEffect(() => {
    sceneHandlesRef.current?.syncOpticsVisuals();
  }, [laser, optic, simulation, showAnnotations, interactionMode]);

  // Trigger camera preset transition when top-down toggles
  useEffect(() => {
    sceneHandlesRef.current?.triggerCameraPreset(isTopDown);
  }, [isTopDown]);

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <div
        ref={mountRef}
        className="w-full h-full"
        style={{ cursor: cursorStyle }}
      />

      {/* Crisp Projected Textbook Labels Overlay */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {screenLabels.map(
          (lbl) =>
            lbl.visible && (
              <div
                key={lbl.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-slate-950/95 border border-slate-600 shadow-md text-[13px] font-bold font-mono-tabular whitespace-nowrap"
                style={{
                  left: `${lbl.left}px`,
                  top: `${lbl.top}px`,
                  color: lbl.color,
                }}
              >
                {lbl.text}
              </div>
            ),
        )}
      </div>

      {/* WebGL Context Lost Graceful Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/95 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-100">
              Đang khôi phục đồ họa 3D
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Ngữ cảnh WebGL tạm thời bị gián đoạn. Vui lòng tải lại trang nếu khung hình chưa tự phục hồi.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
