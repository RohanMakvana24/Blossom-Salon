import './bridal-runway.css';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Pause,
  Play,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import {
  RUNWAY_LOOKS,
  formatINR,
  type RunwayLook,
  type RunwayServiceItem,
} from './runwayData';
import { getRunwayCutout, type CutoutResult } from './runwayCutout';

interface BridalRunwaySectionProps {
  onOpenContact: (prefill?: string) => void;
}

interface BagEntry {
  key: string; // lookId::serviceId::optionId
  lookId: string;
  lookName: string;
  serviceId: string;
  serviceName: string;
  optionId: string;
  optionLabel: string;
  price: number;
  thumbnail: string;
  quantity: number;
}

interface ClassicBodySpring {
  x: number;
  v: number;
  g: number;
  trip: boolean;
  from: number;
}

const BAG_STORAGE_KEY = 'blossom-bridal-bag-v1';
const LOOK_COUNT = RUNWAY_LOOKS.length; // 6
const BODY_COUNT = LOOK_COUNT * 2; // 12
const SPRING_K = 95;
const SPRING_C = 2 * Math.sqrt(SPRING_K); // ~19.4936 critically damped
const AUTOPLAY_MS = 5000;

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function loadSavedBag(): BagEntry[] {
  try {
    const raw = window.localStorage.getItem(BAG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is BagEntry =>
          item &&
          typeof item.key === 'string' &&
          typeof item.lookId === 'string' &&
          typeof item.serviceId === 'string' &&
          typeof item.optionId === 'string' &&
          typeof item.price === 'number' &&
          Number.isFinite(item.price) &&
          typeof item.quantity === 'number' &&
          item.quantity >= 1 &&
          item.quantity <= 10
      )
      .slice(0, 40);
  } catch {
    return [];
  }
}

export const BridalRunwaySection: React.FC<BridalRunwaySectionProps> = ({
  onOpenContact,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const bodyRefs = useRef<(HTMLDivElement | null)[]>([]);
  const heroFigRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const lbModelRef = useRef<HTMLDivElement>(null);
  const lbStageRef = useRef<HTMLDivElement>(null);
  const lbCloseRef = useRef<HTMLButtonElement>(null);

  // Core interactive UI state
  const [activeIndex, setActiveIndex] = useState(0);
  const [still, setStill] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [finePointer, setFinePointer] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [sweepKey, setSweepKey] = useState(0);
  const [tickRunKey, setTickRunKey] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [lbVisible, setLbVisible] = useState(false);
  const [lbModelHeight, setLbModelHeight] = useState(520);
  const [hotPin, setHotPin] = useState<number | null>(null);
  const [cutouts, setCutouts] = useState<Record<string, CutoutResult>>({});

  // Panel selection, pickers, loading & bag state
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const look of RUNWAY_LOOKS) {
      for (const svc of look.services) {
        initial[svc.id] = svc.options[0].id;
      }
    }
    return initial;
  });
  const [touchedServices, setTouchedServices] = useState<Record<string, boolean>>({});
  const [openPickers, setOpenPickers] = useState<Record<string, boolean>>({});
  const [mobileSheetServiceId, setMobileSheetServiceId] = useState<string | null>(null);
  const [loadingServices, setLoadingServices] = useState<Record<string, boolean>>({});
  const [bundleLoading, setBundleLoading] = useState(false);
  const [panelMsg, setPanelMsg] = useState<string>('');
  const [pendingQuickServices, setPendingQuickServices] = useState<string[]>([]);

  // Booking bag dialog & toast
  const [bag, setBag] = useState<BagEntry[]>(() => loadSavedBag());
  const [bagOpen, setBagOpen] = useState(false);
  const [toast, setToast] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);

  // Physics & lifecycle mutable refs (no per-frame React re-renders)
  const physRef = useRef({
    index: 0,
    target: 0,
    cur: -1.15,
    vel: 0,
    still: false,
    visible: false,
    revealed: false,
    dragging: false,
    panelHover: false,
    zoomed: false,
    playing: false,
    engaged: false,
    reducedMotion: false,
    isMobile: false,
    W: 900,
    H: 640,
    unit: 270,
    modelH: 520,
    lastTime: 0,
    rafId: 0,
    dragSuppressUntil: 0,
    wheelAcc: 0,
    wheelLockUntil: 0,
    classicBodies: Array.from({ length: BODY_COUNT }, (_, a): ClassicBodySpring => ({
      x: a + 1.15,
      v: 0,
      g: a + 1.15,
      trip: false,
      from: a + 1.15,
    })),
  });

  // Custom cursor physics ref
  const cursorStateRef = useRef({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    on: false,
    rafId: 0,
  });

  // FLIP origin rect saved before opening lightbox
  const flipOriginRef = useRef<DOMRect | null>(null);

  const activeLook: RunwayLook = RUNWAY_LOOKS[activeIndex];

  // Persist booking bag to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(bag));
    } catch {
      // ignore storage quota errors
    }
  }, [bag]);

  // Process transparent studio cutouts + sole detection for all 6 full-body bridal looks
  useEffect(() => {
    let alive = true;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      // Prepare one cutout at a time near the section, keeping the intro responsive.
      void (async () => {
        for (const look of RUNWAY_LOOKS) {
          if (!alive) break;
          await new Promise(resolve => window.setTimeout(resolve, 40));
          const res = await getRunwayCutout(look.modelImage);
          if (alive) setCutouts(prev => ({ ...prev, [look.id]: res }));
        }
      })();
    }, {rootMargin: '500px'});
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, []);

  // Show ephemeral booking toast
  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
    }, 2800);
  }, []);

  // Helper to check if a service in a look is already in bag
  const isServiceInBag = useCallback(
    (serviceId: string) => bag.some((entry) => entry.serviceId === serviceId),
    [bag]
  );

  // Compute bag metrics & automatic 10% complete-look package savings
  const bagSummary = useMemo(() => {
    const totalCount = bag.reduce((sum, e) => sum + e.quantity, 0);
    const grossSubtotal = bag.reduce((sum, e) => sum + e.price * e.quantity, 0);

    // Check which looks have all 3 services in the bag to grant 10% Complete-Look savings
    let bundleSavings = 0;
    const completedLookNames: string[] = [];
    for (const look of RUNWAY_LOOKS) {
      const lookEntries = look.services.map((svc) =>
        bag.find((e) => e.serviceId === svc.id)
      );
      if (lookEntries.every(Boolean)) {
        const lookBaseSum = lookEntries.reduce((s, e) => s + (e ? e.price : 0), 0);
        bundleSavings += Math.round(lookBaseSum * 0.1);
        completedLookNames.push(look.name);
      }
    }

    return {
      totalCount,
      grossSubtotal,
      bundleSavings,
      netTotal: Math.max(0, grossSubtotal - bundleSavings),
      completedLookNames,
    };
  }, [bag]);

  // Compute current look dynamic totals based on selected options
  const activeLookTotals = useMemo(() => {
    const regular = activeLook.services.reduce((sum, svc) => {
      const chosenId = selectedOptions[svc.id];
      const opt = svc.options.find((o) => o.id === chosenId) ?? svc.options[0];
      return sum + opt.price;
    }, 0);
    return {
      regular,
      bundle: Math.round(regular * 0.9),
    };
  }, [activeLook, selectedOptions]);

  const activeLookComplete = useMemo(
    () => activeLook.services.every((svc) => isServiceInBag(svc.id)),
    [activeLook, isServiceInBag]
  );

  // Render placement primitive for a runway body
  const putBody = useCallback(
    (
      el: HTMLDivElement | null,
      x: number,
      bottom: number,
      scale: number,
      opacity: number,
      blur: number,
      z: number
    ) => {
      if (!el) return;
      const st = physRef.current;
      const bodyW = st.modelH * 0.5625;
      let op = opacity;
      if (x + (bodyW * scale) / 2 < -8 || x - (bodyW * scale) / 2 > st.W + 8) {
        op = 0;
      }
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${(-bottom).toFixed(1)}px, 0) translateX(-50%) scale(${scale.toFixed(4)})`;
      el.style.opacity = op.toFixed(3);
      el.style.zIndex = String(z);
      el.style.visibility = op < 0.01 ? 'hidden' : 'visible';
      el.style.pointerEvents = op < 0.5 ? 'none' : 'auto';
      const roundedBlur = Math.round(blur * 10) / 10;
      const nextFilter = roundedBlur > 0.05 ? `blur(${roundedBlur}px)` : '';
      if (el.dataset.blur !== nextFilter) {
        el.style.filter = nextFilter;
        el.dataset.blur = nextFilter;
      }
    },
    []
  );

  // Render all 12 runway bodies (Ring mode desktop / Classic diagonal line mobile)
  const renderAllBodies = useCallback(() => {
    const st = physRef.current;
    const { W, H } = st;
    if (W <= 0 || H <= 0) return;

    if (!st.isMobile) {
      // Desktop 3D Turning Ring
      const cx = 0.5 * W;
      const R = 0.62 * W;
      const P = 1.65 * W;
      const floor = H - 34;
      const horizon = 0.36 * H;
      const step = (2 * Math.PI) / BODY_COUNT;
      const fs = 1.08;

      for (let a = 0; a < BODY_COUNT; a++) {
        let phi = (((a - st.cur) * step) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        if (phi > Math.PI) phi -= 2 * Math.PI;

        const zDepth = R * (1 - Math.cos(phi));
        const persp = P / (P + zDepth);
        const sl = Math.abs(phi) / step;
        const scale = persp * (1 + (fs - 1) * clamp(1 - sl, 0, 1));
        const x = cx + R * Math.sin(phi) * persp;
        const feet = horizon + (floor - horizon) * persp;
        const bottom = H - feet;
        const blur = sl <= 1 ? 1.8 * sl : Math.min(1.8 + (sl - 1) * 2, 6.5);
        let opacity = clamp((Math.cos(phi) + 0.55) / 0.3, 0, 1);

        if (st.still && sl < 0.02) {
          opacity = 0;
        }
        const zIndex = Math.round(scale * 1000);
        putBody(bodyRefs.current[a], x, bottom, scale, opacity, blur, zIndex);
      }
    } else {
      // Mobile Classic Diagonal Runway Walk
      const ax = 0.3;
      const ay = 22;
      const sx = 0.32;
      const sy = 22;
      const sr = 0.76;
      const ex = 0.55;
      const d = 4;

      for (let a = 0; a < BODY_COUNT; a++) {
        const b = st.classicBodies[a];
        const goal = mod(a - st.target, BODY_COUNT);
        let k = b.x;
        let e = -1;

        if (b.trip) {
          const denom = Math.max(0.001, Math.abs(goal - b.from));
          const u = clamp(Math.abs(b.x - b.from) / denom, 0, 1);
          if (goal > b.from) {
            if (u < 0.5) {
              e = 2 * u * 1.4;
            } else {
              k = goal + 2 * (1 - u);
            }
          } else {
            if (u < 0.5) {
              k = b.from + 2 * u;
            } else {
              e = 2 * (1 - u) * 1.4;
            }
          }
        } else if (k < 0) {
          e = Math.min(-k, 1.4);
        }

        if (e >= 0) {
          const x = W * (ax - ex * e);
          const bottom = ay - 22 * e;
          const scale = 1 + 0.14 * e;
          const opacity = Math.max(0, 1 - 1.05 * e);
          const blur = 4 * Math.min(e, 1);
          putBody(bodyRefs.current[a], x, bottom, scale, opacity, blur, 1100);
        } else {
          const x = W * (ax + sx * k);
          const bottom = ay + sy * k;
          const scale = Math.pow(sr, k);
          let opacity = k <= d - 1 ? 1 - 0.13 * k : Math.max(0, 0.61 * (4 - k));
          if (st.still && Math.abs(k) < 0.03) {
            opacity = 0;
          }
          const blur = Math.min(0.9 * k, 3.2);
          const zIndex = 1000 - Math.round(10 * k);
          putBody(bodyRefs.current[a], x, bottom, scale, opacity, blur, zIndex);
        }
      }
    }
  }, [putBody]);

  // Kick animation loop
  const kickLoop = useCallback(() => {
    const st = physRef.current;
    if (st.rafId || !st.visible || document.hidden) return;
    st.lastTime = 0;

    const tick = (now: number) => {
      if (!st.visible || document.hidden) {
        st.rafId = 0;
        return;
      }
      const dt = st.lastTime ? Math.min(0.034, (now - st.lastTime) / 1000) : 1 / 60;
      st.lastTime = now;

      let settled = true;

      if (!st.isMobile) {
        if (st.reducedMotion) {
          st.cur = st.target;
          st.vel = 0;
        } else {
          const h = dt / 3;
          for (let s = 0; s < 3; s++) {
            const acc = -SPRING_K * (st.cur - st.target) - SPRING_C * st.vel;
            st.vel += acc * h;
            st.cur += st.vel * h;
          }
          if (Math.abs(st.cur - st.target) <= 0.0005 && Math.abs(st.vel) <= 0.0005) {
            st.cur = st.target;
            st.vel = 0;
          } else {
            settled = false;
          }
        }
      } else {
        for (let a = 0; a < BODY_COUNT; a++) {
          const b = st.classicBodies[a];
          const goal = mod(a - st.target, BODY_COUNT);
          if (st.reducedMotion) {
            b.x = goal;
            b.g = goal;
            b.v = 0;
            b.trip = false;
            continue;
          }
          if (!b.trip && Math.abs(goal - b.g) > BODY_COUNT / 2) {
            b.trip = true;
            b.from = b.x;
          }
          const tau = st.dragging ? 0.016 : b.trip ? 0.1 : 0.03 + 0.04 * Math.min(goal, 4);
          b.g += (goal - b.g) * (1 - Math.exp(-dt / tau));
          const h = dt / 3;
          for (let s = 0; s < 3; s++) {
            const acc = -SPRING_K * (b.x - b.g) - SPRING_C * b.v;
            b.v += acc * h;
            b.x += b.v * h;
          }
          if (b.trip && Math.abs(b.x - goal) < 0.02) {
            b.trip = false;
          }
          if (Math.abs(b.x - goal) > 0.0006 || Math.abs(b.v) > 0.0006) {
            settled = false;
          } else {
            b.x = goal;
            b.g = goal;
            b.v = 0;
            b.trip = false;
          }
        }
      }

      if (settled && !st.dragging) {
        if (!st.still) {
          st.still = true;
          setStill(true);
        }
        renderAllBodies();
        st.rafId = 0;
      } else {
        if (st.still) {
          st.still = false;
          setStill(false);
        }
        renderAllBodies();
        st.rafId = window.requestAnimationFrame(tick);
      }
    };

    st.rafId = window.requestAnimationFrame(tick);
  }, [renderAllBodies]);

  // Measure stage dimensions & compute responsive tokens
  const measure = useCallback(() => {
    const stage = stageRef.current;
    const section = sectionRef.current;
    if (!stage || !section) return;

    const mobile = window.innerWidth < 750;
    const st = physRef.current;
    const modeChanged = st.isMobile !== mobile;
    st.isMobile = mobile;
    setIsMobile(mobile);

    if (!mobile && mobileSheetServiceId) {
      setMobileSheetServiceId(null);
    }

    const rect = stage.getBoundingClientRect();
    const W = Math.max(300, rect.width);
    const H = Math.max(300, rect.height);
    st.W = W;
    st.H = H;

    const fs = mobile ? 1 : 1.08;
    const modelH = mobile
      ? Math.max(200, Math.round(H - 24 - 16))
      : Math.max(200, Math.round((H - 34 - 18) / 1.08));

    st.modelH = modelH;
    st.unit = mobile ? Math.max(90, W * 0.32 * 1.6) : Math.max(120, 0.3 * W);

    stage.style.setProperty('--rw-model-h', `${modelH}px`);
    stage.style.setProperty('--rw-fs', String(fs));
    stage.style.setProperty('--rw-hx', mobile ? `${(0.3 * W).toFixed(1)}px` : `${(0.5 * W).toFixed(1)}px`);
    stage.style.setProperty('--rw-hy', mobile ? '22px' : '34px');

    if (modeChanged && mobile) {
      st.classicBodies.forEach((b, a) => {
        const goal = mod(a - st.target, BODY_COUNT);
        b.x = goal;
        b.g = goal;
        b.v = 0;
        b.trip = false;
      });
    }

    renderAllBodies();
  }, [mobileSheetServiceId, renderAllBodies]);

  // Move runway to continuous target T
  const moveTo = useCallback(
    (nextTarget: number, silent = false) => {
      const st = physRef.current;
      st.target = nextTarget;
      st.still = false;
      setStill(false);

      const nextIdx = mod(Math.round(nextTarget), LOOK_COUNT);
      const changed = nextIdx !== st.index;
      st.index = nextIdx;

      if (changed || !silent) {
        setActiveIndex(nextIdx);
        setHotPin(null);
        setPanelMsg('');
        setPendingQuickServices([]);
        setMobileSheetServiceId(null);
        if (st.zoomed) {
          st.zoomed = false;
          setZoomed(false);
          setLbVisible(false);
        }
        if (!silent && !st.reducedMotion) {
          setSweepKey((k) => k + 1);
        }
        setTickRunKey((k) => k + 1);
      }

      kickLoop();
    },
    [kickLoop]
  );

  const goNext = useCallback(() => {
    moveTo(Math.round(physRef.current.target) + 1);
  }, [moveTo]);

  const goPrev = useCallback(() => {
    moveTo(Math.round(physRef.current.target) - 1);
  }, [moveTo]);

  const goToLook = useCallback(
    (lookIdx: number) => {
      const st = physRef.current;
      let d = mod(lookIdx - st.index, LOOK_COUNT);
      if (d > LOOK_COUNT / 2) d -= LOOK_COUNT;
      moveTo(Math.round(st.target) + d);
    },
    [moveTo]
  );

  // Engage stops autoplay permanently until user clicks Play
  const markEngaged = useCallback(() => {
    const st = physRef.current;
    if (!st.engaged) {
      st.engaged = true;
      setEngaged(true);
    }
    if (st.playing) {
      st.playing = false;
      setPlaying(false);
    }
  }, []);

  // Init reduced motion, fine pointer, observers, resize & visibility listeners
  useEffect(() => {
    const st = physRef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasFine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    st.reducedMotion = reduced;
    setFinePointer(hasFine);

    if (reduced) {
      st.cur = 0;
      st.classicBodies.forEach((b, a) => {
        b.x = a;
        b.g = a;
      });
    } else {
      st.playing = true;
      setPlaying(true);
    }

    measure();

    const section = sectionRef.current;
    const stage = stageRef.current;

    const io = new IntersectionObserver(
      (entries) => {
        const isVis = entries.some((e) => e.isIntersecting);
        st.visible = isVis;
        if (isVis) {
          if (!st.revealed) {
            st.revealed = true;
            setTickRunKey((k) => k + 1);
          }
          kickLoop();
        }
      },
      { threshold: 0.05 }
    );
    if (section) io.observe(section);

    const ro = new ResizeObserver(() => measure());
    if (stage) ro.observe(stage);

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(measure, 110);
    };
    const onVisibility = () => {
      if (!document.hidden && st.visible) kickLoop();
    };

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearTimeout(resizeTimer);
      if (st.rafId) window.cancelAnimationFrame(st.rafId);
      if (cursorStateRef.current.rafId) {
        window.cancelAnimationFrame(cursorStateRef.current.rafId);
      }
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [kickLoop, measure]);

  // Autoplay 5s timer synchronized with tickRunKey
  useEffect(() => {
    const st = physRef.current;
    st.playing = playing;
    if (!playing) return;

    const timer = window.setTimeout(() => {
      if (
        st.playing &&
        st.visible &&
        !st.dragging &&
        !document.hidden &&
        !st.panelHover &&
        !st.zoomed &&
        !st.engaged
      ) {
        goNext();
      } else {
        setTickRunKey((k) => k + 1);
      }
    }, AUTOPLAY_MS);

    return () => window.clearTimeout(timer);
  }, [playing, tickRunKey, goNext]);

  // Keep section progress CSS variable updated
  useEffect(() => {
    if (sectionRef.current) {
      sectionRef.current.style.setProperty(
        '--rw-progress',
        ((activeIndex + 1) / LOOK_COUNT).toFixed(3)
      );
    }
  }, [activeIndex]);

  // Stage pointer drag / swipe handling
  const dragRef = useRef({
    active: false,
    started: false,
    abandoned: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startTarget: 0,
    samples: [] as { x: number; t: number }[],
  });

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (physRef.current.zoomed) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const d = dragRef.current;
    d.active = true;
    d.started = false;
    d.abandoned = false;
    d.pointerId = e.pointerId;
    d.startX = e.clientX;
    d.startY = e.clientY;
    d.startTarget = physRef.current.target;
    d.samples = [{ x: e.clientX, t: performance.now() }];
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    // Update custom inertial cursor on fine pointer
    if (finePointer && e.pointerType === 'mouse' && stageRef.current && cursorRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const cs = cursorStateRef.current;
      cs.tx = e.clientX - rect.left;
      cs.ty = e.clientY - rect.top;

      const targetEl = e.target as HTMLElement | null;
      const isOverZoom = Boolean(targetEl?.closest('[data-rw-zoom]'));
      const isOverHit = Boolean(targetEl?.closest('[data-rw-hit]'));

      cursorRef.current.classList.toggle('is-view', isOverZoom && !physRef.current.dragging);
      cursorRef.current.classList.toggle('is-link', isOverHit && !physRef.current.dragging);

      if (!cs.on) {
        cs.on = true;
        cs.x = cs.tx;
        cs.y = cs.ty;
        cursorRef.current.style.transform = `translate3d(${cs.x}px, ${cs.y}px, 0)`;
        cursorRef.current.classList.add('is-on');
      }

      if (!cs.rafId) {
        const lerp = physRef.current.reducedMotion ? 1 : 0.18;
        const moveCursor = () => {
          const el = cursorRef.current;
          if (!el || !cs.on) {
            cs.rafId = 0;
            return;
          }
          cs.x += (cs.tx - cs.x) * lerp;
          cs.y += (cs.ty - cs.y) * lerp;
          el.style.transform = `translate3d(${cs.x.toFixed(1)}px, ${cs.y.toFixed(1)}px, 0)`;
          if (Math.hypot(cs.tx - cs.x, cs.ty - cs.y) > 0.2) {
            cs.rafId = window.requestAnimationFrame(moveCursor);
          } else {
            cs.rafId = 0;
          }
        };
        cs.rafId = window.requestAnimationFrame(moveCursor);
      }
    }

    const d = dragRef.current;
    if (!d.active || d.abandoned) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      finishDrag(e);
      return;
    }

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (!d.started) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        d.abandoned = true;
        return;
      }
      if (Math.abs(dx) > 8 && Math.abs(dx) > 1.2 * Math.abs(dy)) {
        d.started = true;
        physRef.current.dragging = true;
        setIsDragging(true);
        try {
          stageRef.current?.setPointerCapture(d.pointerId);
        } catch {
          // ignore
        }
      } else {
        return;
      }
    }

    const st = physRef.current;
    st.target = d.startTarget - dx / st.unit;
    st.still = false;
    setStill(false);
    kickLoop();

    d.samples.push({ x: e.clientX, t: performance.now() });
    if (d.samples.length > 6) d.samples.shift();
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;

    if (!d.started) return;
    d.started = false;

    const st = physRef.current;
    st.dragging = false;
    setIsDragging(false);
    st.dragSuppressUntil = performance.now() + 70;

    try {
      stageRef.current?.releasePointerCapture(d.pointerId);
    } catch {
      // ignore
    }

    const dx = e.clientX - d.startX;
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    const dtMs = Math.max(1, last.t - first.t);
    const vx = (last.x - first.x) / dtMs;
    const from = Math.round(d.startTarget);

    if (st.isMobile) {
      if (Math.abs(dx) > 30 || Math.abs(vx) > 0.3) {
        moveTo(from + (dx > 0 ? -1 : 1));
      } else {
        moveTo(from);
      }
    } else {
      let nextI = Math.round(st.target - (vx * 160) / st.unit);
      if (nextI === from && Math.abs(vx) > 0.3) {
        nextI = from + (vx > 0 ? -1 : 1);
      }
      nextI = clamp(nextI, from - 2, from + 2);
      moveTo(nextI);
    }
  };

  const handleStagePointerLeave = () => {
    const cs = cursorStateRef.current;
    cs.on = false;
    if (cursorRef.current) {
      cursorRef.current.classList.remove('is-on', 'is-view', 'is-link');
    }
  };

  // Horizontal trackpad wheel support
  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (physRef.current.zoomed) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    const st = physRef.current;
    const now = performance.now();
    if (now < st.wheelLockUntil) return;
    st.wheelAcc += e.deltaX;
    if (Math.abs(st.wheelAcc) > 45) {
      if (st.wheelAcc > 0) goNext();
      else goPrev();
      st.wheelAcc = 0;
      st.wheelLockUntil = now + 520;
    }
  };

  // Open FLIP "View look" lightbox
  const openLightbox = useCallback(() => {
    if (performance.now() < physRef.current.dragSuppressUntil) return;
    markEngaged();
    setHotPin(null);

    const heroFig = heroFigRefs.current[activeIndex];
    flipOriginRef.current = heroFig ? heroFig.getBoundingClientRect() : null;

    // Compute optimal popup model height
    const lbStage = lbStageRef.current;
    if (lbStage) {
      const r = lbStage.getBoundingClientRect();
      const h = Math.max(180, Math.min(r.height, r.width / 0.5625));
      setLbModelHeight(Math.round(h));
    }

    physRef.current.zoomed = true;
    setLbVisible(true);
    setZoomed(true);
  }, [activeIndex, markEngaged]);

  // FLIP grow animation when lightbox opens
  useLayoutEffect(() => {
    if (!zoomed || !lbVisible) return;
    const modelEl = lbModelRef.current;
    const origin = flipOriginRef.current;
    if (!modelEl || !origin || physRef.current.reducedMotion) {
      lbCloseRef.current?.focus();
      return;
    }

    const dest = modelEl.getBoundingClientRect();
    const scale = dest.height > 0 ? origin.height / dest.height : 1;
    const dx = origin.left - dest.left;
    const dy = origin.bottom - dest.bottom;

    modelEl.style.transition = 'none';
    modelEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
    // Force reflow
    void modelEl.offsetHeight;
    modelEl.style.transition = '';
    modelEl.style.transform = '';

    lbCloseRef.current?.focus();
  }, [zoomed, lbVisible]);

  // Close FLIP lightbox
  const closeLightbox = useCallback(() => {
    if (!zoomed) return;
    const modelEl = lbModelRef.current;
    const heroFig = heroFigRefs.current[activeIndex];

    if (modelEl && heroFig && !physRef.current.reducedMotion) {
      const origin = heroFig.getBoundingClientRect();
      const dest = modelEl.getBoundingClientRect();
      const scale = dest.height > 0 ? origin.height / dest.height : 1;
      const dx = origin.left - dest.left;
      const dy = origin.bottom - dest.bottom;
      modelEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
    }

    physRef.current.zoomed = false;
    setZoomed(false);
    setHotPin(null);

    const delay = physRef.current.reducedMotion ? 0 : 620;
    window.setTimeout(() => {
      if (!physRef.current.zoomed) {
        setLbVisible(false);
      }
    }, delay);
  }, [activeIndex, zoomed]);

  // Keyboard shortcuts for section (Arrows + Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (bagOpen) {
          setBagOpen(false);
          return;
        }
        if (mobileSheetServiceId) {
          setMobileSheetServiceId(null);
          return;
        }
        if (zoomed) {
          closeLightbox();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bagOpen, closeLightbox, mobileSheetServiceId, zoomed]);

  // Click on an outer runway body brings it to the front (or opens lightbox if front)
  const handleBodyClick = (bodyIdx: number) => {
    if (performance.now() < physRef.current.dragSuppressUntil) return;
    const st = physRef.current;
    const targetLookIdx = bodyIdx % LOOK_COUNT;
    if (targetLookIdx === st.index) {
      openLightbox();
      return;
    }
    goToLook(targetLookIdx);
  };

  // Pin click hot-links and scrolls to the service card in the right-hand panel
  const handlePinClick = (pinNumber: number, svc: RunwayServiceItem) => {
    markEngaged();
    setHotPin(pinNumber);
    const card = itemRefs.current[svc.id];
    const list = listRef.current;
    if (card && list) {
      const behavior: ScrollBehavior = physRef.current.reducedMotion ? 'auto' : 'smooth';
      if (isMobile) {
        const left = card.offsetLeft - 20;
        list.scrollTo({ left, behavior });
      } else {
        const top = card.offsetTop - list.offsetTop - 12;
        list.scrollTo({ top, behavior });
      }
    }
  };

  // Toggle option picker for a service
  const togglePicker = (svc: RunwayServiceItem) => {
    markEngaged();
    setPanelMsg('');
    setPendingQuickServices([]);
    if (isServiceInBag(svc.id)) {
      setBagOpen(true);
      return;
    }
    if (isMobile) {
      setMobileSheetServiceId((prev) => (prev === svc.id ? null : svc.id));
    } else {
      setOpenPickers((prev) => ({ ...prev, [svc.id]: !prev[svc.id] }));
    }
  };

  // Select tier/option for a service
  const handleOptionSelect = (serviceId: string, optionId: string) => {
    markEngaged();
    setSelectedOptions((prev) => ({ ...prev, [serviceId]: optionId }));
    setTouchedServices((prev) => ({ ...prev, [serviceId]: true }));
    setPanelMsg('');
  };

  // Add one or more services to the local booking bag
  const addServicesToBag = useCallback(
    (look: RunwayLook, servicesToAdd: RunwayServiceItem[], isFullBundle = false) => {
      if (!servicesToAdd.length) return;
      const loadingMap: Record<string, boolean> = {};
      servicesToAdd.forEach((s) => {
        loadingMap[s.id] = true;
      });
      setLoadingServices((prev) => ({ ...prev, ...loadingMap }));
      if (isFullBundle) setBundleLoading(true);

      window.setTimeout(() => {
        setBag((prev) => {
          const next = [...prev];
          for (const svc of servicesToAdd) {
            const optId = selectedOptions[svc.id] ?? svc.options[0].id;
            const opt = svc.options.find((o) => o.id === optId) ?? svc.options[0];
            const key = `${look.id}::${svc.id}::${opt.id}`;
            // Replace same service if already present with different tier, or increment
            const sameServiceIdx = next.findIndex((e) => e.serviceId === svc.id);
            if (sameServiceIdx >= 0) {
              next[sameServiceIdx] = {
                ...next[sameServiceIdx],
                key,
                optionId: opt.id,
                optionLabel: opt.label,
                price: opt.price,
              };
            } else {
              next.push({
                key,
                lookId: look.id,
                lookName: look.name,
                serviceId: svc.id,
                serviceName: svc.name,
                optionId: opt.id,
                optionLabel: opt.label,
                price: opt.price,
                thumbnail: svc.thumbnail,
                quantity: 1,
              });
            }
          }
          return next;
        });

        setTouchedServices((prev) => {
          const copy = { ...prev };
          servicesToAdd.forEach((s) => {
            copy[s.id] = true;
          });
          return copy;
        });

        setOpenPickers((prev) => {
          const copy = { ...prev };
          servicesToAdd.forEach((s) => {
            copy[s.id] = false;
          });
          return copy;
        });
        setMobileSheetServiceId(null);

        setLoadingServices((prev) => {
          const copy = { ...prev };
          servicesToAdd.forEach((s) => {
            delete copy[s.id];
          });
          return copy;
        });
        if (isFullBundle) setBundleLoading(false);

        setPanelMsg('');
        setPendingQuickServices([]);
        if (navigator.vibrate && !physRef.current.reducedMotion) {
          navigator.vibrate(12);
        }
        showToast(
          servicesToAdd.length > 1
            ? `${look.name} saved to your bridal booking bag`
            : 'Service saved to your bridal booking bag'
        );
      }, 360);
    },
    [selectedOptions, showToast]
  );

  // "Add full look to booking" bundle CTA logic (matches Runway UX + quick-add assist)
  const handleAddFullLook = () => {
    markEngaged();
    if (bundleLoading) return;

    if (activeLookComplete) {
      setBagOpen(true);
      return;
    }

    const remaining = activeLook.services.filter((svc) => !isServiceInBag(svc.id));
    const ready = remaining.filter((svc) => touchedServices[svc.id]);
    const pending = remaining.filter((svc) => !touchedServices[svc.id]);

    if (ready.length > 0) {
      addServicesToBag(activeLook, ready, pending.length === 0);
    }

    if (pending.length > 0) {
      if (isMobile) {
        setMobileSheetServiceId(pending[0].id);
      } else {
        setOpenPickers((prev) => {
          const next = { ...prev };
          pending.forEach((s) => {
            next[s.id] = true;
          });
          return next;
        });
        const firstCard = itemRefs.current[pending[0].id];
        if (firstCard && listRef.current) {
          listRef.current.scrollTo({
            top: Math.max(0, firstCard.offsetTop - listRef.current.offsetTop - 10),
            behavior: physRef.current.reducedMotion ? 'auto' : 'smooth',
          });
        }
      }
      setPendingQuickServices(pending.map((s) => s.id));
      setPanelMsg(
        `Pick a finish tier for: ${pending.map((s) => s.name).join(', ')}`
      );
    }
  };

  // Remove item from booking bag
  const removeBagItem = (key: string) => {
    setBag((prev) => prev.filter((item) => item.key !== key));
  };

  // Download bridal shortlist .txt
  const downloadShortlist = () => {
    if (bag.length === 0) return;
    const lines: string[] = [
      'BLOSSOM FAMILY SALON · RAJKOT — BRIDAL BOOKING SHORTLIST',
      'Curated from Try the Look · Reference prices in INR; final date confirmed during consultation.',
      '',
    ];
    bag.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. ${item.serviceName} (${item.lookName}) · ${item.optionLabel} · ${formatINR(item.price)}`
      );
    });
    lines.push('');
    if (bagSummary.bundleSavings > 0) {
      lines.push(`Complete-Look Bundle Savings (10%): -${formatINR(bagSummary.bundleSavings)}`);
    }
    lines.push(`Estimated Bridal Total: ${formatINR(bagSummary.netTotal)}`);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'blossom-bridal-shortlist.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Hand off booking shortlist directly to the Consultation & Booking Modal
  const handleProceedToBooking = () => {
    const itemsText = bag
      .map(
        (e) =>
          `• ${e.lookName}: ${e.serviceName} (${e.optionLabel} — ${formatINR(e.price)})`
      )
      .join('\n');
    const savingsLine =
      bagSummary.bundleSavings > 0
        ? `\nComplete-Look Bundle Savings (10%): -${formatINR(bagSummary.bundleSavings)}`
        : '';
    const prefill = `Bridal Runway Booking Shortlist:\n${itemsText}${savingsLine}\nEstimated Total: ${formatINR(bagSummary.netTotal)}`;
    setBagOpen(false);
    onOpenContact(prefill);
  };

  const activeMobileSheetService = mobileSheetServiceId
    ? activeLook.services.find((s) => s.id === mobileSheetServiceId) ?? null
    : null;

  return (
    <section
      id="bridal-runway"
      ref={sectionRef}
      aria-label="Try the Look — Bridal Runway Booking"
      className={[
        'bridal-runway',
        still ? 'rw--still' : '',
        playing ? 'is-playing' : '',
        isDragging ? 'is-dragging' : '',
        finePointer ? 'rw--cursor' : '',
        zoomed ? 'rw--zoom' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="rw__frame">
        <div className="rw__grid">
          {/* LEFT COLUMN: 3D Turning Bridal Ring Stage */}
          <div className="rw__left">
            {/* Editorial Head */}
            <div className="rw__head">
              <div className="flex flex-col gap-2 max-w-[600px]">
                <span className="text-[10px] uppercase tracking-[0.26em] text-[#9E2B57] font-medium">
                  The Bridal Runway · Book Head to Toe
                </span>
                <h2 className="rw__title">
                  Try the <span className="italic text-[#9E2B57]">Look.</span>
                </h2>
                <p className="rw__sub">
                  Six signature bridal looks, styled head to toe. Drag the runway, click the
                  featured bride to inspect pins, and reserve individual services or the full look.
                </p>
              </div>
              <span className="sr-only" aria-live="polite" aria-atomic="true">
                Look {activeLook.number}: {activeLook.name}
              </span>
            </div>

            {/* Interactive 3D Stage */}
            <div
              ref={stageRef}
              tabIndex={0}
              role="region"
              aria-roledescription="carousel"
              aria-label="Try the Look — use arrow keys or drag to switch bridal looks"
              className={`rw__stage ${sweepKey > 0 ? 'is-sweep' : ''}`}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              onPointerLeave={handleStagePointerLeave}
              onWheel={handleStageWheel}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  goNext();
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  goPrev();
                }
              }}
            >
              {/* Subtle editorial arch floor hint */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 bottom-8 -translate-x-1/2 w-[74%] h-[28px] rounded-[100%] border border-[#EBD6DD]/80"
              />

              {/* 12 Runway Ring Bodies (6 looks × 2 clones) */}
              <div className="rw__actors">
                {Array.from({ length: BODY_COUNT }, (_, bodyIdx) => {
                  const look = RUNWAY_LOOKS[bodyIdx % LOOK_COUNT];
                  const cutout = cutouts[look.id];
                  const imgSrc = cutout?.url ?? look.modelImage;
                  const foot = cutout?.footOffset ?? 0;

                  return (
                    <div
                      key={`body-${bodyIdx}`}
                      ref={(el) => {
                        bodyRefs.current[bodyIdx] = el;
                      }}
                      className="rw__model"
                      aria-hidden="true"
                    >
                      <span className="rw__shadow" />
                      <div className="rw__figure">
                        <div
                          className="rw__art"
                          style={{ ['--rw-foot' as string]: foot }}
                        >
                          <img
                            src={imgSrc}
                            alt={look.name}
                            draggable={false}
                            loading={bodyIdx < LOOK_COUNT ? 'eager' : 'lazy'}
                            decoding="async"
                            referrerPolicy="no-referrer"
                          />
                          <button
                            type="button"
                            data-rw-hit
                            className="rw__hit"
                            tabIndex={-1}
                            aria-label={`Look ${look.number}: ${look.name}`}
                            onClick={() => handleBodyClick(bodyIdx)}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 6 Front Heroes (Seamless still hand-off for View Look click) */}
              <div className="rw__heroes">
                {RUNWAY_LOOKS.map((look, idx) => {
                  const isCurrent = idx === activeIndex;
                  const cutout = cutouts[look.id];
                  const imgSrc = cutout?.url ?? look.modelImage;
                  const foot = cutout?.footOffset ?? 0;

                  return (
                    <div
                      key={`hero-${look.id}`}
                      className={`rw__hero ${isCurrent ? 'is-on' : ''}`}
                      aria-hidden={!isCurrent}
                    >
                      <span className="rw__shadow" />
                      <div
                        className="rw__figure"
                        ref={(el) => {
                          heroFigRefs.current[idx] = el;
                        }}
                      >
                        <div
                          className="rw__art"
                          style={{ ['--rw-foot' as string]: foot }}
                        >
                          <img
                            src={imgSrc}
                            alt={look.name}
                            draggable={false}
                            loading="eager"
                            decoding="async"
                            referrerPolicy="no-referrer"
                          />
                          <button
                            type="button"
                            data-rw-zoom
                            className="rw__zoom"
                            tabIndex={isCurrent ? 0 : -1}
                            aria-label={`Inspect bridal look: ${look.name}`}
                            onClick={openLightbox}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Silk Light Sweep */}
              <span key={`sweep-${sweepKey}`} className="rw__sweep" aria-hidden="true" />

              {/* Custom Inertial "Drag / View" Cursor */}
              {finePointer && (
                <span ref={cursorRef} className="rw__cursor" aria-hidden="true">
                  <span className="rw__cursor-in">
                    <span className="rw__cursor-label rw__cursor-drag">Drag</span>
                    <span className="rw__cursor-label rw__cursor-view">View</span>
                  </span>
                </span>
              )}

              {/* Mobile Walk Progress Line */}
              <span className="rw__walk" aria-hidden="true">
                <span className="rw__walk-line" />
              </span>
            </div>

            {/* Desktop Controls Bar: Prev · 01–06 Expanding Ticks · Autoplay · Next */}
            <div className="rw__controls">
              <button
                type="button"
                className="rw__icon rw__icon--prev"
                aria-label="Previous bridal look"
                onClick={goPrev}
              >
                <ArrowLeft className="w-5 h-5 stroke-[1.4]" />
              </button>

              <div className="rw__ticks" role="tablist" aria-label="Bridal looks">
                {RUNWAY_LOOKS.map((look, idx) => {
                  const isCurrent = idx === activeIndex;
                  const isPast = idx < activeIndex;
                  return (
                    <button
                      key={look.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-current={isCurrent ? 'true' : 'false'}
                      aria-label={`Look ${look.number}: ${look.name}`}
                      className={[
                        'rw__tick',
                        isPast ? 'is-past' : '',
                        isCurrent && playing ? 'is-run' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => goToLook(idx)}
                    >
                      <span
                        key={isCurrent ? `bar-${tickRunKey}` : `bar-static-${idx}`}
                        className="rw__tick-bar"
                      />
                      <span className="rw__tick-label">
                        {look.number}
                        <span className="rw__tick-name">&nbsp;&nbsp;{look.name}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="rw__icon"
                aria-pressed={playing}
                aria-label={playing ? 'Pause runway autoplay' : 'Play runway autoplay'}
                onClick={() => {
                  if (!playing) {
                    physRef.current.engaged = false;
                    setEngaged(false);
                    setPlaying(true);
                    setTickRunKey((k) => k + 1);
                  } else {
                    setPlaying(false);
                  }
                }}
              >
                {playing ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                className="rw__icon rw__icon--next"
                aria-label="Next bridal look"
                onClick={goNext}
              >
                <ArrowRight className="w-5 h-5 stroke-[1.4]" />
              </button>
            </div>

            {/* "View Look" FLIP Lightbox Popup with Pulsing Numbered Pins */}
            <div
              className="rw__lb"
              role="region"
              aria-label={`Inspect ${activeLook.name}`}
              aria-hidden={!zoomed}
            >
              <div
                ref={lbStageRef}
                className="rw__lb-stage"
                onClick={(e) => {
                  if (e.target === e.currentTarget) closeLightbox();
                }}
              >
                {lbVisible && (
                  <div
                    ref={lbModelRef}
                    className="rw__lb-model"
                    style={{ ['--rw-model-h' as string]: `${lbModelHeight}px` }}
                  >
                    <span className="rw__shadow" />
                    <div className="rw__figure">
                      <div
                        className="rw__art"
                        style={{
                          ['--rw-foot' as string]: cutouts[activeLook.id]?.footOffset ?? 0,
                        }}
                      >
                        <img
                          src={cutouts[activeLook.id]?.url ?? activeLook.modelImage}
                          alt={activeLook.name}
                          draggable={false}
                          referrerPolicy="no-referrer"
                        />

                        {/* Pulsing Numbered Pins */}
                        {activeLook.services.map((svc) => (
                          <button
                            key={svc.id}
                            type="button"
                            className={`rw__pin ${hotPin === svc.pinNumber ? 'is-hot' : ''}`}
                            style={{
                              left: `${svc.pinLeft}%`,
                              top: `${svc.pinTop}%`,
                              ['--pi' as string]: svc.pinNumber,
                            }}
                            data-tip={svc.name}
                            aria-label={`${svc.pinNumber}: ${svc.name}`}
                            onMouseEnter={() => setHotPin(svc.pinNumber)}
                            onMouseLeave={() => setHotPin(null)}
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePinClick(svc.pinNumber, svc);
                            }}
                          >
                            <span className="rw__pin-dot">{svc.pinNumber}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="rw__lb-top">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[10px] uppercase tracking-[0.22em] text-[#7A5D68] tabular-nums">
                    Look {activeLook.number} · {activeLook.occasion}
                  </span>
                  <span className="font-serif-editorial text-2xl text-[#24171B] leading-tight truncate">
                    {activeLook.name}
                  </span>
                </div>
                <button
                  ref={lbCloseRef}
                  type="button"
                  className="rw__lb-close"
                  aria-label="Close look inspection"
                  onClick={closeLightbox}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="rw__lb-hint">Tap a numbered pin to highlight &amp; book the service</p>
            </div>
          </div>

          {/* RIGHT COLUMN: "In this look" Bridal Booking Panel */}
          <aside
            className="rw__panel"
            aria-label="Services in this bridal look"
            onPointerEnter={() => {
              physRef.current.panelHover = true;
            }}
            onPointerLeave={() => {
              physRef.current.panelHover = false;
              setTickRunKey((k) => k + 1);
            }}
          >
            <div className="rw__panel-inner">
              {/* Desktop Panel Header + Booking Bag Trigger */}
              <div className="rw__panel-head">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <h3 className="font-serif-editorial text-[22px] leading-none text-[#24171B]">
                    In this look
                  </h3>
                  <span
                    key={`look-sub-${activeLook.id}`}
                    className="rw__fade-in text-[10px] uppercase tracking-[0.16em] text-[#7A5D68] truncate"
                  >
                    {activeLook.name} · {activeLook.services.length} services
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setBagOpen(true)}
                  aria-label={`Open bridal booking bag (${bagSummary.totalCount} items)`}
                  className="inline-flex items-center gap-2 px-3 py-2 border border-[#EBD6DD] hover:border-[#531832] text-[#24171B] text-[11px] font-medium tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#531832]" />
                  <span>Bag</span>
                  <span className="tabular-nums font-semibold text-[#9E2B57]">
                    {bagSummary.totalCount}
                  </span>
                </button>
              </div>

              {/* Service Rows */}
              <ul
                key={`items-${activeLook.id}`}
                ref={listRef}
                className="rw__items"
                role="list"
              >
                {activeLook.services.map((svc, idx) => {
                  const chosenId = selectedOptions[svc.id] ?? svc.options[0].id;
                  const chosenOpt =
                    svc.options.find((o) => o.id === chosenId) ?? svc.options[0];
                  const isAdded = isServiceInBag(svc.id);
                  const isPicking = Boolean(openPickers[svc.id]) && !isMobile;
                  const isLoading = Boolean(loadingServices[svc.id]);
                  const isHot = hotPin === svc.pinNumber;

                  return (
                    <li
                      key={svc.id}
                      ref={(el) => {
                        itemRefs.current[svc.id] = el;
                      }}
                      style={{ ['--i' as string]: idx + 1 }}
                      className={[
                        'rw__item',
                        isHot ? 'is-hot' : '',
                        isPicking ? 'is-picking' : '',
                        isLoading ? 'is-loading' : '',
                        isAdded ? 'is-added' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onPointerEnter={() => setHotPin(svc.pinNumber)}
                      onPointerLeave={() => setHotPin(null)}
                    >
                      {svc.tag && (
                        <span className="rw__tag" aria-hidden="true">
                          <span className="rw__tag-text">{svc.tag}</span>
                        </span>
                      )}

                      <button
                        type="button"
                        tabIndex={-1}
                        aria-hidden="true"
                        onClick={() => togglePicker(svc)}
                        className="rw__media border-0 p-0 cursor-pointer"
                      >
                        <img
                          src={svc.thumbnail}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                        />
                        <span className="rw__num">{svc.pinNumber}</span>
                      </button>

                      <div className="flex flex-col gap-1 min-w-0">
                        <span className="text-[10px] uppercase tracking-[0.14em] text-[#7A5D68] truncate">
                          {svc.category}
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePicker(svc)}
                          className="rw__name border-0 bg-transparent p-0 cursor-pointer"
                        >
                          {svc.name}
                        </button>
                        <div className="flex items-center gap-2 text-xs text-[#24171B] tabular-nums">
                          <span className="font-medium">{formatINR(chosenOpt.price)}</span>
                          <span className="text-[#8E737D] text-[11px] truncate">
                            · {chosenOpt.label}
                          </span>
                        </div>
                      </div>

                      {/* Plus / Spinner / Check Button */}
                      <button
                        type="button"
                        className="rw__add"
                        aria-expanded={isPicking}
                        aria-label={
                          isAdded
                            ? `Added to booking bag: ${svc.name}`
                            : `Choose tier and book: ${svc.name}`
                        }
                        onClick={() => togglePicker(svc)}
                      >
                        {isLoading ? (
                          <svg
                            className="w-[18px] h-[18px] animate-spin"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                          >
                            <path d="M12 3a9 9 0 1 1-9 9" strokeLinecap="round" />
                          </svg>
                        ) : isAdded ? (
                          <svg
                            className="rw__add-check w-5 h-5 text-[#531832]"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M4.5 12.5l5 5L19.5 7" />
                          </svg>
                        ) : (
                          <svg
                            className="rw__add-plus w-5 h-5"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                          >
                            <path d="M12 4v16M4 12h16" />
                          </svg>
                        )}
                      </button>

                      {/* Desktop Inline Option Picker */}
                      {isPicking && (
                        <div className="rw__picker">
                          <fieldset className="border-0 p-0 m-0">
                            <legend className="text-[11px] text-[#7A5D68] mb-2">
                              {svc.optionLegend}
                            </legend>
                            <div className="flex flex-wrap gap-2">
                              {svc.options.map((opt) => {
                                const checked = chosenOpt.id === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => handleOptionSelect(svc.id, opt.id)}
                                    className={`min-h-[38px] px-3.5 rounded-full text-[11px] border transition-all cursor-pointer whitespace-nowrap ${
                                      checked
                                        ? 'bg-[#531832] text-[#FFFDFD] border-[#531832]'
                                        : 'bg-transparent text-[#24171B] border-[#DFC4CE] hover:border-[#531832]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </fieldset>

                          <button
                            type="button"
                            onClick={() => addServicesToBag(activeLook, [svc])}
                            className="rw__confirm min-h-[44px] w-full bg-[#531832] hover:bg-[#3F1024] text-[#FFFDFD] text-[11px] font-medium tracking-wider uppercase cursor-pointer"
                          >
                            Add to booking bag · {formatINR(chosenOpt.price)}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {/* Bundle Footer: "Complete the look" — 10% Bridal Package */}
              <div className="border-t border-[#EBD6DD] px-5 sm:px-[30px] pt-4 pb-6 bg-[#FFFDFD] flex flex-col gap-3.5">
                {panelMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="text-[11px] leading-relaxed text-[#9E2B57] flex flex-col gap-1.5"
                  >
                    <p>{panelMsg}</p>
                    {pendingQuickServices.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const toAdd = activeLook.services.filter((s) =>
                            pendingQuickServices.includes(s.id)
                          );
                          addServicesToBag(activeLook, toAdd, true);
                        }}
                        className="self-start text-[11px] font-medium text-[#531832] underline underline-offset-4 hover:text-[#9E2B57] cursor-pointer"
                      >
                        Or quick-add with signature tiers →
                      </button>
                    )}
                  </div>
                )}

                <div className="hidden sm:flex items-end justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-[#24171B]">
                      Complete the look
                    </span>
                    <span className="text-[11px] text-[#7A5D68]">
                      Bundle all 3 bridal services &amp; save 10%
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 whitespace-nowrap tabular-nums">
                    <s className="text-[11px] text-[#8E737D]">
                      {formatINR(activeLookTotals.regular)}
                    </s>
                    <strong className="font-serif-editorial text-xl font-medium text-[#24171B]">
                      {formatINR(activeLookTotals.bundle)}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={bundleLoading}
                  onClick={handleAddFullLook}
                  className={[
                    'rw__cta min-h-[52px] w-full bg-[#531832] text-[#FFFDFD] text-[13px] font-medium tracking-wide flex items-center justify-center gap-3 cursor-pointer disabled:opacity-55',
                    activeLookComplete ? 'is-complete' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {bundleLoading ? (
                    <svg
                      className="w-4 h-4 animate-spin"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="M12 3a9 9 0 1 1-9 9" strokeLinecap="round" />
                    </svg>
                  ) : activeLookComplete ? (
                    <>
                      <span>Full look in bag · Confirm Booking</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      <span className="hidden sm:inline">Add full look to booking</span>
                      <span className="sm:hidden">
                        Book full look — {formatINR(activeLookTotals.bundle)}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* MOBILE BOTTOM SIZE/TIER SHEET */}
      {isMobile && activeMobileSheetService && (
        <div className="fixed inset-0 z-[700] flex items-end">
          <button
            type="button"
            aria-label="Close option selector"
            className="fixed inset-0 bg-[#24171B]/40 backdrop-blur-[2px] border-0"
            onClick={() => setMobileSheetServiceId(null)}
          />
          <div className="rw-sheet-up relative z-10 w-full max-h-[82vh] overflow-y-auto bg-[#FFFDFD] rounded-t-[20px] px-5 pt-3.5 pb-6 shadow-2xl flex flex-col gap-4">
            <span
              aria-hidden="true"
              className="w-9 h-1 rounded-full bg-[#24171B]/20 mx-auto"
            />
            <div className="grid grid-cols-[54px_1fr_40px] gap-3.5 items-center pb-3.5 border-b border-[#EBD6DD]">
              <img
                src={activeMobileSheetService.thumbnail}
                alt={activeMobileSheetService.name}
                className="w-[54px] h-[68px] object-cover object-top bg-[#F5E8EC]"
                referrerPolicy="no-referrer"
              />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#7A5D68]">
                  {activeMobileSheetService.category}
                </p>
                <p className="text-xs font-medium text-[#24171B] truncate">
                  {activeMobileSheetService.name}
                </p>
                <p className="text-xs text-[#7A5D68] tabular-nums mt-0.5">
                  {formatINR(
                    (
                      activeMobileSheetService.options.find(
                        (o) => o.id === selectedOptions[activeMobileSheetService.id]
                      ) ?? activeMobileSheetService.options[0]
                    ).price
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setMobileSheetServiceId(null)}
                className="w-10 h-10 grid place-items-center text-[#24171B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <fieldset className="border-0 p-0 m-0">
              <legend className="text-xs text-[#7A5D68] mb-2.5">
                {activeMobileSheetService.optionLegend}
              </legend>
              <div className="flex flex-wrap gap-2">
                {activeMobileSheetService.options.map((opt) => {
                  const isSel =
                    (selectedOptions[activeMobileSheetService.id] ??
                      activeMobileSheetService.options[0].id) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        handleOptionSelect(activeMobileSheetService.id, opt.id)
                      }
                      className={`min-h-[42px] px-4 rounded-full text-xs border transition-all ${
                        isSel
                          ? 'bg-[#531832] text-[#FFFDFD] border-[#531832]'
                          : 'bg-transparent text-[#24171B] border-[#DFC4CE]'
                      }`}
                    >
                      {opt.label} · {formatINR(opt.price)}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={() => addServicesToBag(activeLook, [activeMobileSheetService])}
              className="min-h-[52px] w-full bg-[#531832] text-[#FFFDFD] text-xs font-medium uppercase tracking-wider"
            >
              Add to booking bag
            </button>
          </div>
        </div>
      )}

      {/* BRIDAL BOOKING SHORTLIST DIALOG */}
      {bagOpen && (
        <div
          className="fixed inset-0 z-[710] flex items-center justify-center p-4 bg-[#24171B]/45 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBagOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Your bridal booking bag"
            className="w-full max-w-[560px] max-h-[86dvh] overflow-y-auto bg-[#FFFDFD] border border-[#EBD6DD] p-6 sm:p-7 text-[#24171B] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EBD6DD]">
              <div>
                <span className="text-[10px] uppercase tracking-[0.22em] text-[#9E2B57]">
                  Blossom Family Salon · Rajkot
                </span>
                <h3 className="font-serif-editorial text-2xl sm:text-3xl font-normal text-[#24171B] mt-0.5">
                  Your bridal booking bag
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close booking bag"
                onClick={() => setBagOpen(false)}
                className="w-10 h-10 grid place-items-center text-[#5A424B] hover:text-[#24171B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#7A5D68] leading-relaxed mt-3">
              Curate individual bridal services or complete looks here. Confirm below to send
              your shortlist straight to our Rajkot bridal desk—no upfront online payment
              required.
            </p>

            {bag.length === 0 ? (
              <div className="py-10 text-center flex flex-col items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#9E2B57]/60" />
                <p className="text-sm text-[#5A424B]">Your booking bag is currently empty.</p>
                <p className="text-xs text-[#8E737D]">
                  Tap the plus icon beside any service or choose “Add full look to booking”.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#EBD6DD]">
                {bag.map((entry) => (
                  <div
                    key={entry.key}
                    className="grid grid-cols-[56px_1fr_auto] gap-4 items-center py-4"
                  >
                    <img
                      src={entry.thumbnail}
                      alt={entry.serviceName}
                      className="w-14 h-[72px] object-cover object-top bg-[#F5E8EC]"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.14em] text-[#9E2B57]">
                        {entry.lookName}
                      </p>
                      <h4 className="text-sm font-medium text-[#24171B] truncate mt-0.5">
                        {entry.serviceName}
                      </h4>
                      <p className="text-xs text-[#7A5D68] tabular-nums mt-1">
                        {entry.optionLabel} · {formatINR(entry.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${entry.serviceName}`}
                      onClick={() => removeBagItem(entry.key)}
                      className="w-9 h-9 grid place-items-center text-[#8E737D] hover:text-[#531832] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {bag.length > 0 && (
              <div className="border-t border-[#EBD6DD] pt-4 mt-2 flex flex-col gap-1.5 text-right tabular-nums">
                {bagSummary.bundleSavings > 0 && (
                  <p className="text-xs text-[#9E2B57]">
                    Complete-Look Bundle Savings (10%): −{formatINR(bagSummary.bundleSavings)}
                  </p>
                )}
                <p className="text-base font-medium text-[#24171B]">
                  Estimated bridal total{' '}
                  <span className="font-serif-editorial text-2xl ml-2">
                    {formatINR(bagSummary.netTotal)}
                  </span>
                </p>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={bag.length === 0}
                onClick={handleProceedToBooking}
                className="min-h-[50px] w-full bg-[#531832] hover:bg-[#3F1024] text-[#FFFDFD] text-xs font-medium uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>Confirm &amp; Book Selected</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={bag.length === 0}
                onClick={downloadShortlist}
                className="min-h-[44px] w-full border border-[#DFC4CE] hover:border-[#531832] text-[#24171B] text-xs font-medium tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download bridal shortlist (.txt)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EPHEMERAL TOAST */}
      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[720] bg-[#531832] text-[#FFFDFD] px-5 py-3 text-xs tracking-wide shadow-xl flex items-center gap-3 transition-opacity duration-250 ${
          toast ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <span>{toast}</span>
        {toast && (
          <button
            type="button"
            onClick={() => {
              setToast('');
              setBagOpen(true);
            }}
            className="underline underline-offset-4 text-[#F6CBD8] hover:text-white font-medium cursor-pointer whitespace-nowrap"
          >
            View bag
          </button>
        )}
      </div>
    </section>
  );
};
