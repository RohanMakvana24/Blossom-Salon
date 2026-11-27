import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  SALON_PRODUCTS,
  formatSalonINR,
  type SalonProduct,
} from './salonProductsData';

interface SalonProductsGallerySectionProps {
  onOpenContact: (prefill?: string) => void;
}

interface SalonBagItem {
  key: string;
  productId: string;
  title: string;
  collection: string;
  sizeLabel: string;
  editionLabel: string;
  unitPrice: number;
  quantity: number;
  image: string;
}

interface GalleryPose {
  th: number;
  r: number;
  yaw: number;
  y: number;
  pitch: number;
}

interface WallPrintMeta {
  productIndex: number;
  wall: 'outer' | 'inner';
  angle: number;
  mesh: THREE.Mesh;
}

const BAG_KEY = 'blossom-apothecary-bag-v1';
const OUTER_R = 18;
const INNER_R = 12.2;
const WALL_H = 6.2;
const PW = 1.36;
const PH = 1.36 * (4 / 3); // 1.813m portrait
const PY = 1.95;
const OUTER_COUNT = 36;
const INNER_COUNT = 24;
const STEP = (Math.PI * 2) / OUTER_COUNT;

function loadSalonBag(): SalonBagItem[] {
  try {
    const raw = window.localStorage.getItem(BAG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is SalonBagItem =>
          x &&
          typeof x.key === 'string' &&
          typeof x.productId === 'string' &&
          typeof x.unitPrice === 'number' &&
          typeof x.quantity === 'number' &&
          x.quantity >= 1
      )
      .slice(0, 40);
  } catch {
    return [];
  }
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createGradientTexture(
  w: number,
  h: number,
  stops: [number, string][]
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach(([pos, col]) => grad.addColorStop(pos, col));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const innerRad = half * (INNER_R / OUTER_R);
  const grad = ctx.createRadialGradient(half, half, innerRad, half, half, half);
  grad.addColorStop(0, '#EED6C2');
  grad.addColorStop(0.55, '#F5E4D6');
  grad.addColorStop(1, '#F0DBC9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadialTexture(
  innerColor: string,
  outerColor: string,
  flatStop: number
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(flatStop, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLabelTexture(product: SalonProduct): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 260;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 640, 260);
  ctx.fillStyle = '#3A2533';
  ctx.textBaseline = 'alphabetic';

  ctx.font = '500 44px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(product.collection, 24, 78);

  ctx.font = 'italic 400 42px "Cormorant Garamond", Georgia, serif';
  const shortTitle =
    product.title.length > 26 ? `${product.title.slice(0, 25)}…` : product.title;
  ctx.fillText(shortTitle, 24, 142);

  ctx.fillStyle = 'rgba(58, 37, 51, 0.72)';
  ctx.font = '400 28px "DM Mono", ui-monospace, monospace';
  ctx.fillText(
    `${formatSalonINR(product.basePrice)}  ·  ${product.defaultVolume.toUpperCase()}`,
    24,
    208
  );

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function nearestAngleCopy(targetAngle: number, referenceTh: number): number {
  let diff = targetAngle - referenceTh;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return referenceTh + diff;
}

export const SalonProductsGallerySection: React.FC<
  SalonProductsGallerySectionProps
> = ({ onOpenContact }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const pageScrollRef = useRef<HTMLDivElement>(null);

  // Gallery & overlay view state
  const [viewMode, setViewMode] = useState<'gallery' | 'list'>('gallery');
  const [veilVisible, setVeilVisible] = useState(true);
  const [webglError, setWebglError] = useState(false);
  const [focusedProductIndex, setFocusedProductIndex] = useState<number | null>(null);
  const [hoveringFocused, setHoveringFocused] = useState(false);
  const [openProduct, setOpenProduct] = useState<SalonProduct | null>(null);
  const [detailsReady, setDetailsReady] = useState(true);

  // Product detail selections
  const [selectedSizeIdx, setSelectedSizeIdx] = useState(0);
  const [selectedEditionIdx, setSelectedEditionIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [openAccordion, setOpenAccordion] = useState<number | null>(0);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  // Salon Bag Drawer
  const [bag, setBag] = useState<SalonBagItem[]>(() => loadSalonBag());
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Mutable 3D controller API exposed to React callbacks without triggering re-init
  const apiRef = useRef<{
    stepSlot: (dir: 1 | -1) => void;
    stepBack: () => void;
    focusProductByIndex: (prodIdx: number) => void;
    openFocused: () => void;
  }>({
    stepSlot: () => {},
    stepBack: () => {},
    focusProductByIndex: () => {},
    openFocused: () => {},
  });

  // Sync flags for Three.js loop without recreating canvas
  const uiStateRef = useRef({
    viewMode: 'gallery' as 'gallery' | 'list',
    hasOpenProduct: false,
    drawerOpen: false,
    inView: false,
  });

  useEffect(() => {
    uiStateRef.current.viewMode = viewMode;
    uiStateRef.current.hasOpenProduct = Boolean(openProduct);
    uiStateRef.current.drawerOpen = drawerOpen;
  }, [viewMode, openProduct, drawerOpen]);

  useEffect(() => {
    try {
      window.localStorage.setItem(BAG_KEY, JSON.stringify(bag));
    } catch {
      // ignore
    }
  }, [bag]);

  // Open a product detail overlay cleanly
  const handleOpenProduct = useCallback((product: SalonProduct) => {
    setOpenProduct(product);
    setSelectedSizeIdx(product.sizes.length > 1 ? 1 : 0);
    setSelectedEditionIdx(0);
    setQty(1);
    setOpenAccordion(0);
    setDetailsReady(false);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => setDetailsReady(true), reduced ? 0 : 220);
    if (pageScrollRef.current) {
      pageScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Return to 3D gallery focused on the last viewed product
  const returnToGallery = useCallback(
    (productIdx?: number) => {
      setOpenProduct(null);
      setViewMode('gallery');
      if (typeof productIdx === 'number') {
        apiRef.current.focusProductByIndex(productIdx);
      }
    },
    []
  );

  // Initialize Three.js Curved Gallery Passage once
  useEffect(() => {
    const mount = mountRef.current;
    const section = sectionRef.current;
    if (!mount || !section) return;

    const isSoftwareGl = detectSoftwareGl();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      setVeilVisible(false);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, window.matchMedia('(pointer: coarse)').matches ? 1.25 : 2));

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    mount.appendChild(canvas);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#FFF9F2');
    scene.fog = new THREE.Fog('#FFF9F2', 10, 46);

    const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.05, 100);

    // Subtle ambient/hemisphere reference lights
    scene.add(new THREE.HemisphereLight(0xfffdf6, 0xe9cfa6, 1.4));
    scene.add(new THREE.AmbientLight(0xfff6e6, 0.5));

    // Shared disposable pools
    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTexs: THREE.Texture[] = [];

    // 1. Curved Gallery Architecture
    const outerWallTex = createGradientTexture(4, 256, [
      [0, '#F5E9DC'],
      [0.2, '#FBF3EB'],
      [0.6, '#FBF3EB'],
      [0.86, '#F8EBE0'],
      [1, '#EEDCC8'],
    ]);
    disposableTexs.push(outerWallTex);
    const outerWallGeo = new THREE.CylinderGeometry(OUTER_R, OUTER_R, WALL_H, 140, 1, true);
    const outerWallMat = new THREE.MeshBasicMaterial({
      map: outerWallTex,
      side: THREE.BackSide,
    });
    const outerWall = new THREE.Mesh(outerWallGeo, outerWallMat);
    outerWall.position.y = WALL_H / 2;
    scene.add(outerWall);
    disposableGeos.push(outerWallGeo);
    disposableMats.push(outerWallMat);

    const innerWallTex = createGradientTexture(4, 256, [
      [0, '#F7EDE0'],
      [0.3, '#FFFAF4'],
      [0.8, '#FDF4EA'],
      [1, '#F1DFC9'],
    ]);
    disposableTexs.push(innerWallTex);
    const innerWallGeo = new THREE.CylinderGeometry(INNER_R, INNER_R, WALL_H, 110, 1, true);
    const innerWallMat = new THREE.MeshBasicMaterial({
      map: innerWallTex,
      side: THREE.FrontSide,
    });
    const innerWall = new THREE.Mesh(innerWallGeo, innerWallMat);
    innerWall.position.y = WALL_H / 2;
    scene.add(innerWall);
    disposableGeos.push(innerWallGeo);
    disposableMats.push(innerWallMat);

    const floorTex = createFloorTexture();
    disposableTexs.push(floorTex);
    const floorGeo = new THREE.CircleGeometry(OUTER_R, 140);
    const floorMat = new THREE.MeshBasicMaterial({ map: floorTex });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    disposableGeos.push(floorGeo);
    disposableMats.push(floorMat);

    const ceilingGeo = new THREE.CircleGeometry(OUTER_R, 140);
    const ceilingMat = new THREE.MeshBasicMaterial({
      color: '#FAF1E4',
      side: THREE.BackSide,
    });
    const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
    ceiling.rotation.x = -Math.PI / 2;
    ceiling.position.y = WALL_H;
    scene.add(ceiling);
    disposableGeos.push(ceilingGeo);
    disposableMats.push(ceilingMat);

    // 2. Shared Frame Sub-Meshes & Textures
    const haloTex = createRadialTexture(
      'rgba(255, 253, 250, 0.92)',
      'rgba(255, 253, 250, 0)',
      0.35
    );
    const shadowTex = createRadialTexture(
      'rgba(92, 54, 62, 0.24)',
      'rgba(92, 54, 62, 0)',
      0.25
    );
    disposableTexs.push(haloTex, shadowTex);

    const haloGeo = new THREE.PlaneGeometry(2.1 * PW, 1.75 * PH);
    const shadowGeo = new THREE.PlaneGeometry(1.25 * PW, 1.18 * PH);
    const frameGeo = new THREE.BoxGeometry(PW + 0.08, PH + 0.08, 0.06);
    const printGeo = new THREE.PlaneGeometry(PW, PH);
    const labelGeo = new THREE.PlaneGeometry(0.96, 0.96 * (260 / 640));
    disposableGeos.push(haloGeo, shadowGeo, frameGeo, printGeo, labelGeo);

    const haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const frameMat = new THREE.MeshBasicMaterial({ color: '#D3AA72' });
    disposableMats.push(haloMat, shadowMat, frameMat);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const loader = new THREE.TextureLoader();

    // Load 9 bespoke product portrait textures + 9 wall plaque textures
    let loadedTexCount = 0;
    const markTexLoaded = () => {
      loadedTexCount += 1;
      if (loadedTexCount >= SALON_PRODUCTS.length) {
        setVeilVisible(false);
      }
    };

    const productMaterials: THREE.MeshBasicMaterial[] = SALON_PRODUCTS.map((prod) => {
      const tex = loader.load(prod.image, markTexLoaded, undefined, markTexLoaded);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      disposableTexs.push(tex);
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      disposableMats.push(mat);
      return mat;
    });

    const labelMaterials: THREE.MeshBasicMaterial[] = SALON_PRODUCTS.map((prod) => {
      const tex = createLabelTexture(prod);
      tex.anisotropy = maxAniso;
      disposableTexs.push(tex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      });
      disposableMats.push(mat);
      return mat;
    });

    // Redraw crisp wall plaques once Google Fonts finish loading
    document.fonts?.ready.then(() => {
      SALON_PRODUCTS.forEach((prod, i) => {
        const freshTex = createLabelTexture(prod);
        freshTex.anisotropy = maxAniso;
        const old = labelMaterials[i].map;
        labelMaterials[i].map = freshTex;
        labelMaterials[i].needsUpdate = true;
        disposableTexs.push(freshTex);
        old?.dispose();
      });
    });

    // Failsafe veil fade after 2.4s
    const veilFailsafe = window.setTimeout(() => setVeilVisible(false), 2400);

    // 3. Populate 36 Outer-Wall & 24 Inner-Wall Framed Product Artworks
    const clickablePrints: THREE.Mesh[] = [];
    const printMetaMap = new Map<THREE.Object3D, WallPrintMeta>();
    const allMeta: WallPrintMeta[] = [];

    const addFrameGroup = (
      wall: 'outer' | 'inner',
      angle: number,
      productIndex: number
    ) => {
      const group = new THREE.Group();
      const radius = wall === 'outer' ? OUTER_R - 0.02 : INNER_R + 0.02;
      const gx = radius * Math.cos(angle);
      const gz = radius * Math.sin(angle);
      group.position.set(gx, 0, gz);

      if (wall === 'outer') {
        group.lookAt(0, 0, 0);
      } else {
        group.lookAt(gx * 2, 0, gz * 2);
      }

      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(0, PY + 0.05, 0.005);
      group.add(halo);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.set(0.05, PY - 0.06, 0.01);
      group.add(shadow);

      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.position.set(0, PY, 0.045);
      group.add(frame);

      const printMesh = new THREE.Mesh(printGeo, productMaterials[productIndex]);
      printMesh.position.set(0, PY, 0.077);
      group.add(printMesh);

      const label = new THREE.Mesh(labelGeo, labelMaterials[productIndex]);
      label.position.set(-PW / 2 + 0.48, PY - PH / 2 - 0.36, 0.02);
      group.add(label);

      scene.add(group);

      const meta: WallPrintMeta = {
        productIndex,
        wall,
        angle,
        mesh: printMesh,
      };
      clickablePrints.push(printMesh);
      printMetaMap.set(printMesh, meta);
      allMeta.push(meta);
    };

    for (let s = 0; s < OUTER_COUNT; s++) {
      addFrameGroup('outer', s * STEP, s % SALON_PRODUCTS.length);
    }
    for (let k = 0; k < INNER_COUNT; k++) {
      addFrameGroup(
        'inner',
        ((k + 0.5) * Math.PI * 2) / INNER_COUNT,
        (k + 4) % SALON_PRODUCTS.length
      );
    }

    // 4. Camera Pose & Glide Engine (pre-allocated vectors, zero per-frame GC)
    const isPortraitSmall = () =>
      mount.clientWidth < 820 || mount.clientWidth < mount.clientHeight;

    const getWalkOffset = () => (isPortraitSmall() ? 0.14 + 0.9 * STEP : 0.14);

    const getWalkPose = (th: number): GalleryPose =>
      isPortraitSmall()
        ? { th, r: 15.4, yaw: -0.42, y: 1.9, pitch: -0.1 }
        : { th, r: 15.6, yaw: -0.3, y: 1.92, pitch: -0.12 };

    const getFocusPose = (meta: WallPrintMeta, currentTh: number): GalleryPose => {
      const targetTh = nearestAngleCopy(meta.angle, currentTh);
      const portrait = isPortraitSmall();
      const dist = portrait ? 5.05 : 4.26;
      const yOff = portrait ? 0.85 : 0.42;
      if (meta.wall === 'outer') {
        return { th: targetTh, r: OUTER_R - dist, yaw: Math.PI / 2, y: PY - yOff, pitch: 0 };
      }
      return { th: targetTh, r: INNER_R + dist, yaw: -Math.PI / 2, y: PY - yOff, pitch: 0 };
    };

    const startTh = getWalkOffset();
    const pose: GalleryPose = reducedMotion
      ? getWalkPose(startTh)
      : { ...getWalkPose(startTh + 0.16), r: getWalkPose(startTh).r - 0.35 };

    let targetTh = startTh;
    let focusedMeta: WallPrintMeta | null = null;
    let introActive = !reducedMotion;
    let introElapsed = 0;
    const introStartPose: GalleryPose = { ...pose };
    const introEndPose: GalleryPose = getWalkPose(startTh);

    let glideActive = false;
    let glideElapsed = 0;
    const GLIDE_DURATION = reducedMotion ? 0.001 : 0.95;
    let glideFrom: GalleryPose = { ...pose };
    let glideTo: GalleryPose = { ...pose };

    const _pos = new THREE.Vector3();
    const _dir = new THREE.Vector3();
    const _look = new THREE.Vector3();
    const _raycaster = new THREE.Raycaster();
    const _ndc = new THREE.Vector2();

    const applyPoseToCamera = (p: GalleryPose) => {
      const cosTh = Math.cos(p.th);
      const sinTh = Math.sin(p.th);
      _pos.set(p.r * cosTh, p.y, p.r * sinTh);

      // Tangent forward = (sinTh, 0, -cosTh); outward normal = (cosTh, 0, sinTh)
      const cosY = Math.cos(p.yaw);
      const sinY = Math.sin(p.yaw);
      _dir.set(
        cosY * sinTh + sinY * cosTh,
        p.pitch,
        cosY * -cosTh + sinY * sinTh
      );
      _look.copy(_pos).add(_dir);

      camera.position.copy(_pos);
      camera.lookAt(_look);
    };

    const startGlide = (toPose: GalleryPose) => {
      introActive = false;
      glideFrom = { ...pose };
      glideTo = { ...toPose };
      glideElapsed = 0;
      glideActive = true;
    };

    const stepBack = () => {
      if (!focusedMeta) return;
      const walkAngle = pose.th + getWalkOffset();
      focusedMeta = null;
      setFocusedProductIndex(null);
      setHoveringFocused(false);
      targetTh = walkAngle;
      startGlide(getWalkPose(walkAngle));
    };

    const focusMeta = (meta: WallPrintMeta) => {
      focusedMeta = meta;
      setFocusedProductIndex(meta.productIndex);
      const fp = getFocusPose(meta, pose.th);
      targetTh = fp.th;
      startGlide(fp);
    };

    // Expose controller API to React buttons
    apiRef.current = {
      stepSlot: (dir: 1 | -1) => {
        if (focusedMeta) {
          stepBack();
          return;
        }
        introActive = false;
        const D = getWalkOffset();
        targetTh = (Math.round((targetTh - D) / STEP) - dir) * STEP + D;
        if (reducedMotion) {
          pose.th = targetTh;
        }
      },
      stepBack,
      focusProductByIndex: (prodIdx: number) => {
        // Find nearest outer-wall copy of that product
        const candidates = allMeta.filter(
          (m) => m.wall === 'outer' && m.productIndex === prodIdx
        );
        if (candidates.length === 0) return;
        let best = candidates[0];
        let bestDist = Infinity;
        for (const c of candidates) {
          const copy = nearestAngleCopy(c.angle, pose.th);
          const d = Math.abs(copy - pose.th);
          if (d < bestDist) {
            bestDist = d;
            best = c;
          }
        }
        focusMeta(best);
      },
      openFocused: () => {
        if (focusedMeta) {
          handleOpenProduct(SALON_PRODUCTS[focusedMeta.productIndex]);
        }
      },
    };

    // Resize sync
    const syncSize = () => {
      const w = Math.max(300, mount.clientWidth);
      const h = Math.max(300, mount.clientHeight);
      camera.fov = w >= h ? 56 : 70;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(mount);

    // Raycast helper
    const raycastEvent = (clientX: number, clientY: number): WallPrintMeta | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(clickablePrints, false);
      if (hits.length === 0) return null;
      return printMetaMap.get(hits[0].object) ?? null;
    };

    // Pointer drag & click interaction
    let downX = 0;
    let downY = 0;
    let downTh = 0;
    let pointerDown = false;
    let dragged = false;
    let lastHoverCheck = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (uiStateRef.current.viewMode !== 'gallery' || uiStateRef.current.hasOpenProduct) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointerDown = true;
      dragged = false;
      downX = e.clientX;
      downY = e.clientY;
      downTh = targetTh;
      canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (uiStateRef.current.viewMode !== 'gallery' || uiStateRef.current.hasOpenProduct) return;

      if (pointerDown) {
        const dx = e.clientX - downX;
        const dy = e.clientY - downY;
        if (!dragged && Math.hypot(dx, dy) > 6) {
          dragged = true;
          if (focusedMeta) {
            stepBack();
            downTh = targetTh;
          }
          introActive = false;
        }
        if (dragged) {
          const factor = isPortraitSmall() ? 0.0042 : 0.0022;
          const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
          targetTh = downTh + delta * factor;
          if (reducedMotion) pose.th = targetTh;
        }
        return;
      }

      // Throttled hover raycast (max 25Hz)
      const now = performance.now();
      if (now - lastHoverCheck < 40) return;
      lastHoverCheck = now;

      const hit = raycastEvent(e.clientX, e.clientY);
      canvas.style.cursor = hit ? 'pointer' : 'grab';

      const overFocused = Boolean(hit && focusedMeta && hit.mesh === focusedMeta.mesh);
      setHoveringFocused(overFocused);
      if (overFocused && pillRef.current) {
        const rect = section.getBoundingClientRect();
        pillRef.current.style.transform = `translate3d(${(e.clientX - rect.left).toFixed(0)}px, ${(e.clientY - rect.top).toFixed(0)}px, 0) translate(-50%, -50%)`;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDown) return;
      pointerDown = false;
      canvas.style.cursor = 'grab';

      if (dragged) return;

      const hit = raycastEvent(e.clientX, e.clientY);
      if (hit) {
        if (focusedMeta && hit.mesh === focusedMeta.mesh) {
          handleOpenProduct(SALON_PRODUCTS[hit.productIndex]);
        } else {
          focusMeta(hit);
        }
      } else if (focusedMeta) {
        stepBack();
      }
    };

    // Horizontal trackpad wheel walks corridor without hijacking normal vertical page scrolling
    const onWheel = (e: WheelEvent) => {
      if (uiStateRef.current.viewMode !== 'gallery' || uiStateRef.current.hasOpenProduct) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        e.preventDefault();
        if (focusedMeta) stepBack();
        introActive = false;
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const mult = e.deltaMode === 1 ? 33 : 1;
        targetTh -= delta * mult * 0.0016;
        if (reducedMotion) pose.th = targetTh;
      }
    };

    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // Visibility observer so GPU sleeps when scrolled off screen
    const io = new IntersectionObserver(
      (entries) => {
        uiStateRef.current.inView = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.02 }
    );
    io.observe(section);

    // Paced Animation Loop (with software-WebGL afterDraw fence guard)
    let frameId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (
        uiStateRef.current.inView &&
        !document.hidden &&
        uiStateRef.current.viewMode === 'gallery' &&
        !uiStateRef.current.hasOpenProduct
      ) {
        if (introActive) {
          introElapsed += dt;
          const t = Math.min(1, introElapsed / 1.4);
          const ease = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
          pose.th = introStartPose.th + (introEndPose.th - introStartPose.th) * ease;
          pose.r = introStartPose.r + (introEndPose.r - introStartPose.r) * ease;
          pose.yaw = introEndPose.yaw;
          pose.y = introEndPose.y;
          pose.pitch = introEndPose.pitch;
          if (t >= 1) introActive = false;
        } else if (glideActive) {
          glideElapsed += dt;
          const t = Math.min(1, glideElapsed / GLIDE_DURATION);
          // Signature split-curve focus glide: travel leads, turn lags
          const eQuart = 1 - Math.pow(1 - t, 4);
          const eQuad = 1 - Math.pow(1 - t, 2);
          const eCubic = 1 - Math.pow(1 - t, 3);
          pose.th = glideFrom.th + (glideTo.th - glideFrom.th) * eQuart;
          pose.yaw = glideFrom.yaw + (glideTo.yaw - glideFrom.yaw) * eQuad;
          pose.r = glideFrom.r + (glideTo.r - glideFrom.r) * eCubic;
          pose.y = glideFrom.y + (glideTo.y - glideFrom.y) * eCubic;
          pose.pitch = glideFrom.pitch + (glideTo.pitch - glideFrom.pitch) * eCubic;
          if (t >= 1) {
            glideActive = false;
          }
        } else if (!focusedMeta) {
          // Exponential walk follow (time constant 0.36s -> ~0.8s silky glide tail)
          const walkBase = getWalkPose(pose.th);
          const alpha = reducedMotion ? 1 : 1 - Math.exp(-dt / 0.36);
          pose.th += (targetTh - pose.th) * alpha;
          pose.r += (walkBase.r - pose.r) * alpha;
          pose.yaw += (walkBase.yaw - pose.yaw) * alpha;
          pose.y += (walkBase.y - pose.y) * alpha;
          pose.pitch += (walkBase.pitch - pose.pitch) * alpha;
        }

        applyPoseToCamera(pose);
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    applyPoseToCamera(pose);
    renderer.render(scene, camera);
    frameId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.clearTimeout(veilFailsafe);
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);

      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
      renderer.dispose();
      if (canvas.parentNode === mount) {
        mount.removeChild(canvas);
      }
    };
  }, [handleOpenProduct]);

  // Global Esc & Arrow keyboard support when interacting with overlays or gallery
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawerOpen) {
          setDrawerOpen(false);
        } else if (openProduct) {
          setOpenProduct(null);
        } else if (viewMode === 'list') {
          setViewMode('gallery');
        } else if (focusedProductIndex !== null) {
          apiRef.current.stepBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, focusedProductIndex, openProduct, viewMode]);

  // Bag totals
  const bagCount = useMemo(
    () => bag.reduce((sum, item) => sum + item.quantity, 0),
    [bag]
  );
  const bagSubtotal = useMemo(
    () => bag.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [bag]
  );

  // Add currently viewed product to Salon Bag & slide drawer open
  const handleAddToSalonBag = () => {
    if (!openProduct) return;
    const size = openProduct.sizes[selectedSizeIdx] ?? openProduct.sizes[0];
    const edition = openProduct.editions[selectedEditionIdx] ?? openProduct.editions[0];
    const unitPrice = openProduct.basePrice + size.priceDelta + edition.priceDelta;
    const key = `${openProduct.id}::${size.label}::${edition.label}`;

    setBag((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          quantity: Math.min(9, copy[idx].quantity + qty),
        };
        return copy;
      }
      return [
        ...prev,
        {
          key,
          productId: openProduct.id,
          title: openProduct.title,
          collection: openProduct.collection,
          sizeLabel: size.label,
          editionLabel: edition.label,
          unitPrice,
          quantity: qty,
          image: openProduct.image,
        },
      ];
    });
    setDrawerOpen(true);
  };

  const updateBagQty = (key: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((item) =>
          item.key === key
            ? { ...item, quantity: Math.max(0, Math.min(9, item.quantity + delta)) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleCheckoutSalonBag = () => {
    const lines = bag.map(
      (i) =>
        `• ${i.title} (${i.sizeLabel}, ${i.editionLabel}) × ${i.quantity} — ${formatSalonINR(
          i.unitPrice * i.quantity
        )}`
    );
    const note = `Blossom Apothecary Salon Product Order:\n${lines.join(
      '\n'
    )}\nSubtotal: ${formatSalonINR(bagSubtotal)}\nPreferred pickup/delivery: Rajkot Studio Pickup or Courier`;
    setDrawerOpen(false);
    setOpenProduct(null);
    onOpenContact(note);
  };

  const activePrice = openProduct
    ? openProduct.basePrice +
      (openProduct.sizes[selectedSizeIdx]?.priceDelta ?? 0) +
      (openProduct.editions[selectedEditionIdx]?.priceDelta ?? 0)
    : 0;

  const relatedProducts = useMemo(() => {
    if (!openProduct) return [];
    const list: SalonProduct[] = [];
    for (let offset = 0; offset < 4; offset++) {
      list.push(SALON_PRODUCTS[(openProduct.index + offset) % SALON_PRODUCTS.length]);
    }
    return list;
  }, [openProduct]);

  return (
    <section
      id="salon-products"
      ref={sectionRef}
      aria-label="Blossom Apothecary — 3D Salon Product Gallery"
      className="salon-apothecary relative w-full bg-[#FFF9F2] text-[#3A2533] border-b border-[#EBD6DD] overflow-hidden"
    >
      {/* Full-Viewport 3D Curved Gallery Stage */}
      <div className="relative w-full h-[88svh] min-h-[640px] max-h-[920px] select-none">
        {/* Top Gallery Navigation Bar (Clean solid/rgba surface, no backdrop-blur over WebGL) */}
        <div className="absolute top-0 left-0 right-0 z-20 h-16 px-5 sm:px-8 flex items-center justify-between gap-6 bg-[#FFF9F2]/90 border-b border-[#3A2533]/10">
          <div className="flex items-center gap-7 min-w-0">
            <button
              type="button"
              onClick={() => {
                setViewMode('gallery');
                apiRef.current.stepBack();
              }}
              className="font-serif-editorial text-xl sm:text-2xl font-medium tracking-tight text-[#3A2533] whitespace-nowrap cursor-pointer"
            >
              Blossom Apothecary
            </button>
            <div className="hidden md:flex items-center gap-5 text-xs font-serif-editorial tracking-wide text-[#3A2533]/80">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className={`py-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'gallery'
                    ? 'text-[#3A2533] underline underline-offset-4'
                    : 'hover:text-[#3A2533]'
                }`}
              >
                3D Gallery
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`py-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'list'
                    ? 'text-[#3A2533] underline underline-offset-4'
                    : 'hover:text-[#3A2533]'
                }`}
              >
                All Products (09)
              </button>
              <span className="text-[#3A2533]/40">·</span>
              <span className="font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.14em] text-[#7A5D68] whitespace-nowrap">
                In-Studio Formulations · Rajkot
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={`Open salon product bag (${bagCount} items)`}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[#3A2533]/30 bg-[#FFF9F2] hover:bg-[#3A2533] hover:text-[#FFF9F2] transition-colors text-xs font-['DM_Mono',monospace] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline uppercase tracking-[0.12em] text-[10px]">
              Salon Bag
            </span>
            <span className="tabular-nums font-medium">{bagCount}</span>
          </button>
        </div>

        {/* Dedicated Isolated WebGL Canvas Mount */}
        <div
          ref={mountRef}
          className="absolute inset-0 w-full h-full"
          aria-hidden={viewMode !== 'gallery'}
        />

        {/* Load Fade Veil */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-10 bg-[#FFF9F2] transition-opacity duration-700 ${
            veilVisible ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* WebGL Fallback */}
        {webglError && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-8 text-center bg-[#FFF9F2]">
            <p className="font-serif-editorial text-2xl text-[#3A2533]">
              Blossom Apothecary — Bridal Collection
            </p>
            <p className="text-xs text-[#7A5D68] mt-2">
              Switch to List View below to explore all nine salon products.
            </p>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="mt-5 px-6 py-2.5 bg-[#3A2533] text-[#FFF9F2] text-xs uppercase tracking-[0.14em] font-['DM_Mono',monospace] cursor-pointer"
            >
              Browse All 9 Products
            </button>
          </div>
        )}

        {/* GALLERY HUD OVERLAYS (Visible in 3D Gallery Mode) */}
        {viewMode === 'gallery' && !webglError && (
          <>
            {/* Left Circular Step Arrows */}
            <div className="absolute left-4 sm:left-7 top-20 sm:top-[34%] z-20 flex flex-row sm:flex-col gap-2.5">
              <button
                type="button"
                aria-label="Walk backward in gallery"
                onClick={() => apiRef.current.stepSlot(-1)}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-[#3A2533] bg-[#FFF9F2]/90 text-[#3A2533] hover:bg-[#3A2533] hover:text-[#FFF9F2] transition-colors grid place-items-center cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Walk forward in gallery"
                onClick={() => apiRef.current.stepSlot(1)}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-[#3A2533] bg-[#FFF9F2]/90 text-[#3A2533] hover:bg-[#3A2533] hover:text-[#FFF9F2] transition-colors grid place-items-center cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Right Hint + GALLERY | LIST Segmented Toggle */}
            <div className="absolute right-4 sm:right-7 bottom-6 sm:bottom-8 z-20 flex flex-col items-end gap-3.5">
              <div className="hidden sm:block text-right font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.13em] leading-relaxed text-[#3A2533]/80 bg-[#FFF9F2]/85 px-3 py-1.5">
                {focusedProductIndex !== null ? (
                  <>
                    <p>Click the framed product to open it</p>
                    <p>Esc or click away to step back</p>
                  </>
                ) : (
                  <>
                    <p>Drag or use arrows to walk the passage</p>
                    <p>Click any product to step closer</p>
                  </>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Gallery display mode"
                className="inline-flex items-center p-0.5 rounded-full border border-[#3A2533]/35 bg-[#FFF9F2]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'gallery'}
                  onClick={() => setViewMode('gallery')}
                  className="px-3.5 py-1.5 rounded-full font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.12em] bg-[#3A2533] text-[#FFF9F2] cursor-pointer"
                >
                  Gallery
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={false}
                  onClick={() => setViewMode('list')}
                  className="px-3.5 py-1.5 rounded-full font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.12em] text-[#3A2533] hover:text-[#9E2B57] cursor-pointer"
                >
                  List
                </button>
              </div>
            </div>

            {/* Bottom-Left Iconic Editorial Caption Block */}
            <div className="pointer-events-none absolute left-4 sm:left-7 bottom-6 sm:bottom-7 z-20 max-w-[78vw] sm:max-w-[68%]">
              <p className="font-['DM_Mono',monospace] text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#7A5D68] mb-1.5">
                {focusedProductIndex !== null
                  ? `Inspecting · 0${focusedProductIndex + 1} / 09`
                  : 'You are walking past · Salon Apothecary'}
              </p>
              <div className="flex flex-col sm:flex-row sm:items-end gap-2 sm:gap-5">
                <h2 className="font-serif-editorial font-medium uppercase tracking-[-0.02em] text-[clamp(2.2rem,7.2vw,5.4rem)] leading-[0.86] text-[#3A2533]">
                  {focusedProductIndex !== null
                    ? SALON_PRODUCTS[focusedProductIndex].title
                    : 'Bridal Apothecary'}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    focusedProductIndex !== null
                      ? apiRef.current.openFocused()
                      : setViewMode('list')
                  }
                  className="pointer-events-auto self-start sm:self-end sm:mb-1.5 font-['DM_Mono',monospace] text-[11px] uppercase tracking-[0.14em] text-[#3A2533] border-b border-[#3A2533] pb-0.5 hover:text-[#9E2B57] hover:border-[#9E2B57] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {focusedProductIndex !== null
                    ? 'Open product →'
                    : 'Enter the collection →'}
                </button>
              </div>
            </div>

            {/* Floating "OPEN PRODUCT" Cursor Pill when hovering focused frame */}
            <div
              ref={pillRef}
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 left-0 z-30 px-3.5 py-2 rounded-full bg-[#3A2533] text-[#FFF9F2] font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.16em] transition-opacity duration-150 ${
                hoveringFocused && focusedProductIndex !== null
                  ? 'opacity-100'
                  : 'opacity-0'
              }`}
            >
              Open product
            </div>

            {/* Mobile Focused Open CTA Pill */}
            {focusedProductIndex !== null && (
              <div className="sm:hidden absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2 z-25 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => apiRef.current.openFocused()}
                  className="px-4 py-2 rounded-full bg-[#3A2533] text-[#FFF9F2] font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.14em] shadow-lg"
                >
                  Open product
                </button>
                <button
                  type="button"
                  onClick={() => apiRef.current.stepBack()}
                  className="px-3 py-2 rounded-full bg-[#FFF9F2] border border-[#3A2533]/35 text-[#3A2533] font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.12em]"
                >
                  Back
                </button>
              </div>
            )}
          </>
        )}

        {/* LIST VIEW OVERLAY (Inside Section — All 9 Salon Products as Matted Cards) */}
        {viewMode === 'list' && (
          <div className="absolute inset-0 top-16 z-25 bg-[#FFF9F2] overflow-y-auto px-5 sm:px-10 py-8 sm:py-10">
            <div className="max-w-6xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#3A2533]/15">
                <div>
                  <span className="font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.18em] text-[#9E2B57]">
                    Blossom Family Salon · Rajkot
                  </span>
                  <h3 className="font-serif-editorial text-3xl sm:text-4xl font-normal uppercase tracking-tight text-[#3A2533] mt-1">
                    Bridal Apothecary — All 9 Products
                  </h3>
                </div>

                <div className="inline-flex items-center p-0.5 rounded-full border border-[#3A2533]/35 bg-[#FFF9F2] self-start">
                  <button
                    type="button"
                    onClick={() => setViewMode('gallery')}
                    className="px-3.5 py-1.5 rounded-full font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.12em] text-[#3A2533] hover:text-[#9E2B57] cursor-pointer"
                  >
                    Gallery
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className="px-3.5 py-1.5 rounded-full font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.12em] bg-[#3A2533] text-[#FFF9F2] cursor-pointer"
                  >
                    List
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-10 pt-8 pb-12">
                {SALON_PRODUCTS.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => handleOpenProduct(prod)}
                    className="group text-left flex flex-col cursor-pointer"
                  >
                    <div className="w-full aspect-[3/4] p-2 bg-[#F6EAD8] shadow-[0_8px_24px_rgba(58,37,51,0.07)] transition-transform duration-300 group-hover:-translate-y-1">
                      <img
                        src={prod.image}
                        alt={prod.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="font-serif-editorial font-medium text-base text-[#3A2533] mt-3 leading-snug group-hover:text-[#9E2B57] transition-colors">
                      {prod.title}
                    </span>
                    <span className="font-serif-editorial italic text-sm text-[#7A5D68]">
                      {prod.collection}
                    </span>
                    <span className="font-['DM_Mono',monospace] text-xs text-[#3A2533] mt-1 tabular-nums">
                      {formatSalonINR(prod.basePrice)} · {prod.defaultVolume}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* FULL-SCREEN EDITORIAL PRODUCT DETAIL PAGE OVERLAY */}
      {openProduct && (
        <div
          ref={pageScrollRef}
          role="dialog"
          aria-modal="true"
          aria-label={openProduct.title}
          className="fixed inset-0 z-[700] bg-[#FFF9F2] text-[#3A2533] overflow-y-auto"
        >
          {/* Sticky Product Page Top Header */}
          <div className="sticky top-0 z-20 h-16 px-5 sm:px-10 flex items-center justify-between bg-[#FFF9F2]/95 border-b border-[#3A2533]/12">
            <button
              type="button"
              onClick={() => returnToGallery(openProduct.index)}
              className="inline-flex items-center gap-2 font-['DM_Mono',monospace] text-[11px] uppercase tracking-[0.14em] text-[#3A2533] hover:text-[#9E2B57] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to 3D Gallery</span>
            </button>

            <span className="hidden sm:inline font-serif-editorial text-xl text-[#3A2533]">
              Blossom Apothecary
            </span>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[#3A2533]/30 text-xs font-['DM_Mono',monospace] hover:bg-[#3A2533] hover:text-[#FFF9F2] transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="tabular-nums">{bagCount}</span>
              </button>
              <button
                type="button"
                aria-label="Close product page"
                onClick={() => setOpenProduct(null)}
                className="w-9 h-9 grid place-items-center text-[#3A2533] hover:text-[#9E2B57] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 2-Column Editorial Product Grid */}
          <div className="max-w-6xl mx-auto px-5 sm:px-10 pt-10 sm:pt-14 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            {/* Left Sticky Matted Portrait */}
            <div className="lg:col-span-5 lg:sticky lg:top-28 flex flex-col items-center">
              <div className="w-full max-w-[390px] p-3 bg-[#F6EAD8] shadow-[0_14px_40px_rgba(58,37,51,0.09)]">
                <img
                  src={openProduct.image}
                  alt={openProduct.title}
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[3/4] object-cover"
                />
              </div>

              <div className="w-full max-w-[390px] flex items-center justify-between mt-5 font-['DM_Mono',monospace] text-[11px] text-[#7A5D68]">
                <span className="tabular-nums">
                  0{openProduct.index + 1} / 0{SALON_PRODUCTS.length}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#9E2B57]" />
                  <span>Blossom Studio Formula</span>
                </span>
                <button
                  type="button"
                  aria-label="Save product"
                  onClick={() =>
                    setSavedIds((prev) => ({
                      ...prev,
                      [openProduct.id]: !prev[openProduct.id],
                    }))
                  }
                  className="p-1 text-[#3A2533] hover:text-[#9E2B57] cursor-pointer"
                >
                  <Bookmark
                    className={`w-4 h-4 ${
                      savedIds[openProduct.id] ? 'fill-[#9E2B57] text-[#9E2B57]' : ''
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Right Product Configuration & Accordions */}
            <div
              className={`lg:col-span-7 max-w-[580px] transition-opacity duration-300 ${
                detailsReady ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <h1 className="font-serif-editorial text-4xl sm:text-5xl font-medium uppercase leading-[0.98] tracking-tight text-[#3A2533]">
                {openProduct.title}
              </h1>
              <p className="font-serif-editorial italic text-xl text-[#7A5D68] mt-1.5">
                {openProduct.collection} · {openProduct.year}
              </p>

              <p className="text-sm sm:text-[15px] leading-relaxed text-[#3A2533]/75 mt-5">
                {openProduct.description}
              </p>

              <div className="mt-6">
                <p className="font-['DM_Mono',monospace] text-lg font-medium text-[#3A2533] tabular-nums">
                  {formatSalonINR(activePrice)}
                </p>
                <p className="font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.08em] text-[#7A5D68] mt-1">
                  Inclusive of GST · Rajkot studio pickup or Pan-India courier.
                </p>
              </div>

              {/* Option Group 1: Size / Shade */}
              <div className="mt-7">
                <div className="flex items-center gap-2 font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.12em]">
                  <span className="text-[#3A2533]">Size / Shade</span>
                  <span className="text-[#7A5D68]">
                    {openProduct.sizes[selectedSizeIdx]?.label}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2.5 mt-2.5">
                  {openProduct.sizes.map((sz, i) => {
                    const active = i === selectedSizeIdx;
                    return (
                      <button
                        key={sz.label}
                        type="button"
                        onClick={() => setSelectedSizeIdx(i)}
                        className={`min-h-[36px] px-4 font-['DM_Mono',monospace] text-[11px] border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FCEB93] border-[#3A2533] text-[#3A2533] font-medium'
                            : 'bg-transparent border-[#3A2533]/35 text-[#3A2533] hover:border-[#3A2533]'
                        }`}
                      >
                        {sz.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Option Group 2: Presentation / Packaging */}
              <div className="mt-6">
                <div className="flex items-center gap-2 font-['DM_Mono',monospace] text-[10px] uppercase tracking-[0.12em]">
                  <span className="text-[#3A2533]">Presentation</span>
                  <span className="text-[#7A5D68]">
                    {openProduct.editions[selectedEditionIdx]?.label}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5">
                  {openProduct.editions.map((ed, i) => {
                    const active = i === selectedEditionIdx;
                    return (
                      <button
                        key={ed.label}
                        type="button"
                        onClick={() => setSelectedEditionIdx(i)}
                        className={`p-3 text-left border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FCEB93] border-[#3A2533] text-[#3A2533]'
                            : 'bg-white/45 border-[#3A2533]/20 text-[#3A2533] hover:border-[#3A2533]/60'
                        }`}
                      >
                        <p className="font-['DM_Mono',monospace] text-[11px] font-medium">
                          {ed.label}
                        </p>
                        <p className="text-[11px] text-[#7A5D68] mt-0.5">{ed.note}</p>
                        <p className="font-['DM_Mono',monospace] text-[10px] text-[#3A2533] mt-1.5 tabular-nums">
                          {ed.priceDelta === 0 ? 'Included' : `+${formatSalonINR(ed.priceDelta)}`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Buy Row: Qty Stepper + Add to Salon Bag */}
              <div className="mt-8 flex items-stretch gap-4">
                <div className="w-[104px] h-[50px] border border-[#3A2533]/35 flex items-center justify-between px-2 font-['DM_Mono',monospace] text-sm tabular-nums shrink-0">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="w-7 h-7 grid place-items-center hover:text-[#9E2B57] cursor-pointer"
                  >
                    −
                  </button>
                  <span>{qty}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQty((q) => Math.min(9, q + 1))}
                    className="w-7 h-7 grid place-items-center hover:text-[#9E2B57] cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToSalonBag}
                  className="flex-1 h-[50px] bg-[#3A2533] hover:bg-[#531832] text-[#FFF9F2] font-['DM_Mono',monospace] text-xs uppercase tracking-[0.16em] font-medium transition-colors cursor-pointer"
                >
                  Add to salon bag · {formatSalonINR(activePrice * qty)}
                </button>
              </div>

              {/* Editorial Accordions */}
              <div className="mt-9 border-t border-[#3A2533]/30 divide-y divide-[#3A2533]/30">
                {[
                  { title: 'Key Botanicals & Formula', body: openProduct.botanicals },
                  { title: 'Salon Ritual & Application', body: openProduct.ritual },
                  { title: 'Studio Pickup & Delivery', body: openProduct.delivery },
                ].map((acc, idx) => {
                  const isOpen = openAccordion === idx;
                  return (
                    <div key={acc.title}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenAccordion(isOpen ? null : idx)}
                        className="w-full min-h-[46px] py-3 flex items-center justify-between text-left font-serif-editorial text-lg text-[#3A2533] cursor-pointer"
                      >
                        <span>{acc.title}</span>
                        <Plus
                          className={`w-4 h-4 transition-transform duration-300 ${
                            isOpen ? 'rotate-45 text-[#9E2B57]' : ''
                          }`}
                        />
                      </button>
                      <div
                        className={`overflow-hidden transition-all duration-300 ${
                          isOpen ? 'max-h-48 pb-4 opacity-100' : 'max-h-0 opacity-0'
                        }`}
                      >
                        <p className="text-xs sm:text-sm leading-relaxed text-[#7A5D68]">
                          {acc.body}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* "GET THE COLLECTION" Warm Cream Band */}
          <div className="bg-[#FBF3E4] border-t border-[#3A2533]/12 py-12 px-5 sm:px-10">
            <div className="max-w-6xl mx-auto">
              <h3 className="font-serif-editorial text-3xl sm:text-4xl font-medium uppercase tracking-tight text-[#3A2533] mb-8">
                Get the collection
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-10">
                {relatedProducts.map((item) => (
                  <button
                    key={`rel-${item.id}`}
                    type="button"
                    onClick={() => handleOpenProduct(item)}
                    className="group text-left flex flex-col cursor-pointer"
                  >
                    <div className="w-full aspect-[3/4] p-2 bg-[#F6EAD8] shadow-[0_8px_20px_rgba(58,37,51,0.06)] transition-transform duration-300 group-hover:-translate-y-1">
                      <img
                        src={item.image}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="font-serif-editorial font-medium text-base text-[#3A2533] mt-3 leading-snug group-hover:text-[#9E2B57]">
                      {item.title}
                    </span>
                    <span className="font-serif-editorial italic text-xs text-[#7A5D68]">
                      {item.collection}
                    </span>
                    <span className="font-['DM_Mono',monospace] text-xs text-[#3A2533] mt-1 tabular-nums">
                      {formatSalonINR(item.basePrice)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SLIDE-IN BLUSH SALON BAG DRAWER (#F9E3DF) */}
      <div
        className={`fixed inset-0 z-[710] transition-opacity duration-300 ${
          drawerOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          aria-label="Close salon bag"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 bg-[#3A2533]/35 border-0"
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Your salon product bag"
          className={`fixed top-0 right-0 bottom-0 w-[min(90vw,390px)] bg-[#F9E3DF] text-[#3A2533] p-6 sm:p-7 flex flex-col shadow-2xl transition-transform duration-[450ms] ease-[cubic-bezier(0.1,0.85,0.2,1)] ${
            drawerOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between pb-4 border-b border-[#3A2533]/20">
            <h3 className="font-serif-editorial text-2xl font-medium uppercase tracking-tight">
              Your Salon Bag
            </h3>
            <button
              type="button"
              aria-label="Close bag"
              onClick={() => setDrawerOpen(false)}
              className="w-9 h-9 grid place-items-center text-[#3A2533] hover:text-[#9E2B57] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-4 divide-y divide-[#3A2533]/15">
            {bag.length === 0 ? (
              <div className="pt-20 text-center">
                <p className="font-['DM_Mono',monospace] text-xs uppercase tracking-[0.14em] text-[#7A5D68]">
                  Your salon bag is empty
                </p>
                <p className="text-xs text-[#7A5D68] mt-2">
                  Click any framed formulation in the 3D gallery to reserve it.
                </p>
              </div>
            ) : (
              bag.map((item) => (
                <div key={item.key} className="py-4 flex gap-3.5 items-start">
                  <img
                    src={item.image}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-[62px] aspect-[3/4] object-cover bg-[#F6EAD8] p-1 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-serif-editorial font-medium text-base leading-tight text-[#3A2533] truncate">
                      {item.title}
                    </p>
                    <p className="font-serif-editorial italic text-xs text-[#7A5D68]">
                      {item.collection}
                    </p>
                    <p className="font-['DM_Mono',monospace] text-[10px] text-[#3A2533]/80 mt-1">
                      {item.sizeLabel} · {item.editionLabel}
                    </p>

                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center border border-[#3A2533]/30 font-['DM_Mono',monospace] text-xs tabular-nums">
                        <button
                          type="button"
                          aria-label="Decrease item quantity"
                          onClick={() => updateBagQty(item.key, -1)}
                          className="w-6 h-6 grid place-items-center cursor-pointer"
                        >
                          −
                        </button>
                        <span className="px-2">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label="Increase item quantity"
                          onClick={() => updateBagQty(item.key, 1)}
                          className="w-6 h-6 grid place-items-center cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="font-['DM_Mono',monospace] text-xs tabular-nums">
                          {formatSalonINR(item.unitPrice * item.quantity)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${item.title}`}
                          onClick={() => updateBagQty(item.key, -item.quantity)}
                          className="p-1 text-[#7A5D68] hover:text-[#9E2B57] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-4 border-t border-[#3A2533]/25">
            <div className="flex items-baseline justify-between mb-4">
              <span className="font-serif-editorial text-lg text-[#3A2533]">Subtotal</span>
              <span className="font-['DM_Mono',monospace] text-base font-medium tabular-nums">
                {formatSalonINR(bagSubtotal)}
              </span>
            </div>
            <button
              type="button"
              disabled={bag.length === 0}
              onClick={handleCheckoutSalonBag}
              className="w-full h-[50px] bg-[#3A2533] hover:bg-[#531832] text-[#FFF9F2] font-['DM_Mono',monospace] text-xs uppercase tracking-[0.16em] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Reserve &amp; Checkout →
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
};
