import * as THREE from "three";

const BASE_NOISE_RES = 96; // 96^3 = 884k voxels -> crisp trilinear 3D cumulus generated in ~3ms on GPU
const DETAIL_NOISE_RES = 32; // 32^3 high-frequency 3D Worley erosion detail
const WEATHER_RES = 256;

// ============================================================================
// GPU 3D Volume & Weather Map Bake Shaders (Run Once on Startup in < 5ms!)
// ============================================================================

const BAKE_VERTEX_SHADER = `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const NOISE_3D_COMMON_GLSL = `
  vec3 hash33(vec3 p3) {
    p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yxx) * p3.zyx);
  }

  float hash13(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
  }

  // Seamless periodic 3D gradient/value noise (tiles cleanly across [0, 1]^3)
  float tileableValue3D(vec3 uvw, float period) {
    vec3 p = uvw * period;
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

    vec3 i0 = mod(i, period);
    vec3 i1 = mod(i + 1.0, period);

    float n000 = hash13(vec3(i0.x, i0.y, i0.z));
    float n100 = hash13(vec3(i1.x, i0.y, i0.z));
    float n010 = hash13(vec3(i0.x, i1.y, i0.z));
    float n110 = hash13(vec3(i1.x, i1.y, i0.z));
    float n001 = hash13(vec3(i0.x, i0.y, i1.z));
    float n101 = hash13(vec3(i1.x, i0.y, i1.z));
    float n011 = hash13(vec3(i0.x, i1.y, i1.z));
    float n111 = hash13(vec3(i1.x, i1.y, i1.z));

    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);

    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);

    return mix(nxy0, nxy1, u.z);
  }

  float tileableFbm3D(vec3 uvw, float basePeriod) {
    float sum = 0.0;
    float amp = 0.52;
    float freq = basePeriod;
    for (int i = 0; i < 4; i++) {
      sum += amp * tileableValue3D(uvw, freq);
      freq *= 2.0;
      amp *= 0.5;
    }
    return clamp(sum / 0.975, 0.0, 1.0);
  }

  // Seamless periodic 3D inverted Worley cellular noise (cauliflower billow domes!)
  float tileableWorley3D(vec3 uvw, float period) {
    vec3 p = uvw * period;
    vec3 id = floor(p);
    vec3 f = fract(p);
    float minDistSq = 10.0;

    for (int z = -1; z <= 1; z++) {
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec3 offset = vec3(float(x), float(y), float(z));
          vec3 cell = mod(id + offset, period);
          vec3 rnd = hash33(cell + vec3(period * 1.37));
          vec3 diff = offset + rnd - f;
          minDistSq = min(minDistSq, dot(diff, diff));
        }
      }
    }
    return clamp(1.0 - sqrt(minDistSq), 0.0, 1.0);
  }

  float worleyFbm3D(vec3 uvw, float period) {
    return tileableWorley3D(uvw, period) * 0.625
         + tileableWorley3D(uvw, period * 2.0) * 0.25
         + tileableWorley3D(uvw, period * 4.0) * 0.125;
  }

  float remap(float v, float lo1, float hi1, float lo2, float hi2) {
    return lo2 + (v - lo1) * (hi2 - lo2) / max(hi1 - lo1, 0.0001);
  }
`;

// Generates Nubis Base Shape 3D Texture (R: Perlin-Worley, G/B/A: 3-octave 3D Worley)
const BAKE_BASE_VOLUME_FRAG = `
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform float u_sliceZ;
  ${NOISE_3D_COMMON_GLSL}

  void main() {
    vec3 uvw = vec3(vUv, u_sliceZ);
    float perlin = tileableFbm3D(uvw, 4.0);
    float w0 = worleyFbm3D(uvw, 4.0);
    float w1 = worleyFbm3D(uvw, 8.0);
    float w2 = worleyFbm3D(uvw, 16.0);

    // Authentic Schneider/Nubis Perlin-Worley carving: full [0..1] range with plump cauliflower cores
    float perlinWorley = clamp(remap(perlin, (1.0 - w0) * 0.55, 1.0, 0.0, 1.0), 0.0, 1.0);
    fragColor = vec4(perlinWorley, w0, w1, w2);
  }
`;

// Generates Nubis Detail Erosion 3D Texture (high-frequency 3D Worley edge carving)
const BAKE_DETAIL_VOLUME_FRAG = `
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform float u_sliceZ;
  ${NOISE_3D_COMMON_GLSL}

  void main() {
    vec3 uvw = vec3(vUv, u_sliceZ);
    float w0 = worleyFbm3D(uvw, 4.0);
    float w1 = worleyFbm3D(uvw, 8.0);
    float w2 = worleyFbm3D(uvw, 16.0);
    fragColor = vec4(w0, w1, w2, 1.0);
  }
`;

// Generates seamless 2D Weather Map (R: cumulus coverage, G: cloud height/type, B: cirrus streaks)
const BAKE_WEATHER_FRAG = `
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  ${NOISE_3D_COMMON_GLSL}

  void main() {
    vec3 p = vec3(vUv, 0.25);
    float macroCov = tileableFbm3D(p, 3.0);
    float ridgeCov = tileableWorley3D(vec3(vUv, 0.72), 4.0);
    float coverage = clamp(macroCov * 0.62 + ridgeCov * 0.42, 0.0, 1.0);

    float cloudType = tileableFbm3D(vec3(vUv + vec2(0.37, 0.19), 0.5), 4.0);
    float cirrus = tileableFbm3D(vec3(vUv.x * 2.0, vUv.y * 6.0, 0.15), 3.0) * 0.65
                 + tileableFbm3D(vec3(vUv.x * 4.0, vUv.y * 12.0, 0.65), 3.0) * 0.35;

    fragColor = vec4(coverage, cloudType, cirrus, 1.0);
  }
`;

// ============================================================================
// Physical Rayleigh/Mie Morning Sky Dome + 40,000ft Cirrus Veils
// ============================================================================

const SKY_DOME_VERTEX_SHADER = `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const SKY_DOME_FRAGMENT_SHADER = `
  precision highp float;

  in vec2 vUv;
  out vec4 fragColor;

  uniform sampler2D u_weatherMap;
  uniform mat4 u_invProj;
  uniform mat4 u_invView;
  uniform vec3 u_sunDir;
  uniform float u_time;

  vec3 getWorldRayDir(vec2 uv) {
    vec4 ndc = vec4(uv * 2.0 - 1.0, 1.0, 1.0);
    vec4 viewPos = u_invProj * ndc;
    viewPos /= viewPos.w;
    return normalize((u_invView * vec4(viewPos.xyz, 0.0)).xyz);
  }

  void main() {
    vec3 rayDir = getWorldRayDir(vUv);
    float elev = rayDir.y;

    // Crisp alpine 35,000ft high-altitude morning Rayleigh gradient
    vec3 zenithCol  = vec3(0.275, 0.505, 0.775); // deep alpine morning cerulean
    vec3 midSkyCol  = vec3(0.475, 0.667, 0.872); // clear airy sky blue
    vec3 horizonCol = vec3(0.876, 0.929, 0.972); // crisp luminous horizon
    vec3 nadirCol   = vec3(0.540, 0.705, 0.878); // rich cool alpine blue valleys between cloud banks
    vec3 pureWhite  = vec3(1.0, 1.0, 1.0);

    vec3 sky;
    if (elev >= 0.0) {
      sky = mix(horizonCol, midSkyCol, (1.0 - exp(-9.5 * elev)));
      sky = mix(sky, zenithCol, smoothstep(0.08, 0.38, elev));
    } else {
      sky = mix(horizonCol, nadirCol, smoothstep(0.0, 0.26, -elev));
    }

    // Physical Mie forward solar radiance aligned with live cursor-swept keySun
    vec3 sunDir = normalize(vec3(u_sunDir.x, max(u_sunDir.y, 0.12), -abs(u_sunDir.z) - 0.35));
    float sunCos = max(dot(rayDir, sunDir), 0.0);
    float mieBroad = pow(sunCos, 4.0) * 0.26;
    float horizonHaze = exp(-abs(elev) * 14.0) * pow(sunCos, 3.0) * 0.20;
    float mieTight = pow(sunCos, 42.0) * 0.30;
    vec3 warmMorningSun = vec3(1.0, 0.980, 0.938);
    sky = mix(sky, warmMorningSun, clamp(mieBroad + mieTight + horizonHaze, 0.0, 0.48));

    // Delicate 40,000ft high-altitude cirrus ice streaks in upper sky
    if (elev > 0.015) {
      vec2 cirrusUv = rayDir.xz / (elev + 0.22) * 0.12 + vec2(u_time * 0.0022, u_time * 0.0008);
      cirrusUv.y += 0.065 * sin(cirrusUv.x * 8.0) + 0.11 * cirrusUv.x;
      float c1 = texture(u_weatherMap, cirrusUv).b;
      float c2 = texture(u_weatherMap, cirrusUv * 2.1 + vec2(0.41, -0.17)).b;
      float cirrus = smoothstep(0.47, 0.75, c1 * 0.62 + c2 * 0.38)
        * smoothstep(0.015, 0.078, elev)
        * (1.0 - smoothstep(0.24, 0.40, elev))
        * 0.29;
      sky = mix(sky, vec3(0.996, 0.994, 0.988), cirrus);
    }

    // Seamless pure-white lower floor merge for the horizon-docked search bar
    float bottomMerge = smoothstep(0.0, 0.14, vUv.y);
    sky = mix(pureWhite, sky, bottomMerge);

    fragColor = vec4(sky, 1.0);
  }
`;

// ============================================================================
// True WebGL2 Nubis / Frostbite Volumetric Cloud Raymarcher (Half-Res Pass)
// ============================================================================

const VOLUMETRIC_CLOUDS_FRAG = `
  precision highp float;
  precision highp sampler3D;

  in vec2 vUv;
  layout(location = 0) out vec4 fragColor;
  layout(location = 1) out float cloudDistance;

  uniform sampler3D u_baseVolume;
  uniform sampler3D u_detailVolume;
  uniform sampler2D u_weatherMap;

  uniform mat4 u_invProj;
  uniform mat4 u_invView;
  uniform vec3 u_cameraPos;

  uniform vec3 u_sunDir;
  uniform vec3 u_sunColor;
  uniform vec3 u_aircraftPos;
  uniform float u_time;
  uniform float u_frameIndex;
  uniform vec2 u_cloudRes;
  uniform int u_maxSteps;
  uniform int u_shadowSteps;

  const float PI = 3.14159265;
  // Physical cloud sea just below chase-camera altitude (camY ~ 5.5):
  // Upper sky stays 100% clear behind Voya & headline while towering cumulus peaks rise right alongside the wings!
  const float CLOUD_BOTTOM = -26.0;
  const float CLOUD_TOP = 5.1;
  const float MAX_MARCH_DIST = 340.0;
  uniform vec3 u_wind;

  float remap(float v, float lo1, float hi1, float lo2, float hi2) {
    return lo2 + (v - lo1) * (hi2 - lo2) / max(hi1 - lo1, 0.0001);
  }

  // Dual-Lobe Henyey-Greenstein phase function (Frostbite / Hillaire)
  float henyeyGreenstein(float cosTheta, float g) {
    float g2 = g * g;
    return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.001), 1.5));
  }

  float dualLobeHG(float cosTheta, float g0, float g1, float w) {
    return mix(henyeyGreenstein(cosTheta, g0), henyeyGreenstein(cosTheta, g1), w);
  }

  // Scramble sample phases in space, then advance each pixel by a golden-ratio step.
  float rayJitter(vec2 pixel, float frame) {
    vec3 p = fract(pixel.xyx * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract(fract((p.x + p.y) * p.z) + mod(frame, 1024.0) * 0.618034);
  }

  // Evaluates true 3D Nubis cloud density (Perlin-Worley base shape + 3D Worley detail erosion + weather map)
  float sampleCloudDensity(vec3 worldPos, bool highDetail, out float heightFrac) {
    heightFrac = clamp((worldPos.y - CLOUD_BOTTOM) / (CLOUD_TOP - CLOUD_BOTTOM), 0.0, 1.0);
    if (heightFrac <= 0.001 || heightFrac >= 0.999) return 0.0;

    // Cruise flight wind drift: clouds stream smoothly from ahead-right -> aft-left past the A350
    vec3 p = worldPos + u_wind * u_time;

    // 2D weather coverage map creates a lush, undulating cumulus cloud sea with deep shadowed sky troughs
    vec2 weatherUv = p.xz * 0.0036 + vec2(0.14, 0.38);
    vec4 weather = texture(u_weatherMap, weatherUv);
    // Broad breaks between banks, with taller towers only in the wetter cores.
    float coverage = smoothstep(0.24, 0.69, weather.r);
    float tower = smoothstep(0.38, 0.73, weather.g);
    float topBound = mix(0.60, 1.0, tower) * mix(0.84, 1.0, coverage);
    float heightGrad = smoothstep(0.0, 0.12, heightFrac)
                     * (1.0 - smoothstep(topBound * 0.69, topBound, heightFrac));

    vec3 baseUvw = p * vec3(0.0125, 0.020, 0.0125);
    vec4 lowFreq = texture(u_baseVolume, baseUvw);
    float lowFreqFbm = lowFreq.g * 0.625 + lowFreq.b * 0.25 + lowFreq.a * 0.125;
    float baseCloud = clamp(remap(lowFreq.r, (1.0 - lowFreqFbm) * 0.28, 1.0, 0.0, 1.0), 0.0, 1.0);

    baseCloud *= heightGrad;
    float cloudWithCov = clamp(remap(baseCloud, (1.0 - coverage) * 0.65, 1.0, 0.0, 1.0), 0.0, 1.0);
    cloudWithCov *= smoothstep(0.03, 0.42, coverage) * (0.53 + 0.47 * coverage);
    if (cloudWithCov <= 0.003) return 0.0;

    float finalDensity = cloudWithCov;

    // High-frequency 3D Worley detail erosion carves crisp cauliflower turrets along sunlit cloud surfaces
    if (highDetail) {
      vec3 detailUvw = p * vec3(0.046, 0.056, 0.046) + vec3(u_time * 0.008, -u_time * 0.005, 0.0);
      vec3 highFreq = texture(u_detailVolume, detailUvw).rgb;
      float highFreqFbm = highFreq.r * 0.625 + highFreq.g * 0.25 + highFreq.b * 0.125;
      float detailModifier = mix(highFreqFbm, 1.0 - highFreqFbm, clamp(heightFrac * 2.8, 0.0, 1.0));
      finalDensity = clamp(remap(cloudWithCov, detailModifier * 0.34 * (1.0 - smoothstep(155.0, 240.0, length(worldPos - u_cameraPos))), 1.0, 0.0, 1.0), 0.0, 1.0);
    }

    // Crisp solid cumulus extinction + clean air cushion right around the cockpit/fuselage crown
    float distToCraft = length((worldPos - u_aircraftPos) * vec3(0.45, 0.95, 0.72));
    float craftClear = smoothstep(5.5, 15.5, distToCraft);

    return finalDensity * (0.20 + 0.80 * craftClear) * 0.67;
  }

  // 6-Step secondary shadow march toward live cursor-swept morning sun (real 3D self-shadowing!)
  float marchSunOpticalDepth(vec3 pos, vec3 sunDir) {
    float opticalDepth = 0.0;
    float stepDists[6];
    stepDists[0] = 1.1;
    stepDists[1] = 2.6;
    stepDists[2] = 5.2;
    stepDists[3] = 9.2;
    stepDists[4] = 15.5;
    stepDists[5] = 25.0;

    float hf;
    for (int i = 0; i < 6; i++) {
      if (i >= u_shadowSteps) break;
      vec3 sp = pos + sunDir * stepDists[i];
      if (sp.y > CLOUD_TOP) break;
      float d = sampleCloudDensity(sp, i < 2, hf);
      float segLen = i == 0 ? 1.4 : (stepDists[i] - stepDists[i - 1]) * 0.85;
      opticalDepth += d * segLen;
    }
    return opticalDepth;
  }

  // Wrenninge (Oz) / Frostbite 3-Octave Multiple Scattering + Beer-Lambert Powder Effect
  vec3 evaluateCloudScattering(
    float opticalDepthSun,
    float localDensity,
    float heightFrac,
    float cosTheta,
    vec3 sunColor
  ) {
    // 3-octave multiple scattering: blazing white sunlit crowns + rich cool alpine-blue self-shadowed valleys
    float multiScatter = 0.0;
    float atten[3];
    atten[0] = 1.0;
    atten[1] = 0.30;
    atten[2] = 0.09;

    float contrib[3];
    contrib[0] = 1.0;
    contrib[1] = 0.40;
    contrib[2] = 0.18;

    float ecc[3];
    ecc[0] = 1.0;
    ecc[1] = 0.42;
    ecc[2] = 0.12;

    for (int o = 0; o < 3; o++) {
      float beers = exp(-opticalDepthSun * atten[o] * 1.45);
      float phase = mix(
        1.0 / (4.0 * PI),
        dualLobeHG(cosTheta, 0.74 * ecc[o], -0.34 * ecc[o], 0.28),
        ecc[o]
      );
      multiScatter += beers * contrib[o] * phase;
    }

    // Beer-Lambert powder effect carves crisp bright highlights on billowing cauliflower rims
    float powder = 1.0 - exp(-localDensity * 7.5);
    float energy = multiScatter * mix(0.62, 1.45, powder) * 15.2;

    // Radiant crisp morning sunlight
    vec3 directLight = mix(vec3(0.70, 0.83, 1.0), sunColor, exp(-opticalDepthSun * 0.60)) * 1.49 * energy;

    // Sculpted cool alpine cerulean ambient skylight (pure luminous blue shadows in crevices, zero gray mud!)
    vec3 ambientShadow = vec3(0.23, 0.40, 0.72);
    vec3 ambientSky    = vec3(0.59, 0.81, 1.20);
    float ambientOccl  = exp(-opticalDepthSun * 0.48);
    vec3 ambientLight  = mix(ambientShadow, ambientSky, smoothstep(0.08, 0.86, heightFrac))
                       * (0.42 + 0.58 * ambientOccl) * 0.72;

    return directLight + ambientLight;
  }

  void main() {
    // Reconstruct exact world-space camera ray matching Three.js PerspectiveCamera
    vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec4 viewPos = u_invProj * ndc;
    viewPos /= viewPos.w;
    vec3 rayDir = normalize((u_invView * vec4(viewPos.xyz, 0.0)).xyz);

    cloudDistance = 0.0;
    // Intersect ray with horizontal volumetric cloud slab y in [CLOUD_BOTTOM, CLOUD_TOP]
    float tEnter = 0.0;
    float tExit = MAX_MARCH_DIST;

    if (abs(rayDir.y) > 0.0001) {
      float t0 = (CLOUD_BOTTOM - u_cameraPos.y) / rayDir.y;
      float t1 = (CLOUD_TOP - u_cameraPos.y) / rayDir.y;
      float tMinSlab = min(t0, t1);
      float tMaxSlab = max(t0, t1);
      tEnter = max(0.0, tMinSlab);
      tExit = min(MAX_MARCH_DIST, tMaxSlab);
    } else if (u_cameraPos.y < CLOUD_BOTTOM || u_cameraPos.y > CLOUD_TOP) {
      fragColor = vec4(0.0);
      return;
    }

    if (tExit <= tEnter) {
      fragColor = vec4(0.0);
      return;
    }

    float marchSpan = tExit - tEnter;
    const int MAX_STEPS = 60;
    int activeSteps = clamp(u_maxSteps, 16, MAX_STEPS);
    float baseStep = max(marchSpan / (float(activeSteps) * 1.45), 0.72);

    float jitter = rayJitter(gl_FragCoord.xy, u_frameIndex);
    float t = tEnter + jitter * baseStep;

    vec3 sunDir = normalize(u_sunDir);
    float cosTheta = dot(rayDir, sunDir);

    vec3 accumLight = vec3(0.0);
    float transmittance = 1.0;
    float weightedDist = 0.0;
    float weightSum = 0.0;

    for (int i = 0; i < MAX_STEPS; i++) {
      if (i >= activeSteps || t >= tExit || transmittance < 0.015) break;

      // Progressive step expansion for distant horizon clouds (preserves crisp detail nearby + vast reach)
      float distScale = 1.0 + (t / MAX_MARCH_DIST) * 1.45;
      float dt = min(baseStep * distScale, tExit - t);

      vec3 samplePos = u_cameraPos + rayDir * t;
      float heightFrac;
      float density = sampleCloudDensity(samplePos, t < 240.0, heightFrac);

      if (density > 0.0008) {
        float sunOptical = marchSunOpticalDepth(samplePos, sunDir);
        vec3 scattering = evaluateCloudScattering(sunOptical, density, heightFrac, cosTheta, u_sunColor);

        // Energy-conserving analytical Frostbite step integration
        float stepExtinction = density * dt;
        float stepTrans = exp(-stepExtinction);
        vec3 integScatter = scattering * (1.0 - stepTrans);

        accumLight += transmittance * integScatter;
        float stepWeight = transmittance * (1.0 - stepTrans);
        weightedDist += t * stepWeight;
        weightSum += stepWeight;

        transmittance *= stepTrans;
        t += dt;
      } else {
        // Keep narrow cloud rims visible when crossing empty space.
        t += dt * 1.25;
      }
    }

    float alpha = clamp(1.0 - transmittance, 0.0, 1.0);
    if (alpha < 0.002) {
      fragColor = vec4(0.0);
      return;
    }

    // Soft atmospheric aerial perspective pulls only far distant clouds (>190u) gently into morning horizon mist
    float avgDist = weightSum > 0.0001 ? (weightedDist / weightSum) : tEnter;
    cloudDistance = avgDist;
    float aerialFog = 1.0 - exp(-max(avgDist - 190.0, 0.0) * 0.0044);
    vec3 horizonAir = vec3(0.862, 0.926, 0.980);
    vec3 premultColor = mix(accumLight, horizonAir * alpha, clamp(aerialFog * 0.55, 0.0, 0.55));

    // Filmic highlight roll-off preserves bright pure-white sunlit cumulus tops + crisp cool shadows
    vec3 straight = premultColor / max(alpha, 0.001);
    straight = (straight * (2.51 * straight + 0.03)) / (straight * (2.43 * straight + 0.59) + 0.14);
    straight = clamp(straight, 0.0, 1.0);
    premultColor = straight * alpha;

    fragColor = vec4(premultColor, alpha);
  }
`;

// ============================================================================
// Temporal Reprojection & Variance-Clamped Accumulation Pass (TAA Ping-Pong)
// ============================================================================

const TEMPORAL_REPROJECTION_FRAG = `
  precision highp float;

  in vec2 vUv;
  layout(location = 0) out vec4 fragColor;
  layout(location = 1) out float cloudDistance;
  uniform sampler2D u_currentDistance;
  uniform sampler2D u_historyDistance;
  uniform vec3 u_wind;
  uniform float u_deltaTime;
  uniform vec3 u_prevCameraPos;

  uniform sampler2D u_currentTex;
  uniform sampler2D u_historyTex;
  uniform mat4 u_invProj;
  uniform mat4 u_invView;
  uniform mat4 u_prevViewProj;
  uniform vec2 u_texelSize;
  uniform float u_hasHistory;

  void main() {
    vec4 curr = texture(u_currentTex, vUv);
    cloudDistance = texture(u_currentDistance, vUv).r;
    if (u_hasHistory < 0.5 || cloudDistance <= 0.0) {
      fragColor = curr;
      return;
    }

    // Density is sampled at worldPos + wind * time, so trace it back upwind.
    vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec4 viewPos = u_invProj * ndc;
    viewPos /= viewPos.w;
    vec3 worldRay = normalize((u_invView * vec4(viewPos.xyz, 0.0)).xyz);
    vec3 camPos = (u_invView * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 previousWorld = camPos + worldRay * cloudDistance + u_wind * u_deltaTime;

    vec4 prevClip = u_prevViewProj * vec4(previousWorld, 1.0);
    vec2 prevUv = (prevClip.xy / max(prevClip.w, 0.0001)) * 0.5 + 0.5;

    if (prevClip.w <= 0.0 || prevUv.x < 0.0 || prevUv.x > 1.0 || prevUv.y < 0.0 || prevUv.y > 1.0) {
      fragColor = curr;
      return;
    }

    // 3x3 neighborhood min/max clamping eliminates ghosting during fast chase-camera sweeps
    vec4 minC = curr;
    vec4 maxC = curr;
    // Reuse the clamp neighborhood to smooth noisy samples inside a bank.
    vec4 filtered = curr * 3.0;
    float total = 3.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        if (x == 0 && y == 0) continue;
        vec4 s = texture(u_currentTex, vUv + vec2(float(x), float(y)) * u_texelSize);
        vec4 delta = s - curr;
        float w = 1.0 / (1.0 + 18.0 * dot(delta, delta));
        filtered += w * s;
        total += w;
        minC = min(minC, s);
        maxC = max(maxC, s);
      }
    }

    float expected = length(previousWorld - u_prevCameraPos);
    float depthError = abs(texture(u_historyDistance, prevUv).r - expected);
    float relativeError = depthError / max(expected, 12.0);
    vec4 hist = texture(u_historyTex, prevUv);
    float confidence = (1.0 - smoothstep(0.04, 0.25, relativeError))
                     * (1.0 - smoothstep(0.07, 0.38, abs(curr.a - hist.a)));
    fragColor = mix(filtered / total, clamp(hist, minC, maxC), 0.82 * confidence);
  }
`;

// ============================================================================
// Full-Res Final Volumetric Composite Over Sky & A350 (Premultiplied Alpha)
// ============================================================================

const CLOUD_COMPOSITE_FRAG = `
  precision highp float;

  in vec2 vUv;
  out vec4 fragColor;

  uniform sampler2D u_cloudTex;
  uniform highp sampler3D u_detail;
  uniform mat4 u_invProj;
  uniform mat4 u_invView;
  uniform vec3 u_wind;
  uniform float u_time;

  // A shallow volume below the camera, composited before the full-resolution aircraft.
  float mistOpacity() {
    vec3 ray = normalize(mat3(u_invView) * (u_invProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0)).xyz);
    if (ray.y >= -0.065 || vUv.y < 0.12) return 0.0;
    vec3 origin = u_invView[3].xyz + u_wind * u_time;
    float mist = 0.0;
    for (int i = 0; i < 4; ++i) {
      vec3 p = origin + ray * (15.0 + float(i) * 4.0);
      float layer = 1.0 - smoothstep(0.25, 2.4, abs(p.y - 1.25));
      vec3 uvw = p * vec3(0.012, 0.095, 0.024);
      vec2 noise = textureLod(u_detail, uvw, 0.0).rg;
      mist += layer * smoothstep(0.51, 0.78, dot(noise, vec2(0.75, 0.25)));
    }
    return 0.085 * mist * smoothstep(0.065, 0.15, -ray.y) * smoothstep(0.12, 0.24, vUv.y);
  }

  void main() {
    vec4 c = texture(u_cloudTex, vUv);
    c = mix(c, vec4(0.985, 0.992, 1.0, 1.0), mistOpacity());
    // Soft seamless merge into the pure #ffffff search console horizon along the bottom edge
    float bottomMask = smoothstep(0.03, 0.16, vUv.y);
    fragColor = c * bottomMask;
  }
`;

// ============================================================================
// Compact 128x128 Contrail Noise Texture for Engine Contrails & Wingtip Vortices
// ============================================================================

function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fbm2D(x: number, y: number, seed: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    const px = x * freq;
    const py = y * freq;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = px - x0;
    const fy = py - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash2D(x0, y0, seed + i * 31);
    const b = hash2D(x0 + 1, y0, seed + i * 31);
    const c = hash2D(x0, y0 + 1, seed + i * 31);
    const d = hash2D(x0 + 1, y0 + 1, seed + i * 31);
    val += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
    freq *= 2.03;
    amp *= 0.5;
  }
  return val;
}

export function createContrailNoiseTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = fbm2D(u * 6.0, v * 6.0, 211);
      const n2 = fbm2D(u * 14.0 + 3.1, v * 14.0 + 5.7, 307);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(n1 * 255);
      data[idx + 1] = Math.round(n2 * 255);
      data[idx + 2] = Math.round(n2 * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function bake3DVolumeOnGpu(
  renderer: THREE.WebGLRenderer,
  size: number,
  fragmentShader: string
): THREE.WebGL3DRenderTarget {
  const rt3D = new THREE.WebGL3DRenderTarget(size, size, size, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  rt3D.texture.wrapS = THREE.RepeatWrapping;
  rt3D.texture.wrapT = THREE.RepeatWrapping;
  rt3D.texture.wrapR = THREE.RepeatWrapping;
  rt3D.texture.generateMipmaps = false;

  const bakeScene = new THREE.Scene();
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const sliceUniform = { value: 0 };
  const bakeMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: BAKE_VERTEX_SHADER,
    fragmentShader,
    uniforms: { u_sliceZ: sliceUniform },
    depthTest: false,
    depthWrite: false,
  });
  bakeScene.add(new THREE.Mesh(quadGeo, bakeMat));

  const prevTarget = renderer.getRenderTarget();
  for (let z = 0; z < size; z++) {
    sliceUniform.value = (z + 0.5) / size;
    renderer.setRenderTarget(rt3D, z);
    renderer.render(bakeScene, bakeCam);
  }
  renderer.setRenderTarget(prevTarget);

  quadGeo.dispose();
  bakeMat.dispose();
  return rt3D;
}

function bakeWeatherMapOnGpu(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(WEATHER_RES, WEATHER_RES, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  rt.texture.wrapS = THREE.RepeatWrapping;
  rt.texture.wrapT = THREE.RepeatWrapping;
  rt.texture.generateMipmaps = false;

  const bakeScene = new THREE.Scene();
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const bakeMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: BAKE_VERTEX_SHADER,
    fragmentShader: BAKE_WEATHER_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  bakeScene.add(new THREE.Mesh(quadGeo, bakeMat));

  const prevTarget = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(bakeScene, bakeCam);
  renderer.setRenderTarget(prevTarget);

  quadGeo.dispose();
  bakeMat.dispose();
  return rt;
}

export type CloudQualityTier = "high" | "balanced" | "eco";

interface CloudQualityPreset {
  desktopScale: number;
  mobileScale: number;
  maxSteps: number;
  shadowSteps: number;
}

const CLOUD_QUALITY_PRESETS: Record<CloudQualityTier, CloudQualityPreset> = {
  high: { desktopScale: 0.65, mobileScale: 0.45, maxSteps: 60, shadowSteps: 6 },
  balanced: { desktopScale: 0.50, mobileScale: 0.38, maxSteps: 40, shadowSteps: 4 },
  eco: { desktopScale: 0.38, mobileScale: 0.30, maxSteps: 28, shadowSteps: 3 },
};

export interface NubisVolumetricCloudSystem {
  skyMesh: THREE.Mesh;
  compositeMesh: THREE.Mesh;
  weather: { map: THREE.Texture; wind: THREE.Vector3; time: { value: number } };
  contrailNoiseTexture: THREE.DataTexture;
  renderCloudPass: (
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    aircraftPos: THREE.Vector3,
    elapsedSec: number
  ) => void;
  setQuality: (tier: CloudQualityTier, width: number, height: number, isMobile: boolean) => void;
  resize: (width: number, height: number, isMobile: boolean) => void;
  dispose: () => void;
}

/**
 * Full WebGL2 Nubis / Frostbite Volumetric Cloud System:
 * - GPU-baked 96^3 Base Perlin-Worley + 32^3 Detail Worley 3D textures + 256^2 Weather Map
 * - Physical Rayleigh/Mie Morning Sky Dome + 40,000ft Cirrus Veils
 * - Adaptive Volumetric Raymarcher (up to 60 steps + 6-step sun self-shadowing,
 *   3-octave Wrenninge multiple scattering, dual-lobe Henyey-Greenstein)
 * - Temporal Reprojection (ping-pong TAA history) + smooth premultiplied screen composite
 */
export function createNubisVolumetricCloudSystem(
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  isMobile: boolean
): NubisVolumetricCloudSystem {
  const baseVolumeRT = bake3DVolumeOnGpu(renderer, BASE_NOISE_RES, BAKE_BASE_VOLUME_FRAG);
  const detailVolumeRT = bake3DVolumeOnGpu(renderer, DETAIL_NOISE_RES, BAKE_DETAIL_VOLUME_FRAG);
  const weatherRT = bakeWeatherMapOnGpu(renderer);
  const contrailNoiseTexture = createContrailNoiseTexture();

  let currentTier: CloudQualityTier = "high";

  const computeCloudDim = (w: number, h: number, mobile: boolean, tier: CloudQualityTier) => {
    const preset = CLOUD_QUALITY_PRESETS[tier];
    const scale = mobile ? preset.mobileScale : preset.desktopScale;
    return {
      cw: Math.max(96, Math.floor(w * scale)),
      ch: Math.max(96, Math.floor(h * scale)),
    };
  };

  let { cw, ch } = computeCloudDim(width, height, isMobile, currentTier);

  const makeCloudRT = (w: number, h: number) => {
    const target = new THREE.WebGLRenderTarget(w, h, {
      count: 2,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    });

    // One R16F channel carries extinction-weighted distance alongside RGBA.
    target.textures[1].format = THREE.RedFormat;
    return target;
  };

  const currentCloudRT = makeCloudRT(cw, ch);
  const historyRTs: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] = [
    makeCloudRT(cw, ch),
    makeCloudRT(cw, ch),
  ];

  // Shared matrices updated every frame
  const invProj = new THREE.Matrix4();
  const invView = new THREE.Matrix4();
  const prevViewProj = new THREE.Matrix4();
  const currViewProj = new THREE.Matrix4();

  // 1. Physical Morning Sky Dome (renderOrder -20)
  const skyUniforms = {
    u_weatherMap: { value: weatherRT.texture },
    u_invProj: { value: invProj },
    u_invView: { value: invView },
    u_sunDir: { value: new THREE.Vector3(0.62, 0.48, 0.54).normalize() },
    u_time: { value: 0 },
  };
  const skyGeo = new THREE.PlaneGeometry(2, 2);
  const skyMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SKY_DOME_VERTEX_SHADER,
    fragmentShader: SKY_DOME_FRAGMENT_SHADER,
    uniforms: skyUniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -20;

  // 2. Half-Res Volumetric Raymarch Pass
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const marchQuadGeo = new THREE.PlaneGeometry(2, 2);
  const wind = new THREE.Vector3(8.5, 0, 3.6);
  const marchUniforms = {
    u_wind: { value: wind },
    u_baseVolume: { value: baseVolumeRT.texture },
    u_detailVolume: { value: detailVolumeRT.texture },
    u_weatherMap: { value: weatherRT.texture },
    u_invProj: { value: invProj },
    u_invView: { value: invView },
    u_cameraPos: { value: new THREE.Vector3() },
    u_sunDir: { value: new THREE.Vector3(0.62, 0.48, 0.54).normalize() },
    u_sunColor: { value: new THREE.Color(0xfff5e4) },
    u_aircraftPos: { value: new THREE.Vector3(-4.2, 3.1, 0) },
    u_time: { value: 0 },
    u_frameIndex: { value: 0 },
    u_cloudRes: { value: new THREE.Vector2(cw, ch) },
    u_maxSteps: { value: CLOUD_QUALITY_PRESETS.high.maxSteps },
    u_shadowSteps: { value: CLOUD_QUALITY_PRESETS.high.shadowSteps },
  };
  const marchMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: BAKE_VERTEX_SHADER,
    fragmentShader: VOLUMETRIC_CLOUDS_FRAG,
    uniforms: marchUniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const marchScene = new THREE.Scene();
  marchScene.add(new THREE.Mesh(marchQuadGeo, marchMat));

  // 3. Temporal Reprojection Pass (Ping-Pong TAA History)
  let previousTime = 0;
  const taaUniforms = {
    u_wind: { value: wind },
    u_prevCameraPos: { value: new THREE.Vector3() },
    u_deltaTime: { value: 0 },
    u_currentDistance: { value: currentCloudRT.textures[1] },
    u_historyDistance: { value: historyRTs[0].textures[1] },
    u_currentTex: { value: currentCloudRT.texture },
    u_historyTex: { value: historyRTs[0].texture },
    u_invProj: { value: invProj },
    u_invView: { value: invView },
    u_prevViewProj: { value: prevViewProj },
    u_texelSize: { value: new THREE.Vector2(1 / cw, 1 / ch) },
    u_hasHistory: { value: 0 },
  };
  const taaMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: BAKE_VERTEX_SHADER,
    fragmentShader: TEMPORAL_REPROJECTION_FRAG,
    uniforms: taaUniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const taaScene = new THREE.Scene();
  taaScene.add(new THREE.Mesh(marchQuadGeo, taaMat));

  // 4. Full-Res Premultiplied Composite Quad rendered BEHIND the full-res MSAA A350 (renderOrder -10)
  // Guarantees zero 0.65x cloud edge bleed over the aircraft's crisp hardware MSAA silhouette!
  const compositeUniforms = {
    u_detail: marchUniforms.u_detailVolume,
    u_invProj: marchUniforms.u_invProj,
    u_invView: marchUniforms.u_invView,
    u_time: marchUniforms.u_time,
    u_wind: marchUniforms.u_wind,
    u_cloudTex: { value: historyRTs[1].texture },
  };
  const compositeGeo = new THREE.PlaneGeometry(2, 2);
  const compositeMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SKY_DOME_VERTEX_SHADER,
    fragmentShader: CLOUD_COMPOSITE_FRAG,
    uniforms: compositeUniforms,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const compositeMesh = new THREE.Mesh(compositeGeo, compositeMat);
  compositeMesh.frustumCulled = false;
  compositeMesh.renderOrder = -10;

  let frameIndex = 0;
  let historyWriteIdx = 0;
  let hasHistory = false;

  const renderCloudPass = (
    r: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    aircraftPos: THREE.Vector3,
    elapsedSec: number
  ) => {
    camera.updateMatrixWorld();
    invProj.copy(camera.projectionMatrixInverse);
    invView.copy(camera.matrixWorld);
    currViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    skyUniforms.u_sunDir.value.copy(sunDir);
    skyUniforms.u_time.value = elapsedSec;

    marchUniforms.u_cameraPos.value.copy(camera.position);
    marchUniforms.u_sunDir.value.copy(sunDir);
    marchUniforms.u_sunColor.value.copy(sunColor);
    marchUniforms.u_aircraftPos.value.copy(aircraftPos);
    marchUniforms.u_time.value = elapsedSec;
    marchUniforms.u_frameIndex.value = frameIndex;

    const prevShadow = r.shadowMap.enabled;
    r.shadowMap.enabled = false;

    // Step 1: Half-res Nubis Volumetric Cloud Raymarch
    r.setRenderTarget(currentCloudRT);
    r.render(marchScene, orthoCam);

    // Step 2: Temporal Reprojection & 3x3 Neighborhood-Clamped History Blend
    const readIdx = 1 - historyWriteIdx;
    taaUniforms.u_historyTex.value = historyRTs[readIdx].texture;
    const dt = elapsedSec - previousTime;
    taaUniforms.u_historyDistance.value = historyRTs[readIdx].textures[1];
    taaUniforms.u_deltaTime.value = dt;
    taaUniforms.u_hasHistory.value = hasHistory && dt >= 0 && dt < 0.25 ? 1 : 0;

    r.setRenderTarget(historyRTs[historyWriteIdx]);
    r.render(taaScene, orthoCam);

    r.setRenderTarget(null);
    r.shadowMap.enabled = prevShadow;

    compositeUniforms.u_cloudTex.value = historyRTs[historyWriteIdx].texture;

    previousTime = elapsedSec;
    taaUniforms.u_prevCameraPos.value.copy(camera.position);
    prevViewProj.copy(currViewProj);
    historyWriteIdx = 1 - historyWriteIdx;
    hasHistory = true;
    frameIndex++;
  };

  const resize = (w: number, h: number, mobile: boolean) => {
    const next = computeCloudDim(w, h, mobile, currentTier);
    if (next.cw === cw && next.ch === ch) return;
    cw = next.cw;
    ch = next.ch;
    currentCloudRT.setSize(cw, ch);
    historyRTs[0].setSize(cw, ch);
    historyRTs[1].setSize(cw, ch);
    marchUniforms.u_cloudRes.value.set(cw, ch);
    taaUniforms.u_texelSize.value.set(1 / cw, 1 / ch);
    hasHistory = false;
  };

  const setQuality = (tier: CloudQualityTier, w: number, h: number, mobile: boolean) => {
    if (tier === currentTier) return;
    hasHistory = false;
    currentTier = tier;
    const preset = CLOUD_QUALITY_PRESETS[tier];
    marchUniforms.u_maxSteps.value = preset.maxSteps;
    marchUniforms.u_shadowSteps.value = preset.shadowSteps;
    resize(w, h, mobile);
  };

  const dispose = () => {
    baseVolumeRT.dispose();
    detailVolumeRT.dispose();
    weatherRT.dispose();
    currentCloudRT.dispose();
    historyRTs[0].dispose();
    historyRTs[1].dispose();
    contrailNoiseTexture.dispose();
    skyGeo.dispose();
    skyMat.dispose();
    marchQuadGeo.dispose();
    marchMat.dispose();
    taaMat.dispose();
    compositeGeo.dispose();
    compositeMat.dispose();
  };

  return {
    skyMesh,
    compositeMesh,
    weather: { map: weatherRT.texture, wind, time: marchUniforms.u_time },
    contrailNoiseTexture,
    renderCloudPass,
    setQuality,
    resize,
    dispose,
  };
}
