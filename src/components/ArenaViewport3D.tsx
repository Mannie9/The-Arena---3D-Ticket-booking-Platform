import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  ArenaEvent,
  ArenaSeatSpec,
  ArenaSectionSpec,
  CameraViewMode,
  SeatTier,
} from '../types/arena';
import {
  ARENA_SEATS,
  OVERVIEW_CAMERA,
  SECTION_MAP,
  TIER_CONFIG,
} from '../utils/arenaLayout';
import {
  buildArenaArchitecture,
  createCompositeSeatGeometry,
} from '../utils/arena3DBuilder';
import { createLeatherBumpTexture } from '../utils/proceduralTextures';

export interface HoverTooltipInfo {
  kind: 'section' | 'seat';
  x: number;
  y: number;
  section?: ArenaSectionSpec;
  seat?: ArenaSeatSpec;
  isBooked?: boolean;
}

interface ArenaViewport3DProps {
  event: ArenaEvent;
  viewMode: CameraViewMode;
  activeSectionId: string | null;
  activeSeatId: string | null;
  selectedSeatIds: string[];
  bookedSeatIds: Set<string>;
  tierFilter: SeatTier | 'all';
  onSelectSection: (sectionId: string) => void;
  onSelectSeatForPov: (seat: ArenaSeatSpec) => void;
  onToggleSeatInCart?: (seatId: string) => void;
  onHoverChange: (info: HoverTooltipInfo | null) => void;
  onContextError?: (msg: string | null) => void;
}

// Pre-allocated scratch math objects (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _color = new THREE.Color();
const _vecColorHighlight = new THREE.Color('#f59e0b');
const _mouse = new THREE.Vector2();
const _dummy = new THREE.Object3D();

export const ArenaViewport3D: React.FC<ArenaViewport3DProps> = ({
  event,
  viewMode,
  activeSectionId,
  activeSeatId,
  selectedSeatIds,
  bookedSeatIds,
  tierFilter,
  onSelectSection,
  onSelectSeatForPov,
  onToggleSeatInCart,
  onHoverChange,
  onContextError,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Latest props stored in refs so WebGL mounts once and never tears down on UI state changes
  const propsRef = useRef({
    event,
    viewMode,
    activeSectionId,
    activeSeatId,
    selectedSeatIds,
    bookedSeatIds,
    tierFilter,
    onSelectSection,
    onSelectSeatForPov,
    onToggleSeatInCart,
    onHoverChange,
    onContextError,
  });
  propsRef.current = {
    event,
    viewMode,
    activeSectionId,
    activeSeatId,
    selectedSeatIds,
    bookedSeatIds,
    tierFilter,
    onSelectSection,
    onSelectSeatForPov,
    onToggleSeatInCart,
    onHoverChange,
    onContextError,
  };

  const sceneControlsRef = useRef<{
    triggerCameraFlight: (
      pos: [number, number, number],
      target: [number, number, number],
      mode: CameraViewMode,
      fov?: number,
    ) => void;
    refreshSeatColors: () => void;
    updateEvent: (ev: ArenaEvent) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL probe
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      propsRef.current.onContextError?.('3D graphics context interrupted. Restoring...');
    };
    const handleContextRestored = () => {
      propsRef.current.onContextError?.(null);
      requestRender();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1018);
    scene.fog = new THREE.FogExp2(0x0c1018, 0.0036);
    scene.environmentIntensity = 0.56;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.12, 260);
    camera.position.set(...OVERVIEW_CAMERA.position);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 4;
    controls.maxDistance = 49;
    controls.target.set(...OVERVIEW_CAMERA.target);
    controls.update();

    // 2. Balanced Architectural Arena Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xa3c2f5, 0x1e2536, 0.96);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.65);
    keyLight.position.set(16, 36, 20);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -36;
      keyLight.shadow.camera.right = 36;
      keyLight.shadow.camera.top = 36;
      keyLight.shadow.camera.bottom = -36;
      keyLight.shadow.camera.near = 6;
      keyLight.shadow.camera.far = 90;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88bbf8, 1.15);
    rimLight.position.set(-22, 26, -24);
    scene.add(rimLight);

    // Subtle warm uplight toward vaulted roof trusses and catwalk oculus
    const domeUplight = new THREE.PointLight(0xffe6bd, 1.45, 72, 1.15);
    domeUplight.position.set(0, 25.5, 0);
    scene.add(domeUplight);

    const courtSpotWest = new THREE.SpotLight(0xfff7e6, 2.3, 58, Math.PI / 4.2, 0.65, 0.8);
    courtSpotWest.position.set(-9, 25.5, 0);
    courtSpotWest.target.position.set(-4, 0, 0);
    scene.add(courtSpotWest, courtSpotWest.target);

    const courtSpotEast = new THREE.SpotLight(0xfff7e6, 2.3, 58, Math.PI / 4.2, 0.65, 0.8);
    courtSpotEast.position.set(9, 25.5, 0);
    courtSpotEast.target.position.set(4, 0, 0);
    scene.add(courtSpotEast, courtSpotEast.target);

    // 3. Build Arena Architecture
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const arenaHandles = buildArenaArchitecture(propsRef.current.event, maxAniso);
    scene.add(arenaHandles.root);

    // 4. Build Multi-Material InstancedMesh Seats (Upholstery + Dark Anodized Frame)
    const execSeats: ArenaSeatSpec[] = [];
    const bowlSeats: ArenaSeatSpec[] = [];
    const execLookup = new Map<number, ArenaSeatSpec>();
    const bowlLookup = new Map<number, ArenaSeatSpec>();

    for (const seat of ARENA_SEATS) {
      if (seat.tier === 'courtside' || seat.tier === 'club_suites') {
        execLookup.set(execSeats.length, seat);
        execSeats.push(seat);
      } else {
        bowlLookup.set(bowlSeats.length, seat);
        bowlSeats.push(seat);
      }
    }

    const leatherBump = createLeatherBumpTexture();

    const frameMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1c222e,
      roughness: 0.28,
      metalness: 0.86,
      envMapIntensity: 0.9,
    });

    const trimAccentMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.26,
      metalness: 0.82,
      envMapIntensity: 0.95,
    });

    const execGeo = createCompositeSeatGeometry('executive');
    const execMat = isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.40,
          metalness: 0.05,
          bumpMap: leatherBump,
          bumpScale: 0.004,
          envMapIntensity: 0.60,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.38,
          metalness: 0.04,
          sheen: 0.35,
          sheenRoughness: 0.5,
          sheenColor: new THREE.Color(0xffe0c2),
          bumpMap: leatherBump,
          bumpScale: 0.004,
          envMapIntensity: 0.62,
        });
    const execInstanced = new THREE.InstancedMesh(
      execGeo,
      [execMat, frameMetalMat, trimAccentMat],
      execSeats.length,
    );
    execInstanced.receiveShadow = true;
    execSeats.forEach((seat, idx) => {
      _dummy.position.set(seat.position[0], seat.position[1], seat.position[2]);
      _dummy.rotation.set(0, seat.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      execInstanced.setMatrixAt(idx, _dummy.matrix);
    });
    execInstanced.instanceMatrix.needsUpdate = true;
    execInstanced.computeBoundingSphere();
    scene.add(execInstanced);

    const bowlGeo = createCompositeSeatGeometry('stadium');
    const bowlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.44,
      metalness: 0.06,
      bumpMap: leatherBump,
      bumpScale: 0.003,
      envMapIntensity: 0.55,
    });
    const bowlInstanced = new THREE.InstancedMesh(
      bowlGeo,
      [bowlMat, frameMetalMat, trimAccentMat],
      bowlSeats.length,
    );
    bowlInstanced.receiveShadow = true;
    bowlSeats.forEach((seat, idx) => {
      _dummy.position.set(seat.position[0], seat.position[1], seat.position[2]);
      _dummy.rotation.set(0, seat.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      bowlInstanced.setMatrixAt(idx, _dummy.matrix);
    });
    bowlInstanced.instanceMatrix.needsUpdate = true;
    bowlInstanced.computeBoundingSphere();
    scene.add(bowlInstanced);

    // Copper-Vermilion floating diamond beacons above selected seats (max 8)
    const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff7a2f,
      emissive: 0xea580c,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });
    const beaconInstanced = new THREE.InstancedMesh(beaconGeo, beaconMat, 8);
    beaconInstanced.count = 0;
    scene.add(beaconInstanced);

    let hoveredSeatId: string | null = null;
    let hoveredSectionId: string | null = null;
    let lastLiftedExecIdx = -1;
    let lastLiftedBowlIdx = -1;

    function refreshSeatColors() {
      const {
        bookedSeatIds: booked,
        selectedSeatIds: selected,
        activeSeatId: activeId,
        tierFilter: filter,
      } = propsRef.current;
      const selectedSet = new Set(selected);

      // Reset any previously elevated hovered seat
      if (lastLiftedExecIdx >= 0) {
        const prevSeat = execSeats[lastLiftedExecIdx];
        _dummy.position.set(prevSeat.position[0], prevSeat.position[1], prevSeat.position[2]);
        _dummy.rotation.set(0, prevSeat.yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        execInstanced.setMatrixAt(lastLiftedExecIdx, _dummy.matrix);
        execInstanced.instanceMatrix.needsUpdate = true;
        lastLiftedExecIdx = -1;
      }
      if (lastLiftedBowlIdx >= 0) {
        const prevSeat = bowlSeats[lastLiftedBowlIdx];
        _dummy.position.set(prevSeat.position[0], prevSeat.position[1], prevSeat.position[2]);
        _dummy.rotation.set(0, prevSeat.yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        bowlInstanced.setMatrixAt(lastLiftedBowlIdx, _dummy.matrix);
        bowlInstanced.instanceMatrix.needsUpdate = true;
        lastLiftedBowlIdx = -1;
      }

      const applyColor = (
        mesh: THREE.InstancedMesh,
        list: ArenaSeatSpec[],
        isExec: boolean,
      ) => {
        for (let i = 0; i < list.length; i++) {
          const seat = list[i];
          const isHoveredSeat = seat.id === hoveredSeatId;
          const isHoveredSec = seat.sectionId === hoveredSectionId;
          const isActive = seat.id === activeId;
          const isSelected = selectedSet.has(seat.id);
          const isBooked = booked.has(seat.id);

          if (isHoveredSeat && !isBooked) {
            _dummy.position.set(seat.position[0], seat.position[1] + 0.08, seat.position[2]);
            _dummy.rotation.set(0, seat.yaw, 0);
            _dummy.scale.set(1.06, 1.06, 1.06);
            _dummy.updateMatrix();
            mesh.setMatrixAt(i, _dummy.matrix);
            mesh.instanceMatrix.needsUpdate = true;
            if (isExec) lastLiftedExecIdx = i;
            else lastLiftedBowlIdx = i;
          }

          if (isBooked) {
            _color.set('#232732');
          } else if (isHoveredSeat || isActive) {
            _color.set('#fde68a');
          } else if (isSelected) {
            _color.set('#ea580c');
          } else {
            _color.set(TIER_CONFIG[seat.tier].seatHex);
            if (isHoveredSec) {
              _color.lerp(_vecColorHighlight, 0.52);
            } else if (filter !== 'all' && seat.tier !== filter) {
              _color.multiplyScalar(0.28);
            }
          }
          mesh.setColorAt(i, _color);
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      };

      applyColor(execInstanced, execSeats, true);
      applyColor(bowlInstanced, bowlSeats, false);

      // Update floating selection beacons above selected seats
      let bIdx = 0;
      for (const sid of selected) {
        if (bIdx >= 8) break;
        const spec = ARENA_SEATS.find((s) => s.id === sid);
        if (!spec || spec.id === activeId) continue;
        _dummy.position.set(spec.position[0], spec.position[1] + 1.32, spec.position[2]);
        _dummy.rotation.set(0, spec.yaw, 0);
        _dummy.scale.set(1, 1.35, 1);
        _dummy.updateMatrix();
        beaconInstanced.setMatrixAt(bIdx++, _dummy.matrix);
      }
      beaconInstanced.count = bIdx;
      beaconInstanced.instanceMatrix.needsUpdate = true;
    }

    refreshSeatColors();

    // 5. Smooth Camera Flight State & On-Demand / Paced Render Loop
    let flightActive = false;
    let flightStartTime = 0;
    const flightDurationMs = isSoftwareGl ? 0 : 850;
    const startPos = new THREE.Vector3(...OVERVIEW_CAMERA.position);
    const startTarget = new THREE.Vector3(...OVERVIEW_CAMERA.target);
    let startFov = 50;
    const goalPos = new THREE.Vector3(...OVERVIEW_CAMERA.position);
    const goalTarget = new THREE.Vector3(...OVERVIEW_CAMERA.target);
    let goalFov = 50;
    let currentMode: CameraViewMode = 'overview';

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;

    function clampCameraInsideArena() {
      if (currentMode === 'seat_pov') return;
      camera.position.y = THREE.MathUtils.clamp(camera.position.y, 1.2, 30.5);
      const rx = 39.2;
      const rz = 33.4;
      const norm = Math.hypot(camera.position.x / rx, camera.position.z / rz);
      if (norm > 1) {
        camera.position.x /= norm;
        camera.position.z /= norm;
      }
    }

    function applyModeControlLimits(mode: CameraViewMode) {
      if (mode === 'seat_pov') {
        controls.enableZoom = false;
        controls.enablePan = false;
        controls.minDistance = 0.18;
        controls.maxDistance = 0.28;
        controls.maxPolarAngle = Math.PI * 0.72;
        controls.minPolarAngle = Math.PI * 0.25;
        controls.rotateSpeed = -0.45;
      } else {
        controls.enableZoom = true;
        controls.enablePan = true;
        controls.minDistance = mode === 'section' ? 4 : 18;
        controls.maxDistance = mode === 'section' ? 34 : 49;
        controls.maxPolarAngle = Math.PI * 0.49;
        controls.minPolarAngle = 0.12;
        controls.rotateSpeed = 0.75;
      }
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const cadence = flightActive || renderDirty ? 16 : 45;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, cadence);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, cadence);
        return;
      }
      gl.flush();
      const poll = () => {
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, cadence);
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

        if (flightActive) {
          const rawT =
            flightDurationMs <= 0
              ? 1
              : Math.min(1, (now - flightStartTime) / flightDurationMs);
          const ease = 1 - Math.pow(1 - rawT, 3);

          camera.position.lerpVectors(startPos, goalPos, ease);
          controls.target.lerpVectors(startTarget, goalTarget, ease);
          camera.fov = THREE.MathUtils.lerp(startFov, goalFov, ease);
          camera.updateProjectionMatrix();
          camera.lookAt(controls.target);

          if (rawT >= 1) {
            camera.position.copy(goalPos);
            controls.target.copy(goalTarget);
            camera.fov = goalFov;
            camera.updateProjectionMatrix();
            flightActive = false;
            applyModeControlLimits(currentMode);
            controls.update();
          } else {
            renderDirty = true;
          }
        } else {
          controls.update();
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || flightActive) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    const onControlsChange = () => {
      if (!flightActive) {
        clampCameraInsideArena();
        requestRender();
      }
    };
    const onControlsStart = () => {
      if (flightActive) {
        flightActive = false;
        applyModeControlLimits(currentMode === 'seat_pov' ? 'section' : currentMode);
      }
    };
    controls.addEventListener('change', onControlsChange);
    controls.addEventListener('start', onControlsStart);

    sceneControlsRef.current = {
      triggerCameraFlight: (pos, target, mode, fov = 46) => {
        currentMode = mode;
        controls.minDistance = 0.01;
        controls.maxDistance = 160;
        controls.maxPolarAngle = Math.PI;
        controls.minPolarAngle = 0;

        startPos.copy(camera.position);
        startTarget.copy(controls.target);
        startFov = camera.fov;

        if (mode === 'seat_pov') {
          _vec3A.set(pos[0], pos[1], pos[2]); // eye position
          _vec3B.set(target[0], target[1], target[2]).sub(_vec3A).normalize(); // look direction toward court

          goalPos.copy(_vec3A);
          // Place orbit pivot 22cm ahead of eye along court sightline so camera always faces court & rotates smoothly in seat
          goalTarget.copy(_vec3A).addScaledVector(_vec3B, 0.22);
          goalFov = 58;
        } else {
          goalPos.set(pos[0], pos[1], pos[2]);
          goalTarget.set(target[0], target[1], target[2]);
          goalFov = fov;
        }

        flightStartTime = performance.now();
        flightActive = true;
        requestRender();
      },
      refreshSeatColors: () => {
        refreshSeatColors();
        requestRender();
      },
      updateEvent: (ev: ArenaEvent) => {
        arenaHandles.updateEventJumbotron(ev, maxAniso);
        requestRender();
      },
    };

    // 6. Raycasting for Section Hover/Click (Overview) & Seat Hover/Click (Section)
    const sectionRaycaster = new THREE.Raycaster();
    sectionRaycaster.layers.set(1);

    const seatRaycaster = new THREE.Raycaster();

    let pointerDownPos: { x: number; y: number } | null = null;
    let lastHoverTime = 0;

    function updateMouseNDC(clientX: number, clientY: number) {
      const rect = canvas.getBoundingClientRect();
      _mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    function onPointerDown(e: PointerEvent) {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    }

    function onPointerMove(e: PointerEvent) {
      const now = performance.now();
      if (now - lastHoverTime < 45) return;
      lastHoverTime = now;

      const mode = propsRef.current.viewMode;
      if (mode === 'seat_pov') {
        canvas.style.cursor = 'grab';
        return;
      }

      updateMouseNDC(e.clientX, e.clientY);

      if (mode === 'overview') {
        if (hoveredSectionId !== null) {
          hoveredSectionId = null;
          refreshSeatColors();
          requestRender();
        }
        if (hoveredSeatId !== null) {
          hoveredSeatId = null;
          refreshSeatColors();
          requestRender();
        }
        sectionRaycaster.setFromCamera(_mouse, camera);
        const hits = sectionRaycaster.intersectObjects(arenaHandles.sectionHitMeshes, false);
        canvas.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
        propsRef.current.onHoverChange(null);
      } else if (mode === 'section') {
        const activeSecId = propsRef.current.activeSectionId;
        seatRaycaster.setFromCamera(_mouse, camera);
        const hits = seatRaycaster.intersectObjects([execInstanced, bowlInstanced], false);
        if (hits.length > 0 && hits[0].instanceId !== undefined) {
          const hitMesh = hits[0].object;
          const seat =
            hitMesh === execInstanced
              ? execLookup.get(hits[0].instanceId)
              : bowlLookup.get(hits[0].instanceId);
          if (seat && (!activeSecId || seat.sectionId === activeSecId)) {
            const isBooked = propsRef.current.bookedSeatIds.has(seat.id);
            if (hoveredSeatId !== seat.id) {
              hoveredSeatId = seat.id;
              refreshSeatColors();
              requestRender();
            }
            canvas.style.cursor = isBooked ? 'not-allowed' : 'pointer';
            propsRef.current.onHoverChange({
              kind: 'seat',
              x: e.clientX,
              y: e.clientY,
              seat,
              isBooked,
            });
            return;
          }
        }
        if (hoveredSeatId !== null) {
          hoveredSeatId = null;
          refreshSeatColors();
          requestRender();
        }
        canvas.style.cursor = 'grab';
        propsRef.current.onHoverChange(null);
      }
    }

    function onPointerUp(e: PointerEvent) {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 6) return;

      const mode = propsRef.current.viewMode;
      updateMouseNDC(e.clientX, e.clientY);

      if (mode === 'overview') {
        sectionRaycaster.setFromCamera(_mouse, camera);
        const hits = sectionRaycaster.intersectObjects(arenaHandles.sectionHitMeshes, false);
        if (hits.length > 0) {
          const secId = hits[0].object.userData.sectionId as string;
          hoveredSectionId = null;
          refreshSeatColors();
          propsRef.current.onHoverChange(null);
          propsRef.current.onSelectSection(secId);
        }
      } else if (mode === 'section') {
        const activeSecId = propsRef.current.activeSectionId;
        seatRaycaster.setFromCamera(_mouse, camera);
        const hits = seatRaycaster.intersectObjects([execInstanced, bowlInstanced], false);
        if (hits.length > 0 && hits[0].instanceId !== undefined) {
          const hitMesh = hits[0].object;
          const seat =
            hitMesh === execInstanced
              ? execLookup.get(hits[0].instanceId)
              : bowlLookup.get(hits[0].instanceId);
          if (
            seat &&
            (!activeSecId || seat.sectionId === activeSecId) &&
            !propsRef.current.bookedSeatIds.has(seat.id)
          ) {
            hoveredSeatId = null;
            refreshSeatColors();
            propsRef.current.onHoverChange(null);
            if (e.shiftKey || e.altKey) {
              propsRef.current.onToggleSeatInCart?.(seat.id);
              requestRender();
            } else {
              propsRef.current.onSelectSeatForPov(seat);
            }
          }
        }
      }
    }

    function onPointerLeave() {
      if (hoveredSeatId !== null) {
        hoveredSeatId = null;
        refreshSeatColors();
        requestRender();
      }
      if (hoveredSectionId !== null) {
        hoveredSectionId = null;
        refreshSeatColors();
        requestRender();
      }
      propsRef.current.onHoverChange(null);
    }

    function onWheel(e: WheelEvent) {
      if (currentMode !== 'seat_pov') return;
      e.preventDefault();
      camera.fov = THREE.MathUtils.clamp(camera.fov + e.deltaY * 0.03, 30, 64);
      camera.updateProjectionMatrix();
      requestRender();
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // 7. Resize Observer
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    // Pre-warm shaders on GPU devices only
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.removeEventListener('change', onControlsChange);
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      arenaHandles.dispose();
      beaconGeo.dispose();
      beaconMat.dispose();
      execGeo.dispose();
      execMat.dispose();
      bowlGeo.dispose();
      bowlMat.dispose();
      frameMetalMat.dispose();
      trimAccentMat.dispose();
      leatherBump.dispose();
      envRT.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  // React to Camera Mode / Active Section / Active Seat changes smoothly without remounting WebGL
  useEffect(() => {
    const ctrl = sceneControlsRef.current;
    if (!ctrl) return;

    if (viewMode === 'overview') {
      ctrl.triggerCameraFlight(OVERVIEW_CAMERA.position, OVERVIEW_CAMERA.target, 'overview', 52);
    } else if (viewMode === 'section' && activeSectionId) {
      const sec = SECTION_MAP.get(activeSectionId);
      if (sec) {
        ctrl.triggerCameraFlight(sec.cameraPos, sec.cameraTarget, 'section', 48);
      }
    } else if (viewMode === 'seat_pov' && activeSeatId) {
      const seat = ARENA_SEATS.find((s) => s.id === activeSeatId);
      if (seat) {
        ctrl.triggerCameraFlight(seat.povEye, seat.povLookAt, 'seat_pov', 58);
      }
    }
  }, [viewMode, activeSectionId, activeSeatId]);

  // React to seat color updates (booked, selected, tier filter)
  useEffect(() => {
    sceneControlsRef.current?.refreshSeatColors();
  }, [selectedSeatIds, bookedSeatIds, activeSeatId, tierFilter]);

  // React to event changes (updates Jumbotron display dynamically!)
  useEffect(() => {
    sceneControlsRef.current?.updateEvent(event);
  }, [event]);

  return (
    <div
      ref={mountRef}
      data-testid="arena-3d-canvas-mount"
      className="absolute inset-0 w-full h-full overflow-hidden bg-[#0c1018]"
    />
  );
};
