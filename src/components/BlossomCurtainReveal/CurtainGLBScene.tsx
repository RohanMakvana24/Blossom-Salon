import { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CurtainMotionState, WebGLCapabilitiesInfo } from './types';

interface CurtainGLBSceneProps {
  modelUrl: string;
  animationName?: string;
  motionRef: React.MutableRefObject<CurtainMotionState>;
  capabilities: WebGLCapabilitiesInfo;
  reducedMotion: boolean;
  isHidden: boolean;
  onSettledHiddenChange?: (hidden: boolean) => void;
  onLoadError?: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface GLBCurtainRigProps {
  modelUrl: string;
  animationName?: string;
  motionRef: React.MutableRefObject<CurtainMotionState>;
  capabilities: WebGLCapabilitiesInfo;
  reducedMotion: boolean;
  isHidden: boolean;
  onSettledHiddenChange?: (hidden: boolean) => void;
  onLoadError?: () => void;
}

/**
 * Calibrated low-glare studio environment so velvet sheen reads richly without overexposure.
 */
function CalibratedStudioEnv() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.06);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      if (scene.environment === envTarget.texture) {
        scene.environment = null;
      }
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
}

function SoftwareGlPacer({ active }: { active: boolean }) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timerId = 0;

    const context = gl.getContext() as WebGL2RenderingContext | WebGLRenderingContext;
    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' &&
      context instanceof WebGL2RenderingContext;

    const scheduleNext = () => {
      if (cancelled) return;
      if (isWebGL2) {
        const sync = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        context.flush();
        const poll = () => {
          if (cancelled) {
            if (sync) context.deleteSync(sync);
            return;
          }
          const status = sync
            ? context.getSyncParameter(sync, context.SYNC_STATUS)
            : context.SIGNALED;
          if (status === context.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) context.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!cancelled) {
                invalidate();
                scheduleNext();
              }
            }, 80);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled) {
            invalidate();
            scheduleNext();
          }
        }, 90);
      }
    };

    invalidate();
    scheduleNext();

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [active, gl, invalidate]);

  return null;
}

/**
 * Loads a Blender-exported `.glb` velvet curtain with baked center-opening animation
 * (Shape Keys / Morph Targets or Bone animation) and scrubs its `THREE.AnimationMixer`
 * directly via GSAP ScrollTrigger progress (0 -> 1).
 */
function GLBCurtainRig({
  modelUrl,
  animationName,
  motionRef,
  capabilities,
  reducedMotion,
  isHidden,
  onSettledHiddenChange,
  onLoadError,
}: GLBCurtainRigProps) {
  const { viewport, gl } = useThree();
  const groupRef = useRef<THREE.Group | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const durationRef = useRef(0);
  const restBoundsRef = useRef<THREE.Vector3 | null>(null);
  const settledHiddenRef = useRef(false);
  const [loadedScene, setLoadedScene] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let disposed = false;
    const loader = new GLTFLoader();

    loader.load(
      modelUrl,
      (gltf: GLTF) => {
        if (disposed) return;

        const root = gltf.scene;
        const maxAniso = Math.min(gl.capabilities.getMaxAnisotropy(), capabilities.maxAnisotropy);

        // Enforce 100% opaque PBR velvet rendering (zero transparency / wireframe artifacts)
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = !capabilities.isSoftwareGl;
            obj.receiveShadow = !capabilities.isSoftwareGl;
            obj.frustumCulled = false;

            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((mat) => {
              if (!mat) return;
              mat.transparent = false;
              mat.opacity = 1.0;
              mat.depthWrite = true;
              mat.side = THREE.DoubleSide;
              if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
                mat.envMapIntensity = 0.35;
                if (mat.map) {
                  mat.map.colorSpace = THREE.SRGBColorSpace;
                  mat.map.anisotropy = maxAniso;
                }
                if (mat.normalMap) {
                  mat.normalMap.anisotropy = maxAniso;
                }
              }
              mat.needsUpdate = true;
            });
          }
        });

        // Measure rest bounding box at frame 0 to frame full-screen cleanly on any aspect ratio
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Recenter model around origin
        root.position.sub(center);
        restBoundsRef.current = size;

        // Bind baked Blender animation clip to AnimationMixer for 1:1 scroll scrubbing
        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(root);
          const clip =
            (animationName
              ? gltf.animations.find((c) => c.name.toLowerCase().includes(animationName.toLowerCase()))
              : undefined) ?? gltf.animations[0];

          const action = mixer.clipAction(clip);
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
          action.play();
          action.paused = false;

          durationRef.current = Math.max(clip.duration, 0.001);
          mixer.setTime(motionRef.current.smoothProgress * durationRef.current);
          mixerRef.current = mixer;
        }

        setLoadedScene(root);
      },
      undefined,
      () => {
        if (!disposed) {
          onLoadError?.();
        }
      },
    );

    return () => {
      disposed = true;
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      setLoadedScene((prev) => {
        if (prev) {
          prev.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.geometry?.dispose();
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => m?.dispose());
            }
          });
        }
        return null;
      });
    };
  }, [modelUrl, animationName, gl, capabilities.maxAnisotropy, capabilities.isSoftwareGl, motionRef, onLoadError]);

  useFrame((_, rawDelta) => {
    const motion = motionRef.current;

    if (isHidden) {
      if (motion.targetProgress < 0.995 && settledHiddenRef.current) {
        settledHiddenRef.current = false;
        onSettledHiddenChange?.(false);
      }
      return;
    }

    const dt = Math.min(rawDelta, 0.05);
    const dampLambda = reducedMotion ? 18 : 11.0;
    motion.smoothProgress = THREE.MathUtils.damp(
      motion.smoothProgress,
      motion.targetProgress,
      dampLambda,
      dt,
    );

    if (Math.abs(motion.smoothProgress - motion.targetProgress) < 0.0005) {
      motion.smoothProgress = motion.targetProgress;
    }

    // Cover-scale GLB cleanly to fill 100% of the viewport without stretching
    if (groupRef.current && restBoundsRef.current) {
      const b = restBoundsRef.current;
      if (b.x > 0.001 && b.y > 0.001) {
        const scaleX = viewport.width / b.x;
        const scaleY = viewport.height / b.y;
        const uniformScale = Math.max(scaleX, scaleY) * 1.03;
        groupRef.current.scale.setScalar(uniformScale);
      }
    }

    // Scrub baked GLB animation directly from scroll progress (0 -> duration)
    if (mixerRef.current && durationRef.current > 0) {
      const targetTime = THREE.MathUtils.clamp(
        motion.smoothProgress * durationRef.current,
        0,
        durationRef.current - 0.0001,
      );
      mixerRef.current.setTime(targetTime);
    }

    const nowSettledHidden = motion.targetProgress >= 0.995 && motion.smoothProgress >= 0.994;
    if (nowSettledHidden !== settledHiddenRef.current) {
      settledHiddenRef.current = nowSettledHidden;
      onSettledHiddenChange?.(nowSettledHidden);
    }
  });

  const enableShadows = !capabilities.isSoftwareGl;

  return (
    <>
      <CalibratedStudioEnv />
      {/* Balanced, non-overexposed editorial velvet studio lighting */}
      <hemisphereLight args={['#fff5f8', '#7d4157', 0.55]} />
      <directionalLight
        position={[-4.5, 4.0, 5.5]}
        intensity={1.35}
        color="#fff9f7"
        castShadow={enableShadows}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[4.5, 3.2, 4.0]} intensity={0.48} color="#ffe3ee" />

      <group ref={groupRef}>
        {loadedScene && <primitive object={loadedScene} />}
      </group>
    </>
  );
}

export function CurtainGLBScene({
  modelUrl,
  animationName,
  motionRef,
  capabilities,
  reducedMotion,
  isHidden,
  onSettledHiddenChange,
  onLoadError,
  onContextLost,
  onContextRestored,
}: CurtainGLBSceneProps) {
  const dpr: number | [number, number] = capabilities.isSoftwareGl ? 1 : [1, 2];

  return (
    <Canvas
      className="h-full w-full block"
      dpr={dpr}
      shadows={!capabilities.isSoftwareGl ? 'percentage' : false}
      frameloop={isHidden ? 'never' : capabilities.isSoftwareGl ? 'demand' : 'always'}
      camera={{ position: [0, 0, 6.2], fov: 35, near: 0.1, far: 40 }}
      gl={{
        alpha: true,
        antialias: !capabilities.isSoftwareGl,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.94,
      }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.outputColorSpace = THREE.SRGBColorSpace;
        const canvas = gl.domElement;
        const handleLost = (event: Event) => {
          event.preventDefault();
          onContextLost?.();
        };
        const handleRestored = () => {
          onContextRestored?.();
        };
        canvas.addEventListener('webglcontextlost', handleLost, false);
        canvas.addEventListener('webglcontextrestored', handleRestored, false);
      }}
    >
      {capabilities.isSoftwareGl && <SoftwareGlPacer active={!isHidden} />}
      <GLBCurtainRig
        modelUrl={modelUrl}
        animationName={animationName}
        motionRef={motionRef}
        capabilities={capabilities}
        reducedMotion={reducedMotion}
        isHidden={isHidden}
        onSettledHiddenChange={onSettledHiddenChange}
        onLoadError={onLoadError}
      />
    </Canvas>
  );
}
