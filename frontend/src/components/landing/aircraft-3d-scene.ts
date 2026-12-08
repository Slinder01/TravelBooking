import * as THREE from "three";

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
 * Elevated air-to-air chase camera layout (fov = 29).
 * Seats the A350 cleanly in the morning sky corridor with comfortable margin during 3D orbit & turbulence.
 */
export function computeResponsiveLayout(w: number, h: number): AircraftLayout {
  const aspect = w / Math.max(h, 1);

  if (aspect >= 1.85) {
    return { camZ: 56.5, camY: 5.5, basePosX: -4.2, basePosY: 3.1 };
  }

  if (aspect >= 1.15) {
    const t = THREE.MathUtils.clamp((aspect - 1.15) / 0.7, 0, 1);
    const camZ = THREE.MathUtils.lerp(67.5, 56.5, t);
    const basePosX = THREE.MathUtils.lerp(-3.6, -4.2, t);
    const basePosY = THREE.MathUtils.lerp(3.3, 3.1, t);
    return { camZ, camY: 5.5, basePosX, basePosY };
  }

  // Portrait / tablet & mobile viewports
  const camZ = THREE.MathUtils.clamp(68.5 * (0.88 / Math.max(aspect, 0.34)), 68.5, 174.0);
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

interface SharedAircraftMaterials {
  glass: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  fanUntextured: THREE.MeshStandardMaterial;
  fanTextured: Map<THREE.Texture, THREE.MeshStandardMaterial>;
  livery: Map<THREE.Texture | null, THREE.MeshPhysicalMaterial>;
}

function applyGraphiteFresnelRim(mat: THREE.MeshPhysicalMaterial, strength: number): void {
  mat.customProgramCacheKey = () => `voya-graphite-rim-${strength}`;
  mat.onBeforeCompile = (shader) => {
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

function createMaterialCache(): SharedAircraftMaterials {
  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fb,
    metalness: 0.94,
    roughness: 0.13,
    clearcoat: 0.72,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.38,
    side: THREE.FrontSide,
  });
  applyGraphiteFresnelRim(chrome, 0.55);

  return {
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x050b16,
      metalness: 0.94,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 1.45,
      transparent: true,
      opacity: 0.96,
      side: THREE.FrontSide,
    }),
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
      roughness: 0.24,
      metalness: 0.06,
      clearcoat: 0.78,
      clearcoatRoughness: 0.12,
      reflectivity: 0.92,
      envMapIntensity: 1.02,
      side: THREE.FrontSide,
    });
    applyGraphiteFresnelRim(liveryMat, 0.72);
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
  const tipLocal = bbox.getCenter(new THREE.Vector3()).add(lampMesh.position);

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
  navSprite.scale.setScalar(2.1);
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
  strobeSprite.scale.setScalar(3.6);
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
  noiseTexture: THREE.DataTexture
): AircraftPreparedRig {
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  model.position.sub(center);

  const maxDimension = Math.max(size.x, size.y, size.z);
  model.scale.setScalar(27.2 / maxDimension);

  const materialCache = createMaterialCache();
  const discardedOriginals = new Set<THREE.Material>();
  const engineAnchorPositions: THREE.Vector3[] = [];

  // Transparent airframe effects live in a dedicated group hidden during the depth pre-pass
  const effectsGroup = new THREE.Group();
  model.add(effectsGroup);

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
    if (child === effectsGroup || child.parent === effectsGroup) return;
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
      const isGlassPart =
        nameLower.includes("windshield") || nameLower.includes("cabin.windows");
      const isLampPart =
        nameLower.includes("left.wing.lamp") || nameLower.includes("right.wing.lamp");

      child.castShadow = !isGlassPart && !isLampPart;
      child.receiveShadow = !isLampPart;
      child.renderOrder = 1;

      if (nameLower.includes("left.wing.lamp")) {
        addWingtipEffects(child, 0xff4d4f, navGlowTex, effectsGroup, navStrobes, 0.0, vortexMat);
      } else if (nameLower.includes("right.wing.lamp")) {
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
  if (!effectsGroup.children.some((c) => c instanceof THREE.Mesh && c.material === vortexMat)) {
    vortexMat.dispose();
  }

  for (const pos of engineAnchorPositions) {
    effectsGroup.add(createVaporRibbon(pos, 3.0, 42.0, 26.5, contrailMat));
  }

  return { effectsGroup, contrailUniforms, vortexUniforms };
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
