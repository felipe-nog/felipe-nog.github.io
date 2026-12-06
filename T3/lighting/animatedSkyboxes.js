import * as THREE from "three";

// Skyspheres desenhadas por shaders procedurais: não dependem de imagens
// externas e ficam sempre centradas na câmera para parecerem infinitas.
const vertexShader = /* glsl */ `
  varying vec3 vDirection;

  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const dayFragmentShader = /* glsl */ `
  precision highp float;
  varying vec3 vDirection;
  uniform float uTime;
  uniform float uWeight;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float cloudField(vec2 p) {
    float value = 0.0;
    float amplitude = 0.55;
    for (int octave = 0; octave < 4; octave++) {
      value += noise(p) * amplitude;
      p = p * 2.03 + vec2(13.7, 9.2);
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 direction = normalize(vDirection);
    float height = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 horizon = vec3(0.79, 0.84, 0.91);
    vec3 zenith = vec3(0.10, 0.40, 0.78);
    vec3 sky = mix(horizon, zenith, smoothstep(0.02, 0.92, height));

    // Projeção e deslocamento lento do campo de nuvens no plano do horizonte.
    vec2 cloudUv = direction.xz / max(0.18, abs(direction.y) + 0.22);
    cloudUv = cloudUv * 2.4 + vec2(uTime * 0.012, uTime * 0.004);
    float clouds = cloudField(cloudUv);
    float cloudMask = smoothstep(0.49, 0.72, clouds) *
                      (1.0 - smoothstep(0.72, 0.98, abs(direction.y)));
    sky = mix(sky, vec3(0.94, 0.96, 0.98), cloudMask * 0.72);

    vec3 sunDirection = normalize(vec3(-0.38, 0.42, -0.82));
    float sunDot = dot(direction, sunDirection);
    float sunDisc = smoothstep(0.9990, 0.99955, sunDot);
    float sunGlow = pow(max(sunDot, 0.0), 28.0) * 0.22;
    sky += vec3(1.0, 0.72, 0.34) * (sunDisc * 1.5 + sunGlow);

    gl_FragColor = vec4(sky, uWeight);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const nightFragmentShader = /* glsl */ `
  precision highp float;
  varying vec3 vDirection;
  uniform float uTime;
  uniform float uWeight;

  float hash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash(i);
    float n100 = hash(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash(i + vec3(1.0, 1.0, 1.0));
    return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
               mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
  }

  void main() {
    vec3 direction = normalize(vDirection);
    float height = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 sky = mix(vec3(0.025, 0.035, 0.10), vec3(0.005, 0.012, 0.045), height);

    // Estrelas fixas no céu com variação temporal de brilho.
    vec3 starCell = direction * 185.0;
    vec3 cell = floor(starCell);
    vec3 local = fract(starCell) - 0.5;
    float starSeed = hash(cell);
    float starShape = 1.0 - smoothstep(0.025, 0.12, length(local));
    float twinkle = 0.58 + 0.42 * sin(uTime * (1.4 + starSeed * 3.0) + starSeed * 60.0);
    float star = step(0.988, starSeed) * starShape * twinkle;
    sky += vec3(0.66, 0.78, 1.0) * star * 2.2;

    // Uma faixa de nebulosa sutil e lenta acrescenta movimento ao céu noturno.
    float nebulaNoise = noise(direction * 7.0 + vec3(0.0, uTime * 0.003, 0.0));
    float nebulaBand = exp(-abs(direction.y + 0.12) * 8.0);
    sky += vec3(0.10, 0.12, 0.34) * nebulaBand * smoothstep(0.38, 0.78, nebulaNoise);

    vec3 moonDirection = normalize(vec3(0.46, 0.38, -0.80));
    float moonDot = dot(direction, moonDirection);
    float moonDisc = smoothstep(0.99915, 0.99955, moonDot);
    float moonGlow = pow(max(moonDot, 0.0), 36.0) * 0.28;
    sky += vec3(0.70, 0.82, 1.0) * (moonDisc * 1.25 + moonGlow);

    gl_FragColor = vec4(sky, uWeight);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createSkySphere(fragmentShader, initialWeight) {
  const uniforms = {
    uTime: { value: 0 },
    uWeight: { value: initialWeight },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    // O depth test mantém castelo e outros objetos à frente do céu.
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: true,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  sphere.scale.setScalar(500);
  sphere.frustumCulled = false;
  sphere.renderOrder = -1000;
  return { sphere, uniforms };
}

export function setupAnimatedSkyboxes(scene, camera) {
  const daySky = createSkySphere(dayFragmentShader, 1);
  const nightSky = createSkySphere(nightFragmentShader, 0);
  scene.add(daySky.sphere, nightSky.sphere);

  let nightMix = 0;
  // Só a esfera ativa é desenhada: a outra teria peso 0 mas ainda pagaria o
  // shader de tela inteira (nuvens/estrelas).
  const applyVisibility = () => {
    daySky.sphere.visible = nightMix === 0;
    nightSky.sphere.visible = nightMix === 1;
  };
  applyVisibility();
  return {
    setNight(isNight) {
      nightMix = isNight ? 1 : 0;
      daySky.uniforms.uWeight.value = 1 - nightMix;
      nightSky.uniforms.uWeight.value = nightMix;
      applyVisibility();
    },
    /** Compila o shader da esfera oculta para a troca dia/noite não travar. */
    warmUp(renderer) {
      daySky.sphere.visible = true;
      nightSky.sphere.visible = true;
      renderer.compile(scene, camera);
      applyVisibility();
    },
    update(time) {
      daySky.sphere.position.copy(camera.position);
      nightSky.sphere.position.copy(camera.position);
      daySky.uniforms.uTime.value = time;
      nightSky.uniforms.uTime.value = time;
    },
  };
}
