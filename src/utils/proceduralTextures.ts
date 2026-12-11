import * as THREE from 'three';

function setSharpTextureDefaults(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  isColor = true,
): THREE.CanvasTexture {
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a high-detail hardwood basketball court & dark arena apron texture
 * dynamically branded with the active Indian stadium & home team.
 */
export function createCourtTexture(
  homeTeam = 'MUMBAI TITANS',
  venue = 'NSCI Dome',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d')!;

  const W = canvas.width;
  const H = canvas.height;

  // Outer arena floor apron (#101218)
  ctx.fillStyle = '#101218';
  ctx.fillRect(0, 0, W, H);

  const padX = W * 0.1;
  const padY = H * 0.159;
  const courtW = W - padX * 2;
  const courtH = H - padY * 2;

  // Maple hardwood plank pattern
  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padY, courtW, courtH);
  ctx.clip();

  const plankH = 14;
  const plankW = 110;
  const palette = ['#cfa164', '#d6aa6e', '#c7985a', '#dcb379', '#caa065'];
  for (let y = padY; y < padY + courtH; y += plankH) {
    const rowIdx = Math.floor((y - padY) / plankH);
    const offset = (rowIdx % 3) * 37;
    for (let x = padX - offset; x < padX + courtW; x += plankW) {
      const idx = Math.abs(Math.floor(x * 7 + rowIdx * 13)) % palette.length;
      ctx.fillStyle = palette[idx];
      ctx.fillRect(x, y, plankW + 1, plankH + 1);
      ctx.strokeStyle = 'rgba(90, 56, 22, 0.15)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, plankW, plankH);
    }
  }
  ctx.restore();

  // Outer apron border accent line
  ctx.strokeStyle = '#d96b27';
  ctx.lineWidth = 5;
  ctx.strokeRect(padX - 18, padY - 18, courtW + 36, courtH + 36);

  // Team painted keys
  const keyW = courtW * (5.8 / 28);
  const keyH = courtH * (4.9 / 15);
  const keyY = padY + (courtH - keyH) / 2;

  ctx.fillStyle = '#16233d';
  ctx.fillRect(padX, keyY, keyW, keyH);
  ctx.fillRect(padX + courtW - keyW, keyY, keyW, keyH);

  // Center court painted circle
  const cx = W / 2;
  const cy = H / 2;
  const centerR = courtH * 0.152;

  ctx.beginPath();
  ctx.arc(cx, cy, centerR + 8, 0, Math.PI * 2);
  ctx.strokeStyle = '#d96b27';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
  ctx.fillStyle = '#141c2e';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#f8fafc';
  ctx.stroke();

  // Team crest monogram inside center circle
  const words = homeTeam.trim().toUpperCase().split(/\s+/);
  const topWord = words[0] ?? 'MUMBAI';
  const botWord = words.slice(1).join(' ') || 'TITANS';

  ctx.save();
  ctx.fillStyle = '#ea6e33';
  ctx.font = '700 48px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topWord, cx, cy - 16);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 32px "Barlow Condensed", sans-serif';
  ctx.fillText(botWord, cx, cy + 24);
  ctx.restore();

  // Court boundary & half-court lines
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 5;
  ctx.strokeRect(padX, padY, courtW, courtH);

  ctx.beginPath();
  ctx.moveTo(cx, padY);
  ctx.lineTo(cx, padY + courtH);
  ctx.stroke();

  // Key outlines, lane hash marks & Free-throw circles
  ctx.strokeRect(padX, keyY, keyW, keyH);
  ctx.strokeRect(padX + courtW - keyW, keyY, keyW, keyH);

  const hashOffsets = [0.28, 0.44, 0.62, 0.80];
  for (const frac of hashOffsets) {
    const lx = padX + keyW * frac;
    const rx = padX + courtW - keyW * frac;
    ctx.beginPath();
    ctx.moveTo(lx, keyY - 10);
    ctx.lineTo(lx, keyY);
    ctx.moveTo(lx, keyY + keyH);
    ctx.lineTo(lx, keyY + keyH + 10);
    ctx.moveTo(rx, keyY - 10);
    ctx.lineTo(rx, keyY);
    ctx.moveTo(rx, keyY + keyH);
    ctx.lineTo(rx, keyY + keyH + 10);
    ctx.stroke();
  }

  const ftR = keyH / 2;
  ctx.beginPath();
  ctx.arc(padX + keyW, cy, ftR, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + courtW - keyW, cy, ftR, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.stroke();

  // 3-point arcs
  const threeR = courtH * 0.445;
  const hoopOffsetX = courtW * (1.575 / 28);
  const cornerLen = courtW * (2.9 / 28);

  ctx.beginPath();
  ctx.moveTo(padX, padY + courtH * 0.065);
  ctx.lineTo(padX + cornerLen, padY + courtH * 0.065);
  ctx.arc(padX + hoopOffsetX, cy, threeR, -1.19, 1.19);
  ctx.lineTo(padX, padY + courtH * 0.935);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(padX + courtW, padY + courtH * 0.935);
  ctx.lineTo(padX + courtW - cornerLen, padY + courtH * 0.935);
  ctx.arc(padX + courtW - hoopOffsetX, cy, threeR, Math.PI - 1.19, Math.PI + 1.19);
  ctx.lineTo(padX + courtW, padY + courtH * 0.065);
  ctx.stroke();

  // Sideline apron text (Stadium & Home Team)
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 40px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(venue.toUpperCase(), cx, padY + courtH + 62);

  ctx.save();
  ctx.translate(cx, padY - 62);
  ctx.rotate(Math.PI);
  ctx.fillText(homeTeam.toUpperCase(), 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  return setSharpTextureDefaults(tex, maxAnisotropy, true);
}

export function createCourtRoughnessTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9e9e9e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const padX = canvas.width * 0.1;
  const padY = canvas.height * 0.159;
  ctx.fillStyle = '#6b6b6b';
  ctx.fillRect(padX, padY, canvas.width - padX * 2, canvas.height - padY * 2);

  const tex = new THREE.CanvasTexture(canvas);
  return setSharpTextureDefaults(tex, maxAnisotropy, false);
}

/**
 * Generates the Jumbotron LED screen displaying matchup & stadium info.
 */
export function createJumbotronFaceTexture(
  homeTeam: string,
  awayTeam: string,
  venue: string,
  dateLabel: string,
  tipoffTime: string,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#0a0b0f');
  grad.addColorStop(0.5, '#11141c');
  grad.addColorStop(1, '#08090c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.fillStyle = '#e65c2b';
  ctx.fillRect(48, 34, 928, 5);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(48, 472, 928, 5);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(venue.toUpperCase(), 512, 92);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 84px "Barlow Condensed", sans-serif';
  ctx.fillText(homeTeam.toUpperCase(), 512, 210);

  ctx.fillStyle = '#e65c2b';
  ctx.font = '700 40px "Barlow Condensed", sans-serif';
  ctx.fillText('VS', 512, 276);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 80px "Barlow Condensed", sans-serif';
  ctx.fillText(awayTeam.toUpperCase(), 512, 362);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText(`${dateLabel.toUpperCase()} · ${tipoffTime}`, 512, 434);

  const tex = new THREE.CanvasTexture(canvas);
  return setSharpTextureDefaults(tex, maxAnisotropy, true);
}

/**
 * Generates seamless repeating LED ribbon fascia board textures.
 */
export function createRibbonTexture(
  message: string,
  bgHex: string,
  textHex: string,
  accentHex: string,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, canvas.width, 8);
  ctx.fillRect(0, canvas.height - 8, canvas.width, 8);

  ctx.fillStyle = textHex;
  ctx.font = '700 48px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return setSharpTextureDefaults(tex, maxAnisotropy, true);
}

/**
 * Generates architectural suite wall marquee texture branded to the active Indian team/stadium.
 */
export function createSuiteWallTexture(
  label = 'MUMBAI TITANS',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181c26';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 3;
  for (let x = 0; x < canvas.width; x += 512) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 92px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), canvas.width / 2, canvas.height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return setSharpTextureDefaults(tex, maxAnisotropy, true);
}

export function createConcreteBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(256, 256);
  for (let i = 0; i < imgData.data.length; i += 4) {
    const v = 115 + Math.floor(((i * 37) % 29) - 14);
    imgData.data[i] = v;
    imgData.data[i + 1] = v;
    imgData.data[i + 2] = v;
    imgData.data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

export function createSectionPlaqueTexture(
  label: string,
  accentHex = '#ea580c',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f131d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, canvas.width, 14);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 66px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), canvas.width / 2, canvas.height / 2 + 6);

  const tex = new THREE.CanvasTexture(canvas);
  return setSharpTextureDefaults(tex, maxAnisotropy, true);
}

export function createShotClockTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = '#ef4444';
  ctx.font = '700 84px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('24', canvas.width / 2, 74);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText('08:42 · Q4', canvas.width / 2, 130);

  const tex = new THREE.CanvasTexture(canvas);
  return setSharpTextureDefaults(tex, maxAnisotropy, true);
}

export function createLeatherBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const idx = (y * 256 + x) * 4;
      const cell = Math.sin(x * 0.65) * Math.cos(y * 0.65);
      const grain = ((x * 73 + y * 151) % 31) - 15;
      const v = Math.max(40, Math.min(220, Math.round(128 + cell * 28 + grain)));
      imgData.data[idx] = v;
      imgData.data[idx + 1] = v;
      imgData.data[idx + 2] = v;
      imgData.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}
