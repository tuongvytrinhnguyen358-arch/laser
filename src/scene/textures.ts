import * as THREE from 'three';

export function createLaserTopPlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Clean pure white matching ABS plastic housing
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, w, h);

  // Crisp, bold, high-contrast labels for Tia 1, Tia 2, Tia 3
  const labels = ['TIA 1', 'TIA 2', 'TIA 3'];
  const yPositions = [h * 0.21, h * 0.5, h * 0.79];

  labels.forEach((txt, i) => {
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 54px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, w * 0.25, yPositions[i]);

    // Subtle crisp red directional line toward barrel
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.76, yPositions[i]);
    ctx.lineTo(w * 0.93, yPositions[i]);
    ctx.stroke();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createRockerSwitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Vivid crimson-red rocker surface
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(0, 0, w, h);

  // Subtle center crease line
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(w * 0.485, 0, w * 0.03, h);

  // Crisp white 'I' on left/rear half (ON) and 'O' on right/front half (OFF)
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';

  // 'I' bar
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h * 0.34);
  ctx.lineTo(w * 0.25, h * 0.66);
  ctx.stroke();

  // 'O' ring
  ctx.beginPath();
  ctx.arc(w * 0.75, h * 0.5, w * 0.11, 0, Math.PI * 2);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.18)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
