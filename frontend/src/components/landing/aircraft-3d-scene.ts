import * as THREE from "three";
import { wordmarkPaths } from "../ui/wordmark-paths";
import type { NubisVolumetricCloudSystem } from "./hero-nubis-clouds";

export interface AircraftLayout {
  camZ: number;
  camY: number;
  basePosX: number;
  basePosY: number;
}

export interface AviationLightingRig {
  keySun: THREE.DirectionalLight;
  sunRimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  cloudBounce: THREE.DirectionalLight;
}

export interface NavStrobeSprite {
  sprite: THREE.Sprite;
  phaseOffset: number;
}

export interface AircraftPreparedRig {
  paintMask: THREE.CanvasTexture;
  flex: (lift: number) => void;
  effectsGroup: THREE.Group;
  contrailUniforms: {
    u_time: { value: number };
    u_turbulence: { value: number };
    u_noiseTex: { value: THREE.DataTexture };
  };
  vortexUniforms: {
    u_time: { value: number };
    u_turbulence: { value: number };
    u_noiseTex: { value: THREE.DataTexture };
  };
}

/**
 * Generates a high-contrast Crisp High-Altitude Morning HDR sky-dome PMREM environment.
 * The pronounced zenith -> warm-ivory horizon -> cool cloud nadir contrast gives
 * the curved A350 clearcoat fuselage a crisp aviation horizon reflection stripe.
 */
export function createMorningSkyEnvironment(renderer: THREE.WebGLRenderer): {
  envMap: THREE.Texture;
  pmrem: THREE.PMREMGenerator;
} {
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(50, 32, 24);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      void main() {
        float y = vWorldPos.y;
        vec3 zenith     = vec3(0.12, 0.33, 0.65);
        vec3 midSky     = vec3(0.45, 0.68, 0.91);
        vec3 horizon    = vec3(1.06, 1.03, 0.98);
        vec3 cloudTop   = vec3(0.60, 0.71, 0.84);
        vec3 cloudNadir = vec3(0.18, 0.28, 0.42);

        vec3 col;
        if (y >= 0.0) {
          col = mix(horizon, midSky, smoothstep(0.0, 0.26, y));
          col = mix(col, zenith, smoothstep(0.24, 0.90, y));
        } else {
          col = mix(horizon, cloudTop, smoothstep(0.0, 0.12, -y));
          col = mix(col, cloudNadir, smoothstep(0.11, 0.72, -y));
        }

        float horizonBand = exp(-abs(y) * 19.0);
        col += vec3(0.32, 0.29, 0.24) * horizonBand;

        vec3 sunDir = normalize(vec3(0.64, 0.45, 0.52));
        float sunDot = max(dot(vWorldPos, sunDir), 0.0);
        col += vec3(4.3, 3.95, 3.35) * pow(sunDot, 56.0);
        col += vec3(0.70, 0.66, 0.58) * pow(sunDot, 7.0);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(domeMesh);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(envScene, 0.02).texture;

  domeGeo.dispose();
  domeMat.dispose();

  return { envMap, pmrem };
}

/**
 * Elevated air-to-air chase camera layout (27.5 degrees on desktop, 29 in portrait).
 * Seats the A350 cleanly in the morning sky corridor with comfortable margin during 3D orbit & turbulence.
 */
export function computeResponsiveLayout(w: number, h: number): AircraftLayout {
  const aspect = w / Math.max(h, 1);

  if (aspect >= 1.85) {
    return { camZ: 56.5, camY: 6.1, basePosX: -4.65, basePosY: 4.15 };
  }

  if (aspect >= 1.15) {
    const t = THREE.MathUtils.clamp((aspect - 1.15) / 0.7, 0, 1);
    const camZ = THREE.MathUtils.lerp(67.5, 56.5, t);
    const basePosX = THREE.MathUtils.lerp(-3.6, -4.65, t);
    const basePosY = THREE.MathUtils.lerp(3.3, 4.15, THREE.MathUtils.smoothstep(t, 0, 0.62));
    return { camZ, camY: 5.4 + 0.7 * t, basePosX, basePosY };
  }

  // Portrait / tablet & mobile viewports
  // Reserve horizontal clearance for the nose at the edge of a tablet orbit.
  const framingWidth = THREE.MathUtils.lerp(0.88, 1.15, THREE.MathUtils.smoothstep(aspect, 0.4, 0.78));
  const camZ = THREE.MathUtils.clamp(67.5 * framingWidth / Math.max(aspect, 0.34), 67.5, 174.0);
  const t = THREE.MathUtils.clamp((aspect - 0.36) / 0.79, 0, 1);
  const basePosX = THREE.MathUtils.lerp(-4.2, -3.6, t);
  const basePosY = THREE.MathUtils.lerp(10.8, 3.3, t);
  return { camZ, camY: 5.4, basePosX, basePosY };
}

/**
 * High-Altitude Morning lighting rig wired for real-time cursor Sunlight Sweep + cloud-pass ripples.
 */
export function createAviationLightingRig(
  scene: THREE.Scene,
  initialMobile: boolean
): AviationLightingRig {
  const hemiLight = new THREE.HemisphereLight(0xc2defc, 0x3e5778, 0.35);
  scene.add(hemiLight);

  const keySun = new THREE.DirectionalLight(0xfff5e4, 3.55);
  keySun.position.set(18, 16, 16);
  keySun.castShadow = true;
  const shadowMapDim = initialMobile ? 512 : 1024;
  keySun.shadow.mapSize.set(shadowMapDim, shadowMapDim);
  keySun.shadow.camera.near = 6;
  keySun.shadow.camera.far = 68;
  const shadowExtent = 14;
  keySun.shadow.camera.left = -shadowExtent;
  keySun.shadow.camera.right = shadowExtent;
  keySun.shadow.camera.top = shadowExtent;
  keySun.shadow.camera.bottom = -shadowExtent;
  keySun.shadow.bias = -0.0003;
  keySun.shadow.normalBias = 0.025;
  keySun.shadow.radius = initialMobile ? 1.5 : 2.0;
  scene.add(keySun);

  const sunRimLight = new THREE.DirectionalLight(0xfff7e8, 0.98);
  sunRimLight.position.set(-14, 14, -16);
  scene.add(sunRimLight);

  const cloudBounce = new THREE.DirectionalLight(0x93b2d4, 0.25);
  cloudBounce.position.set(-4, -16, 10);
  scene.add(cloudBounce);

  return { keySun, sunRimLight, hemiLight, cloudBounce };
}

/**
 * Generates a compact 64x64 radial glow texture shared across wingtip navigation lights & strobes.
 */
export function createNavGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
    grad.addColorStop(0.22, "rgba(255, 255, 255, 0.85)");
    grad.addColorStop(0.55, "rgba(255, 255, 255, 0.22)");
    grad.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const VAPOR_RIBBON_VERTEX_SHADER = `
  varying vec2 vUv;
  uniform float u_time;
  uniform float u_turbulence;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Aerodynamic wake ripple increases gently down the length of the vapor trail during turbulence
    float wakeAmp = pow(uv.y, 1.35) * (0.28 + u_turbulence * 0.95);
    pos.y += sin(uv.y * 8.5 - u_time * 9.5) * wakeAmp;
    pos.x += cos(uv.y * 6.2 - u_time * 7.8) * wakeAmp * 0.55;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CONTRAIL_FRAGMENT_SHADER = `
  varying vec2 vUv;

  uniform float u_time;
  uniform float u_turbulence;
  uniform sampler2D u_noiseTex;

  void main() {
    float along = vUv.y;
    float across = abs(vUv.x - 0.5) * 2.0;

    float halfWidth = mix(0.24, 0.95, pow(along, 0.72));
    float radial = 1.0 - smoothstep(0.0, halfWidth, across);
    radial = pow(radial, 1.7);

    float startFade = smoothstep(0.0, 0.14, along);
    float endFade = 1.0 - smoothstep(0.26, 1.0, along);

    vec2 nUv = vec2(vUv.x * 1.4, along * 2.6 - u_time * 1.55);
    vec4 n = texture2D(u_noiseTex, nUv);
    float wisp = mix(0.65, 1.18, n.r * 0.55 + n.b * 0.45);

    float alpha = radial * startFade * endFade * wisp * (0.22 + u_turbulence * 0.10);
    vec3 vaporColor = vec3(0.985, 0.992, 1.0);
    gl_FragColor = vec4(vaporColor, alpha);
  }
`;

const WINGTIP_VORTEX_FRAGMENT_SHADER = `
  varying vec2 vUv;

  uniform float u_time;
  uniform float u_turbulence;
  uniform sampler2D u_noiseTex;

  void main() {
    float along = vUv.y;
    float across = abs(vUv.x - 0.5) * 2.0;

    // Razor-fine condensation core expanding subtly behind each upturned sharklet wingtip
    float halfWidth = mix(0.18, 0.85, pow(along, 0.85));
    float radial = 1.0 - smoothstep(0.0, halfWidth, across);
    radial = pow(radial, 2.2);

    float startFade = smoothstep(0.0, 0.08, along);
    float endFade = 1.0 - smoothstep(0.18, 1.0, along);

    vec2 nUv = vec2(vUv.x * 1.2, along * 3.8 - u_time * 2.4);
    float n = texture2D(u_noiseTex, nUv).r;

    // Wingtip condensation brightens naturally during turbulent humid cloud pockets
    float alpha = radial * startFade * endFade * mix(0.55, 1.15, n) * (0.14 + u_turbulence * 0.24);
    gl_FragColor = vec4(vec3(0.99, 0.995, 1.0), alpha);
  }
`;

function createVaporRibbon(
  origin: THREE.Vector3,
  width: number,
  length: number,
  zOffset: number,
  material: THREE.ShaderMaterial
): THREE.Group {
  const group = new THREE.Group();
  group.position.copy(origin);

  const geo = new THREE.PlaneGeometry(width, length, 1, 10);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, zOffset);

  const ribbonH = new THREE.Mesh(geo, material);
  ribbonH.renderOrder = 3;

  const ribbonV = new THREE.Mesh(geo, material);
  ribbonV.rotation.z = Math.PI / 2;
  ribbonV.renderOrder = 3;

  group.add(ribbonH, ribbonV);
  return group;
}

type Weather = NubisVolumetricCloudSystem["weather"];

function makePaintMask() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 456;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width / 2124, canvas.height / 945);
  ctx.fillStyle = "white";
  for (const path of wordmarkPaths) ctx.fill(new Path2D(path), "evenodd");
  const mask = new THREE.CanvasTexture(canvas);
  mask.anisotropy = 8;
  return mask;
}

// Coordinates in the GLB skin primitives run aft (+X), up (+Y), and across (+Z).
// Project each side independently to keep the lettering readable from both sides.
const paintGLSL = `
  varying vec3 vSkin;
  uniform sampler2D uPaint;
  float wordmark(vec2 center, float width) {
    vec2 uv = (vSkin.xy - center) / vec2(width, width * 0.445);
    uv.x *= sign(vSkin.z);
    uv += 0.5;
    float mask = texture2D(uPaint, uv).a;
    return mask * step(0.0, min(uv.x, uv.y)) * step(max(uv.x, uv.y), 1.0);
  }
  vec3 paintAirframe(vec3 base) {
    vec3 navy = vec3(0.004, 0.018, 0.041);
    vec3 bronze = vec3(0.59, 0.32, 0.125);
    float span = abs(vSkin.z);
    float fin = smoothstep(4.2, 4.5, vSkin.y) * step(52.0, vSkin.x);
    float nacelle = step(11.9, span) * step(span, 12.5) * step(vSkin.y, -0.1)
                  * step(22.3, vSkin.x) * step(vSkin.x, 26.0);
    float side = smoothstep(1.0, 2.0, span) * (1.0 - smoothstep(3.1, 3.5, span));
    float stripe = abs(vSkin.y - (0.65 + 0.0015 * pow(max(vSkin.x - 28.0, 0.0), 2.0)));
    float aa = max(fwidth(stripe), 0.01);
    float trim = 1.0 - smoothstep(0.04, 0.04 + aa, stripe);
    base = mix(base, bronze, trim * side * smoothstep(2.8, 6.0, vSkin.x));
    base = mix(base, navy, max(fin, smoothstep(29.6, 29.9, span)));
    base = mix(base, navy, wordmark(vec2(12.1 + 0.51 * (vSkin.y - 3.36), 3.36), 4.15) * side);
    base = mix(base, navy, wordmark(vec2(24.12, -1.38), 2.4) * nacelle);
    return mix(base, vec3(1.0), fin * wordmark(vec2(62.0 + 0.43 * (vSkin.y - 8.3), 8.3), 4.0));
  }
`;

interface SharedAircraftMaterials {
  weather: Weather;
  paintMask: THREE.CanvasTexture;
  glass: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  fanUntextured: THREE.MeshStandardMaterial;
  fanTextured: Map<THREE.Texture, THREE.MeshStandardMaterial>;
  livery: Map<THREE.Texture | null, THREE.MeshPhysicalMaterial>;
}

function finishSurface(mat: THREE.MeshPhysicalMaterial, strength: number, weather: Weather, mask?: THREE.CanvasTexture): void {
  mat.customProgramCacheKey = () => `voya-graphite-rim-${strength}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWeather = { value: weather.map };
    shader.uniforms.uWind = { value: weather.wind };
    shader.uniforms.uFlightTime = weather.time;
    if (mask) {
      shader.uniforms.uPaint = { value: mask };
      shader.vertexShader = "varying vec3 vSkin;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\n vSkin = position;"
      );
      shader.fragmentShader = paintGLSL + shader.fragmentShader
        .replace("#include <map_fragment>", `#include <map_fragment>
          diffuseColor.rgb = paintAirframe(diffuseColor.rgb);`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          roughnessFactor += 0.018 * sin(vSkin.x * 4.7 + vSkin.y * 1.8);
          float intake = step(7.8, abs(vSkin.z)) * step(abs(vSkin.z), 12.1)
                       * step(vSkin.y, 0.15) * step(22.0, vSkin.x) * step(vSkin.x, 22.62);
          roughnessFactor = mix(roughnessFactor, 0.19, intake);`)
        .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
          metalnessFactor = mix(metalnessFactor, 0.84, intake);`);
    }
    // Project the reflection vector onto the same wind-advected weather map as the cloud march.
    shader.fragmentShader = `
      uniform sampler2D uWeather;
      uniform vec3 uWind;
      uniform float uFlightTime;
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec3 reflected = reflect(-normalize(vViewPosition), normal) * mat3(viewMatrix);
      vec3 worldPoint = cameraPosition - vViewPosition * mat3(viewMatrix);
      float dist = clamp((worldPoint.y + 12.0) / max(-reflected.y, 0.1), 0.0, 145.0);
      vec2 uvSky = (worldPoint.xz + reflected.xz * dist + uWind.xz * uFlightTime) * 0.0036 + vec2(0.14, 0.38);
      float bank = smoothstep(0.24, 0.69, texture2D(uWeather, uvSky).r);
      float grazing = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
      outgoingLight += vec3(0.82, 0.91, 1.0) * bank * smoothstep(0.0, 0.26, -reflected.y)
                     * (0.025 + 0.24 * grazing) * (1.0 - roughnessFactor);
      #include <opaque_fragment>
    `);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <tonemapping_fragment>",
      `
      float voyaNdotV = clamp(abs(dot(normalize(geometryNormal), normalize(geometryViewDir))), 0.0, 1.0);
      float voyaRim = pow(1.0 - voyaNdotV, 2.75);
      // Photographic dark-graphite grazing contour sharpens the white airframe against bright clouds
      gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.16, 0.21, 0.29), voyaRim * ${strength.toFixed(2)});
      #include <tonemapping_fragment>
      `
    );
  };
}

function createMaterialCache(weather: Weather, paintMask: THREE.CanvasTexture): SharedAircraftMaterials {
  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fb,
    metalness: 0.94,
    roughness: 0.13,
    clearcoat: 0.72,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.38,
    side: THREE.FrontSide,
  });
  finishSurface(chrome, 0.55, weather);
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x061323,
    metalness: 0.28,
    roughness: 0.105,
    clearcoat: 0.94,
    clearcoatRoughness: 0.065,
    reflectivity: 0.66,
    envMapIntensity: 0.62,
  });
  finishSurface(glass, 0.32, weather);

  return {
    weather,
    paintMask,
    glass,
    chrome,
    fanUntextured: new THREE.MeshStandardMaterial({
      color: 0x1b2636,
      metalness: 0.88,
      roughness: 0.28,
      envMapIntensity: 0.9,
      side: THREE.DoubleSide,
    }),
    fanTextured: new Map(),
    livery: new Map(),
  };
}

function resolveSharedMaterial(
  origMat: THREE.Material,
  nameLower: string,
  isGlassPart: boolean,
  cache: SharedAircraftMaterials
): THREE.Material {
  const matName = (origMat.name || "").toLowerCase();
  const matWithMap = origMat as THREE.Material & { map?: THREE.Texture | null };
  const mapTex = matWithMap.map ?? null;

  if (isGlassPart || matName.includes("material.002") || matName.includes("material.007")) {
    return cache.glass;
  }

  if (
    !mapTex &&
    (nameLower.includes("chrome") || nameLower.includes("slat") || nameLower.includes("sensor"))
  ) {
    return cache.chrome;
  }

  if (nameLower.includes("fan") || nameLower.includes("cone")) {
    if (!mapTex) return cache.fanUntextured;
    let mat = cache.fanTextured.get(mapTex);
    if (!mat) {
      mapTex.colorSpace = THREE.SRGBColorSpace;
      mapTex.anisotropy = 8;
      mapTex.needsUpdate = true;
      mat = new THREE.MeshStandardMaterial({
        map: mapTex,
        color: 0xd8e1ec,
        metalness: 0.55,
        roughness: 0.28,
        envMapIntensity: 0.95,
        side: nameLower.includes("fan") ? THREE.DoubleSide : THREE.FrontSide,
      });
      cache.fanTextured.set(mapTex, mat);
    }
    return mat;
  }

  let liveryMat = cache.livery.get(mapTex);
  if (!liveryMat) {
    if (mapTex) {
      mapTex.colorSpace = THREE.SRGBColorSpace;
      mapTex.minFilter = THREE.LinearMipmapLinearFilter;
      mapTex.magFilter = THREE.LinearFilter;
      mapTex.generateMipmaps = true;
      mapTex.anisotropy = 16;
      mapTex.needsUpdate = true;
    }
    liveryMat = new THREE.MeshPhysicalMaterial({
      map: mapTex,
      color: mapTex ? 0xffffff : 0xf4f7fb,
      roughness: 0.32,
      metalness: 0.035,
      clearcoat: 0.57,
      clearcoatRoughness: 0.19,
      reflectivity: 0.61,
      envMapIntensity: 1.02,
      side: THREE.FrontSide,
    });
    finishSurface(liveryMat, 0.72, cache.weather, cache.paintMask);
    cache.livery.set(mapTex, liveryMat);
  }
  return liveryMat;
}

function addWingtipEffects(
  lampMesh: THREE.Mesh,
  navColorHex: number,
  navGlowTex: THREE.CanvasTexture,
  effectsGroup: THREE.Group,
  navStrobes: NavStrobeSprite[],
  phaseOffset: number,
  vortexMat: THREE.ShaderMaterial
): void {
  lampMesh.geometry.computeBoundingBox();
  const bbox = lampMesh.geometry.boundingBox;
  if (!bbox) return;

  // Convert local lamp bbox center into model-local coordinates so effects sit cleanly inside effectsGroup
  const tipLocal = bbox.getCenter(new THREE.Vector3());
  lampMesh.updateMatrix();
  tipLocal.applyMatrix4(lampMesh.matrix);

  const navMat = new THREE.SpriteMaterial({
    map: navGlowTex,
    color: navColorHex,
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const navSprite = new THREE.Sprite(navMat);
  navSprite.position.copy(tipLocal);
  navSprite.scale.setScalar(0.94);
  navSprite.renderOrder = 5;
  effectsGroup.add(navSprite);

  const strobeMat = new THREE.SpriteMaterial({
    map: navGlowTex,
    color: 0xfffdf8,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const strobeSprite = new THREE.Sprite(strobeMat);
  strobeSprite.position.copy(tipLocal);
  strobeSprite.scale.setScalar(1.85);
  strobeSprite.renderOrder = 6;
  effectsGroup.add(strobeSprite);
  navStrobes.push({ sprite: strobeSprite, phaseOffset });

  // Delicate aerodynamic sharklet wingtip vortex thread
  effectsGroup.add(createVaporRibbon(tipLocal, 1.35, 34.0, 17.5, vortexMat));
}

export function prepareAircraftModel(
  model: THREE.Group,
  fanRotors: THREE.Mesh[],
  navStrobes: NavStrobeSprite[],
  navGlowTex: THREE.CanvasTexture,
  noiseTexture: THREE.DataTexture,
  weather: Weather
): AircraftPreparedRig {
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  model.position.sub(center);

  const maxDimension = Math.max(size.x, size.y, size.z);
  model.scale.setScalar(27.2 / maxDimension);

  const paintMask = makePaintMask();
  const materialCache = createMaterialCache(weather, paintMask);
  const discardedOriginals = new Set<THREE.Material>();
  const engineAnchorPositions: THREE.Vector3[] = [];
  const flexible: THREE.Mesh[] = [];
  const followers: { part: THREE.Object3D; y: number; weight: number }[] = [];
  const bend = (span: number) => THREE.MathUtils.clamp((span - 3.1) / 27.6, 0, 1) ** 2;
  const engineWeight = bend(10.37);
  function follow(part: THREE.Object3D, weight: number) {
    followers.push({ part, y: part.position.y, weight });
  }

  // Relative morph targets deform both the beauty and depth passes. Keep
  // the nacelle rigid and give the fan, spinner and wake the same displacement.
  function rigWing(mesh: THREE.Mesh) {
    const geo = mesh.geometry;
    const pos = geo.getAttribute("position");
    const normals = geo.getAttribute("normal");
    const delta = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const span = Math.abs(pos.getZ(i));
      if (x < 20 || x > 48 || span <= 3.1) continue;
      const engine = x < 30.1 && span > 7.5 && span < 12.3 && pos.getY(i) < 0.2;
      delta[i * 3 + 1] = engine ? engineWeight : bend(span);
      // Round only the outer nacelle. Preserve the inlet bevel and the fan duct.
      if (engine && normals && x > 22.45 && x < 25.85) {
        const y = pos.getY(i) + 1.44;
        const z = pos.getZ(i) - Math.sign(pos.getZ(i)) * 10.37;
        const radius = Math.hypot(y, z);
        const nx = normals.getX(i);
        if (radius > 1.72 && y * normals.getY(i) + z * normals.getZ(i) > 1.4) {
          const scale = Math.sqrt(Math.max(0, 1 - nx * nx)) / radius;
          normals.setXYZ(i, nx, y * scale, z * scale);
        }
      }
    }
    geo.morphTargetsRelative = true;
    geo.morphAttributes.position = [new THREE.BufferAttribute(delta, 3)];
    mesh.updateMorphTargets();
    flexible.push(mesh);
  }

  // Transparent airframe effects live in a dedicated group hidden during the depth pre-pass
  const effectsGroup = new THREE.Group();
  // Attach after traversal so vapor ribbons keep their own shader materials.

  const contrailUniforms = {
    u_time: { value: 0 },
    u_turbulence: { value: 0.25 },
    u_noiseTex: { value: noiseTexture },
  };
  const contrailMat = new THREE.ShaderMaterial({
    vertexShader: VAPOR_RIBBON_VERTEX_SHADER,
    fragmentShader: CONTRAIL_FRAGMENT_SHADER,
    uniforms: contrailUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const vortexUniforms = {
    u_time: { value: 0 },
    u_turbulence: { value: 0.25 },
    u_noiseTex: { value: noiseTexture },
  };
  const vortexMat = new THREE.ShaderMaterial({
    vertexShader: VAPOR_RIBBON_VERTEX_SHADER,
    fragmentShader: WINGTIP_VORTEX_FRAGMENT_SHADER,
    uniforms: vortexUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  model.traverse((child) => {
    const nameLower = (child.name || "").toLowerCase();

    if (
      nameLower.includes("gear") ||
      nameLower.includes("reverser") ||
      nameLower.includes("wing.text") ||
      nameLower.includes("hemi") ||
      nameLower.includes("airframe_details")
    ) {
      child.visible = false;
      return;
    }

    if (child instanceof THREE.Mesh) {
      // GLTFLoader sanitizes periods in node names. Use the original lamp identifier.
      const source = String(child.userData.name || child.name).toLowerCase().replaceAll(".", "");
      const isGlassPart = source.includes("windshield") || source.includes("cabinwindows");
      const wingLamp = source.includes("winglamp");
      if (wingLamp) follow(child, 1);
      if (/^(fuselage_skin|wings_skin|engine_chrome)/.test(nameLower)) rigWing(child);

      child.castShadow = !isGlassPart && !wingLamp;
      child.receiveShadow = !wingLamp;
      child.renderOrder = 1;

      if (source.includes("leftwinglamp")) {
        addWingtipEffects(child, 0xff4d4f, navGlowTex, effectsGroup, navStrobes, 0.0, vortexMat);
      } else if (source.includes("rightwinglamp")) {
        addWingtipEffects(child, 0x22d37a, navGlowTex, effectsGroup, navStrobes, 0.04, vortexMat);
      }

      if (nameLower === "cone_eng1" || nameLower === "cone_eng2") {
        engineAnchorPositions.push(child.position.clone());
      }

      if (
        nameLower.includes("fan_eng") ||
        nameLower.includes("fan2_eng") ||
        nameLower.includes("cone_eng")
      ) {
        fanRotors.push(child);
        follow(child, engineWeight);
      }

      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        const upgraded = mats.map((m) => {
          const next = resolveSharedMaterial(m, nameLower, isGlassPart, materialCache);
          if (next !== m) discardedOriginals.add(m);
          return next;
        });
        child.material = Array.isArray(child.material) ? upgraded : upgraded[0];
      }
    }
  });

  for (const part of effectsGroup.children) follow(part, 1);
  model.add(effectsGroup);
  const usedMaterials = new Set<THREE.Material>();
  model.traverse((child) => {
    if (child instanceof THREE.Mesh && child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => usedMaterials.add(m));
    }
  });

  const liveTextures = collectMaterialTextures(usedMaterials);
  discardedOriginals.forEach((m) => {
    disposeMaterialTextures(m, liveTextures);
    m.dispose();
  });

  const cachedMaterials: THREE.Material[] = [
    materialCache.glass,
    materialCache.chrome,
    materialCache.fanUntextured,
    ...materialCache.fanTextured.values(),
    ...materialCache.livery.values(),
  ];
  cachedMaterials.forEach((m) => {
    if (!usedMaterials.has(m)) {
      disposeMaterialTextures(m, liveTextures);
      m.dispose();
    }
  });

  if (engineAnchorPositions.length === 0) {
    contrailMat.dispose();
  }
  if (effectsGroup.children.length === 0) {
    vortexMat.dispose();
  }

  for (const pos of engineAnchorPositions) {
    const wake = createVaporRibbon(pos, 3.0, 42.0, 26.5, contrailMat);
    effectsGroup.add(wake);
    follow(wake, engineWeight);
  }

  const flex = (lift: number) => {
    for (const mesh of flexible) {
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = lift;
    }
    for (const { part, y, weight } of followers) part.position.y = y + lift * weight;
  };
  return { effectsGroup, contrailUniforms, vortexUniforms, flex, paintMask };
}

const TEXTURE_SLOTS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "emissiveMap",
  "aoMap",
  "bumpMap",
  "alphaMap",
] as const;

function collectMaterialTextures(materials: Iterable<THREE.Material>): Set<THREE.Texture> {
  const textures = new Set<THREE.Texture>();
  for (const mat of materials) {
    const record = mat as unknown as Record<string, unknown>;
    for (const slot of TEXTURE_SLOTS) {
      const tex = record[slot];
      if (tex instanceof THREE.Texture) {
        textures.add(tex);
      }
    }
  }
  return textures;
}

function disposeMaterialTextures(
  mat: THREE.Material,
  skipTextures: Set<THREE.Texture>,
  disposedTextures?: Set<THREE.Texture>
): void {
  const record = mat as unknown as Record<string, unknown>;
  for (const slot of TEXTURE_SLOTS) {
    const tex = record[slot];
    if (tex instanceof THREE.Texture && !skipTextures.has(tex)) {
      if (disposedTextures) {
        disposedTextures.add(tex);
      } else {
        tex.dispose();
      }
    }
  }
}

export function disposeObject3D(
  root: THREE.Object3D,
  extraTextures: THREE.Texture[] = []
): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>(extraTextures);
  const emptySkip = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Light) {
      if (
        obj instanceof THREE.DirectionalLight ||
        obj instanceof THREE.SpotLight ||
        obj instanceof THREE.PointLight
      ) {
        obj.shadow?.map?.dispose();
      }
      obj.dispose();
      return;
    }

    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      if (obj instanceof THREE.Mesh && obj.geometry && !disposedGeometries.has(obj.geometry)) {
        disposedGeometries.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (!disposedMaterials.has(m)) {
            disposedMaterials.add(m);
            disposeMaterialTextures(m, emptySkip, disposedTextures);
            m.dispose();
          }
        });
      }
    }
  });

  disposedTextures.forEach((tex) => tex.dispose());
}

export function disposeSceneResources(
  scene: THREE.Scene,
  pmremGenerator: THREE.PMREMGenerator,
  skyEnv: THREE.Texture,
  extraTextures: THREE.Texture[],
  renderer: THREE.WebGLRenderer
): void {
  pmremGenerator.dispose();
  skyEnv.dispose();
  disposeObject3D(scene, extraTextures);
  renderer.dispose();
}
