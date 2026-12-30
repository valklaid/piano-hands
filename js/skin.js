// The hands are drawn like the piano (js/piano.js): one flat skin colour, one darker colour for its shadows, plain nails and a thin line round every finger.
{
const blank = () => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.fillRect(0, 0, 1, 1); const t = new THREE.CanvasTexture(c); t.flipY = false; return t; };
let nails = null;
// Hands without nails show until the picture of the nails is ready.
function load() {
  if (nails) return nails; nails = { value: blank() }; if (!globalThis.NAILS) return nails;
  const i = new Image(); i.onload = () => { nails.value.dispose(); nails.value.image = i; nails.value.needsUpdate = true; }; i.onerror = () => console.warn('The nails did not load'); i.src = NAILS; return nails;
}

const BEND = `
  uniform mat4 bones[16]; uniform float glow[5]; attribute vec4 bi, bw; attribute vec3 laid; attribute vec2 fin; attribute float far;
  varying vec3 vLaid; varying float vGlow, vFar;
  mat4 bend() { return bones[int(bi.x+.5)]*bw.x + bones[int(bi.y+.5)]*bw.y + bones[int(bi.z+.5)]*bw.z + bones[int(bi.w+.5)]*bw.w; }`;
const VERTEX = `${BEND}
  #include <common>
  #include <shadowmap_pars_vertex>
  varying vec3 vN, vView; invariant gl_Position;
  void main() {
    mat4 bent = bend(); vec3 transformedNormal = normalize(normalMatrix * (mat3(bent) * normal)); vec4 at = modelMatrix * (bent * vec4(position, 1.)), worldPosition = at, mvPosition = viewMatrix * at;
    vN = transformedNormal; vView = mvPosition.xyz; vLaid = laid; vFar = far; vGlow = glow[int(fin.x + .5)] * smoothstep(.1, .6, fin.y);
    #include <shadowmap_vertex>
    gl_Position = projectionMatrix * mvPosition;
  }`;
const FRAGMENT = `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform sampler2D nails; uniform vec3 color, tone; uniform float show, plain; uniform vec2 cut;
  varying vec3 vN, vView, vLaid; varying float vGlow, vFar;
  void main() {
    float solid = show * (1. - smoothstep(cut.x, cut.y, vFar)); if (solid < .004) discard;
    vec2 at = vec2(vLaid.x * .5, vLaid.y), gx = dFdx(at), gy = dFdy(at); at.x += vLaid.z < 0. ? .5 : 0.; // the two halves of the picture: back of the hand, and palm
    float nail = smoothstep(.42, .58, texture2DGradEXT(nails, at, gx, gy).r), facing = dot(normalize(vN), normalize(-vView)); vec3 N = normalize(vN), L = viewMatrix[1].xyz;
    #if NUM_DIR_LIGHTS > 0
      L = directionalLights[0].direction;
    #endif
    vec3 light = mix(tone * mix(vec3(1.04, .83, .76), vec3(1.), plain), color, vGlow * .14 * (1. - plain)), dark = light * mix(vec3(.80, .62, .62), vec3(.62), plain);
    // The dark side of each finger comes from its shape alone: shadows that fingers throw on each other looked like stains.
    vec3 paint = mix(dark, light, smoothstep(.27, .33, dot(N, L)));
    paint = mix(paint, vec3(1., mix(vec2(.80, .78), vec2(1.), plain)), nail * mix(.52 * sqrt(dot(tone, vec3(.3, .6, .1))), .22, plain)); // paler than the skin around it, in light and in shadow
    float wide = clamp(fwidth(facing) * 1.6, .02, .22); paint = mix(light * vec3(.36, .20, .22), paint, smoothstep(wide * .6, wide * 1.3, facing)); // the line round it
    gl_FragColor = vec4(paint, solid);
    #include <colorspace_fragment>
  }`;

// The hand's three materials: depth only, skin, and what casts the shadow.
function materials(u) {
  const uniforms = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), u, { nails: load() });
  const skin = new THREE.ShaderMaterial({ uniforms, lights: true, transparent: true, vertexShader: VERTEX, fragmentShader: FRAGMENT, extensions: { derivatives: true, shaderTextureLOD: true } });
  const depth = new THREE.ShaderMaterial({ uniforms, lights: true, transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, vertexShader: VERTEX, fragmentShader: 'uniform vec2 cut; varying float vFar; void main() { if (vFar > cut.y) discard; gl_FragColor = vec4(1.); }' });
  const shadow = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
    vertexShader: `${BEND} varying vec2 vD; void main() { vFar = far; vLaid = laid; vGlow = fin.x; gl_Position = projectionMatrix * modelViewMatrix * (bend() * vec4(position, 1.)); vD = gl_Position.zw; }`,
    fragmentShader: '#include <packing>\nvarying vec2 vD; varying float vFar; uniform vec2 cut; void main() { if (vFar > cut.x) discard; gl_FragColor = packDepthToRGBA(.5 * vD.x / vD.y + .5); }' });
  return [depth, skin, shadow];
}
globalThis.Skin = { materials, load };
}
