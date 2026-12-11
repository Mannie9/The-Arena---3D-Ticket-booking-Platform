import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArenaEvent } from '../types/arena';
import { ARENA_SECTIONS, STADIUM_AISLE_ANGLES, stadiumPoint } from './arenaLayout';
import {
  createConcreteBumpTexture,
  createCourtRoughnessTexture,
  createCourtTexture,
  createJumbotronFaceTexture,
  createRibbonTexture,
  createSectionPlaqueTexture,
  createShotClockTexture,
  createSuiteWallTexture,
} from './proceduralTextures';

export interface ArenaSceneHandles {
  root: THREE.Group;
  sectionHitMeshes: THREE.Mesh[];
  jumbotronScreenMat: THREE.MeshStandardMaterial;
  updateEventJumbotron: (event: ArenaEvent, maxAnisotropy: number) => void;
  dispose: () => void;
}

/**
 * Helper to center a Z-extruded 2D side profile on X=0 and orient x2d -> +Z (forward).
 */
function extrudeSideProfile(
  shape: THREE.Shape,
  widthX: number,
  bevelThickness = 0.025,
  bevelSize = 0.022,
  bevelSegments = 3,
  curveSegments = 8,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: widthX,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments,
  });
  // Center extrusion depth on local Z, then rotate so local X (+forward) -> world +Z
  geo.translate(0, 0, -widthX / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Builds an ergonomic, 3-material contoured seat geometry using curved 2D side
 * profiles (waterfall seat front, S-curved lumbar backrest, swept armrests) + brushed
 * anodized steel mounting frame + satin metallic trim & cupholder cap.
 * - Group 0: Sculpted upholstery (receives per-instance tier color).
 * - Group 1: Brushed dark anodized steel pedestal, base plate & rear spine shell.
 * - Group 2: Satin aluminum armrest trim / cupholder collar & headrest accent.
 */
export function createCompositeSeatGeometry(style: 'executive' | 'stadium'): THREE.BufferGeometry {
  const upholsteryParts: THREE.BufferGeometry[] = [];
  const frameParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];

  if (style === 'executive') {
    // --- GROUP 1: Sleek Anodized Steel Pedestal, Flange & Rear Shell ---
    const flange = new THREE.CylinderGeometry(0.18, 0.21, 0.032, 16);
    flange.translate(0, 0.016, -0.02);
    frameParts.push(flange);

    const post = new THREE.CylinderGeometry(0.052, 0.072, 0.27, 12);
    post.translate(0, 0.16, -0.04);
    frameParts.push(post);

    const cradle = new THREE.BoxGeometry(0.36, 0.045, 0.34);
    cradle.translate(0, 0.275, -0.02);
    frameParts.push(cradle);

    const spineProfile = new THREE.Shape();
    spineProfile.moveTo(-0.22, 0.31);
    spineProfile.quadraticCurveTo(-0.27, 0.56, -0.29, 0.87);
    spineProfile.lineTo(-0.25, 0.87);
    spineProfile.quadraticCurveTo(-0.23, 0.56, -0.18, 0.31);
    spineProfile.closePath();
    frameParts.push(extrudeSideProfile(spineProfile, 0.40, 0.012, 0.01, 2, 6));

    // Armrest support stanchions
    const armBracket = new THREE.BoxGeometry(0.032, 0.14, 0.06);
    armBracket.translate(-0.285, 0.34, 0.02);
    frameParts.push(armBracket);
    const armBracketR = armBracket.clone();
    armBracketR.translate(0.57, 0, 0);
    frameParts.push(armBracketR);

    // --- GROUP 2: Satin Aluminum Cupholder & Headrest Piping Trim ---
    const cupHolder = new THREE.CylinderGeometry(0.042, 0.036, 0.04, 12);
    cupHolder.translate(0.285, 0.555, 0.19);
    trimParts.push(cupHolder);

    const headPiping = new THREE.BoxGeometry(0.34, 0.022, 0.025);
    headPiping.translate(0, 0.875, -0.175);
    trimParts.push(headPiping);

    // --- GROUP 0: Ergonomic S-Curved Cushion, Lumbar Backrest, Headrest & Swept Arms ---
    const cushionProfile = new THREE.Shape();
    cushionProfile.moveTo(-0.20, 0.29);
    cushionProfile.lineTo(0.21, 0.285);
    cushionProfile.quadraticCurveTo(0.28, 0.285, 0.27, 0.34);
    cushionProfile.quadraticCurveTo(0.26, 0.395, 0.18, 0.395);
    cushionProfile.quadraticCurveTo(0.02, 0.382, -0.18, 0.405);
    cushionProfile.quadraticCurveTo(-0.23, 0.36, -0.20, 0.29);
    upholsteryParts.push(extrudeSideProfile(cushionProfile, 0.47, 0.03, 0.024, 3, 8));

    const backProfile = new THREE.Shape();
    backProfile.moveTo(-0.18, 0.37);
    backProfile.quadraticCurveTo(-0.14, 0.56, -0.19, 0.85);
    backProfile.quadraticCurveTo(-0.22, 0.89, -0.26, 0.87);
    backProfile.quadraticCurveTo(-0.25, 0.58, -0.23, 0.36);
    backProfile.closePath();
    upholsteryParts.push(extrudeSideProfile(backProfile, 0.45, 0.028, 0.022, 3, 8));

    const headProfile = new THREE.Shape();
    headProfile.moveTo(-0.21, 0.88);
    headProfile.quadraticCurveTo(-0.16, 0.94, -0.19, 1.02);
    headProfile.quadraticCurveTo(-0.23, 1.05, -0.27, 1.01);
    headProfile.quadraticCurveTo(-0.28, 0.93, -0.24, 0.88);
    headProfile.closePath();
    upholsteryParts.push(extrudeSideProfile(headProfile, 0.34, 0.022, 0.018, 2, 6));

    const armProfile = new THREE.Shape();
    armProfile.moveTo(-0.21, 0.39);
    armProfile.lineTo(0.18, 0.39);
    armProfile.quadraticCurveTo(0.24, 0.40, 0.23, 0.48);
    armProfile.quadraticCurveTo(0.22, 0.54, 0.14, 0.545);
    armProfile.lineTo(-0.20, 0.56);
    armProfile.closePath();

    const armL = extrudeSideProfile(armProfile, 0.058, 0.016, 0.014, 2, 6);
    armL.translate(-0.285, 0, 0);
    upholsteryParts.push(armL);

    const armR = armL.clone();
    armR.translate(0.57, 0, 0);
    upholsteryParts.push(armR);
  } else {
    // --- STADIUM SEAT (Lower Bowl & Upper Level) ---
    const mountPlate = new THREE.CylinderGeometry(0.11, 0.125, 0.024, 10);
    mountPlate.translate(0, 0.012, -0.04);
    frameParts.push(mountPlate);

    const riserMount = new THREE.CylinderGeometry(0.048, 0.07, 0.23, 8);
    riserMount.translate(0, 0.12, -0.04);
    frameParts.push(riserMount);

    const bracket = new THREE.BoxGeometry(0.28, 0.035, 0.26);
    bracket.translate(0, 0.245, -0.03);
    frameParts.push(bracket);

    // Satin aluminum top back rim & armrest cupholder cap
    const topCapBar = new THREE.BoxGeometry(0.36, 0.025, 0.035);
    topCapBar.translate(0, 0.785, -0.195);
    trimParts.push(topCapBar);

    const cupCap = new THREE.CylinderGeometry(0.032, 0.028, 0.026, 10);
    cupCap.translate(0.238, 0.465, 0.13);
    trimParts.push(cupCap);

    const panProfile = new THREE.Shape();
    panProfile.moveTo(-0.17, 0.25);
    panProfile.lineTo(0.18, 0.245);
    panProfile.quadraticCurveTo(0.24, 0.25, 0.23, 0.30);
    panProfile.quadraticCurveTo(0.21, 0.335, 0.15, 0.335);
    panProfile.quadraticCurveTo(0.0, 0.325, -0.16, 0.34);
    panProfile.closePath();
    upholsteryParts.push(extrudeSideProfile(panProfile, 0.41, 0.02, 0.018, 2, 6));

    const backProfile = new THREE.Shape();
    backProfile.moveTo(-0.15, 0.33);
    backProfile.quadraticCurveTo(-0.13, 0.52, -0.18, 0.77);
    backProfile.quadraticCurveTo(-0.21, 0.80, -0.24, 0.78);
    backProfile.quadraticCurveTo(-0.22, 0.52, -0.20, 0.33);
    backProfile.closePath();
    upholsteryParts.push(extrudeSideProfile(backProfile, 0.39, 0.02, 0.016, 2, 6));

    const armProfile = new THREE.Shape();
    armProfile.moveTo(-0.17, 0.33);
    armProfile.lineTo(0.14, 0.33);
    armProfile.quadraticCurveTo(0.19, 0.34, 0.18, 0.41);
    armProfile.quadraticCurveTo(0.17, 0.45, 0.11, 0.455);
    armProfile.lineTo(-0.16, 0.47);
    armProfile.closePath();

    const armL = extrudeSideProfile(armProfile, 0.042, 0.012, 0.01, 2, 4);
    armL.translate(-0.238, 0, 0);
    upholsteryParts.push(armL);

    const armR = armL.clone();
    armR.translate(0.476, 0, 0);
    upholsteryParts.push(armR);
  }

  const normUpholstery = upholsteryParts.map((g) => (g.index ? g.toNonIndexed() : g));
  const normFrame = frameParts.map((g) => (g.index ? g.toNonIndexed() : g));
  const normTrim = trimParts.map((g) => (g.index ? g.toNonIndexed() : g));

  const mergedUpholstery = mergeGeometries(normUpholstery, false);
  const mergedFrame = mergeGeometries(normFrame, false);
  const mergedTrim = mergeGeometries(normTrim, false);
  const combined = mergeGeometries([mergedUpholstery, mergedFrame, mergedTrim], true);

  upholsteryParts.forEach((p) => p.dispose());
  frameParts.forEach((p) => p.dispose());
  trimParts.forEach((p) => p.dispose());
  normUpholstery.forEach((n) => n.dispose());
  normFrame.forEach((n) => n.dispose());
  normTrim.forEach((n) => n.dispose());
  mergedUpholstery.dispose();
  mergedFrame.dispose();
  mergedTrim.dispose();

  return combined;
}

function createBasketballHoop(
  sideSign: 1 | -1,
  maxAnisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const hoop = new THREE.Group();

  const padMat = new THREE.MeshStandardMaterial({
    color: 0x11151e,
    roughness: 0.65,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe65c2b,
    emissive: 0xe65c2b,
    emissiveIntensity: 0.25,
    roughness: 0.4,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x222938,
    roughness: 0.28,
    metalness: 0.88,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.2,
    metalness: 0.92,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const frameWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0xf8fafc,
    emissiveIntensity: 0.14,
    roughness: 0.35,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.3,
    metalness: 0.65,
  });
  const netMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.85,
    wireframe: true,
    transparent: true,
    opacity: 0.85,
  });
  const clockTex = createShotClockTexture(maxAnisotropy);
  const clockCaseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.7,
  });
  const clockFaceMat = new THREE.MeshStandardMaterial({
    map: clockTex,
    emissiveMap: clockTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const clockLedBarMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.6,
    roughness: 0.35,
  });

  disposables.push(
    padMat,
    trimMat,
    steelMat,
    chromeMat,
    glassMat,
    frameWhiteMat,
    rimMat,
    netMat,
    clockTex,
    clockCaseMat,
    clockFaceMat,
    clockLedBarMat,
  );

  const anchorGeo = new THREE.BoxGeometry(1.75, 0.06, 1.56);
  const anchor = new THREE.Mesh(anchorGeo, steelMat);
  anchor.position.set(sideSign * 15.72, 0.03, 0);
  hoop.add(anchor);

  const baseGeo = new THREE.BoxGeometry(1.42, 0.96, 1.32);
  const base = new THREE.Mesh(baseGeo, padMat);
  base.position.set(sideSign * 15.72, 0.52, 0);
  hoop.add(base);

  const stripeGeo = new THREE.BoxGeometry(1.46, 0.14, 1.35);
  const stripe = new THREE.Mesh(stripeGeo, trimMat);
  stripe.position.set(sideSign * 15.72, 0.78, 0);
  hoop.add(stripe);

  const frontPadGeo = new THREE.BoxGeometry(0.28, 1.55, 0.46);
  const frontPad = new THREE.Mesh(frontPadGeo, padMat);
  frontPad.position.set(sideSign * 15.32, 1.65, 0);
  frontPad.rotation.z = sideSign * 0.22;
  hoop.add(frontPad);

  const postGeo = new THREE.BoxGeometry(0.32, 2.9, 0.32);
  const post = new THREE.Mesh(postGeo, steelMat);
  post.position.set(sideSign * 15.65, 2.1, 0);
  hoop.add(post);

  const strutGeo = new THREE.CylinderGeometry(0.055, 0.075, 1.85, 10);
  const strutL = new THREE.Mesh(strutGeo, chromeMat);
  strutL.rotation.z = sideSign * 0.62;
  strutL.position.set(sideSign * 15.05, 2.6, -0.14);
  const strutR = new THREE.Mesh(strutGeo, chromeMat);
  strutR.rotation.z = sideSign * 0.62;
  strutR.position.set(sideSign * 15.05, 2.6, 0.14);
  hoop.add(strutL, strutR);

  const armGeo = new THREE.BoxGeometry(2.15, 0.22, 0.26);
  const arm = new THREE.Mesh(armGeo, steelMat);
  arm.position.set(sideSign * 14.55, 3.45, 0);
  hoop.add(arm);

  const boardGeo = new THREE.BoxGeometry(0.05, 1.08, 1.82);
  const board = new THREE.Mesh(boardGeo, glassMat);
  board.position.set(sideSign * 13.5, 3.35, 0);
  hoop.add(board);

  const hRailGeo = new THREE.BoxGeometry(0.075, 0.05, 1.86);
  const vRailGeo = new THREE.BoxGeometry(0.075, 1.12, 0.05);
  const topRail = new THREE.Mesh(hRailGeo, frameWhiteMat);
  topRail.position.set(sideSign * 13.5, 3.89, 0);
  const botRail = new THREE.Mesh(hRailGeo, padMat);
  botRail.position.set(sideSign * 13.5, 2.81, 0);
  const leftRail = new THREE.Mesh(vRailGeo, frameWhiteMat);
  leftRail.position.set(sideSign * 13.5, 3.35, -0.91);
  const rightRail = new THREE.Mesh(vRailGeo, frameWhiteMat);
  rightRail.position.set(sideSign * 13.5, 3.35, 0.91);
  hoop.add(topRail, botRail, leftRail, rightRail);

  // Red LED buzzer strip framing the backboard edge
  const ledStripH = new THREE.BoxGeometry(0.082, 0.025, 1.88);
  const ledTop = new THREE.Mesh(ledStripH, clockLedBarMat);
  ledTop.position.set(sideSign * 13.5, 3.92, 0);
  hoop.add(ledTop);

  const sqTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.58), frameWhiteMat);
  sqTop.position.set(sideSign * 13.49, 3.48, 0);
  const sqL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.03), frameWhiteMat);
  sqL.position.set(sideSign * 13.49, 3.27, -0.275);
  const sqR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.03), frameWhiteMat);
  sqR.position.set(sideSign * 13.49, 3.27, 0.275);
  hoop.add(sqTop, sqL, sqR);

  const rimGeo = new THREE.TorusGeometry(0.24, 0.025, 10, 24);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(sideSign * 13.15, 3.05, 0);
  const bracketGeo = new THREE.BoxGeometry(0.18, 0.14, 0.16);
  const bracket = new THREE.Mesh(bracketGeo, rimMat);
  bracket.position.set(sideSign * 13.4, 3.04, 0);
  hoop.add(rim, bracket);

  const netGeo = new THREE.CylinderGeometry(0.23, 0.125, 0.42, 12, 3, true);
  const net = new THREE.Mesh(netGeo, netMat);
  net.position.set(sideSign * 13.15, 2.83, 0);
  hoop.add(net);

  const clockMastGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8);
  const clockMast = new THREE.Mesh(clockMastGeo, steelMat);
  clockMast.position.set(sideSign * 13.58, 4.02, 0);
  const clockGeo = new THREE.BoxGeometry(0.26, 0.38, 0.62);
  const clockBox = new THREE.Mesh(clockGeo, [
    clockFaceMat,
    clockFaceMat,
    clockCaseMat,
    clockCaseMat,
    clockCaseMat,
    clockCaseMat,
  ]);
  clockBox.position.set(sideSign * 13.58, 4.26, 0);
  hoop.add(clockMast, clockBox);

  disposables.push(
    anchorGeo,
    baseGeo,
    stripeGeo,
    frontPadGeo,
    postGeo,
    strutGeo,
    armGeo,
    boardGeo,
    hRailGeo,
    vRailGeo,
    ledStripH,
    sqTop.geometry,
    sqL.geometry,
    sqR.geometry,
    rimGeo,
    bracketGeo,
    netGeo,
    clockMastGeo,
    clockGeo,
  );

  return hoop;
}

function createJumbotronRig(
  event: ArenaEvent,
  maxAnisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshStandardMaterial;
  tickerMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x101218,
    roughness: 0.32,
    metalness: 0.85,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x151821,
    roughness: 0.35,
    metalness: 0.8,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe65c2b,
    emissive: 0xe65c2b,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const haloTex = createRibbonTexture(
    `${event.venue.toUpperCase()}   ·   LIVE TONIGHT   ·   PRO BASKETBALL INDIA`,
    '#0b0d12',
    '#e2e8f0',
    '#e65c2b',
    maxAnisotropy,
  );
  const haloMat = new THREE.MeshStandardMaterial({
    map: haloTex,
    emissiveMap: haloTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.6,
    roughness: 0.35,
  });
  const tickerTex = createRibbonTexture(
    `${event.homeTeam.toUpperCase()}  94   ·   Q4 02:48   ·   ${event.awayTeam.toUpperCase()}  91   ·   ${event.tipoffTime}`,
    '#090c14',
    '#fbbf24',
    '#ea580c',
    maxAnisotropy,
  );
  const tickerMat = new THREE.MeshStandardMaterial({
    map: tickerTex,
    emissiveMap: tickerTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });

  const screenTex = createJumbotronFaceTexture(
    event.homeTeam,
    event.awayTeam,
    event.venue,
    event.dateLabel,
    event.tipoffTime,
    maxAnisotropy,
  );
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.92,
    roughness: 0.25,
    metalness: 0.1,
  });

  disposables.push(
    frameMat,
    collarMat,
    trimMat,
    haloTex,
    haloMat,
    tickerTex,
    tickerMat,
    screenMat,
  );

  const coreGeo = new THREE.BoxGeometry(7.2, 4.0, 5.2);
  const core = new THREE.Mesh(coreGeo, frameMat);
  core.position.set(0, 14.5, 0);
  group.add(core);

  const longPanelGeo = new THREE.PlaneGeometry(6.8, 3.4);
  const shortPanelGeo = new THREE.PlaneGeometry(4.8, 3.4);

  const southPanel = new THREE.Mesh(longPanelGeo, screenMat);
  southPanel.position.set(0, 14.5, 2.63);
  const northPanel = new THREE.Mesh(longPanelGeo, screenMat);
  northPanel.rotation.y = Math.PI;
  northPanel.position.set(0, 14.5, -2.63);
  const eastPanel = new THREE.Mesh(shortPanelGeo, screenMat);
  eastPanel.rotation.y = Math.PI / 2;
  eastPanel.position.set(3.63, 14.5, 0);
  const westPanel = new THREE.Mesh(shortPanelGeo, screenMat);
  westPanel.rotation.y = -Math.PI / 2;
  westPanel.position.set(-3.63, 14.5, 0);
  group.add(southPanel, northPanel, eastPanel, westPanel);

  const haloGeo = new THREE.CylinderGeometry(4.5, 4.5, 0.72, 32, 1, true);
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.set(0, 17.35, 0);
  group.add(halo);

  const topCapGeo = new THREE.TorusGeometry(4.45, 0.2, 12, 36);
  const topCap = new THREE.Mesh(topCapGeo, collarMat);
  topCap.rotation.x = Math.PI / 2;
  topCap.position.set(0, 17.78, 0);
  const topRimGlow = new THREE.Mesh(
    new THREE.TorusGeometry(4.56, 0.055, 8, 36),
    trimMat,
  );
  topRimGlow.rotation.x = Math.PI / 2;
  topRimGlow.position.set(0, 17.78, 0);
  const crossTrussGeo = new THREE.BoxGeometry(8.6, 0.16, 0.24);
  const trussA = new THREE.Mesh(crossTrussGeo, collarMat);
  trussA.position.set(0, 17.74, 0);
  const trussB = new THREE.Mesh(crossTrussGeo, collarMat);
  trussB.rotation.y = Math.PI / 2;
  trussB.position.set(0, 17.74, 0);
  group.add(topCap, topRimGlow, trussA, trussB);
  disposables.push(topRimGlow.geometry, crossTrussGeo);

  const topCollarGeo = new THREE.BoxGeometry(7.7, 0.28, 5.7);
  const topCollar = new THREE.Mesh(topCollarGeo, collarMat);
  topCollar.position.set(0, 16.65, 0);
  const botCollarGeo = new THREE.BoxGeometry(7.45, 0.26, 5.45);
  const botCollar = new THREE.Mesh(botCollarGeo, collarMat);
  botCollar.position.set(0, 12.37, 0);
  const botTrimGeo = new THREE.BoxGeometry(7.52, 0.06, 5.52);
  const botTrim = new THREE.Mesh(botTrimGeo, trimMat);
  botTrim.position.set(0, 12.50, 0);
  const botTickerGeo = new THREE.BoxGeometry(7.15, 0.48, 5.15);
  const botTicker = new THREE.Mesh(botTickerGeo, [
    tickerMat,
    tickerMat,
    frameMat,
    frameMat,
    tickerMat,
    tickerMat,
  ]);
  botTicker.position.set(0, 11.98, 0);
  group.add(topCollar, botCollar, botTrim, botTicker);

  const speakerGeo = new THREE.BoxGeometry(0.65, 0.9, 0.5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = new THREE.Mesh(speakerGeo, frameMat);
    sp.position.set(Math.cos(a) * 5.2, 17.5, Math.sin(a) * 4.2);
    sp.lookAt(Math.cos(a) * 18, 8, Math.sin(a) * 14);
    group.add(sp);
  }

  const cableGeo = new THREE.CylinderGeometry(0.035, 0.035, 21.4, 8);
  for (const [cx, cz] of [
    [-3.1, -2.1],
    [3.1, -2.1],
    [-3.1, 2.1],
    [3.1, 2.1],
  ]) {
    const cable = new THREE.Mesh(cableGeo, frameMat);
    cable.position.set(cx, 28.4, cz);
    group.add(cable);
  }

  disposables.push(
    coreGeo,
    longPanelGeo,
    shortPanelGeo,
    haloGeo,
    topCapGeo,
    topCollarGeo,
    botCollarGeo,
    botTrimGeo,
    botTickerGeo,
    speakerGeo,
    cableGeo,
  );

  return { group, screenMat, haloMat, tickerMat };
}

function createOvalBandGeometry(
  rxInner: number,
  rzInner: number,
  rxOuter: number,
  rzOuter: number,
  height: number,
  segments = 96,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const n = 2.6;

  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 2 / n) * rxOuter;
    const y = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 2 / n) * rzOuter;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  const hole = new THREE.Path();
  for (let i = segments; i >= 0; i--) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 2 / n) * rxInner;
    const y = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 2 / n) * rzInner;
    if (i === segments) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createOvalRibbonWall(
  rx: number,
  rz: number,
  height: number,
  yCenter: number,
  segments = 96,
  facingInward = true,
  uvRepeatX = 6,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const n = 2.6;

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const a = u * Math.PI * 2;
    const x = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 2 / n) * rx;
    const z = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 2 / n) * rz;

    positions.push(x, yCenter - height / 2, z);
    positions.push(x, yCenter + height / 2, z);
    uvs.push(u * uvRepeatX, 0);
    uvs.push(u * uvRepeatX, 1);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    if (facingInward) {
      indices.push(a, c, b, b, c, d);
    } else {
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createStadiumRoofDome(segments = 64): THREE.BufferGeometry {
  const rings = [
    { rx: 44.8, rz: 38.8, y: 32.5 },
    { rx: 35.0, rz: 29.8, y: 35.8 },
    { rx: 22.0, rz: 18.2, y: 38.0 },
    { rx: 8.8, rz: 6.8, y: 39.1 },
    { rx: 0.01, rz: 0.01, y: 39.5 },
  ];
  const n = 2.6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const a = u * Math.PI * 2;
      const x = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 2 / n) * ring.rx;
      const z = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 2 / n) * ring.rz;
      positions.push(x, ring.y, z);
      uvs.push(u * 4, r / (rings.length - 1));
    }
  }

  const stride = segments + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < segments; i++) {
      const a = r * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildArenaArchitecture(
  event: ArenaEvent,
  maxAnisotropy: number,
): ArenaSceneHandles {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const concreteBump = createConcreteBumpTexture();
  disposables.push(concreteBump);

  // 1. Arena Subfloor & Glossy Maple Basketball Court
  const arenaSubFloorMat = new THREE.MeshStandardMaterial({
    color: 0x090b10,
    roughness: 0.9,
    metalness: 0.08,
    envMapIntensity: 0.2,
  });
  const arenaSubFloor = new THREE.Mesh(new THREE.CircleGeometry(72, 64), arenaSubFloorMat);
  arenaSubFloor.rotation.x = -Math.PI / 2;
  arenaSubFloor.position.y = -0.04;
  arenaSubFloor.receiveShadow = true;
  root.add(arenaSubFloor);
  disposables.push(arenaSubFloor.geometry, arenaSubFloorMat);

  const courtTex = createCourtTexture(event.homeTeam, event.venue, maxAnisotropy);
  const courtRough = createCourtRoughnessTexture(maxAnisotropy);
  disposables.push(courtTex, courtRough);

  const courtMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: courtTex,
    roughnessMap: courtRough,
    roughness: 0.95,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.65,
  });
  const courtMesh = new THREE.Mesh(new THREE.PlaneGeometry(35, 22), courtMat);
  courtMesh.rotation.x = -Math.PI / 2;
  courtMesh.position.y = 0.02;
  courtMesh.receiveShadow = true;
  root.add(courtMesh);

  // Crisp subtle copper-vermilion court-apron rim border
  const courtRimMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    emissive: 0xea580c,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const rimLongGeo = new THREE.BoxGeometry(35.3, 0.03, 0.08);
  const rimShortGeo = new THREE.BoxGeometry(0.08, 0.03, 22.16);
  for (const rz of [-11.04, 11.04]) {
    const r = new THREE.Mesh(rimLongGeo, courtRimMat);
    r.position.set(0, 0.025, rz);
    root.add(r);
  }
  for (const rx of [-17.64, 17.64]) {
    const r = new THREE.Mesh(rimShortGeo, courtRimMat);
    r.position.set(rx, 0.025, 0);
    root.add(r);
  }
  disposables.push(courtMesh.geometry, courtMat, courtRimMat, rimLongGeo, rimShortGeo);

  // 2. Pro Basketball Hoops + Low-Profile Baseline LED Advertising Boards
  root.add(createBasketballHoop(1, maxAnisotropy, disposables));
  root.add(createBasketballHoop(-1, maxAnisotropy, disposables));

  const baselineLedTex = createRibbonTexture(
    `${event.league.toUpperCase()}   ·   ${event.venue.toUpperCase()}   ·   ${event.homeTeam.toUpperCase()}`,
    '#090d16',
    '#f8fafc',
    '#ea580c',
    maxAnisotropy,
  );
  const baselineLedMat = new THREE.MeshStandardMaterial({
    map: baselineLedTex,
    emissiveMap: baselineLedTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.72,
    roughness: 0.3,
  });
  const baselineCaseMat = new THREE.MeshStandardMaterial({
    color: 0x11151f,
    roughness: 0.45,
    metalness: 0.6,
  });
  const baselineBoardGeo = new THREE.BoxGeometry(0.24, 0.46, 4.2);
  for (const bx of [-14.85, 14.85]) {
    for (const bz of [-4.85, 4.85]) {
      const board = new THREE.Mesh(baselineBoardGeo, [
        bx > 0 ? baselineCaseMat : baselineLedMat,
        bx < 0 ? baselineCaseMat : baselineLedMat,
        baselineCaseMat,
        baselineCaseMat,
        baselineCaseMat,
        baselineCaseMat,
      ]);
      board.position.set(bx, 0.25, bz);
      root.add(board);
    }
  }
  disposables.push(baselineLedTex, baselineLedMat, baselineCaseMat, baselineBoardGeo);

  // 3. Center-Hung Jumbotron
  const jumbotron = createJumbotronRig(event, maxAnisotropy, disposables);
  root.add(jumbotron.group);

  // 4. Architectural Concrete Risers + Step-Edge Nosing + Brushed Steel Aisle Handrails
  const riserMat = new THREE.MeshStandardMaterial({
    color: 0x293142,
    roughness: 0.75,
    metalness: 0.16,
    bumpMap: concreteBump,
    bumpScale: 0.025,
    envMapIntensity: 0.5,
  });
  const riserLipMat = new THREE.MeshStandardMaterial({
    color: 0x3e4a63,
    roughness: 0.52,
    metalness: 0.28,
    envMapIntensity: 0.55,
  });
  disposables.push(riserMat, riserLipMat);

  for (let r = 0; r < 8; r++) {
    const rxIn = 18.6 + r * 1.12;
    const rzIn = 12.4 + r * 1.12;
    const bandGeo = createOvalBandGeometry(rxIn, rzIn, rxIn + 1.2, rzIn + 1.2, 0.6, 84);
    const band = new THREE.Mesh(bandGeo, riserMat);
    band.position.y = 0.96 + r * 0.62;
    band.receiveShadow = true;
    root.add(band);

    const lipGeo = createOvalBandGeometry(rxIn, rzIn, rxIn + 0.12, rzIn + 0.12, 0.04, 84);
    const lip = new THREE.Mesh(lipGeo, riserLipMat);
    lip.position.y = 0.98 + r * 0.62;
    root.add(lip);
    disposables.push(bandGeo, lipGeo);
  }

  const stairStepGeo = new THREE.BoxGeometry(0.95, 0.28, 0.56);
  const stairMat = new THREE.MeshStandardMaterial({
    color: 0x2b3242,
    roughness: 0.72,
    metalness: 0.18,
    envMapIntensity: 0.35,
  });
  const stepLightGeo = new THREE.BoxGeometry(0.88, 0.032, 0.05);
  const stepLightMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.78,
    roughness: 0.3,
  });
  const railPostSteelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.88,
    envMapIntensity: 0.75,
  });
  const aisleRailGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.85, 8);
  disposables.push(
    stairStepGeo,
    stairMat,
    stepLightGeo,
    stepLightMat,
    railPostSteelMat,
    aisleRailGeo,
  );

  const aisleStepTransforms: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  const aisleRailPosts: Array<{ x: number; y: number; z: number }> = [];
  for (const a of STADIUM_AISLE_ANGLES) {
    for (let s = 0; s < 16; s++) {
      const rx = 19.0 + s * 0.56;
      const rz = 12.8 + s * 0.56;
      const [x, z] = stadiumPoint(a, rx, rz);
      const y = 0.68 + s * 0.31;
      aisleStepTransforms.push({ x, y, z, yaw: Math.atan2(-x, -z) });
      if (s % 5 === 1) {
        aisleRailPosts.push({ x, y: y + 0.52, z });
      }
    }
    for (let s = 0; s < 12; s++) {
      const rx = 33.2 + s * 0.625;
      const rz = 27.4 + s * 0.625;
      const [x, z] = stadiumPoint(a, rx, rz);
      const y = 10.22 + s * 0.425;
      aisleStepTransforms.push({ x, y, z, yaw: Math.atan2(-x, -z) });
      if (s % 4 === 1) {
        aisleRailPosts.push({ x, y: y + 0.52, z });
      }
    }
  }

  const stairInstanced = new THREE.InstancedMesh(stairStepGeo, stairMat, aisleStepTransforms.length);
  const stepLightInstanced = new THREE.InstancedMesh(
    stepLightGeo,
    stepLightMat,
    aisleStepTransforms.length,
  );
  const railPostInstanced = new THREE.InstancedMesh(
    aisleRailGeo,
    railPostSteelMat,
    aisleRailPosts.length,
  );
  const dummy = new THREE.Object3D();
  aisleStepTransforms.forEach((st, idx) => {
    dummy.position.set(st.x, st.y, st.z);
    dummy.rotation.set(0, st.yaw, 0);
    dummy.updateMatrix();
    stairInstanced.setMatrixAt(idx, dummy.matrix);

    const fwdX = Math.sin(st.yaw);
    const fwdZ = Math.cos(st.yaw);
    dummy.position.set(st.x + fwdX * 0.27, st.y + 0.145, st.z + fwdZ * 0.27);
    dummy.updateMatrix();
    stepLightInstanced.setMatrixAt(idx, dummy.matrix);
  });
  aisleRailPosts.forEach((rp, idx) => {
    dummy.position.set(rp.x, rp.y, rp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    railPostInstanced.setMatrixAt(idx, dummy.matrix);
  });
  stairInstanced.instanceMatrix.needsUpdate = true;
  stairInstanced.computeBoundingSphere();
  stepLightInstanced.instanceMatrix.needsUpdate = true;
  stepLightInstanced.computeBoundingSphere();
  railPostInstanced.instanceMatrix.needsUpdate = true;
  railPostInstanced.computeBoundingSphere();
  root.add(stairInstanced, stepLightInstanced, railPostInstanced);

  // 4 Vomitory Portal Frames
  const portalMat = new THREE.MeshStandardMaterial({
    color: 0x07090e,
    roughness: 0.9,
    envMapIntensity: 0.1,
  });
  const portalHeaderMat = new THREE.MeshStandardMaterial({
    color: 0xe65c2b,
    emissive: 0xd96b27,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const portalBoxGeo = new THREE.BoxGeometry(2.1, 1.9, 1.5);
  const portalHeaderGeo = new THREE.BoxGeometry(2.2, 0.16, 0.22);
  disposables.push(portalMat, portalHeaderMat, portalBoxGeo, portalHeaderGeo);

  for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    const [vx, vz] = stadiumPoint(ang, 26.8, 20.6);
    const vy = 4.65;
    const yaw = Math.atan2(-vx, -vz);

    const portal = new THREE.Mesh(portalBoxGeo, portalMat);
    portal.position.set(vx, vy, vz);
    portal.rotation.y = yaw;
    root.add(portal);

    const header = new THREE.Mesh(portalHeaderGeo, portalHeaderMat);
    header.position.set(vx + Math.sin(yaw) * 0.75, vy + 0.98, vz + Math.cos(yaw) * 0.75);
    header.rotation.y = yaw;
    root.add(header);
  }

  // Lower bowl inner LED Ribbon
  const lowerRibbonTex = createRibbonTexture(
    `LOWER BOWL  FROM ₹240   ·   ${event.venue.toUpperCase()}`,
    '#0d1220',
    '#f8fafc',
    '#2563eb',
    maxAnisotropy,
  );
  disposables.push(lowerRibbonTex);
  const lowerRibbonMat = new THREE.MeshStandardMaterial({
    map: lowerRibbonTex,
    emissiveMap: lowerRibbonTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.56,
    roughness: 0.35,
  });
  const lowerRibbonGeo = createOvalRibbonWall(28.5, 22.3, 1.15, 6.25, 64, true, 8);
  root.add(new THREE.Mesh(lowerRibbonGeo, lowerRibbonMat));
  disposables.push(lowerRibbonGeo, lowerRibbonMat);

  // 5. Club Suites Deck, Warm Wood-Tone Lounge Soffit, Balustrade & Architectural Wall
  const suiteDeckMat = new THREE.MeshStandardMaterial({
    color: 0x262220,
    roughness: 0.72,
    metalness: 0.16,
    envMapIntensity: 0.35,
  });
  const suiteDeckGeo = createOvalBandGeometry(28.4, 22.2, 32.8, 26.8, 0.55, 88);
  const suiteDeck = new THREE.Mesh(suiteDeckGeo, suiteDeckMat);
  suiteDeck.position.y = 6.9;
  root.add(suiteDeck);
  disposables.push(suiteDeckGeo, suiteDeckMat);

  const suiteStepGeo = new THREE.BoxGeometry(31.2, 0.62, 1.85);
  const suiteStepMat = new THREE.MeshStandardMaterial({
    color: 0x2f2925,
    roughness: 0.65,
    metalness: 0.18,
    envMapIntensity: 0.38,
  });
  disposables.push(suiteStepGeo, suiteStepMat);
  for (const sz of [-25.0, 25.0]) {
    const step = new THREE.Mesh(suiteStepGeo, suiteStepMat);
    step.position.set(0, 7.21, sz);
    root.add(step);
  }

  const suiteWallTex = createSuiteWallTexture(event.homeTeam, maxAnisotropy);
  disposables.push(suiteWallTex);
  const suiteWallMat = new THREE.MeshStandardMaterial({
    map: suiteWallTex,
    emissiveMap: suiteWallTex,
    emissive: new THREE.Color(0xfde68a),
    emissiveIntensity: 0.48,
    roughness: 0.52,
    metalness: 0.18,
    envMapIntensity: 0.35,
  });
  const suiteWallGeo = createOvalRibbonWall(32.5, 26.5, 2.3, 8.45, 64, true, 8);
  root.add(new THREE.Mesh(suiteWallGeo, suiteWallMat));
  disposables.push(suiteWallGeo, suiteWallMat);

  // Warm backlit architectural cove glow strip beneath Club Suite soffit
  const soffitGeo = createOvalBandGeometry(29.8, 23.8, 32.8, 26.8, 0.35, 88);
  const soffitMat = new THREE.MeshStandardMaterial({
    color: 0x2a231e,
    roughness: 0.58,
    metalness: 0.25,
    envMapIntensity: 0.35,
  });
  const soffit = new THREE.Mesh(soffitGeo, soffitMat);
  soffit.position.y = 9.95;
  root.add(soffit);
  const coveGlowGeo = createOvalBandGeometry(30.1, 24.1, 30.35, 24.35, 0.08, 88);
  const coveGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const coveGlow = new THREE.Mesh(coveGlowGeo, coveGlowMat);
  coveGlow.position.y = 9.76;
  root.add(coveGlow);
  disposables.push(soffitGeo, soffitMat, coveGlowGeo, coveGlowMat);

  const pilasterMat = new THREE.MeshStandardMaterial({
    color: 0x2c3345,
    roughness: 0.42,
    metalness: 0.45,
    envMapIntensity: 0.48,
  });
  const pilasterGeo = new THREE.BoxGeometry(0.46, 2.95, 0.56);
  const sconceMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xea580c,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const sconceGeo = new THREE.BoxGeometry(0.09, 2.1, 0.09);
  disposables.push(pilasterMat, pilasterGeo, sconceMat, sconceGeo);

  for (const px of [-15.2, -7.6, 0, 7.6, 15.2]) {
    for (const pz of [-26.2, 26.2]) {
      const pilaster = new THREE.Mesh(pilasterGeo, pilasterMat);
      pilaster.position.set(px, 8.5, pz);
      root.add(pilaster);

      const sconce = new THREE.Mesh(sconceGeo, sconceMat);
      sconce.position.set(px, 8.5, pz + (pz < 0 ? 0.29 : -0.29));
      root.add(sconce);
    }
  }

  const railGlassMat = new THREE.MeshStandardMaterial({
    color: 0xbfdbfe,
    roughness: 0.1,
    metalness: 0.35,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const suiteRailGeo = createOvalRibbonWall(28.5, 22.3, 0.42, 7.12, 88, true, 4);
  root.add(new THREE.Mesh(suiteRailGeo, railGlassMat));
  disposables.push(suiteRailGeo, railGlassMat);

  const handrailMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.24,
    metalness: 0.88,
    envMapIntensity: 0.7,
  });
  const handrailGeo = createOvalBandGeometry(28.44, 22.24, 28.56, 22.36, 0.05, 88);
  const handrail = new THREE.Mesh(handrailGeo, handrailMat);
  handrail.position.y = 7.34;
  root.add(handrail);
  disposables.push(handrailGeo, handrailMat);

  const railPostGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.44, 8);
  const railPosts = new THREE.InstancedMesh(railPostGeo, handrailMat, 48);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const [px, pz] = stadiumPoint(a, 28.5, 22.3);
    dummy.position.set(px, 7.12, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    railPosts.setMatrixAt(i, dummy.matrix);
  }
  railPosts.instanceMatrix.needsUpdate = true;
  railPosts.computeBoundingSphere();
  root.add(railPosts);
  disposables.push(railPostGeo);

  // 6. Upper Level Stepped Bowl & LED Ribbon
  for (let r = 0; r < 6; r++) {
    const rxIn = 32.8 + r * 1.25;
    const rzIn = 27.0 + r * 1.25;
    const bandGeo = createOvalBandGeometry(rxIn, rzIn, rxIn + 1.32, rzIn + 1.32, 0.84, 84);
    const band = new THREE.Mesh(bandGeo, riserMat);
    band.position.y = 10.6 + r * 0.85;
    root.add(band);

    const lipGeo = createOvalBandGeometry(rxIn, rzIn, rxIn + 0.12, rzIn + 0.12, 0.04, 84);
    const lip = new THREE.Mesh(lipGeo, riserLipMat);
    lip.position.y = 11.02 + r * 0.85;
    root.add(lip);
    disposables.push(bandGeo, lipGeo);
  }

  const upperRibbonTex = createRibbonTexture(
    `UPPER LEVEL  FROM ₹85   ·   ${event.homeTeam.toUpperCase()}`,
    '#101829',
    '#f8fafc',
    '#ea580c',
    maxAnisotropy,
  );
  disposables.push(upperRibbonTex);
  const upperRibbonMat = new THREE.MeshStandardMaterial({
    map: upperRibbonTex,
    emissiveMap: upperRibbonTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  const upperRibbonGeo = createOvalRibbonWall(32.55, 26.75, 0.88, 9.95, 64, true, 12);
  root.add(new THREE.Mesh(upperRibbonGeo, upperRibbonMat));
  disposables.push(upperRibbonGeo, upperRibbonMat);

  // Upper Bowl Concourse Underside & Outer Deck Closure (covers any gap behind risers)
  const upperConcourseCapGeo = createOvalBandGeometry(32.6, 26.8, 44.0, 38.0, 0.5, 64);
  const upperConcourseCap = new THREE.Mesh(upperConcourseCapGeo, riserMat);
  upperConcourseCap.position.y = 10.2;
  root.add(upperConcourseCap);
  disposables.push(upperConcourseCapGeo);

  // Upper Level Front Glass Safety Railing + Brushed Steel Handrail
  const upperRailGeo = createOvalRibbonWall(32.72, 26.92, 0.42, 10.82, 88, true, 4);
  root.add(new THREE.Mesh(upperRailGeo, railGlassMat));
  const upperHandrailGeo = createOvalBandGeometry(32.66, 26.86, 32.78, 26.98, 0.05, 88);
  const upperHandrail = new THREE.Mesh(upperHandrailGeo, handrailMat);
  upperHandrail.position.y = 11.04;
  root.add(upperHandrail);
  const upperRailPosts = new THREE.InstancedMesh(railPostGeo, handrailMat, 48);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const [px, pz] = stadiumPoint(a, 32.72, 26.92);
    dummy.position.set(px, 10.82, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    upperRailPosts.setMatrixAt(i, dummy.matrix);
  }
  upperRailPosts.instanceMatrix.needsUpdate = true;
  upperRailPosts.computeBoundingSphere();
  root.add(upperRailPosts);
  disposables.push(upperRailGeo, upperHandrailGeo);

  // Full Floor-to-Roof Stadium Enclosure Wall (Interior Acoustic Wall + Exterior Architectural Shell)
  const outerWallMat = new THREE.MeshStandardMaterial({
    color: 0x1c2333,
    roughness: 0.78,
    metalness: 0.24,
    envMapIntensity: 0.42,
  });
  const outerShellMat = new THREE.MeshStandardMaterial({
    color: 0x131926,
    roughness: 0.70,
    metalness: 0.34,
    envMapIntensity: 0.38,
  });
  const outerWallGeo = createOvalRibbonWall(43.8, 37.8, 33.0, 16.5, 64, true, 8);
  const outerShellGeo = createOvalRibbonWall(44.8, 38.8, 33.2, 16.5, 64, false, 8);
  root.add(new THREE.Mesh(outerWallGeo, outerWallMat));
  root.add(new THREE.Mesh(outerShellGeo, outerShellMat));
  disposables.push(outerWallGeo, outerShellGeo, outerWallMat, outerShellMat);

  // 7. Scorer's Table, Padded Pro Team Benches & Baseline Broadcast Pods
  const scorerTex = createRibbonTexture(
    `${event.venue.toUpperCase()}   ·   COURTSIDE FROM ₹1,450   ·   ${event.homeTeam.toUpperCase()}`,
    '#090d16',
    '#f8fafc',
    '#e65c2b',
    maxAnisotropy,
  );
  disposables.push(scorerTex);
  const scorerFaceMat = new THREE.MeshStandardMaterial({
    map: scorerTex,
    emissiveMap: scorerTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.72,
    roughness: 0.3,
  });
  const scorerDeskMat = new THREE.MeshStandardMaterial({
    color: 0x151a24,
    roughness: 0.42,
    metalness: 0.45,
    envMapIntensity: 0.45,
  });
  const scorerTable = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.76, 0.82),
    [scorerDeskMat, scorerDeskMat, scorerDeskMat, scorerDeskMat, scorerFaceMat, scorerDeskMat],
  );
  scorerTable.position.set(0, 0.4, -8.35);
  root.add(scorerTable);

  const scorerTopGeo = new THREE.BoxGeometry(9.0, 0.06, 0.95);
  const scorerTop = new THREE.Mesh(scorerTopGeo, scorerDeskMat);
  scorerTop.position.set(0, 0.8, -8.35);
  root.add(scorerTop);

  const monitorGeo = new THREE.BoxGeometry(0.45, 0.24, 0.06);
  const monitorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x2563eb,
    emissiveIntensity: 0.5,
    roughness: 0.25,
  });
  for (const mx of [-2.8, -0.9, 0.9, 2.8]) {
    const mon = new THREE.Mesh(monitorGeo, monitorMat);
    mon.position.set(mx, 0.94, -8.2);
    mon.rotation.x = -0.35;
    root.add(mon);
  }

  // Realistic padded player bench seats (seat pan + tilted backrest + copper base stripe)
  const benchBaseGeo = new THREE.BoxGeometry(4.8, 0.06, 1.25);
  const benchSeatGeo = new THREE.BoxGeometry(0.48, 0.10, 0.46);
  const benchBackGeo = new THREE.BoxGeometry(0.48, 0.54, 0.10);
  const benchLegGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8);
  const benchAccentGeo = new THREE.BoxGeometry(4.82, 0.03, 0.05);
  const benchCushionMat = new THREE.MeshStandardMaterial({
    color: 0x1e2432,
    roughness: 0.52,
    metalness: 0.12,
    envMapIntensity: 0.35,
  });
  for (const sideX of [-7.6, 7.6]) {
    const matPad = new THREE.Mesh(benchBaseGeo, scorerDeskMat);
    matPad.position.set(sideX, 0.03, -8.45);
    const accentBar = new THREE.Mesh(benchAccentGeo, sconceMat);
    accentBar.position.set(sideX, 0.065, -7.83);
    root.add(matPad, accentBar);

    for (let c = 0; c < 6; c++) {
      const cx = sideX - 1.9 + c * 0.76;
      const leg = new THREE.Mesh(benchLegGeo, handrailMat);
      leg.position.set(cx, 0.20, -8.52);
      const seatPan = new THREE.Mesh(benchSeatGeo, benchCushionMat);
      seatPan.position.set(cx, 0.40, -8.48);
      const seatBack = new THREE.Mesh(benchBackGeo, benchCushionMat);
      seatBack.position.set(cx, 0.68, -8.68);
      seatBack.rotation.x = -0.14;
      root.add(leg, seatPan, seatBack);
    }
  }

  // Baseline broadcast camera pods flanking each hoop stanchion inside tunnel
  const camPodMat = new THREE.MeshStandardMaterial({
    color: 0x1f2533,
    roughness: 0.35,
    metalness: 0.75,
  });
  const camPodGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.72, 10);
  const camHeadGeo = new THREE.BoxGeometry(0.34, 0.22, 0.26);
  for (const sx of [-1, 1]) {
    for (const sz of [-1.35, 1.35]) {
      const pod = new THREE.Mesh(camPodGeo, camPodMat);
      pod.position.set(sx * 15.25, 0.36, sz);
      const camHead = new THREE.Mesh(camHeadGeo, scorerDeskMat);
      camHead.position.set(sx * 15.18, 0.78, sz);
      root.add(pod, camHead);
    }
  }

  // Warmup Basketball Rack with 3D Basketballs near Home Team Bench
  const rackMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.32,
    metalness: 0.85,
  });
  const ballMat = new THREE.MeshStandardMaterial({
    color: 0xd95f18,
    roughness: 0.58,
    metalness: 0.05,
  });
  const rackGeo = new THREE.BoxGeometry(1.15, 0.55, 0.36);
  const ballGeo = new THREE.SphereGeometry(0.135, 14, 12);
  const rack = new THREE.Mesh(rackGeo, rackMat);
  rack.position.set(-10.8, 0.28, -8.45);
  root.add(rack);
  for (let b = 0; b < 4; b++) {
    const ballTop = new THREE.Mesh(ballGeo, ballMat);
    ballTop.position.set(-11.2 + b * 0.27, 0.64, -8.45);
    root.add(ballTop);
  }

  disposables.push(
    scorerTable.geometry,
    scorerFaceMat,
    scorerDeskMat,
    scorerTopGeo,
    monitorGeo,
    monitorMat,
    benchBaseGeo,
    benchSeatGeo,
    benchBackGeo,
    benchLegGeo,
    benchAccentGeo,
    benchCushionMat,
    camPodMat,
    camPodGeo,
    camHeadGeo,
    rackMat,
    ballMat,
    rackGeo,
    ballGeo,
  );

  // 8. Full Enclosed Stadium Roof Dome, Upper Ring Catwalk, Columns & Floodlight Bank
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x252f42,
    roughness: 0.36,
    metalness: 0.86,
    envMapIntensity: 0.7,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x171f2e,
    roughness: 0.78,
    metalness: 0.28,
    envMapIntensity: 0.45,
    side: THREE.DoubleSide,
  });
  const roofDomeGeo = createStadiumRoofDome(64);
  const roofDome = new THREE.Mesh(roofDomeGeo, roofMat);
  root.add(roofDome);

  const catwalkGeo = createOvalBandGeometry(40.6, 34.6, 44.0, 38.0, 0.9, 64);
  const catwalk = new THREE.Mesh(catwalkGeo, trussMat);
  catwalk.position.y = 30.8;
  root.add(catwalk);

  // Warm architectural crown accent ring under roof eave
  const crownGlowGeo = createOvalBandGeometry(40.35, 34.35, 40.65, 34.65, 0.14, 64);
  const crownGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const crownGlow = new THREE.Mesh(crownGlowGeo, crownGlowMat);
  crownGlow.position.y = 30.35;
  root.add(crownGlow);

  // Central Roof Rigging Hub & Oculus Glow Ring (holds Jumbotron cables)
  const hubRingGeo = createOvalBandGeometry(8.2, 6.2, 9.2, 7.2, 0.65, 48);
  const hubRing = new THREE.Mesh(hubRingGeo, trussMat);
  hubRing.position.y = 38.8;
  root.add(hubRing);

  const hubGlowGeo = createOvalBandGeometry(8.0, 6.0, 8.22, 6.22, 0.14, 48);
  const hubGlow = new THREE.Mesh(hubGlowGeo, crownGlowMat);
  hubGlow.position.y = 38.45;
  root.add(hubGlow);

  // 16 Full-Height Illuminated Wall Columns & Radial Vaulted Steel Roof Trusses
  const columnGeo = new THREE.BoxGeometry(0.75, 32.6, 0.75);
  const colLightGeo = new THREE.BoxGeometry(0.14, 21.0, 0.14);
  const trussArmMat = trussMat;
  const trussSpanGeo = new THREE.BoxGeometry(0.45, 0.72, 34.5);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const [ox, oz] = stadiumPoint(a, 43.3, 37.3);
    const [ix, iz] = stadiumPoint(a, 8.8, 6.8);
    const colYaw = Math.atan2(-ox, -oz);

    const col = new THREE.Mesh(columnGeo, pilasterMat);
    col.position.set(ox, 16.3, oz);
    col.rotation.y = colYaw;
    root.add(col);

    const colLight = new THREE.Mesh(colLightGeo, sconceMat);
    colLight.position.set(ox + Math.sin(colYaw) * 0.41, 19.6, oz + Math.cos(colYaw) * 0.41);
    colLight.rotation.y = colYaw;
    root.add(colLight);

    const truss = new THREE.Mesh(trussSpanGeo, trussArmMat);
    const midX = (ox + ix) * 0.5;
    const midZ = (oz + iz) * 0.5;
    const spanLen = Math.hypot(ox - ix, oz - iz);
    truss.scale.set(1, 1, spanLen / 34.5);
    truss.position.set(midX, 35.5, midZ);
    truss.lookAt(ix, 38.6, iz);
    root.add(truss);
  }
  disposables.push(
    roofDomeGeo,
    roofMat,
    catwalkGeo,
    crownGlowGeo,
    crownGlowMat,
    hubRingGeo,
    hubGlowGeo,
    columnGeo,
    colLightGeo,
    trussSpanGeo,
    trussMat,
  );

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.02,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.ConeGeometry(7.2, 28.0, 16, 1, true);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const lampGeo = new THREE.BoxGeometry(1.45, 0.32, 0.56);
  disposables.push(beamMat, beamGeo, lampMat, lampGeo);

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.cos(a) * 39.6;
    const z = Math.sin(a) * 33.6;
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(x, 30.45, z);
    lamp.lookAt(0, 0, 0);
    root.add(lamp);

    if (i % 4 === 0) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(x * 0.44, 15.0, z * 0.44);
      beam.lookAt(0, 0, 0);
      beam.rotateX(Math.PI / 2);
      root.add(beam);
    }
  }

  // 8b. Crisp 3D Section Wayfinding Plaques along Lower Bowl, Suites & Upper Level Fascias
  const plaqueGeo = new THREE.PlaneGeometry(1.9, 0.92);
  const plaqueFrameGeo = new THREE.BoxGeometry(2.06, 1.06, 0.12);
  const plaqueFrameMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e16,
    roughness: 0.45,
    metalness: 0.72,
  });
  disposables.push(plaqueGeo, plaqueFrameGeo, plaqueFrameMat);
  for (const sec of ARENA_SECTIONS) {
    if (sec.tier === 'courtside') continue;

    const accent =
      sec.tier === 'lower_bowl'
        ? '#2563eb'
        : sec.tier === 'club_suites'
          ? '#d97706'
          : '#ea580c';
    const tex = createSectionPlaqueTexture(sec.shortLabel, accent, maxAnisotropy);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.68,
      roughness: 0.32,
    });
    const plaqueGroup = new THREE.Group();
    const frame = new THREE.Mesh(plaqueFrameGeo, plaqueFrameMat);
    const plaque = new THREE.Mesh(plaqueGeo, mat);
    plaque.position.z = 0.068;
    plaqueGroup.add(frame, plaque);

    if (sec.tier === 'lower_bowl') {
      const [px, pz] = stadiumPoint(sec.angleCenter, 28.05, 21.85);
      plaqueGroup.position.set(px, 6.26, pz);
      plaqueGroup.lookAt(0, 6.26, 0);
    } else if (sec.tier === 'upper_level') {
      const [px, pz] = stadiumPoint(sec.angleCenter, 32.15, 26.35);
      plaqueGroup.position.set(px, 10.68, pz);
      plaqueGroup.lookAt(0, 10.68, 0);
    } else {
      const zSign = sec.side === 'north' ? -1 : 1;
      plaqueGroup.position.set(sec.center[0], 7.46, zSign * 22.02);
      plaqueGroup.lookAt(sec.center[0] * 0.2, 7.46, 0);
    }

    root.add(plaqueGroup);
    disposables.push(tex, mat);
  }

  // 9. Section Hover/Click Proxy Hit Targets (zero circle ring)
  const sectionHitMeshes: THREE.Mesh[] = [];
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  disposables.push(hitMat);

  for (const sec of ARENA_SECTIONS) {
    const size =
      sec.tier === 'courtside'
        ? sec.side === 'east' || sec.side === 'west'
          ? [2.6, 1.4, 14.0]
          : [25.0, 1.4, 2.6]
        : sec.tier === 'club_suites'
          ? [7.2, 2.8, 4.2]
          : sec.tier === 'lower_bowl'
            ? [8.5, 4.8, 8.5]
            : [10.5, 5.4, 9.5];

    const hitGeo = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(sec.center[0], sec.center[1], sec.center[2]);
    hitMesh.rotation.y = Math.atan2(-sec.center[0], -sec.center[2]);
    hitMesh.layers.set(1);
    hitMesh.userData = { sectionId: sec.id };
    root.add(hitMesh);
    sectionHitMeshes.push(hitMesh);
    disposables.push(hitGeo);
  }

  function updateEventJumbotron(nextEvent: ArenaEvent, aniso: number) {
    const swapMap = (mat: THREE.MeshStandardMaterial, nextTex: THREE.CanvasTexture) => {
      const prev = mat.map;
      mat.map = nextTex;
      if ('emissiveMap' in mat) {
        mat.emissiveMap = nextTex;
      }
      mat.needsUpdate = true;
      prev?.dispose();
    };

    swapMap(
      jumbotron.screenMat,
      createJumbotronFaceTexture(
        nextEvent.homeTeam,
        nextEvent.awayTeam,
        nextEvent.venue,
        nextEvent.dateLabel,
        nextEvent.tipoffTime,
        aniso,
      ),
    );
    swapMap(
      jumbotron.haloMat,
      createRibbonTexture(
        `${nextEvent.venue.toUpperCase()}   ·   LIVE TONIGHT   ·   PRO BASKETBALL INDIA`,
        '#0b0d12',
        '#e2e8f0',
        '#e65c2b',
        aniso,
      ),
    );
    swapMap(
      jumbotron.tickerMat,
      createRibbonTexture(
        `${nextEvent.homeTeam.toUpperCase()}  94   ·   Q4 02:48   ·   ${nextEvent.awayTeam.toUpperCase()}  91   ·   ${nextEvent.tipoffTime}`,
        '#090c14',
        '#fbbf24',
        '#ea580c',
        aniso,
      ),
    );
    swapMap(
      baselineLedMat,
      createRibbonTexture(
        `${nextEvent.league.toUpperCase()}   ·   ${nextEvent.venue.toUpperCase()}   ·   ${nextEvent.homeTeam.toUpperCase()}`,
        '#090d16',
        '#f8fafc',
        '#ea580c',
        aniso,
      ),
    );

    const prevCourt = courtMat.map;
    courtMat.map = createCourtTexture(nextEvent.homeTeam, nextEvent.venue, aniso);
    courtMat.needsUpdate = true;
    prevCourt?.dispose();

    swapMap(suiteWallMat, createSuiteWallTexture(nextEvent.homeTeam, aniso));
    swapMap(
      lowerRibbonMat,
      createRibbonTexture(
        `LOWER BOWL  FROM ₹240   ·   ${nextEvent.venue.toUpperCase()}`,
        '#0d1220',
        '#f8fafc',
        '#2563eb',
        aniso,
      ),
    );
    swapMap(
      upperRibbonMat,
      createRibbonTexture(
        `UPPER LEVEL  FROM ₹85   ·   ${nextEvent.homeTeam.toUpperCase()}`,
        '#0b101d',
        '#e2e8f0',
        '#e65c2b',
        aniso,
      ),
    );
    swapMap(
      scorerFaceMat,
      createRibbonTexture(
        `${nextEvent.venue.toUpperCase()}   ·   COURTSIDE FROM ₹1,450   ·   ${nextEvent.homeTeam.toUpperCase()}`,
        '#090d16',
        '#f8fafc',
        '#e65c2b',
        aniso,
      ),
    );
  }

  return {
    root,
    sectionHitMeshes,
    jumbotronScreenMat: jumbotron.screenMat,
    updateEventJumbotron,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
