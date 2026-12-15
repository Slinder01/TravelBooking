import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import {
  computeResponsiveLayout,
  createAviationLightingRig,
  createMorningSkyEnvironment,
  createNavGlowTexture,
  disposeObject3D,
  disposeSceneResources,
  prepareAircraftModel,
  type AircraftPreparedRig,
  type NavStrobeSprite,
} from "./aircraft-3d-scene";
import {
  createNubisVolumetricCloudSystem,
  type CloudQualityTier,
} from "./hero-nubis-clouds";

// Poised 3/4 High-Altitude Morning cruise attitude revealing both swept wings symmetrically
const BASE_ROTATION_X = -0.055;
const BASE_ROTATION_Y = 0.60;
const BASE_ROTATION_Z = -0.065;

const SUN_COLOR_COOL = new THREE.Color(0xfffcf7);
const SUN_COLOR_WARM = new THREE.Color(0xfff2de);
// Known Draco-compressed size of /models/a350-voya.glb when Brotli/chunked omits Content-Length
const KNOWN_A350_GLB_BYTES = 437_652;

/**
 * Multi-harmonic irrational-frequency aerodynamic turbulence signal (non-repeating organic chop).
 */
function sampleTurbulenceAxis(t: number, phase: number): number {
  return (
    Math.sin(t * 1.31 + phase) * 0.38 +
    Math.sin(t * 2.97 + phase * 1.7) * 0.28 +
    Math.sin(t * 6.43 + phase * 2.3) * 0.21 +
    Math.sin(t * 12.17 + phase * 3.1) * 0.13
  );
}

export interface HeroStageEngineOptions {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
  pointerRef: React.RefObject<{ x: number; y: number }>;
  scrollRef: React.RefObject<number>;
  onProgress?: (percent: number) => void;
  onReady: () => void;
  onContextLostFallback: () => void;
}

/**
 * Mounts the unified WebGL2 Three.js hero world (single renderer, single loop):
 * - Background pass (`bgScene`): Physical Rayleigh/Mie Morning Sky Dome + 40,000ft Cirrus Streaks
 *   + WebGL2 Data3DTexture Nubis/Frostbite Volumetric Cloud Raymarcher with Temporal Reprojection
 * - Foreground pass (`scene`): Full-res supersampled MSAA Airbus A350 with sweeping morning
 *   sunlight, graphite Fresnel grazing contour, contrails, wingtip vortices & turbulence
 * - True 3D air-to-air chase-camera orbit + synchronized Sunlight Sweep + handheld air-pocket shake
 */
export function mountHeroAtmosphericStage({
  container,
  canvas,
  pointerRef,
  scrollRef,
  onProgress,
  onReady,
  onContextLostFallback,
}: HeroStageEngineOptions): () => void {
  let isDisposed = false;
  let isVisible = true;
  let isTabActive = !document.hidden;
  let isLoopActive = false;
  let isModelLoaded = false;
  let lastReportedProgress = 0;

  const emitProgress = (percent: number) => {
    if (isDisposed || !onProgress) return;
    const clamped = Math.max(lastReportedProgress, Math.min(100, Math.round(percent)));
    if (clamped !== lastReportedProgress) {
      lastReportedProgress = clamped;
      onProgress(clamped);
    }
  };

  const isMobileViewport = () =>
    window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches;
  const initialMobile = isMobileViewport();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: true,
      powerPreference: initialMobile ? "default" : "high-performance",
    });
  } catch {
    queueMicrotask(() => {
      if (!isDisposed) onContextLostFallback();
    });
    return () => {
      isDisposed = true;
    };
  }

  let qualityTier: CloudQualityTier = "high";
  canvas.dataset.qualityTier = qualityTier;

  // Supersample 1x DPR desktop displays to 1.5x (up to 2.0x HiDPI) at "high", stepping down cleanly on slower GPUs
  const getPixelRatio = (mobile: boolean, tier: CloudQualityTier) => {
    const raw = window.devicePixelRatio || 1;
    if (tier === "eco") return 1;
    if (tier === "balanced") return Math.min(raw, 1.25);
    if (mobile) return Math.min(raw, 1.5);
    return Math.min(Math.max(raw, 1.5), 2.0);
  };

  renderer.setPixelRatio(getPixelRatio(initialMobile, qualityTier));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.sortObjects = true;
  renderer.autoClear = false;

  const width = container.clientWidth || 1440;
  const height = container.clientHeight || 900;
  renderer.setSize(width, height, false);

  const bgScene = new THREE.Scene();
  const scene = new THREE.Scene();
  const aircraftFog = new THREE.Fog(0xe4eff9, 68, 225);
  scene.fog = aircraftFog;

  const { envMap: skyEnv, pmrem: pmremGenerator } = createMorningSkyEnvironment(renderer);
  scene.environment = skyEnv;
  scene.environmentIntensity = 0.82;

  const heroFov = (aspect: number) => 29 - 1.5 * THREE.MathUtils.smoothstep(aspect, 1.15, 1.55);
  const aspect = width / Math.max(height, 1);
  const camera = new THREE.PerspectiveCamera(heroFov(aspect), aspect, 0.1, 400);
  let layout = computeResponsiveLayout(width, height);
  // Portrait framing moves the camera back. Keep the aircraft out of the distant haze.
  const adjustFraming = () => {
    const pullback = Math.max(0, layout.camZ - 68);
    aircraftFog.near = 68 + pullback;
    aircraftFog.far = 225 + pullback;
    const shift = Math.min(6.5, pullback * 0.072);
    layout.basePosY -= shift * 0.73;
    return 1.1 - shift;
  };
  let lookAtY = adjustFraming();
  camera.position.set(0, layout.camY, layout.camZ);
  camera.lookAt(0, lookAtY, 0);

  const { keySun, sunRimLight, hemiLight, cloudBounce } = createAviationLightingRig(
    scene,
    initialMobile
  );

  // WebGL2 Data3DTexture Nubis / Frostbite Volumetric Cloud System rendered in bgScene BEHIND the MSAA A350
  const nubisClouds = createNubisVolumetricCloudSystem(renderer, width, height, initialMobile);
  bgScene.add(nubisClouds.skyMesh);
  bgScene.add(nubisClouds.compositeMesh);

  // Real-time 3D Airbus A350
  const aircraftRoot = new THREE.Group();
  scene.add(aircraftRoot);
  aircraftRoot.rotation.set(BASE_ROTATION_X, BASE_ROTATION_Y, BASE_ROTATION_Z);
  aircraftRoot.position.set(layout.basePosX, layout.basePosY, 0);

  const fanRotors: THREE.Mesh[] = [];
  const navStrobes: NavStrobeSprite[] = [];
  const navGlowTex = createNavGlowTexture();
  let preparedRig: AircraftPreparedRig | null = null;
  const sunDirTemp = new THREE.Vector3();

  const renderUnifiedFrame = (elapsedSec: number) => {
    sunDirTemp.copy(keySun.position).normalize();

    // 1. Half-res Nubis Volumetric Raymarch + Temporal Reprojection
    nubisClouds.renderCloudPass(
      renderer,
      camera,
      sunDirTemp,
      keySun.color,
      aircraftRoot.position,
      elapsedSec
    );

    // 2. Render Physical Sky Dome + Volumetric Cloud Backdrop first, then full-res MSAA A350 cleanly on top
    renderer.clear(true, true, true);
    renderer.render(bgScene, camera);
    renderer.render(scene, camera);
  };

  emitProgress(12);

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath("/draco/");

  const loader = new GLTFLoader();
  loader.setDRACOLoader(dracoLoader);
  loader.load(
    "/models/a350-voya.glb",
    async (gltf) => {
      dracoLoader.dispose();
      if (isDisposed) {
        disposeObject3D(gltf.scene);
        return;
      }
      emitProgress(84);
      preparedRig = prepareAircraftModel(
        gltf.scene,
        fanRotors,
        navStrobes,
        navGlowTex,
        nubisClouds.contrailNoiseTexture,
        nubisClouds.weather
      );
      aircraftRoot.add(gltf.scene);
      emitProgress(92);

      // Warm up WebGL2 shaders asynchronously while the loading curtain is still up
      try {
        await Promise.all([
          renderer.compileAsync(bgScene, camera),
          renderer.compileAsync(scene, camera),
        ]);
      } catch {
        // Fallback smoothly if driver lacks KHR_parallel_shader_compile
      }
      if (isDisposed) return;

      emitProgress(98);
      isModelLoaded = true;
      renderUnifiedFrame(0);
      emitProgress(100);
      onReady();
    },
    (xhr) => {
      if (isDisposed) return;
      const ratio =
        xhr.lengthComputable && xhr.total > 0
          ? Math.min(1, xhr.loaded / xhr.total)
          : Math.min(0.95, xhr.loaded / KNOWN_A350_GLB_BYTES);
      emitProgress(12 + Math.round(ratio * 66));
    },
    (error) => {
      dracoLoader.dispose();
      console.error("Failed to load commercial aircraft 3D model:", error);
      if (!isDisposed) {
        onContextLostFallback();
      }
    }
  );

  const applyQualityTier = (nextTier: CloudQualityTier) => {
    if (nextTier === qualityTier || isDisposed) return;
    qualityTier = nextTier;
    canvas.dataset.qualityTier = qualityTier;

    const w = container.clientWidth || width;
    const h = container.clientHeight || height;
    const mobile = isMobileViewport();

    renderer.setPixelRatio(getPixelRatio(mobile, qualityTier));
    renderer.setSize(w, h, false);
    nubisClouds.setQuality(qualityTier, w, h, mobile);

    if (qualityTier === "eco") {
      // Bake the directional shadow once on eco GPUs to eliminate per-frame shadow pass overhead
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    }
  };

  const handleResize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;

    const mobile = isMobileViewport();
    const nextDpr = getPixelRatio(mobile, qualityTier);
    renderer.setPixelRatio(nextDpr);
    layout = computeResponsiveLayout(w, h);
    lookAtY = adjustFraming();
    camera.aspect = w / h;
    camera.fov = heroFov(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    nubisClouds.resize(w, h, mobile);
  };

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);

  let lastTime = performance.now();
  let elapsedSec = 0;
  let currentX = 0;
  let currentY = 0;
  let prevX = 0;
  let smoothVelX = 0;
  let currentScroll = 0;
  let wingLift = 0;
  let cameraHeave = 0;
  let cameraRoll = 0;

  // Lightweight rolling frame-time auto-scaler (protects integrated GPUs & mid-range mobile)
  const WARMUP_FRAMES = 8;
  const SAMPLE_WINDOW = 24;
  let warmupCount = 0;
  let perfSampleCount = 0;
  let perfSampleSumMs = 0;

  const stopLoop = () => {
    if (isLoopActive) {
      isLoopActive = false;
      renderer.setAnimationLoop(null);
    }
  };

  const animate = (time: number) => {
    if (isDisposed || !isVisible || !isTabActive) {
      stopLoop();
      return;
    }

    const rawDeltaMs = time - lastTime;
    const delta = Math.min(Math.max(rawDeltaMs, 0) / 1000, 0.1);
    lastTime = time;
    elapsedSec += delta;

    if (isModelLoaded && qualityTier !== "eco" && rawDeltaMs > 0 && rawDeltaMs < 120) {
      if (warmupCount < WARMUP_FRAMES) {
        warmupCount++;
      } else {
        perfSampleSumMs += rawDeltaMs;
        perfSampleCount++;
        if (perfSampleCount >= SAMPLE_WINDOW) {
          const avgMs = perfSampleSumMs / perfSampleCount;
          perfSampleSumMs = 0;
          perfSampleCount = 0;

          if (qualityTier === "high" && avgMs > 20.0) {
            applyQualityTier("balanced");
            warmupCount = WARMUP_FRAMES - 4;
          } else if (qualityTier === "balanced" && avgMs > 24.0) {
            applyQualityTier("eco");
          }
        }
      }
    }

    const targetX = pointerRef.current?.x ?? 0;
    const targetY = pointerRef.current?.y ?? 0;
    const targetScroll = scrollRef.current ?? 0;

    const orbitLerp = 1 - Math.exp(-3.6 * delta);
    const scrollLerp = 1 - Math.exp(-5.0 * delta);

    prevX = currentX;
    currentX += (targetX - currentX) * orbitLerp;
    currentY += (targetY - currentY) * orbitLerp;
    currentScroll += (targetScroll - currentScroll) * scrollLerp;

    const instVelX = delta > 0.0001 ? (currentX - prevX) / delta : 0;
    smoothVelX +=
      (THREE.MathUtils.clamp(instVelX, -2.5, 2.5) - smoothVelX) * (1 - Math.exp(-5.5 * delta));

    // 1. Real High-Altitude Aerodynamic Turbulence (organic air-pocket swells + cloud thermal chop)
    const thermalPocket =
      0.5 +
      0.5 *
        Math.sin(elapsedSec * 0.52) *
        Math.sin(elapsedSec * 0.89 + 1.3);
    const airPocketBurst = Math.pow(thermalPocket, 1.85);
    const turbIntensity = 0.36 + airPocketBurst * 0.82;

    const turbRoll = sampleTurbulenceAxis(elapsedSec * 1.22, 0.7) * 0.044 * turbIntensity;
    const turbPitch = sampleTurbulenceAxis(elapsedSec * 1.12, 2.9) * 0.022 * turbIntensity;
    const turbYaw = sampleTurbulenceAxis(elapsedSec * 0.80, 4.4) * 0.012 * turbIntensity;
    const turbHeave =
      sampleTurbulenceAxis(elapsedSec * 0.98, 1.8) * 0.44 * turbIntensity +
      Math.sin(elapsedSec * 1.15) * 0.16;

    // Flexible tips lag the gust. The camera follows only the slow part of the motion.
    const liftTarget = 0.28 + 0.57 * turbHeave + 0.36 * airPocketBurst;
    wingLift += (liftTarget - wingLift) * (1 - Math.exp(-3.4 * delta));
    preparedRig?.flex(wingLift);
    cameraHeave += (turbHeave - cameraHeave) * (1 - Math.exp(-1.65 * delta));
    cameraRoll += (turbRoll - cameraRoll) * (1 - Math.exp(-1.25 * delta));

    // Synchronized chase-camera handheld air-pocket micro-shake
    const camShakeX = sampleTurbulenceAxis(elapsedSec * 1.65, 6.2) * 0.17 * turbIntensity;
    const camShakeY = sampleTurbulenceAxis(elapsedSec * 1.82, 8.9) * 0.13 * turbIntensity;

    // 2. True 3D Air-to-Air Chase Camera Orbit
    const azimuth = -currentX * THREE.MathUtils.lerp(0.085, 0.16, THREE.MathUtils.smoothstep(camera.aspect, 1.15, 1.55));
    const elevOffset = currentY * 2.3;
    const radius = layout.camZ;
    camera.position.set(
      Math.sin(azimuth) * radius + camShakeX,
      layout.camY + elevOffset + camShakeY + cameraHeave * 0.44,
      Math.cos(azimuth) * radius
    );
    camera.lookAt(camShakeX * 0.25, lookAtY + camShakeY * 0.25 + cameraHeave * 0.35, 0);
    camera.rotateZ(cameraRoll * 0.16);

    // 3. Synchronized Morning Sunlight Sweep across A350, Physical Sky Dome & 3D Volumetric Clouds
    const sunT = currentX * 0.5 + 0.5;
    keySun.position.set(
      18.0 + currentX * 14.0,
      16.0 - currentX * 3.8 - currentY * 2.6,
      16.0 - currentX * 5.0
    );
    keySun.color.lerpColors(SUN_COLOR_COOL, SUN_COLOR_WARM, sunT);

    sunRimLight.position.set(
      -14.0 + currentX * 15.0,
      14.5 - currentY * 2.4,
      -16.0 + currentX * 6.0
    );

    // 4. Update A350 Flight Dynamics, Fans, Contrails, Wingtip Vortices & Strobes
    if (fanRotors.length > 0) {
      const spinRad = delta * (16.0 + currentScroll * 9.0);
      for (let i = 0; i < fanRotors.length; i++) {
        fanRotors[i].rotation.z += spinRad;
      }
    }

    if (preparedRig) {
      preparedRig.contrailUniforms.u_time.value = elapsedSec;
      preparedRig.contrailUniforms.u_turbulence.value = turbIntensity;
      preparedRig.vortexUniforms.u_time.value = elapsedSec;
      preparedRig.vortexUniforms.u_turbulence.value = turbIntensity;
    }

    if (navStrobes.length > 0) {
      for (let i = 0; i < navStrobes.length; i++) {
        const cycle = (elapsedSec + navStrobes[i].phaseOffset) % 1.85;
        const pulseA = cycle < 0.055 ? 1.0 : 0.0;
        const pulseB = cycle > 0.15 && cycle < 0.205 ? 0.78 : 0.0;
        navStrobes[i].sprite.material.opacity = Math.max(pulseA, pulseB) * 0.88;
      }
    }

    cloudBounce.intensity = 0.24 + airPocketBurst * 0.20;
    hemiLight.intensity = 0.35 + airPocketBurst * 0.05;

    aircraftRoot.rotation.x = BASE_ROTATION_X + turbPitch - currentScroll * 0.04;
    aircraftRoot.rotation.y = BASE_ROTATION_Y + turbYaw;
    aircraftRoot.rotation.z = BASE_ROTATION_Z + turbRoll - smoothVelX * 0.022 - currentScroll * 0.025;

    aircraftRoot.position.x = layout.basePosX;
    aircraftRoot.position.y = layout.basePosY + turbHeave + currentScroll * 1.75;
    aircraftRoot.position.z = -currentScroll * 2.2;

    if (isModelLoaded) {
      renderUnifiedFrame(elapsedSec);
    }
  };

  const startLoop = () => {
    if (!isLoopActive && !isDisposed && isVisible && isTabActive) {
      lastTime = performance.now();
      isLoopActive = true;
      renderer.setAnimationLoop(animate);
    }
  };

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
      if (isVisible) startLoop();
      else stopLoop();
    },
    { threshold: 0.01 }
  );
  intersectionObserver.observe(container);

  const onVisibilityChange = () => {
    isTabActive = !document.hidden;
    if (isTabActive) startLoop();
    else stopLoop();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    stopLoop();
    onContextLostFallback();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);

  startLoop();

  return () => {
    isDisposed = true;
    stopLoop();
    dracoLoader.dispose();
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    preparedRig?.paintMask.dispose();
    nubisClouds.dispose();
    disposeSceneResources(scene, pmremGenerator, skyEnv, [navGlowTex], renderer);
  };
}
