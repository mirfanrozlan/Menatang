// Scene lighting, sky and atmospheric perspective. All shader colors are linear.
import * as THREE from 'three';

export function addMapLights(map, quality) {
  const { def, group } = map;
  const hemi = new THREE.HemisphereLight(...def.hemi);
  const sun = new THREE.DirectionalLight(...def.sun);
  group.add(hemi, sun, sun.target);
  map.sun = sun;
  if (!quality.shadows || map.ceiling) return;

  const shadow = sun.shadow;
  sun.castShadow = true;
  const size = quality.shadowSize || 2048;
  shadow.mapSize.set(size, size);
  Object.assign(shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 20, far: 260 });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.00018;
  shadow.normalBias = 0.035;
}

// The twelve street lamps are static. Bake their light and the fountain glow
// onto the paving once, keeping the number of real-time lights constant.
export function lightPlaza(ground, plaza, lamps, fountain) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, c.width, c.height);
  const width = ground.geometry.parameters.width;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.scale(c.width / width, c.height / width);
  ctx.globalCompositeOperation = 'lighter';
  function pool({ x, z }, color, radius) {
    const light = ctx.createRadialGradient(x, z, 0, x, z, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, 'black');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, z - radius, 2 * radius, 2 * radius);
  }
  for (const lamp of lamps) pool(lamp.position, lamp.material.color.getStyle(), 8);
  pool(fountain.position, '#54cbff', 11);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  ground.material.emissiveMap = texture;
  // The circular paving is centered on the same origin, with a smaller UV span.
  const span = 2 * plaza.geometry.parameters.radius / width;
  const center = texture.clone();
  center.repeat.setScalar(span);
  center.offset.setScalar((1 - span) / 2);
  plaza.material.emissiveMap = center;
  for (const mesh of [ground, plaza]) {
    mesh.material.emissive.set(0xffffff);
    mesh.material.emissiveIntensity = 0.13;
    mesh.receiveShadow = true;
  }
}

// The sky and the haze over the map rim use the same directional gradient.
const skyGLSL = `
  uniform vec3 zenith, horizon, sunDir, sunColor;
  uniform float sunSize;
  vec3 skyLight(vec3 ray) {
    float height = max(ray.y, 0.0);
    vec3 color = mix(horizon, zenith, 1.0 - exp(-4.0 * height));
    if (sunSize <= 0.0) return color;
    float facing = max(dot(ray, sunDir), 0.0);
    float disc = smoothstep(1.0 - 0.0007 * sunSize, 1.0 - 0.0004 * sunSize, facing);
    float halo = 0.32 * pow(facing, 18.0) + 0.6 * pow(facing, 220.0);
    return color + sunColor * (disc * 4.0 + halo);
  }
`;

// The height field curves up well beyond the walkable bounds. Let that distant
// slope take on the sky color without moving any vertices or changing heightAt.
function lightRim(material, bound, uniforms, time, clouds) {
  material.customProgramCacheKey = () => 'rim-' + clouds;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { boundary: { value: bound }, uTime: time });
    shader.vertexShader = `
      varying vec3 vGround;
      varying float vSunlight;
      uniform float uTime;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vGround = (modelMatrix * vec4(transformed, 1.0)).xyz;
      // Broad pools of moving light. Evaluate at terrain vertices and attenuate
      // only direct light, leaving sky fill and cast shadows intact.
      vec2 p = vGround.xz + vec2(0.35, 0.13) * uTime;
      float cover = sin(0.2 * p.x + 0.12 * p.y) + cos(0.28 * p.y - 0.08 * p.x)
                  + 0.5 * sin(0.45 * p.x - 0.32 * p.y);
      vSunlight = ${clouds ? 'mix(0.38, 1.0, smoothstep(-1.3, 1.1, cover))' : '1.0'};
    `);
    shader.fragmentShader = skyGLSL + `
      varying vec3 vGround;
      varying float vSunlight;
      uniform float boundary;
    ` + shader.fragmentShader
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= vSunlight;`)
      .replace('#include <fog_fragment>', `
        #include <fog_fragment>
        float edge = max(abs(vGround.x), abs(vGround.z)) / boundary;
        if (edge > 0.89) {
          // When walking at the boundary keep the ground underfoot fully lit.
          float nearRim = 1.0 - smoothstep(26.0, 70.0, distance(vGround, cameraPosition));
          edge -= 0.11 * nearRim;
          // At full haze expose the actual sky and the distant cloud meshes.
          if (edge >= 1.05) discard;
          vec3 surface = gl_FragColor.rgb;
          gl_FragColor.rgb = skyLight(normalize(vGround - cameraPosition));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb = mix(surface, gl_FragColor.rgb, smoothstep(0.89, 1.05, edge));
        }
      `);
  };
}

// Bake soft occlusion around stationary props into the ground's existing UVs.
// PlaneGeometry is rotated about X, so increasing world Z goes down the canvas.
function bakeGroundOcclusion(texture, terrain, props) {
  const c = texture.image;
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  const scale = c.width / terrain.geometry.parameters.width;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.scale(scale, scale);
  for (const { x, z, r } of props) {
    const radius = 3.2 * r + 0.6;
    const shade = ctx.createRadialGradient(x, z, 0, x, z, radius);
    shade.addColorStop(0, 'rgba(0,0,0,0.94)');
    shade.addColorStop(0.35, 'rgba(0,0,0,0.58)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }
  ctx.restore();
  texture.needsUpdate = true;
  terrain.material.aoMap = texture;
}

export function createAtmosphere(scene, time) {
  const uniforms = {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() }, sunSize: { value: 1 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: skyGLSL + `
      varying vec3 vDir;
      void main() {
        gl_FragColor = vec4(skyLight(normalize(vDir)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;

  const stars = makeStars();
  scene.add(sky, stars);
  // One active terrain at a time. Keep this linear data texture between maps.
  const occlusion = new THREE.CanvasTexture(document.createElement('canvas'));
  occlusion.image.width = occlusion.image.height = 512;
  const offset = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();

  function apply(map, look) {
    const { def, key, sun } = map;
    scene.background = new THREE.Color(def.sky);
    scene.fog = new THREE.Fog(def.fog, def.fogNear, def.fogFar);
    uniforms.zenith.value.set(look.top);
    uniforms.horizon.value.copy(scene.fog.color);
    uniforms.sunColor.value.set(look.sunColor);
    uniforms.sunSize.value = look.sunSize;
    const dir = uniforms.sunDir.value.set(...look.sunDir).normalize();
    sky.visible = !map.ceiling;
    stars.visible = !!look.stars;
    if (map.terrain && !map.ceiling && map.water == null) {
      lightRim(map.terrain.material, map.bound, uniforms, time, key !== 'volcano');
    }
    if (map.terrain && sun.castShadow) bakeGroundOcclusion(occlusion, map.terrain, map.colliders);

    offset.copy(dir).multiplyScalar(140);
    right.crossVectors(sun.up, dir).normalize();
    up.crossVectors(dir, right);
  }

  function update(camera, position, sun) {
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    const target = sun.target.position.copy(position);
    if (sun.castShadow) {
      // Move the orthographic projection in whole texels along its own axes.
      // Moving both ends together keeps the direction identical to the sky.
      const { camera: sc, mapSize } = sun.shadow;
      const step = (sc.right - sc.left) / mapSize.x;
      const x = position.dot(right), y = position.dot(up);
      target.addScaledVector(right, Math.round(x / step) * step - x);
      target.addScaledVector(up, Math.round(y / step) * step - y);
    }
    sun.position.copy(target).add(offset);
  }

  return { apply, update };
}

function makeStars() {
  const n = 1500, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection(); v.y = Math.abs(v.y) * 0.9 + 0.1; v.normalize().multiplyScalar(850);
    arr.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(2), size: 2, sizeAttenuation: false, fog: false }));
  p.frustumCulled = false; p.visible = false;
  return p;
}
