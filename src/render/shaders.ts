import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration';
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import { BONES } from './bones';
import { HALF, PLACES } from '../sim/map';

const S = ShaderStore.ShadersStore;
export const LAMPS = 16;
/** People are looked up by row in a table of bones. After the bones come where they stand and which way they face, then how much they glow and how much they are hidden. */
export const BONE_W = BONES * 3 + 2;

const HASH = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
float b2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float b4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a); }
`;
// Wind moves in eight steps a second, so it looks drawn, not simulated.
const SWAY = `
uniform float time; uniform float gust;
vec3 sway(vec3 w, float kind, float high){
  float t = floor(time * 8.0) / 8.0;
  if (kind > 3.5 && kind < 5.5) { float k = (kind > 4.5 ? 0.09 : 0.035 * high) * gust; w.xz += vec2(sin(t * 1.7 + w.x * 0.6 + w.z * 0.4), cos(t * 1.3 + w.z * 0.7)) * k; }
  return w;
}`;
const BONEY = `
uniform highp sampler2D bones;
vec4 cellAt(int x, float row){ return texelFetch(bones, ivec2(x, int(row + 0.5)), 0); }
void pose(vec2 b, vec3 p, vec3 n, out vec3 q, out vec3 m){
  int i = int(b.x + 0.5) * 3; vec4 r0 = cellAt(i, b.y), r1 = cellAt(i + 1, b.y), r2 = cellAt(i + 2, b.y);
  q = vec3(dot(r0, vec4(p, 1.0)), dot(r1, vec4(p, 1.0)), dot(r2, vec4(p, 1.0))); m = normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)));
}
vec3 yawed(vec3 p, float a){ float s = sin(a), c = cos(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
`;
const ATTR = `precision highp float; precision highp sampler2DArray;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec3 tex; attribute vec2 bone;
`;
const VARY = `varying vec3 vN; varying vec4 vC; varying vec3 vW; varying vec3 vT; varying float vD; varying vec3 vS;
`;

/** Light, shared by everything that has any. Sums are done in real light, and only squeezed into the palette at the very end. */
const LIGHT = `precision highp float; precision highp sampler2DArray; precision highp int;
${VARY}
uniform vec3 eye; uniform vec3 fwd; uniform vec3 focus; uniform float persp;
uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyCol; uniform vec3 dirtCol; uniform vec3 fogCol; uniform vec4 fogP;
uniform vec4 lampP[${LAMPS}]; uniform vec3 lampC[${LAMPS}];
uniform mat4 sunVP; uniform sampler2D sunMap; uniform float time; uniform float wet; uniform float rain; uniform float night;
uniform vec2 anchor; uniform float above; uniform vec4 power[${PLACES.length}]; uniform vec4 torchP; uniform vec3 torchD; uniform sampler2D growth; uniform float clean;
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN;
${HASH}
float unpack(vec4 c){ return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
// Whether the lights are on here. Each place has its own breaker.
float powered(vec2 p){ float on = 1.0; for (int i = 0; i < ${PLACES.length}; i++) if (distance(p, power[i].xy) < power[i].z) on = power[i].w; return on; }
// How thick the Seam has grown here, ragged at the edges by whole pixels.
float grown(vec3 w){ vec2 c = floor(w.xz * 12.0) / 12.0; float g = texture2D(growth, w.xz / ${HALF * 2}.0 + 0.5).r; return g <= 0.0 ? 0.0 : g + (noise(c * 1.7 + floor(w.y * 6.0) * 0.3) * 0.6 + noise(c * 5.1) * 0.4 - 0.5) * 0.7; }
vec3 flesh(vec3 w, vec3 n, out float glow){
  vec2 q = floor((abs(n.y) > 0.6 ? w.xz : vec2(w.x + w.z, w.y)) * 12.0) / 12.0; float v = abs(noise(q * 0.9) * 0.65 + noise(q * 2.3) * 0.35 - 0.5), k = noise(q * 3.1);
  float beat = 0.55 + 0.45 * sin(floor(time * 6.0) / 6.0 * 2.2 + noise(q * 0.3) * 9.0); glow = (v < 0.016 ? beat : 0.0) * (above > 0.5 ? 0.1 : 1.0); // From above it would drown out everything standing on it.
  return pow(mix(vec3(0.21, 0.12, 0.17), vec3(0.34, 0.17, 0.22), k) * (v < 0.05 ? 1.35 : 1.0), vec3(2.2));
}
float sunlit(vec3 w, float slack){
  vec4 p = sunVP * vec4(w, 1.0); vec3 q = p.xyz * 0.5 + 0.5;
  if (q.x < 0.005 || q.y < 0.005 || q.x > 0.995 || q.y > 0.995) return 1.0;
  return unpack(texture2D(sunMap, q.xy)) + slack < q.z ? 0.0 : 1.0;
}
// Clouds go over and their shadows cross the town.
float cloud(vec2 p){ float n = noise(p * 0.022 + time * vec2(0.03, 0.012)) * 0.65 + noise(p * 0.06 + time * 0.03) * 0.35; return mix(1.0, smoothstep(0.24, 0.46, n), 0.55); }
vec3 lit(vec3 alb, vec3 n, vec3 w, vec3 at, float slack, float wrap, float shine){
  float d = clamp((dot(n, sunDir) + wrap) / (1.0 + wrap), 0.0, 1.0), s = d > 0.0 ? sunlit(at, slack) * cloud(w.xz) : 0.0;
  vec3 l = mix(dirtCol, skyCol, n.y * 0.5 + 0.5) + sunCol * d * s;
  vec3 v = persp > 0.5 ? normalize(eye - w) : -fwd; vec3 g = sunCol * s * pow(max(0.0, dot(n, normalize(sunDir + v))), 24.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 q = lampP[i].xyz - w; float r = length(q), a = max(0.0, 1.0 - r / max(0.01, lampP[i].w)); if (a <= 0.0) continue;
    q /= r; a *= a; l += lampC[i] * a * (0.3 + 0.7 * max(0.0, dot(n, q) * (1.0 - wrap * 0.4) + wrap * 0.4)); g += lampC[i] * a * pow(max(0.0, dot(n, normalize(q + v))), 20.0);
  }
  if (torchP.w > 0.0) { vec3 q = torchP.xyz - w; float r = length(q); q /= r; float c = dot(-q, torchD), a = smoothstep(0.86, 0.97, c) * torchP.w / (1.0 + r * r * 0.012) * smoothstep(48.0, 20.0, r); l += vec3(1.5, 1.42, 1.2) * a * (0.25 + 0.75 * max(0.0, dot(n, q))); }
  return alb * l + g * shine * (1.0 - 0.72 * night);
}
vec3 haze(vec3 c, vec3 w){
  float d = persp > 0.5 ? distance(w, eye) : distance(w.xz, focus.xz) * 1.15;
  // Everything has gone by the time the picture stops, so that nothing is ever seen to arrive.
  float f = max(1.0 - exp(-max(0.0, d - fogP.x) * fogP.y), persp > 0.5 ? smoothstep(400.0, 610.0, d) : 0.0);
  // Mist lies in hollows and over water, and never right where you stand.
  float low = fogP.z * smoothstep(fogP.w, 0.0, w.y + 0.6) * smoothstep(0.32, 0.75, noise(w.xz * 0.07 + time * vec2(0.05, 0.02)) * 0.7 + noise(w.xz * 0.19 - time * 0.04) * 0.3);
  return mix(c, fogCol, clamp(f + low * (persp > 0.5 ? smoothstep(14.0, 90.0, d) : 1.0), 0.0, 1.0));
}
vec3 paint(vec3 c, float v){ return pow(clamp(c * v * 2.0, 0.0, 1.0), vec3(2.2)); }
`;

// ---- Buildings, props, trees and grass
S.solidVertexShader = `${ATTR}
uniform mat4 VP; uniform vec3 eye; uniform vec3 fwd;
${SWAY}
#include<instancesDeclaration>
${VARY}
void main(){
#include<instancesVertex>
  vec4 w = finalWorld * vec4(position, 1.0); float kind = floor(color.a * 8.0 + 0.5);
  w.xyz = sway(w.xyz, kind, max(0.0, position.y));
  vN = normalize(mat3(finalWorld) * normal); vC = color; vW = w.xyz; vT = tex; vS = finalWorld[3].xyz; vD = dot(w.xyz - eye, fwd); gl_Position = VP * w;
}`;
S.solidFragmentShader = `${LIGHT}
uniform sampler2DArray tiles;
void main(){
  float kind = floor(vC.a * 8.0 + 0.5); vec4 t = texture(tiles, vT);
  bool leafy = kind > 3.5 && kind < 5.5;
  if ((leafy || (kind > 6.5 && kind < 7.5)) && t.a < 0.45) discard;
  // A commander can see down through the leaves.
  if (leafy && kind < 4.5 && above > 0.5 && b4(gl_FragCoord.xy) < 0.62) discard;
  vec3 n = normalize(vN), c; float wetness = 0.0;
  vec3 alb = paint(vC.rgb, t.r);
  if (leafy) {
    if (kind > 4.5) { alb = paint(vC.rgb * (0.86 + 0.3 * noise(vS.xz * 0.13)), t.r); c = lit(alb, vec3(0.0, 1.0, 0.0), vW, vS + vec3(0.0, 0.25, 0.0), 0.004, 0.0, 0.0); }
    else { vec3 a2 = alb * (0.85 + 0.3 * hash(floor(vS.xz))); float back = max(0.0, -dot(n, sunDir)) * 0.35; c = lit(a2, n, vW, vW + sunDir * 0.7, 0.004, 0.35, 0.0) + a2 * sunCol * back * 0.6; }
    oN = vec4(n * 0.4, vD);
  } else {
    // Rain darkens what faces up and makes it shine.
    float up = smoothstep(0.2, 0.8, n.y); alb *= mix(1.0, 0.62, up * wet * 0.8);
    c = lit(alb, n, vW, vW + n * 0.06, 0.0009, 0.0, kind > 5.5 && kind < 6.5 ? 0.6 : up * rain * 0.12);
    oN = vec4(n, vD);
    if (kind > 5.5 && kind < 6.5) wetness = 0.12;
    float on_ = powered(vW.xz);
    if (kind < 0.5) c += alb * vec3(1.0, 0.85, 0.7) * on_ * step(0.5, t.r) * mix(0.12, 1.5, smoothstep(0.2, 0.8, night));
    else if (kind < 1.5) { // glass: dark by day, and lit after dusk where somebody is awake
      float home = hash(floor(vW.xz * 0.31) + floor(vW.y * 0.4)), on = step(0.45, home) * smoothstep(0.35, 0.75, night) * on_;
      vec2 q = fract(vT.xy * 26.0); float pane = step(0.12, q.x) * step(0.12, q.y);
      c = mix(c + skyCol * 0.1, vec3(1.35, 0.86, 0.48) * (0.55 + 0.55 * pane) * (0.92 + 0.08 * sin(floor(time * 7.0) + home * 40.0)), on); wetness = 0.18 * (1.0 - on);
    } else if (kind < 2.5) { c = mix(c, vC.rgb * vC.rgb * mix(1.1, 3.6, smoothstep(0.1, 0.7, night + fogP.z * 0.5)), on_); }
    else if (kind < 3.5) { float f = 0.7 + 0.3 * sin(floor(time * 8.0) / 8.0 * 3.0 + vS.x + vW.y * 2.0); c += vC.rgb * vC.rgb * (0.5 + 1.6 * f); }
    float gr = clean > 0.5 ? 0.0 : grown(vW); if (gr > 0.5) { float gl; vec3 fl = flesh(vW, n, gl); c = lit(fl, n, vW, vW + n * 0.06, 0.0009, 0.0, 0.5) + vec3(0.55, 0.16, 1.1) * gl; wetness = 0.1; }
  }
  oC = vec4(haze(c, vW), wetness);
}`;

// ---- People and creatures, one mesh for each kind of body, drawn once for each that is alive. `who` is their row in the table of bones.
const WHO = `attribute float who;
`;
S.figureVertexShader = `${ATTR}${WHO}
uniform mat4 VP; uniform vec3 eye; uniform vec3 fwd;
${BONEY}${VARY}
void main(){
  vec3 q, m; pose(vec2(bone.x, who), position, normal, q, m); vec4 at = cellAt(${BONES * 3}, who);
  vec3 w = at.xyz + yawed(q, at.w);
  vN = yawed(m, at.w); vC = color; vW = w; vT = tex; vS = cellAt(${BONES * 3 + 1}, who).xyz; vD = dot(w - eye, fwd); gl_Position = VP * vec4(w, 1.0);
}`;
S.figureFragmentShader = `${LIGHT}
uniform sampler2DArray tiles;
void main(){ // vS is (hurt, hidden, picked out)
  if (vS.y > b4(gl_FragCoord.xy)) discard;
  float kind = floor(vC.a * 8.0 + 0.5); vec3 n = normalize(vN), alb = paint(vC.rgb, texture(tiles, vT).r);
  vec3 c = lit(alb, n, vW, vW + n * 0.05, 0.0009, 0.12, kind < 6.5 ? 0.9 : 0.0);
  if (kind > 2.5 && kind < 3.5) c += vC.rgb * vC.rgb * (1.2 + 0.7 * sin(floor(time * 8.0) / 8.0 * 4.0 + vW.y * 3.0));
  if (kind > 1.5 && kind < 2.5) c = vC.rgb * vC.rgb * 2.2;
  c = mix(c, vec3(0.95, 0.17, 0.11), vS.x * 0.55); c += alb * vS.z + vec3(0.02, 0.03, 0.04) * vS.z;
  oN = vec4(n, vD); oC = vec4(haze(c, vW), 0.0);
}`;
// What is in your own hands. It lives in front of the eye, and in a thin slice of depth all of its own, so that it never goes into a wall.
S.handVertexShader = `${ATTR}
uniform mat4 VP; uniform vec3 eye; uniform vec3 fwd; uniform vec3 right; uniform vec3 up; uniform vec4 cell;
${BONEY}${VARY}
void main(){
  vec3 q, m; pose(vec2(bone.x, cell.x), position, normal, q, m); q.xy *= cell.y;
  vec3 w = eye + right * q.x + up * q.y + fwd * q.z;
  vN = normalize(right * m.x + up * m.y + fwd * m.z); vC = color; vW = w; vT = tex; vS = position; vD = 0.3 + q.z * 0.25; vec4 p = VP * vec4(w, 1.0); p.z = (p.z / p.w * 0.04 - 0.955) * p.w; gl_Position = p;
}`;
S.handFragmentShader = `${LIGHT}
uniform sampler2DArray tiles;
void main(){
  float kind = floor(vC.a * 8.0 + 0.5); vec3 n = normalize(vN), alb = paint(vC.rgb, texture(tiles, vT).r);
  vec3 c = lit(alb, n, vW, eye + sunDir * 0.3, 0.0012, 0.15, kind < 6.5 ? 0.7 : 0.0) + alb * (skyCol + 0.03) * 0.25;
  if (kind > 2.5 && kind < 3.5) c += vC.rgb * vC.rgb * (1.0 + 0.6 * sin(floor(time * 8.0) / 8.0 * 4.0));
  if (kind > 1.5 && kind < 2.5) c = vC.rgb * vC.rgb * 2.6;
  oN = vec4(n, vD); oC = vec4(c, 0.0);
}`;

// ---- Trees have their picture taken once, colour on one side and shape on the other.
const PHOTO = `precision highp float; precision highp sampler2DArray;
${VARY}
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN;
uniform sampler2DArray tiles;
void main(){ vec4 t = texture(tiles, vT); float kind = floor(vC.a * 8.0 + 0.5); if (kind < 4.5 && kind > 3.5 && t.a < 0.45) discard; oC = vec4(clamp(vC.rgb * t.r * 2.0, 0.0, 1.0), 1.0); oN = vec4(normalize(vN) * 0.5 + 0.5, 1.0); }`;
S.plateVertexShader = `${ATTR}
uniform vec4 cell; uniform vec4 sheet; uniform float tilt; uniform mat4 world;
${VARY}
void main(){ // a tree, once, into its own rectangle
  float c = cos(tilt), s = sin(tilt); vec3 q = position; vec3 up = vec3(0.0, c, s), f = vec3(0.0, -s, c);
  vec2 px = vec2(q.x * sheet.w + cell.z * 0.5, dot(q, up) * sheet.w + 10.0);
  gl_Position = vec4((cell.xy + px) / sheet.xy * 2.0 - 1.0, dot(q, f) * 0.05, 1.0); vN = normal; vC = color; vT = tex; vW = q; vD = 0.0; vS = q;
}`;
S.plateFragmentShader = PHOTO;

// ---- Those photographs stood up in the world. position is the corner; the shader is told which rectangle.
S.standeeVertexShader = `${ATTR}
uniform mat4 VP; uniform vec3 eye; uniform vec3 fwd; uniform vec3 right; uniform vec4 sheet; uniform vec4 cell; uniform float tilt; uniform float time; uniform float gust;
#include<instancesDeclaration>
${VARY}
void main(){
#include<instancesVertex>
  vec3 o = finalWorld[3].xyz; float k = length(finalWorld[1].xyz); vec3 r = normalize(vec3(right.x, 0.0, right.z)); vec2 px = position.xy;
  // Every other tree is the mirror image of its neighbour.
  float flip = fract(o.x * 3.7) > 0.5 ? -1.0 : 1.0;
  vec3 w = o + r * (px.x - 0.5) * flip * cell.z / sheet.w * k + vec3(0.0, (px.y * cell.w - 10.0) / sheet.w / cos(tilt) * k, 0.0);
  vT = vec3((cell.xy + px * cell.zw) / sheet.xy, flip); vN = vec3(o.x, 0.0, k); vC = vec4(cell.xy / sheet.xy, cell.zw / sheet.xy); vW = w; vS = o; vD = dot(w - eye, fwd); gl_Position = VP * vec4(w, 1.0);
}`;
const FACE = `vec3 n = texture2D(shape, uv).xyz * 2.0 - 1.0; vec3 r = normalize(vec3(right.x, 0.0, right.z)), f = vec3(-r.z, 0.0, r.x);`;
S.standeeFragmentShader = `${LIGHT}
uniform sampler2D look; uniform sampler2D shape; uniform vec3 right; uniform vec4 sheet; uniform float gust; uniform float span;
void main(){
  // Close to, a real tree stands here instead.
  if (distance(vS.xz, focus.xz) < span) discard;
  // Wind shifts whole rows of pixels, more toward the top, the way it was done when that was the only way.
  vec2 uv = vT.xy; float high = (uv.y - vC.y) / vC.w; uv.x += floor(sin(floor(time * 6.0) / 6.0 * 1.6 + vS.x + high * 3.0) * high * 2.2 * gust + 0.5) / sheet.x;
  if (uv.x < vC.x || uv.x > vC.x + vC.z) discard;
  vec4 a = texture2D(look, uv); if (a.a < 0.5) discard;
  ${FACE} n.x *= vT.z; n = normalize(r * n.x + vec3(0.0, n.y, 0.0) + f * n.z);
  vec3 alb = pow(a.rgb, vec3(2.2)) * (0.85 + 0.3 * hash(floor(vS.xz)));
  // Follow the light out past its own crown before asking what is in the way, or a flat tree would shade itself in stripes.
  float out_ = vC.z * sheet.x / sheet.w * 0.58 * vN.z / max(0.4, length(sunDir.xz));
  vec3 c = lit(alb, n, vW, vec3(vS.x, vW.y, vS.z) + r * dot(vW - vS, r) * 0.8 + sunDir * out_ + vec3(0.0, (hash(floor(uv * sheet.xy * 0.5)) - 0.5) * 1.3, 0.0), 0.002, 0.3, 0.0) + alb * sunCol * max(0.0, -dot(n, sunDir)) * 0.2;
  oN = vec4(n * 0.4, vD); oC = vec4(haze(c, vW), 0.0);
}`;

// ---- The ground
S.landVertexShader = `${ATTR}
uniform mat4 VP; uniform vec3 eye; uniform vec3 fwd;
${VARY}
void main(){ vN = normal; vC = color; vW = position; vT = tex; vS = position; vD = dot(position - eye, fwd); gl_Position = VP * vec4(position, 1.0); }`;
S.landFragmentShader = `${LIGHT}
uniform sampler2DArray tiles; uniform sampler2D splat; uniform float span;
float tile(vec2 p, float l){ return texture(tiles, vec3(p, l)).r; }
void main(){
  vec2 p = vW.xz, cell = floor(p * 24.0) / 24.0, uv = p / ${(128 / 24).toFixed(5)}; vec3 n = normalize(vN);
  vec4 s = texture2D(splat, p / span + 0.5); // trodden, stony, hollow, tarmac
  // Edges between one ground and another are ragged by whole pixels.
  float rag = noise(cell * 1.3) * 0.5 + noise(cell * 4.7) * 0.3 + hash(cell) * 0.2;
  float slope = 1.0 - n.y;
  vec3 c = mix(vec3(0.30, 0.35, 0.20), vec3(0.39, 0.37, 0.215), smoothstep(0.35, 0.7, noise(p * 0.05 + 3.0))); float v = tile(uv, 12.0);
  if (hash(floor(p * 12.0)) > 0.972 - 0.03 * noise(p * 0.12)) { c = mix(vec3(0.55, 0.28, 0.16), vec3(0.48, 0.36, 0.2), hash(floor(p * 12.0) + 9.0)); v = 0.5; } // fallen leaves
  float worn = s.r + (rag - 0.5) * 0.75;
  if (worn > 0.3) { c = vec3(0.47, 0.38, 0.27); v = tile(uv, 14.0); }
  if (worn > 0.62) { c = vec3(0.385, 0.312, 0.24); v = tile(uv, 13.0); }
  if (s.g + slope * 2.4 + (rag - 0.5) * 0.5 > 0.92) { c = vec3(0.47, 0.44, 0.41); v = tile(vec2(uv.x + uv.y * 0.3, vW.y / 5.333 + uv.y * 0.6), 15.0); }
  // Tarmac, patched, with weeds at the edges and what is left of the paint down the middle.
  float tar = s.a + (rag - 0.5) * 0.22; if (tar > 0.5) { c = mix(vec3(0.27, 0.27, 0.285), vec3(0.33, 0.325, 0.32), step(0.62, noise(floor(p * 3.0) / 3.0 * 0.23))); v = tile(uv, 22.0); if (s.a > 0.968 && hash(cell) > 0.34) { c = vec3(0.5, 0.48, 0.43); v = 0.5; } }
  vec3 alb = paint(c, v);
  // Water stands in the hollows of anything trodden, and rises with the rain.
  float hard = max(s.r, s.a); float dip = s.b * smoothstep(0.45, 0.7, hard) + (noise(p * 0.5 + 20.0) * 0.82 + noise(p * 1.7) * 0.18 - 0.5) * 0.9;
  float deep = dip - mix(1.1, 0.62, wet), pool = step(0.0, deep) * step(0.35, hard) * step(0.98, n.y), damp = smoothstep(-0.16, 0.0, deep) * step(0.3, hard);
  alb *= mix(1.0, 0.55, max(damp, wet * 0.55 * smoothstep(0.1, 0.5, s.r + s.a) + wet * 0.25));
  float shine = tar > 0.5 ? 0.16 * wet : 0.0, gl = 0.0, gr = grown(vW); if (gr > 0.42) { alb = flesh(vW, n, gl); pool = 0.0; shine = 0.12; }
  if (pool > 0.5) {
    alb *= 0.45; shine = 0.62 - 0.27 * night; // After dark a mirror of lamps and sky is hard to see past.
    if (rain > 0.05) for (int i = 0; i < 2; i++) { // rings where drops land
      vec2 g = floor(p * 1.6 + float(i) * 0.5), o = vec2(hash(g + float(i)), hash(g + 7.0)); float a = fract(time * 1.4 + hash(g + 3.0)), d = length((p * 1.6 + float(i) * 0.5 - g) - (0.25 + o * 0.5));
      if (hash(g + floor(time * 1.4 + hash(g + 3.0))) < rain * 0.8 && abs(d - a * 0.38) < 0.045) { n = normalize(n + vec3(0.35, 0.0, 0.2) * (1.0 - a)); alb += 0.09 * (1.0 - a); }
    }
  } else if (rain > 0.05 && hash(floor(p * 12.0) + floor(time * 14.0)) > 1.0 - rain * 0.006) alb += 0.16;
  vec3 col = lit(alb, n, vW, vW + n * 0.06, 0.0012, 0.0, (damp * 0.1 + pool * 0.5) * (0.4 + wet)) + vec3(0.55, 0.16, 1.1) * gl * smoothstep(0.42, 0.7, gr);
  oN = vec4(n, vD); oC = vec4(haze(col, vW), shine * (1.0 - clamp((distance(vW.xz, focus.xz) - 40.0) / 40.0, 0.0, 0.8)));
}`;

S.creekVertexShader = S.landVertexShader;
S.creekFragmentShader = `${LIGHT}
void main(){
  vec2 p = vW.xz; float t = floor(time * 10.0) / 10.0; vec2 q = floor(p * 24.0) / 24.0;
  // Long streaks pulled along by the current, which runs south.
  float a = noise(vec2(q.y * 0.55 + t * 0.9, q.x * 2.6)) * 0.6 + noise(vec2(q.y * 1.6 + t * 1.5, q.x * 5.0)) * 0.4, edge = vC.r;
  vec3 c = a > 0.72 ? vec3(0.42, 0.5, 0.48) : a > 0.5 ? vec3(0.17, 0.27, 0.28) : vec3(0.11, 0.2, 0.23);
  if (edge + (a - 0.5) * 0.5 > 0.86) c = vec3(0.6, 0.62, 0.56);
  vec3 n = normalize(vec3((a - 0.5) * 0.16, 1.0, (noise(q * 3.0 + t) - 0.5) * 0.12));
  oN = vec4(n, vD); oC = vec4(haze(lit(pow(c, vec3(2.2)), n, vW, vW + vec3(0.0, 0.1, 0.0), 0.0012, 0.0, 0.8), vW), a > 0.72 ? 0.1 : 0.5);
}`;

// ---- Sky
S.skyVertexShader = `${ATTR}
uniform mat4 VP; uniform vec3 eye; ${VARY}
void main(){ vW = position; vN = normal; vC = color; vT = tex; vS = position; vD = 0.0; vec4 p = VP * vec4(eye + position * 90.0, 1.0); p.z = p.w * 0.99999; gl_Position = p; }`;
S.skyFragmentShader = `precision highp float;
${VARY}
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN;
uniform vec3 fogCol; uniform vec3 topCol; uniform vec3 sunCol; uniform vec3 sunDir; uniform float night; uniform float time; uniform float dull;
${HASH}
void main(){
  vec3 d = normalize(vW); float h = d.y, a = atan(d.x, d.z);
  vec3 c = mix(fogCol, topCol, pow(clamp(h * 1.7, 0.0, 1.0), 0.7));
  float s = max(0.0, dot(d, sunDir)); c += sunCol * (pow(s, 6.0) * 0.1 + pow(s, 40.0) * 0.18) * (1.0 - dull);
  if (s > (night > 0.6 ? 0.9991 : 0.9985)) c = mix(c, night > 0.6 ? vec3(0.8, 0.85, 0.9) : sunCol * 1.4 + 0.5, 1.0 - dull);
  if (night > 0.3 && h > 0.0) { vec2 g = floor(vec2(a * 150.0, h * 170.0)); float r = hash(g); if (r > 0.9955) c += vec3(0.5, 0.55, 0.65) * (night - 0.3) * (1.0 - dull) * (0.5 + 0.5 * sin(floor(time * 4.0) * 0.7 + r * 900.0)) * smoothstep(0.02, 0.3, h); }
  // Clouds in flat, stacked shapes with a lit edge.
  if (h > 0.02) { vec2 q = d.xz / (h + 0.22) * 1.5 + time * vec2(0.006, 0.002); float n = noise(q * 1.4) * 0.55 + noise(q * 3.3) * 0.3 + noise(q * 8.0) * 0.15, k = n - mix(0.54, 0.3, dull);
    if (k > 0.0) c = mix(c, mix(fogCol * 1.12 + sunCol * 0.13, mix(fogCol, topCol, 0.45) * 0.88, smoothstep(0.0, 0.2, k)), clamp(k * 14.0, 0.0, 0.85) * smoothstep(0.02, 0.14, h)); }
  // Two rows of far hills.
  float far = 0.075 + 0.05 * noise(vec2(a * 3.0, 1.0)) + 0.022 * noise(vec2(a * 11.0, 4.0)), mid = 0.035 + 0.045 * noise(vec2(a * 4.6 + 9.0, 7.0)) + 0.012 * noise(vec2(a * 40.0, 2.0));
  if (h < far) c = mix(fogCol, topCol * 0.55, 0.36); if (h < mid) c = mix(fogCol, topCol * 0.3, 0.52); if (h < 0.0) c = fogCol;
  oC = vec4(c, 0.0); oN = vec4(0.0);
}`;

// ---- Smoke, flames and embers: points that carry their own life story. position is the source, normal is (corner, corner, seed), tex.x the kind.
S.puffVertexShader = `${ATTR}
uniform mat4 VP; uniform vec3 eye; uniform vec3 fwd; uniform vec3 right; uniform vec3 up; uniform float time; uniform float gust; uniform float wind;
${VARY}
void main(){
  float seed = normal.z, kind = tex.x, rate = kind < 0.5 ? 0.13 : kind < 1.5 ? 1.5 : 0.55, t = floor(time * 12.0) / 12.0, life = fract(t * rate + seed), size; vec3 o = position;
  float turn = seed * 40.0 + floor(t * rate + seed) * 2.4;
  if (kind < 0.5) { o.y += life * 5.2; o.xz += vec2(0.75, 0.3) * life * life * 4.6 * gust + vec2(sin(turn), cos(turn)) * 0.3 * life; size = 0.22 + life * 0.95; }
  else if (kind < 1.5) { o.y += life * 0.85; o.xz += vec2(sin(turn), cos(turn)) * 0.2 * (1.0 - life); size = 0.24 * (1.0 - life * 0.85); }
  else { o.y += life * 2.6; o.xz += vec2(sin(turn + life * 5.0), cos(turn + life * 4.0)) * (0.2 + life * 0.45); size = 0.028; }
  vec3 w = o + (right * normal.x + up * normal.y) * size;
  vN = vec3(normal.xy, seed); vC = vec4(kind, life, size, 1.0); vW = w; vT = tex; vS = o; vD = dot(w - eye, fwd); gl_Position = VP * vec4(w, 1.0);
}`;
S.puffFragmentShader = `${LIGHT}
void main(){
  float kind = vC.x, life = vC.y, r = length(vN.xy); vec3 c;
  if (kind < 1.5 && r + noise(vN.xy * 2.5 + vN.z * 30.0) * 0.5 > 1.1) discard;
  if (kind < 0.5) {
    if ((1.0 - life) * smoothstep(0.0, 0.08, life) * 0.72 < b4(gl_FragCoord.xy + anchor)) discard;
    c = (skyCol * 0.8 + dirtCol * 0.3 + sunCol * 0.2 * (0.6 + 0.4 * vN.y) + 0.004) * 0.5;
    for (int i = 0; i < ${LAMPS}; i++) { float a = max(0.0, 1.0 - distance(lampP[i].xyz, vW) / max(0.01, lampP[i].w)); c += lampC[i] * a * a * 0.12; }
    c = haze(c, vW);
  } else c = mix(vec3(3.2, 1.5, 0.42), vec3(1.7, 0.32, 0.06), life) * (kind > 1.5 ? 1.1 : 0.55 + 0.65 * smoothstep(0.1, 0.6, night));
  oN = vec4(0.0, 0.3, 0.0, vD); oC = vec4(c, 0.0);
}`;

// ---- Blood, powder smoke and flashes. position is the middle, normal is (corner, corner, size), tex is (kind, life, seed).
S.sparkVertexShader = `${ATTR}
uniform mat4 VP; uniform vec3 eye; uniform vec3 fwd; uniform vec3 right; uniform vec3 up;
${VARY}
void main(){ vec3 w = position + (right * normal.x + up * normal.y) * normal.z; vN = normal; vC = color; vW = w; vT = tex; vS = position; vD = dot(w - eye, fwd); gl_Position = VP * vec4(w, 1.0); }`;
S.sparkFragmentShader = `${LIGHT}
void main(){
  float kind = vT.x, life = vT.y; vec2 q = vN.xy; vec3 c = vC.rgb;
  if (kind < 0.5) {
    if (length(q) + noise(q * 2.5 + vT.z * 3.0) * 0.5 > 1.1 || (1.0 - life) * 0.62 < b4(gl_FragCoord.xy + anchor)) discard;
    c = (skyCol * 0.9 + dirtCol * 0.3 + sunCol * 0.3) * 0.6; for (int i = 0; i < ${LAMPS}; i++) { float a = max(0.0, 1.0 - distance(lampP[i].xyz, vW) / max(0.01, lampP[i].w)); c += lampC[i] * a * a * 0.2; } c = haze(c, vW);
  } else if (kind < 1.5) c = haze(c * (skyCol + dirtCol + sunCol * 0.6 + 0.02), vW);
  // A flash is a star with four points.
  else if (abs(q.x) * abs(q.y) * 9.0 + length(q) * 0.75 > 0.8) discard;
  oN = vec4(0.0, 0.3, 0.0, vD); oC = vec4(c, 0.0);
}`;

// ---- What the sun sees
const PACK = `vec4 pack(float d){ vec4 e = fract(vec4(1.0, 255.0, 65025.0, 16581375.0) * clamp(d, 0.0, 0.99999)); return e - e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0); }`;
S.shadeVertexShader = `${ATTR}
uniform mat4 VP;
${SWAY}
#include<instancesDeclaration>
varying vec3 vT; varying float vK; varying float vZ;
void main(){
#include<instancesVertex>
  vec4 w = finalWorld * vec4(position, 1.0); vK = floor(color.a * 8.0 + 0.5); w.xyz = sway(w.xyz, vK, max(0.0, position.y)); vT = tex; gl_Position = VP * w; vZ = gl_Position.z * 0.5 + 0.5;
}`;
S.shadeFragmentShader = `precision highp float; precision highp sampler2DArray;
varying vec3 vT; varying float vK; varying float vZ; uniform sampler2DArray tiles; ${PACK}
void main(){ if (((vK > 3.5 && vK < 5.5) || (vK > 6.5 && vK < 7.5)) && texture(tiles, vT).a < 0.45) discard; gl_FragColor = pack(vZ); }`;
S.figshadeVertexShader = `${ATTR}${WHO}
uniform mat4 VP; ${BONEY} varying vec3 vT; varying float vK; varying float vZ;
void main(){ vec3 q, m; pose(vec2(bone.x, who), position, normal, q, m); vec4 at = cellAt(${BONES * 3}, who); gl_Position = VP * vec4(at.xyz + yawed(q, at.w), 1.0); vT = tex; vK = 8.0; vZ = gl_Position.z * 0.5 + 0.5; }`;
S.figshadeFragmentShader = S.shadeFragmentShader;

// ======== Finishing: whole-picture steps, each a fragment shader over the last picture.
const POST = `precision highp float; varying vec2 vUV; uniform vec2 res; uniform vec2 anchor;
${HASH}`;

/** Reflections, edges and light shafts, while the picture still knows its own depth. */
export const COMPOSE = `${POST}
uniform sampler2D pic; uniform sampler2D geo; uniform sampler2D sunMap; uniform mat4 sunVP;
uniform vec3 eye; uniform vec3 right; uniform vec3 up; uniform vec3 fwd; uniform vec2 half_; uniform float persp;
uniform vec3 fogCol; uniform vec3 topCol; uniform vec3 sunCol; uniform vec3 sunDir; uniform float edges; uniform float shafts; uniform float time; uniform sampler2D growth; uniform float veil;
vec3 at(vec2 uv, float d){ vec2 q = (uv * 2.0 - 1.0) * half_ * (persp > 0.5 ? d : 1.0); return eye + right * q.x + up * q.y + fwd * d; }
vec3 back(vec3 w){ vec3 o = w - eye; float d = dot(o, fwd), k = persp > 0.5 ? max(d, 0.05) : 1.0; return vec3(vec2(dot(o, right), dot(o, up)) / half_ / k * 0.5 + 0.5, d); }
float unpack(vec4 c){ return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
void main(){
  vec4 c = texture2D(pic, vUV), g = texture2D(geo, vUV); vec3 col = c.rgb; vec2 px = 1.0 / res;
  float d = g.w; bool sky = d < 0.001; vec3 w = at(vUV, sky ? 120.0 : d);
  if (!sky && c.a > 0.02) {
    vec3 n = normalize(g.xyz), v = persp > 0.5 ? normalize(w - eye) : fwd, r = reflect(v, n); r.y = abs(r.y);
    vec3 seen = mix(fogCol, topCol, clamp(r.y * 1.5, 0.0, 1.0)); { vec2 cq = w.xz * 0.12 + r.xz * 2.0 + time * vec2(0.02, 0.01); float cn = noise(cq) * 0.65 + noise(cq * 2.7) * 0.35; seen = mix(seen, fogCol * 1.15 + sunCol * 0.05, step(0.56, cn) * 0.55); } float t = 0.12 + 0.18 * b4(gl_FragCoord.xy + anchor);
    for (int i = 0; i < 26; i++) {
      vec3 q = back(w + r * t); if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) break;
      float s = texture2D(geo, q.xy).w; if (s > 0.001 && s < q.z - 0.04 && s > q.z - max(1.2, t * 0.5)) { seen = texture2D(pic, q.xy).rgb; break; }
      t *= 1.2; t += 0.05;
    }
    float f = 0.35 + 0.65 * pow(1.0 - max(0.0, dot(-v, n)), 2.0); col = mix(col, seen * 0.92, min(1.0, c.a * f * 1.5));
  }
  if (!sky && edges > 0.0 && length(g.xyz) > 0.7) {
    // Dark where something stops in front of something far, light along a fold toward you.
    float drop = 0.0, fold = 0.0; float lim = persp > 0.5 ? 0.25 + d * 0.035 : 0.55;
    for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(1,0) : i == 1 ? vec2(-1,0) : i == 2 ? vec2(0,1) : vec2(0,-1); vec4 q = texture2D(geo, vUV + o * px); if (q.w < 0.001) q.w = 200.0;
      if (q.w - d > lim) drop = 1.0; else if (abs(q.w - d) < lim * 0.5 && length(q.xyz) > 0.7) fold = max(fold, step(0.35, dot(normalize(g.xyz) - normalize(q.xyz), normalize(vec3(-0.3, 1.0, -0.3))))); }
    float near = persp > 0.5 ? clamp(1.0 - (d - 18.0) / 30.0, 0.0, 1.0) : 1.0;
    col *= 1.0 - drop * 0.42 * edges * near; col *= 1.0 + fold * (1.0 - drop) * 0.38 * edges * near;
  }
  // What the commander's side cannot see just now is drawn like an old photograph.
  if (veil > 0.0 && !sky) { float s = smoothstep(0.25, 0.75, texture2D(growth, w.xz / ${HALF * 2}.0 + 0.5).g + (b4(gl_FragCoord.xy + anchor) - 0.5) * 0.2); col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.3, 0.36, 0.46), col, s); }
  if (shafts > 0.0) {
    float len = persp > 0.5 ? min(sky ? 60.0 : d, 45.0) : 14.0, sum = 0.0; vec3 a = persp > 0.5 ? eye : w - fwd * len, b = persp > 0.5 ? at(vUV, len) : w; float j = b4(gl_FragCoord.xy + anchor);
    for (int i = 0; i < 14; i++) { vec3 q = mix(a, b, (float(i) + j) / 14.0); vec4 p = sunVP * vec4(q, 1.0); vec3 s = p.xyz * 0.5 + 0.5; if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) sum += 0.6; else sum += step(s.z, unpack(texture2D(sunMap, s.xy)) + 0.002) * (0.55 + 0.45 * noise(q.xz * 0.3 + time * 0.1)) * smoothstep(14.0, 1.0, q.y); }
    float toward = 0.35 + 0.9 * pow(max(0.0, dot(normalize(w - eye), sunDir)), 3.0); col += sunCol * (sum / 14.0) * shafts * toward * (persp > 0.5 ? len / 45.0 : 0.5);
  }
  gl_FragColor = vec4(max(col, 0.0), sky ? 0.0 : d);
}`;
export const BRIGHT = `${POST} uniform sampler2D pic; void main(){ vec3 s = vec3(0.0); for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) { vec3 c = texture2D(pic, vUV + (vec2(float(x), float(y)) - 0.5) * 2.0 / res).rgb; s += min(max(c - 0.75, 0.0), vec3(4.0)); } gl_FragColor = vec4(s / 4.0, 1.0); }`;
export const BLUR = `${POST} uniform sampler2D pic; uniform vec2 way; void main(){ vec4 s = texture2D(pic, vUV) * 0.204; s += (texture2D(pic, vUV + way * 1.41) + texture2D(pic, vUV - way * 1.41)) * 0.304; s += (texture2D(pic, vUV + way * 3.29) + texture2D(pic, vUV - way * 3.29)) * 0.094; gl_FragColor = s; }`;
/** Down to the palette. */
export const GRADE = `${POST}
uniform sampler2D pic; uniform sampler2D glow; uniform sampler2D table; uniform float bloom; uniform float palette; uniform float dither; uniform float rain; uniform float time; uniform vec2 scroll; uniform vec3 fogCol; uniform vec3 lift; uniform float expose;
vec3 look(vec3 c){ c = clamp(c, 0.0, 1.0) * 31.0; float b = floor(c.b + 0.5); return texture2D(table, vec2((b * 32.0 + floor(c.r + 0.5) + 0.5) / 1024.0, (floor(c.g + 0.5) + 0.5) / 32.0)).rgb; }
void main(){
  vec3 c = texture2D(pic, vUV).rgb + texture2D(glow, vUV).rgb * bloom;
  if (rain > 0.01) for (int i = 0; i < 3; i++) { // streaks in three layers, one pixel wide
    float k = float(i), wide = 5.0 + k * 3.0, tall = 46.0 + k * 22.0; vec2 q = gl_FragCoord.xy + scroll * (0.7 + k * 0.3); q.x += q.y * 0.16; float col = floor(q.x / wide), r = hash(vec2(col, k)), y = q.y + time * (330.0 + k * 140.0 + r * 90.0) + r * 700.0, row = floor(y / tall);
    if (hash(vec2(col + 0.5, row + k * 9.0)) < rain * 0.36 && floor(mod(q.x, wide)) == floor(hash(vec2(col, row)) * wide) && mod(y, tall) < 7.0 + k * 5.0) c = mix(c, fogCol * 1.25 + 0.035, 0.24 + k * 0.05);
  }
  c *= expose; c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.12) + lift * (1.0 - c) * 0.06;
  vec3 p = look(c + (b4(gl_FragCoord.xy + anchor) - 0.47) * dither); gl_FragColor = vec4(mix(c, p, palette), 1.0);
}`;
/** Up to the size of the screen, in hard squares. */
export const PRESENT = `${POST}
uniform sampler2D pic; uniform sampler2D geo; uniform sampler2D soft; uniform vec2 screen; uniform float zoom; uniform vec2 nudge; uniform vec2 margin; uniform float blurry; uniform float focal; uniform float vignette;
void main(){
  vec2 p = (vUV * screen) / zoom + margin + nudge; vec2 uv = (floor(p) + 0.5) / res; vec3 c = texture2D(pic, uv).rgb;
  if (blurry > 0.0) { float d = texture2D(geo, uv).w; if (d < 0.001) d = 200.0; float tiltY = abs(vUV.y - 0.44); float k = clamp(max((d - focal - 5.0) / 22.0, (focal - 4.5 - d) / 4.0), 0.0, 1.0); k = max(k, smoothstep(0.3, 0.62, tiltY)); c = mix(c, texture2D(soft, p / res).rgb, k * blurry); }
  vec2 e = vUV - 0.5; c *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(e, e) * 2.2);
  gl_FragColor = vec4(c, 1.0);
}`;
