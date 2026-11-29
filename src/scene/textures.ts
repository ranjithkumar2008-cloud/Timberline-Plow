import * as THREE from 'three';

export interface ProceduralTextures {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Wet dark-slate winter asphalt texture
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 256;
  asphaltCanvas.height = 256;
  const actx = asphaltCanvas.getContext('2d')!;
  actx.fillStyle = '#2a3342';
  actx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 35 + Math.floor(Math.random() * 34);
    actx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 18})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Subtle frost flecks on cleared asphalt
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    actx.fillStyle = 'rgba(220, 234, 248, 0.14)';
    actx.fillRect(x, y, 3, 2);
  }

  const asphaltMap = new THREE.CanvasTexture(asphaltCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.repeat.set(8, 8);
  asphaltMap.anisotropy = maxAnisotropy;

  // 2. Asphalt & Snow bump map (grayscale, linear space)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 128;
  bumpCanvas.height = 128;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const g = 90 + Math.floor(Math.random() * 75);
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(x, y, 2, 2);
  }
  const asphaltBump = new THREE.CanvasTexture(bumpCanvas);
  asphaltBump.wrapS = THREE.RepeatWrapping;
  asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.repeat.set(8, 8);

  const snowBump = new THREE.CanvasTexture(bumpCanvas);
  snowBump.wrapS = THREE.RepeatWrapping;
  snowBump.wrapT = THREE.RepeatWrapping;
  snowBump.repeat.set(4, 4);

  // 3. Yellow & dark-charcoal hazard stripe texture for plow moldboard / salt hopper
  const hazardCanvas = document.createElement('canvas');
  hazardCanvas.width = 128;
  hazardCanvas.height = 128;
  const hctx = hazardCanvas.getContext('2d')!;
  hctx.fillStyle = '#e89b1e';
  hctx.fillRect(0, 0, 128, 128);
  hctx.fillStyle = '#252b36';
  for (let i = -128; i < 256; i += 32) {
    hctx.beginPath();
    hctx.moveTo(i, 0);
    hctx.lineTo(i + 16, 0);
    hctx.lineTo(i + 16 - 128, 128);
    hctx.lineTo(i - 128, 128);
    hctx.closePath();
    hctx.fill();
  }
  const hazardMap = new THREE.CanvasTexture(hazardCanvas);
  hazardMap.colorSpace = THREE.SRGBColorSpace;
  hazardMap.wrapS = THREE.RepeatWrapping;
  hazardMap.wrapT = THREE.RepeatWrapping;
  hazardMap.anisotropy = maxAnisotropy;

  // 4. Radial contact shadow disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 18, 30, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 18, 30, 0.35)');
  grad.addColorStop(1, 'rgba(12, 18, 30, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);

  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  return {
    asphaltMap,
    asphaltBump,
    snowBump,
    hazardMap,
    contactShadowMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltBump.dispose();
      snowBump.dispose();
      hazardMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
