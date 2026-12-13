import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import {
  NETWORK_CORRIDORS,
  SUPPORTED_GATEWAYS,
  type SupportedGateway,
} from "@/lib/world-coastlines";
import { createMorningSkyEnvironment, disposeObject3D } from "./aircraft-3d-scene";

export interface ProjectedPin {
  iataCode: string;
  x: number;
  y: number;
  visible: boolean;
  depth: number;
}

export interface EarthGlobeController {
  focusGateway: (iataCode: string) => void;
  setActiveGateway: (iataCode: string) => void;
  dispose: () => void;
}

const GLOBE_RADIUS = 1.62;
const CLOUD_RADIUS = GLOBE_RADIUS * 1.013;
const UP_VEC = new THREE.Vector3(0, 1, 0);
const SUN_DIR = new THREE.Vector3(0.68, 0.44, 0.58).normalize();

function latLngToVec3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (lng + 180) * (Math.PI / 180);
  const theta = (90 - lat) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function targetRotationForLatLng(lat: number, lng: number): { rotX: number; rotY: number } {
  const v = latLngToVec3(lat, lng, 1);
  const rotY = Math.atan2(-v.x, v.z);
  const rotX = THREE.MathUtils.clamp(((lat * Math.PI) / 180) * 0.66, -0.52, 0.66);
  return { rotX, rotY };
}

function buildArcCurve(from: SupportedGateway, to: SupportedGateway): THREE.CatmullRomCurve3 {
  const baseR = CLOUD_RADIUS + 0.008;
  const start = latLngToVec3(from.lat, from.lng, baseR);
  const end = latLngToVec3(to.lat, to.lng, baseR);
  const chord = start.distanceTo(end);
  const maxLift = Math.min(0.26, Math.max(0.06, chord * 0.125));

  const points: THREE.Vector3[] = [];
  const steps = 48;
  const aUnit = start.clone().normalize();
  const bUnit = end.clone().normalize();
  const omega = Math.acos(THREE.MathUtils.clamp(aUnit.dot(bUnit), -1, 1));
  const sinOmega = Math.sin(omega);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let dir: THREE.Vector3;
    if (sinOmega < 1e-4) {
      dir = aUnit.clone().lerp(bUnit, t).normalize();
    } else {
      const s0 = Math.sin((1 - t) * omega) / sinOmega;
      const s1 = Math.sin(t * omega) / sinOmega;
      dir = aUnit.clone().multiplyScalar(s0).add(bUnit.clone().multiplyScalar(s1)).normalize();
    }
    const lift = Math.sin(t * Math.PI) * maxLift;
    points.push(dir.multiplyScalar(baseR + lift));
  }

  return new THREE.CatmullRomCurve3(points);
}

const EARTH_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying vec3 vTangentWorld;
  varying vec3 vBitangentWorld;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;

    mat3 normalMat = mat3(modelMatrix);
    vec3 N = normalize(normalMat * normal);
    // Analytic spherical tangent along increasing longitude for clean tangent-space normal relief
    vec3 localTangent = normalize(vec3(-position.z, 0.0, position.x) + vec3(0.0001, 0.0, 0.0));
    vec3 T = normalize(normalMat * localTangent);
    T = normalize(T - N * dot(T, N));
    vec3 B = normalize(cross(N, T));

    vNormalWorld = N;
    vTangentWorld = T;
    vBitangentWorld = B;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const EARTH_FRAGMENT_SHADER = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNormalMap;
  uniform sampler2D uRoughnessMap;
  uniform sampler2D uCloudsMap;
  uniform vec3 uSunDir;
  uniform float uCloudOffset;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying vec3 vTangentWorld;
  varying vec3 vBitangentWorld;

  void main() {
    vec3 Ngeom = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Sample satellite albedo (convert from sRGB to linear for physically grounded lighting)
    vec3 albedo = pow(texture2D(uDayMap, vUv).rgb, vec3(2.2));

    // Roughness map: water ~0.47, land ~0.91 -> extract clean water mask
    float roughSample = texture2D(uRoughnessMap, vUv).r;
    float waterMask = clamp((0.88 - roughSample) / 0.42, 0.0, 1.0);

    // Perturb terrain normal using satellite normal map (stronger over mountains, calm over oceans)
    vec3 nMap = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
    float reliefStrength = mix(0.85, 0.08, waterMask);
    vec3 N = normalize(
      Ngeom +
      (vTangentWorld * nMap.x + vBitangentWorld * nMap.y) * reliefStrength
    );

    // Sculptural daylight illumination with cool cobalt-sky fill on the shadow hemisphere
    float ndotl = dot(N, L);
    float diffuse = smoothstep(-0.22, 0.92, ndotl);
    float geomLit = smoothstep(-0.28, 0.72, dot(Ngeom, L));

    // Subtle warm sunlit albedo + luminous cobalt-slate daylight shadow (matches hero sky)
    vec3 dayTint = vec3(1.06, 1.03, 0.99);
    vec3 shadowTint = vec3(0.24, 0.40, 0.62);
    vec3 litSurface = albedo * mix(shadowTint, dayTint, diffuse * 0.84 + 0.16);

    // Subtle warm golden-terracotta grazing glow right across the solar terminator
    float terminatorArg = (dot(Ngeom, L) + 0.02) * 3.8;
    float terminator = exp(-(terminatorArg * terminatorArg));
    litSurface += albedo * vec3(0.22, 0.12, 0.07) * terminator * (1.0 - waterMask * 0.5);

    // Real-time synchronized cloud drop shadows cast onto continents and oceans
    vec2 cloudShadowUv = vec2(fract(vUv.x - uCloudOffset - 0.0038), clamp(vUv.y - 0.0022, 0.001, 0.999));
    float cloudShadow = texture2D(uCloudsMap, cloudShadowUv).r;
    litSurface *= 1.0 - cloudShadow * 0.24 * geomLit;

    // Physically calibrated ocean sun reflection (satin morning glint + Fresnel sky mirror)
    vec3 H = normalize(L + V);
    float ndoth = max(dot(N, H), 0.0);
    float fresnel = pow(1.0 - clamp(dot(Ngeom, V), 0.0, 1.0), 3.4);

    float broadGlint = pow(ndoth, 24.0) * 0.28;
    float tightGlint = pow(ndoth, 96.0) * 0.20;
    vec3 oceanSpec = vec3(1.0, 0.97, 0.92) * (broadGlint + tightGlint) * waterMask * geomLit;
    vec3 skyReflect = vec3(0.54, 0.76, 0.96) * fresnel * waterMask * (0.28 + 0.22 * geomLit);
    litSurface += oceanSpec + skyReflect;

    // Rayleigh aerial perspective across the curved planet limb
    float limbScatter = pow(1.0 - clamp(dot(Ngeom, V), 0.0, 1.0), 2.5);
    vec3 atmoColor = mix(vec3(0.36, 0.63, 0.92), vec3(0.76, 0.90, 1.0), geomLit);
    litSurface = mix(litSurface, atmoColor, limbScatter * (0.48 + 0.24 * geomLit));

    // Gentle morning-sky lift so deep ocean shadows stay airy on the hero's pale sky canvas
    litSurface = mix(litSurface, litSurface + vec3(0.02, 0.045, 0.08), 0.65);

    gl_FragColor = vec4(litSurface, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CLOUDS_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CLOUDS_FRAGMENT_SHADER = `
  uniform sampler2D uCloudsMap;
  uniform vec3 uSunDir;
  uniform float uCloudOffset;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vec2 uv = vec2(fract(vUv.x - uCloudOffset), vUv.y);
    float density = texture2D(uCloudsMap, uv).r;
    if (density < 0.03) discard;

    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float lit = smoothstep(-0.25, 0.78, dot(N, L));
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float edgeFade = smoothstep(0.04, 0.28, ndotv);

    // Warm sunlit ivory cloud tops transitioning to cool morning-blue undersides
    vec3 cloudLight = vec3(1.0, 0.995, 0.985);
    vec3 cloudShade = vec3(0.58, 0.73, 0.90);
    vec3 col = mix(cloudShade, cloudLight, lit * 0.85 + 0.15);

    float alpha = smoothstep(0.04, 0.88, density) * 0.86 * edgeFade;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CORRIDOR_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORRIDOR_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform vec3 uPulseColor;
  uniform float uOpacity;
  uniform float uReveal;
  uniform float uPulsePos;
  uniform float uDirection;
  uniform float uActive;

  varying vec2 vUv;

  void main() {
    // Orient t so 0 = active departure gateway, 1 = destination gateway
    float t = uDirection > 0.0 ? vUv.x : (1.0 - vUv.x);

    // Smooth animated draw-out reveal when selecting a gateway
    float revealMask = 1.0 - smoothstep(uReveal - 0.07, uReveal + 0.02, t);
    // Clean tapered takeoff and touchdown ends (no blunt geometry stubs)
    float endTaper = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.94, 1.0, t));

    // Traveling luminous aerodynamic stream pulse on active corridors
    float distToPulse = abs(t - uPulsePos);
    float pulseArg = distToPulse * 11.5;
    float pulse = exp(-(pulseArg * pulseArg)) * uActive;
    float trail = smoothstep(uPulsePos - 0.22, uPulsePos, t) * step(t, uPulsePos) * 0.35 * uActive;

    vec3 col = mix(uColor, uPulseColor, clamp(pulse * 0.85 + trail, 0.0, 1.0));
    float alpha = (uOpacity + pulse * 0.45) * endTaper * revealMask;

    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
  }
`;

export function createEarthGlobeEngine(options: {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  initialGateway: string;
  onSelectGateway: (iataCode: string) => void;
  onHoverGateway?: (iataCode: string | null) => void;
  onProjectPins: (pins: ProjectedPin[]) => void;
  onReady?: () => void;
}): EarthGlobeController {
  const {
    canvas,
    container,
    initialGateway,
    onSelectGateway,
    onHoverGateway,
    onProjectPins,
    onReady,
  } = options;

  let isDisposed = false;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.set(0, 0.02, 6.05);
  camera.lookAt(0, 0, 0);

  // Share the exact morning sky-dome HDR PMREM from the A350 hero (illuminates the miniature A350 & beacons)
  const { envMap, pmrem } = createMorningSkyEnvironment(renderer);
  scene.environment = envMap;

  const hemiLight = new THREE.HemisphereLight(0xdceeff, 0x89a9c7, 1.45);
  scene.add(hemiLight);

  const keySun = new THREE.DirectionalLight(0xfff7ea, 2.35);
  keySun.position.copy(SUN_DIR).multiplyScalar(7);
  scene.add(keySun);

  const skyRim = new THREE.DirectionalLight(0x96c4ee, 0.85);
  skyRim.position.set(-5.2, 1.6, -3.2);
  scene.add(skyRim);

  // Root globe group
  const globeGroup = new THREE.Group();
  globeGroup.rotation.order = "XYZ";
  scene.add(globeGroup);

  // Load local 2K NASA / Solar System Scope satellite PBR maps (.webp, ~688 KB total)
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const loadingManager = new THREE.LoadingManager();
  let texturesLoaded = false;

  loadingManager.onLoad = () => {
    texturesLoaded = true;
    if (!isDisposed) onReady?.();
  };

  const texLoader = new THREE.TextureLoader(loadingManager);
  const dayMap = texLoader.load("/textures/earth/earth-day-2k.webp");
  dayMap.anisotropy = maxAniso;
  dayMap.wrapS = THREE.RepeatWrapping;

  const normalMap = texLoader.load("/textures/earth/earth-normal-2k.webp");
  normalMap.anisotropy = Math.min(4, maxAniso);
  normalMap.wrapS = THREE.RepeatWrapping;

  const roughnessMap = texLoader.load("/textures/earth/earth-roughness-2k.webp");
  roughnessMap.anisotropy = Math.min(4, maxAniso);
  roughnessMap.wrapS = THREE.RepeatWrapping;

  const cloudsAlphaMap = texLoader.load("/textures/earth/earth-clouds-2k.webp");
  cloudsAlphaMap.anisotropy = Math.min(4, maxAniso);
  cloudsAlphaMap.wrapS = THREE.RepeatWrapping;

  const sharedCloudOffset = { value: 0.0 };

  // 1. Custom Orbital Daylight Earth Surface Shader (normal relief + ocean glint + synchronized cloud shadows + Rayleigh aerial perspective)
  const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 72, 48);
  const earthMat = new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: dayMap },
      uNormalMap: { value: normalMap },
      uRoughnessMap: { value: roughnessMap },
      uCloudsMap: { value: cloudsAlphaMap },
      uSunDir: { value: SUN_DIR.clone() },
      uCloudOffset: sharedCloudOffset,
    },
    vertexShader: EARTH_VERTEX_SHADER,
    fragmentShader: EARTH_FRAGMENT_SHADER,
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  globeGroup.add(earthMesh);

  // 2. Custom Drifting Cloud Layer Shader (warm sunlit tops + cool morning-blue undersides, locked to surface cloud shadows)
  const cloudsGeo = new THREE.SphereGeometry(CLOUD_RADIUS, 64, 40);
  const cloudsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uCloudsMap: { value: cloudsAlphaMap },
      uSunDir: { value: SUN_DIR.clone() },
      uCloudOffset: sharedCloudOffset,
    },
    vertexShader: CLOUDS_VERTEX_SHADER,
    fragmentShader: CLOUDS_FRAGMENT_SHADER,
  });
  const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
  cloudsMesh.renderOrder = 1;
  globeGroup.add(cloudsMesh);

  // 3. Sun-Aware Feathery Rayleigh Atmospheric Halo (fades seamlessly to 0 at outer boundary)
  const haloGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.115, 64, 40);
  const haloMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: SUN_DIR.clone() },
      uSunHaloColor: { value: new THREE.Color(0x9acbf5) },
      uCoolHaloColor: { value: new THREE.Color(0x5c94cf) },
    },
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDirWorld = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSunHaloColor;
      uniform vec3 uCoolHaloColor;
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(vViewDirWorld);
        float glow = pow(clamp(-dot(N, V), 0.0, 1.0), 3.8);
        float sunBias = smoothstep(-0.35, 0.75, dot(N, normalize(uSunDir)));
        vec3 col = mix(uCoolHaloColor, uSunHaloColor, sunBias);
        gl_FragColor = vec4(col, glow * (0.30 + sunBias * 0.24));
      }
    `,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  scene.add(haloMesh);

  // 4. Sleek Flush Aviation Surface Beacons
  const beaconCoreGeo = new THREE.SphereGeometry(0.016, 16, 12);
  const beaconRingGeo = new THREE.RingGeometry(0.021, 0.034, 28);
  beaconRingGeo.rotateX(-Math.PI / 2);
  const pulseRingGeo = new THREE.RingGeometry(0.028, 0.042, 32);
  pulseRingGeo.rotateX(-Math.PI / 2);
  const hitGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  interface PinNodes {
    gateway: SupportedGateway;
    localPos: THREE.Vector3;
    localNormal: THREE.Vector3;
    head: THREE.Mesh;
    headMat: THREE.MeshStandardMaterial;
    collarMat: THREE.MeshBasicMaterial;
    pulseRing: THREE.Mesh;
    pulseMat: THREE.MeshBasicMaterial;
  }

  const pinList: PinNodes[] = [];
  const hitMeshes: THREE.Mesh[] = [];
  const gatewayMap = new Map<string, SupportedGateway>();

  for (const gw of SUPPORTED_GATEWAYS) {
    gatewayMap.set(gw.iataCode, gw);
    const localPos = latLngToVec3(gw.lat, gw.lng, CLOUD_RADIUS + 0.004);
    const localNormal = localPos.clone().normalize();

    const pinGroup = new THREE.Group();
    pinGroup.position.copy(localPos);
    pinGroup.quaternion.setFromUnitVectors(UP_VEC, localNormal);

    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.1,
    });
    const head = new THREE.Mesh(beaconCoreGeo, headMat);
    head.position.y = 0.011;
    head.renderOrder = 4;
    pinGroup.add(head);

    const collarMat = new THREE.MeshBasicMaterial({
      color: 0x090f13,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.68,
    });
    const collar = new THREE.Mesh(beaconRingGeo, collarMat);
    collar.position.y = 0.003;
    collar.renderOrder = 3;
    pinGroup.add(collar);

    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xbc7155,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseMat);
    pulseRing.position.y = 0.005;
    pulseRing.renderOrder = 3;
    pinGroup.add(pulseRing);

    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 0.02;
    hitMesh.userData.iataCode = gw.iataCode;
    pinGroup.add(hitMesh);
    hitMeshes.push(hitMesh);

    globeGroup.add(pinGroup);
    pinList.push({
      gateway: gw,
      localPos,
      localNormal,
      head,
      headMat,
      collarMat,
      pulseRing,
      pulseMat,
    });
  }

  // 5. Custom Animated Geodesic Flight Corridor Shaders (tapered takeoff/touchdown + flowing light pulse)
  interface CorridorNode {
    from: string;
    to: string;
    curve: THREE.CatmullRomCurve3;
    mat: THREE.ShaderMaterial;
    pulsePhase: number;
    pulseSpeed: number;
    connected: boolean;
  }

  const corridors: CorridorNode[] = [];

  NETWORK_CORRIDORS.forEach(([fromCode, toCode], idx) => {
    const from = gatewayMap.get(fromCode);
    const to = gatewayMap.get(toCode);
    if (!from || !to) return;

    const curve = buildArcCurve(from, to);
    const tubeGeo = new THREE.TubeGeometry(curve, 56, 0.0048, 6, false);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: { value: new THREE.Color(0x4b749e) },
        uPulseColor: { value: new THREE.Color(0xfff5ee) },
        uOpacity: { value: 0.14 },
        uReveal: { value: 1.0 },
        uPulsePos: { value: 0.0 },
        uDirection: { value: 1.0 },
        uActive: { value: 0.0 },
      },
      vertexShader: CORRIDOR_VERTEX_SHADER,
      fragmentShader: CORRIDOR_FRAGMENT_SHADER,
    });
    const tube = new THREE.Mesh(tubeGeo, mat);
    tube.renderOrder = 3;
    globeGroup.add(tube);

    corridors.push({
      from: fromCode,
      to: toCode,
      curve,
      mat,
      pulsePhase: (idx * 0.31) % 1,
      pulseSpeed: 0.22 + (idx % 3) * 0.035,
      connected: false,
    });
  });

  // 6. Refined Proportional Miniature Voya A350 (smooth scale-in takeoff & scale-out landing — zero harsh popping)
  const planePivot = new THREE.Group();
  planePivot.visible = false;
  globeGroup.add(planePivot);

  let planeModelRoot: THREE.Object3D | null = null;
  let planeProgress = 0.0;
  let corridorReveal = 1.0;

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath("/draco/");
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  gltfLoader.load(
    "/models/a350-voya.glb",
    (gltf) => {
      if (isDisposed) {
        disposeObject3D(gltf.scene);
        return;
      }
      const model = gltf.scene;
      model.traverse((child) => {
        const lower = child.name.toLowerCase();
        if (
          lower.includes("camera") ||
          lower.includes("lamp") ||
          lower.includes("light") ||
          lower.includes("hemi") ||
          lower.includes("airframe_details")
        ) {
          child.visible = false;
          return;
        }
        if (child instanceof THREE.Mesh) {
          child.renderOrder = 5;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => {
            if (m && "envMapIntensity" in m) {
              (m as THREE.MeshStandardMaterial).envMapIntensity = 1.15;
            }
          });
        }
      });

      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      // Sleek proportional aviation scale (refined miniature, never oversized or protruding)
      const targetScale = 0.13 / maxDim;

      const wrapper = new THREE.Group();
      model.position.sub(center);
      wrapper.rotation.y = Math.PI;
      wrapper.scale.setScalar(targetScale);
      wrapper.add(model);

      planePivot.add(wrapper);
      planeModelRoot = wrapper;
    },
    undefined,
    () => {
      // Non-fatal fallback
    }
  );

  // Active state & smart orbital focus
  let activeCode = gatewayMap.has(initialGateway) ? initialGateway : "CAI";
  let hoveredCode: string | null = null;
  let featuredCorridor: CorridorNode | null = null;

  const initialRot = (() => {
    const gw = gatewayMap.get(activeCode)!;
    return targetRotationForLatLng(gw.lat, gw.lng);
  })();

  let currentRotX = initialRot.rotX;
  let currentRotY = initialRot.rotY;
  let targetRotX: number | null = null;
  let targetRotY: number | null = null;
  let holdAnchorRotX: number | null = null;
  let holdAnchorRotY: number | null = null;
  let holdStartTime = 0;

  let isDragging = false;
  let activePointerId: number | null = null;
  let dragMoved = false;
  let prevPointerX = 0;
  let prevPointerY = 0;
  let velX = 0;
  let velY = 0;
  let isVisible = true;
  let elapsed = 0;

  const applyActiveVisuals = (code: string, animateReveal: boolean) => {
    activeCode = code;
    for (const pin of pinList) {
      const isAct = pin.gateway.iataCode === activeCode;
      if (isAct) {
        pin.headMat.color.setHex(0xbc7155);
        pin.headMat.emissive.setHex(0xbc7155);
        pin.headMat.emissiveIntensity = 0.55;
        pin.head.scale.setScalar(1.45);
        pin.collarMat.color.setHex(0xbc7155);
        pin.collarMat.opacity = 0.92;
      } else {
        pin.headMat.color.setHex(0xffffff);
        pin.headMat.emissive.setHex(0xffffff);
        pin.headMat.emissiveIntensity = 0.35;
        pin.head.scale.setScalar(1.0);
        pin.collarMat.color.setHex(0x090f13);
        pin.collarMat.opacity = 0.65;
        pin.pulseMat.opacity = 0;
      }
    }

    featuredCorridor = null;
    corridorReveal = animateReveal ? 0.0 : 1.0;

    for (const c of corridors) {
      const connected = c.from === activeCode || c.to === activeCode;
      c.connected = connected;
      c.mat.uniforms.uColor.value.setHex(connected ? 0xbc7155 : 0x4b749e);
      c.mat.uniforms.uOpacity.value = connected ? 0.78 : 0.13;
      c.mat.uniforms.uDirection.value = c.from === activeCode ? 1.0 : -1.0;
      c.mat.uniforms.uActive.value = connected ? 1.0 : 0.0;
      c.mat.uniforms.uReveal.value = connected && animateReveal ? 0.0 : 1.0;
      if (connected && !featuredCorridor) {
        featuredCorridor = c;
      }
    }

    // Start aircraft smoothly at 0.0 (hidden/taking off gently from the active gateway after corridor draws)
    planeProgress = animateReveal ? -0.18 : 0.25;
  };

  applyActiveVisuals(activeCode, false);

  const focusGateway = (code: string) => {
    const gw = gatewayMap.get(code);
    if (!gw) return;
    applyActiveVisuals(code, true);
    const { rotX, rotY } = targetRotationForLatLng(gw.lat, gw.lng);
    targetRotX = rotX;
    const deltaY = ((rotY - currentRotY + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    targetRotY = currentRotY + deltaY;
    holdAnchorRotX = targetRotX;
    holdAnchorRotY = targetRotY;
    holdStartTime = elapsed;
    velX = 0;
    velY = 0;
  };

  // Resize & visibility observers
  let viewportW = container.clientWidth || 720;
  let viewportH = container.clientHeight || 580;

  const updateSize = () => {
    viewportW = Math.max(1, container.clientWidth);
    viewportH = Math.max(1, container.clientHeight);
    camera.aspect = viewportW / viewportH;
    camera.position.z = viewportW < 520 ? 6.25 : 6.05;
    camera.updateProjectionMatrix();
    renderer.setSize(viewportW, viewportH, false);
  };
  updateSize();

  const resizeObserver = new ResizeObserver(updateSize);
  resizeObserver.observe(container);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.02 }
  );
  intersectionObserver.observe(container);

  // Pointer drag-to-orbit + raycast hover & click
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  const pickGatewayAtEvent = (e: PointerEvent): string | null => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    return (hits[0]?.object?.userData?.iataCode as string | undefined) ?? null;
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    isDragging = true;
    dragMoved = false;
    targetRotX = null;
    targetRotY = null;
    holdAnchorRotX = null;
    holdAnchorRotY = null;
    prevPointerX = e.clientX;
    prevPointerY = e.clientY;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture rejections
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (isDragging) {
      if (e.pointerId !== activePointerId) return;
      const dx = e.clientX - prevPointerX;
      const dy = e.clientY - prevPointerY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
      prevPointerX = e.clientX;
      prevPointerY = e.clientY;

      const sens = e.pointerType === "touch" ? 0.0068 : 0.0052;
      currentRotY += dx * sens;
      currentRotX = THREE.MathUtils.clamp(currentRotX + dy * sens, -0.72, 0.82);
      velY = dx * sens * 0.45;
      velX = dy * sens * 0.35;
      return;
    }

    if (e.pointerType === "touch") return;

    const hit = pickGatewayAtEvent(e);
    if (hit !== hoveredCode) {
      hoveredCode = hit;
      canvas.style.cursor = hit ? "pointer" : "grab";
      onHoverGateway?.(hit);
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!isDragging || e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    if (!dragMoved && e.type !== "pointercancel") {
      const code = pickGatewayAtEvent(e);
      if (code) {
        focusGateway(code);
        onSelectGateway(code);
      }
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 1 && e.cancelable) {
      e.preventDefault();
    }
  };

  const onPointerLeave = () => {
    if (hoveredCode !== null) {
      hoveredCode = null;
      canvas.style.cursor = "grab";
      onHoverGateway?.(null);
    }
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("touchmove", onTouchMove, { passive: false });

  // Zero-GC scratch vectors
  const worldPos = new THREE.Vector3();
  const worldNormal = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();
  const camDir = new THREE.Vector3();
  const planePos = new THREE.Vector3();
  const planeTangent = new THREE.Vector3();
  const planeRadialUp = new THREE.Vector3();
  const planeRight = new THREE.Vector3();
  const planeTrueUp = new THREE.Vector3();
  const planeBasis = new THREE.Matrix4();

  const projectedOut: ProjectedPin[] = pinList.map((p) => ({
    iataCode: p.gateway.iataCode,
    x: 0,
    y: 0,
    visible: false,
    depth: 0,
  }));

  const timer = new THREE.Timer();
  timer.connect(document);

  let readyNotified = false;

  const animate = () => {
    timer.update();
    if (!isVisible) return;

    const dt = Math.min(timer.getDelta(), 0.05);
    elapsed += dt;

    // Synchronized atmospheric cloud drift + cloud drop shadows on terrain
    sharedCloudOffset.value = (sharedCloudOffset.value + dt * 0.0032) % 1.0;

    if (!isDragging) {
      if (targetRotX !== null && targetRotY !== null) {
        const lerpAlpha = 1 - Math.exp(-dt * 5.2);
        currentRotX = THREE.MathUtils.lerp(currentRotX, targetRotX, lerpAlpha);
        currentRotY = THREE.MathUtils.lerp(currentRotY, targetRotY, lerpAlpha);
        if (
          Math.abs(currentRotX - targetRotX) < 0.002 &&
          Math.abs(currentRotY - targetRotY) < 0.002
        ) {
          targetRotX = null;
          targetRotY = null;
          holdStartTime = elapsed;
        }
      } else if (holdAnchorRotX !== null && holdAnchorRotY !== null) {
        const breath = elapsed - holdStartTime;
        currentRotY = holdAnchorRotY + Math.sin(breath * 0.35) * 0.065;
        currentRotX = holdAnchorRotX + Math.sin(breath * 0.25) * 0.022;
      } else {
        currentRotY += velY + dt * 0.06;
        currentRotX = THREE.MathUtils.clamp(currentRotX + velX, -0.72, 0.82);
        velX *= Math.pow(0.08, dt);
        velY *= Math.pow(0.08, dt);
      }
    }

    globeGroup.rotation.x = currentRotX;
    globeGroup.rotation.y = currentRotY;
    globeGroup.updateMatrixWorld();

    // Expanding terracotta beacon pulse on active gateway
    const pulseT = (elapsed * 0.62) % 1;
    for (const pin of pinList) {
      if (pin.gateway.iataCode === activeCode) {
        const scale = 1 + pulseT * 2.2;
        pin.pulseRing.scale.set(scale, scale, 1);
        pin.pulseMat.opacity = (1 - pulseT) * 0.65;
      }
    }

    // Smooth corridor draw-out + flowing aerodynamic light pulses
    if (corridorReveal < 1.0) {
      corridorReveal = Math.min(1.0, corridorReveal + dt * 1.45);
    }
    const easedReveal = 1 - Math.pow(1 - corridorReveal, 3);

    for (const c of corridors) {
      if (!c.connected) continue;
      c.mat.uniforms.uReveal.value = easedReveal;
      c.mat.uniforms.uPulsePos.value = (elapsed * c.pulseSpeed + c.pulsePhase) % 1.0;
    }

    // Smooth takeoff -> cruise -> touchdown envelope for the miniature Voya A350
    if (planeModelRoot && featuredCorridor) {
      planeProgress += dt * 0.135;
      if (planeProgress > 1.16) {
        planeProgress = -0.06;
      }

      if (planeProgress <= 0.01 || planeProgress >= 0.99) {
        planePivot.visible = false;
      } else {
        const arcT = THREE.MathUtils.clamp(planeProgress, 0.01, 0.99);
        const dirT = featuredCorridor.from === activeCode ? arcT : 1.0 - arcT;

        // Smooth ease-in scale on takeoff (0..0.16) & ease-out scale on landing (0.84..1.0)
        const takeoff = THREE.MathUtils.smoothstep(arcT, 0.01, 0.16);
        const landing = 1.0 - THREE.MathUtils.smoothstep(arcT, 0.84, 0.99);
        const envelope = takeoff * landing;

        if (envelope < 0.02) {
          planePivot.visible = false;
        } else {
          planePivot.visible = true;
          planePivot.scale.setScalar(envelope);

          featuredCorridor.curve.getPoint(dirT, planePos);
          featuredCorridor.curve.getTangent(dirT, planeTangent).normalize();
          if (featuredCorridor.from !== activeCode) {
            planeTangent.negate();
          }

          planeRadialUp.copy(planePos).normalize();
          // Hug just above the active route line (lifts smoothly as it cruises)
          planePivot.position.copy(planePos).addScaledVector(planeRadialUp, 0.022 * envelope);

          planeRight.crossVectors(planeRadialUp, planeTangent).normalize();
          planeTrueUp.crossVectors(planeTangent, planeRight).normalize();
          planeBasis.makeBasis(planeRight, planeTrueUp, planeTangent);
          planePivot.quaternion.setFromRotationMatrix(planeBasis);
        }
      }
    }

    renderer.render(scene, camera);

    // Zero-rerender 2D pin projection for clean HTML overlays
    normalMat.getNormalMatrix(globeGroup.matrixWorld);
    for (let i = 0; i < pinList.length; i++) {
      const pin = pinList[i];
      worldPos.copy(pin.localPos).multiplyScalar(1.032).applyMatrix4(globeGroup.matrixWorld);
      worldNormal.copy(pin.localNormal).applyMatrix3(normalMat).normalize();
      camDir.copy(camera.position).sub(worldPos).normalize();
      const facing = worldNormal.dot(camDir);

      const out = projectedOut[i];
      if (facing > 0.18) {
        worldPos.project(camera);
        out.x = (worldPos.x * 0.5 + 0.5) * viewportW;
        out.y = (-worldPos.y * 0.5 + 0.5) * viewportH;
        out.visible = true;
        out.depth = facing;
      } else {
        out.visible = false;
        out.depth = facing;
      }
    }
    onProjectPins(projectedOut);

    if (!readyNotified && texturesLoaded) {
      readyNotified = true;
      onReady?.();
    }
  };

  renderer.setAnimationLoop(animate);

  return {
    focusGateway,
    setActiveGateway: (code: string) => applyActiveVisuals(code, false),
    dispose: () => {
      isDisposed = true;
      renderer.setAnimationLoop(null);
      timer.dispose();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("touchmove", onTouchMove);

      dracoLoader.dispose();
      if (planeModelRoot) {
        disposeObject3D(planeModelRoot);
      }
      envMap.dispose();
      pmrem.dispose();

      dayMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      cloudsAlphaMap.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (!mat) continue;
            mat.dispose();
          }
        }
      });

      renderer.dispose();
    },
  };
}
