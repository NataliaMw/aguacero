const common = `
uniform sampler2D uBed;
uniform sampler2D uState;
uniform sampler2D uNoise;
uniform vec4 uGrid;
uniform vec2 uCentre;
uniform vec2 uCorners[32];
uniform float uCount;
uniform float uTime;
uniform float uExag;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return textureLod(uNoise, (i + f + 0.5)/256.0, 0.0).r; }
float fbm(vec2 p){ return noise(p)*0.55 + noise(p*2.13)*0.3 + noise(p*4.7)*0.15; }

vec4 field(sampler2D tex, vec2 plan){
  vec2 g = (plan - uGrid.xy)/uGrid.z - 0.5;
  ivec2 size = textureSize(tex, 0);
  ivec2 i = ivec2(floor(g));
  vec2 f = fract(g);
  ivec2 hi = size - 1;
  vec4 a = texelFetch(tex, clamp(i, ivec2(0), hi), 0);
  vec4 b = texelFetch(tex, clamp(i+ivec2(1,0), ivec2(0), hi), 0);
  vec4 c = texelFetch(tex, clamp(i+ivec2(0,1), ivec2(0), hi), 0);
  vec4 d = texelFetch(tex, clamp(i+ivec2(1,1), ivec2(0), hi), 0);
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
bool insidePatio(vec2 p){
  bool inside = false;
  int n = int(uCount);
  for (int i = 0, j = n-1; i < n; j = i++) {
    vec2 a = uCorners[i], b = uCorners[j];
    if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x-a.x)*(p.y-a.y)/(b.y-a.y) + a.x) inside = !inside;
  }
  return inside;
}
vec3 world(vec2 plan, float y){ return vec3(plan.x - uCentre.x, y, plan.y - uCentre.y); }
`

export const gridVertex = `
layout(location=0) in vec2 aPlan;
uniform mat4 uView;
uniform float uLift;
out vec2 vPlan;
out vec3 vWorld;
out vec3 vSlope;
${common}
void main(){
  float zx = field(uBed, aPlan+vec2(0.12,0)).r - field(uBed, aPlan-vec2(0.12,0)).r;
  float zy = field(uBed, aPlan+vec2(0,0.12)).r - field(uBed, aPlan-vec2(0,0.12)).r;
  vSlope = vec3(-zx/0.24, 1.0, -zy/0.24);
  vPlan = aPlan;
  float y = field(uBed, aPlan).r;
  if (uLift > 0.5) y += field(uState, aPlan).r * uExag + 0.0025;
  vWorld = world(aPlan, y);
  gl_Position = uView * vec4(vWorld, 1.0);
}`

export const floorFragment = `
in vec2 vPlan;
in vec3 vWorld;
in vec3 vSlope;
out vec4 color;
uniform float uTile;
uniform float uRain;
uniform vec3 uEye;
uniform vec4 uDrain;
uniform vec4 uWalls[32];
uniform float uShade[32];
uniform float uWallCount;
${common}
void main(){
  if (!insidePatio(vPlan)) discard;
  vec4 s = field(uState, vPlan);
  float h = s.r, peak = field(uBed, vPlan).g;
  vec2 p = vPlan - uGrid.xy;
  float size = uTile > 0.5 ? 0.3 : 1.5;
  vec2 cell = p/size, id = floor(cell), f = fract(cell);
  vec2 edge = min(f, 1.0-f)*size;
  float e = min(edge.x, edge.y);
  float half_ = uTile > 0.5 ? 0.0055 : 0.004;
  float aa = max(fwidth(e), 0.0008);
  float grout = 1.0 - smoothstep(half_-aa, half_+aa, e);

  float grain = fbm(p*38.0), blotch = fbm(p*4.0 + id*7.0);
  vec3 cementDry = vec3(0.741,0.722,0.682), cementWet = vec3(0.420,0.412,0.392);
  float damp = smoothstep(0.0002, 0.0012, max(peak, h));
  float wet = clamp(uRain*0.55 + damp*0.55, 0.0, 1.0);
  vec3 tile = vec3(0.706,0.376,0.243) * (0.9 + 0.2*hash(id+3.1)) + (grain-0.5)*0.09 + (blotch-0.5)*0.08;
  tile *= mix(1.0, 0.66, wet);
  vec3 joint = mix(cementDry, cementWet, wet) * (0.93 + 0.14*grain);
  vec3 cement = mix(cementDry, cementWet, wet) * (0.94 + 0.12*blotch) + (grain-0.5)*0.07;
  vec3 base;
  if (uTile > 0.5) {
    float bevel = 1.0 - smoothstep(half_, half_+0.014, e);
    float lit = (f.x < 0.5 && edge.x < edge.y) || (f.y < 0.5 && edge.y <= edge.x) ? 1.0 : -1.0;
    tile += bevel*lit*0.06;
    base = mix(tile, joint, grout);
  } else base = mix(cement, cement*0.7, grout);

  vec3 n = normalize(vSlope);
  vec3 sun = normalize(vec3(-0.55, 0.8, -0.35));
  base *= 0.72 + 0.34*max(dot(n, sun), 0.0);

  float running = grout * uRain + grout * smoothstep(0.00006, 0.0006, h);
  if (running > 0.01) {
    vec2 vel = s.gb;
    float along = edge.x < edge.y ? p.y : p.x;
    float speed = edge.x < edge.y ? vel.y : vel.x;
    float streak = smoothstep(0.55, 0.85, noise(vec2(along*16.0 - sign(speed+1e-5)*uTime*(1.2+abs(speed)*9.0), id.x*5.0+id.y*11.0)));
    vec3 water = mix(vec3(0.247,0.455,0.463), vec3(0.78,0.86,0.87), streak);
    base = mix(base, water, min(running,1.0)*(0.42 + 0.3*streak));
  }

  vec3 view = normalize(uEye - vWorld);
  float sheen = pow(1.0 - max(view.y, 0.0), 2.0)*0.5 + 0.07;
  base = mix(base, vec3(0.686,0.765,0.812), wet*sheen*(0.6+0.6*fbm(p*vec2(2.0,5.0))));

  float shadow = 0.0;
  for (int i = 0; i < int(uWallCount); i++) {
    vec2 a = uWalls[i].xy, b = uWalls[i].zw, ab = b-a;
    float t = clamp(dot(vPlan-a, ab)/max(dot(ab,ab), 1e-6), 0.0, 1.0);
    float d = length(vPlan-a-ab*t);
    shadow = max(shadow, 0.3*(1.0-smoothstep(0.0, 0.09, d)));
    if (uShade[i] > 0.0) shadow = max(shadow, 0.24*(1.0-smoothstep(uShade[i]*0.35, uShade[i], d)));
  }
  base *= 1.0 - shadow;

  if (uDrain.z > 0.5) {
    vec2 q = vPlan - uDrain.xy;
    float box = max(abs(q.x), abs(q.y));
    if (box < 0.115) {
      vec3 metal = vec3(0.553,0.576,0.588)*(0.9+0.2*noise(q*220.0));
      float slot = step(0.45, fract(q.x/0.028)) * step(box, 0.085);
      base = mix(metal, vec3(0.09,0.11,0.12), slot);
      if (box > 0.095) base = metal*(q.x+q.y < 0.0 ? 1.14 : 0.8);
    } else if (box < 0.135) base *= 0.7;
  }
  color = vec4(base, 1.0);
}`

export const waterFragment = `
in vec2 vPlan;
in vec3 vWorld;
out vec4 color;
uniform float uRain;
uniform vec3 uEye;
uniform vec4 uDrain;
${common}
float rings(vec2 p, float scale, float offset){
  vec2 g = p/scale + offset, id = floor(g), f = fract(g);
  float r = hash(id + offset);
  float phase = fract(uTime*1.5 + r*7.0);
  vec2 c = 0.3 + 0.4*vec2(hash(id+1.7), hash(id+9.2));
  float d = length(f-c)*scale;
  float radius = phase*scale*0.34;
  float w = 0.004 + phase*0.004;
  return exp(-pow((d-radius)/w, 2.0))*(1.0-phase);
}
void main(){
  if (!insidePatio(vPlan)) discard;
  vec4 s = field(uState, vPlan);
  float h = s.r;
  if (h < 0.0005) discard;
  vec2 p = vPlan - uGrid.xy;
  float depth = smoothstep(0.0015, 0.021, h);
  vec3 base = mix(vec3(0.373,0.561,0.549), vec3(0.082,0.255,0.298), depth);
  vec2 drift = s.gb*uTime*1.5;
  float a = fbm((p - drift)*6.0 + vec2(uTime*0.25, 0.0));
  float b = fbm((p - drift)*6.0 + vec2(5.2, uTime*0.22));
  vec3 n = normalize(vec3((a-0.5)*0.22, 1.0, (b-0.5)*0.22));
  vec3 view = normalize(uEye - vWorld);
  float fres = 0.035 + 0.5*pow(1.0 - max(dot(n, view), 0.0), 3.0);
  vec3 r = reflect(-view, n);
  float cloud = fbm(r.xz*3.0 + p*0.35 + uTime*0.02);
  vec3 sky = mix(vec3(0.686,0.765,0.812), vec3(0.93,0.955,0.965), smoothstep(0.35,0.75,cloud));
  float gloss = smoothstep(0.56, 0.82, fbm(p*vec2(1.6,4.2) + (vec2(a,b)-0.5)*2.4 + 3.0));
  vec3 col = mix(base, sky, clamp(fres + gloss*0.2, 0.0, 1.0));
  if (depth > 0.35) {
    float c = 1.0 - abs(noise(p*11.0 + vec2(a,b)*1.6 + uTime*0.3) - noise(p*11.0 - vec2(b,a)*1.6 - uTime*0.27))*2.0;
    col += pow(max(c,0.0), 9.0)*0.09*depth;
  }
  float ring = 0.0;
  if (uRain > 0.0) ring = (rings(p, 0.33, 0.0) + rings(p, 0.47, 0.37))*uRain*0.6*smoothstep(0.001,0.004,h);
  col = mix(col, vec3(0.93,0.96,0.97), clamp(ring, 0.0, 0.85));
  float rim = (1.0 - smoothstep(0.0, max(fwidth(h)*2.2, 0.00005), abs(h - 0.0016)));
  col = mix(col, vec3(0.86,0.92,0.93), rim*0.7);
  float alpha = mix(0.12, 0.95, smoothstep(0.0012, 0.016, h));
  alpha = max(alpha, 0.42*smoothstep(0.0014, 0.0024, h));
  alpha = max(alpha, clamp(ring + rim*0.4, 0.0, 0.9));
  if (uDrain.z > 0.5 && uDrain.w > 0.02) {
    vec2 q = vPlan - uDrain.xy;
    float d = length(q);
    if (d < 0.5) {
      float spiral = sin(atan(q.y,q.x)*3.0 + log(d+0.02)*9.0 + uTime*7.0);
      float fade = (1.0-smoothstep(0.1,0.5,d))*uDrain.w;
      col = mix(col, vec3(0.90,0.95,0.96), smoothstep(0.75,1.0,spiral)*fade*0.7);
      col = mix(col, vec3(0.06,0.17,0.2), (1.0-smoothstep(0.0,0.09,d))*uDrain.w*0.6);
    }
  }
  alpha *= smoothstep(0.0007, 0.0014, h);
  color = vec4(col, alpha);
}`

export const solidVertex = `
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aData;
uniform mat4 uView;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vData;
void main(){ vWorld = aPosition; vNormal = aNormal; vData = aData; gl_Position = uView*vec4(aPosition,1.0); }`

export const solidFragment = `
in vec3 vWorld;
in vec3 vNormal;
in vec4 vData;
out vec4 color;
uniform float uRain;
uniform float uDoorWet[8];
${common}
void main(){
  int kind = int(vData.x + 0.5);
  vec2 plan = vWorld.xz + uCentre;
  vec2 across = abs(vNormal.x) > 0.5 ? vec2(vWorld.z, vWorld.y) : abs(vNormal.y) > 0.5 ? vWorld.xz : vec2(vWorld.x, vWorld.y);
  float grain = fbm(across*40.0), blotch = fbm(across*3.0);
  vec3 base;
  if (kind == 0) {
    base = vec3(0.835,0.815,0.766) + (grain-0.5)*0.07 + (blotch-0.5)*0.08;
    base *= mix(1.0, 0.9, uRain);
    vec2 inward = plan + vNormal.xz*0.07;
    vec4 bed = field(uBed, inward);
    float tide = bed.r + bed.g*uExag + 0.004 + (noise(across*vec2(14.0,0.0))-0.5)*0.008;
    float below = vWorld.y - tide;
    if (bed.g > 0.0012 && abs(vNormal.y) < 0.5) {
      if (below < 0.0) base *= 0.72;
      base = mix(base, vec3(0.286,0.263,0.224), 1.0 - smoothstep(0.004, 0.011, abs(below)));
    }
  } else if (kind == 1) {
    base = vec3(0.62,0.60,0.56) + (grain-0.5)*0.1;
    base *= mix(1.0, 0.78, uRain);
  } else if (kind == 2) {
    float depth = vData.y - vWorld.y;
    if (depth < 0.035) {
      base = vec3(0.62,0.31,0.2) + (grain-0.5)*0.1;
      float t = fract(vData.z/0.3);
      if (t < 0.02) base = vec3(0.6,0.58,0.54);
    } else if (depth < 0.11) {
      base = vec3(0.66,0.63,0.57) + (noise(across*140.0)-0.5)*0.22;
    } else {
      base = vec3(0.741,0.722,0.682) + (grain-0.5)*0.08;
      vec2 g = across*19.0, id = floor(g), f = fract(g) - 0.5;
      float stone = length(f - (vec2(hash(id), hash(id+4.0))-0.5)*0.3) - (0.12 + 0.24*hash(id+8.0)) - (noise(across*90.0)-0.5)*0.12;
      if (stone < 0.0) base = mix(vec3(0.46,0.44,0.42), vec3(0.62,0.57,0.5), hash(id+2.0)) + (grain-0.5)*0.1;
    }
    if (abs(depth-0.035) < 0.004 || abs(depth-0.11) < 0.004) base *= 0.72;
  } else if (kind == 3) {
    float stripe = step(0.82, fract((vWorld.x + vWorld.z)*22.0));
    base = mix(vec3(0.80,0.78,0.73), vec3(0.42,0.40,0.37), stripe) + (grain-0.5)*0.08;
  } else if (kind == 4) {
    base = vec3(0.70,0.69,0.66) + (grain-0.5)*0.12;
    if (uDoorWet[int(vData.w+0.5)] > 0.5) base = vec3(0.824,0.251,0.118) + (grain-0.5)*0.05;
  } else {
    float plank = fract(vData.z*7.0);
    base = vec3(0.33,0.25,0.19) + (fbm(vec2(vData.z*60.0, vWorld.y*4.0))-0.5)*0.14;
    if (plank < 0.05) base *= 0.65;
    if (length(vec2((vData.z-0.82)*vData.w, vWorld.y - vData.y - 0.24)) < 0.022) base = vec3(0.75,0.72,0.6);
  }
  vec3 sun = normalize(vec3(-0.55, 0.8, -0.35));
  float light = 0.68 + 0.4*max(dot(normalize(vNormal), sun), 0.0);
  color = vec4(base*light, 1.0);
}`

export const flatVertex = `
layout(location=0) in vec3 aPosition;
layout(location=1) in vec4 aColor;
layout(location=2) in vec2 aData;
uniform mat4 uView;
out vec4 vColor;
out vec2 vData;
out vec3 vWorld;
void main(){ vColor = aColor; vData = aData; vWorld = aPosition; gl_Position = uView*vec4(aPosition,1.0); }`

export const flatFragment = `
in vec4 vColor;
in vec2 vData;
in vec3 vWorld;
out vec4 color;
${common}
void main(){
  float alpha = vColor.a;
  vec3 base = vColor.rgb;
  if (vData.x > 0.5) {
    float grain = noise(vWorld.xz*150.0)*0.6 + noise(vWorld.xz*37.0)*0.4;
    alpha *= smoothstep(0.22, 0.5, grain) * (1.0 - smoothstep(0.55, 1.0, abs(vData.y)));
  } else base *= 0.9 + 0.2*noise(vWorld.xz*60.0);
  color = vec4(base, alpha);
}`

export const groundVertex = `
layout(location=0) in vec3 aPosition;
uniform mat4 uView;
out vec3 vWorld;
void main(){ vWorld = aPosition; gl_Position = uView*vec4(aPosition,1.0); }`

export const groundFragment = `
in vec3 vWorld;
out vec4 color;
uniform vec4 uBox;
void main(){
  vec2 q = abs(vWorld.xz - uBox.xy - vec2(0.18,0.16)) - uBox.zw;
  float d = length(max(q, 0.0));
  float a = 0.36*(1.0 - smoothstep(-0.05, 0.55, d));
  color = vec4(0.09, 0.13, 0.15, a);
}`

export const rainVertex = `
uniform mat4 uView;
uniform float uTime;
uniform vec4 uBox;
uniform vec2 uPixel;
out float vAlpha;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){
  int drop = gl_VertexID/6, corner = gl_VertexID%6;
  float id = float(drop);
  vec3 start = vec3((h(id*1.17)*2.0-1.0)*uBox.z + uBox.x, 0.0, (h(id*2.31)*2.0-1.0)*uBox.w + uBox.y);
  float fall = fract(h(id*3.7) + uTime*(0.9 + h(id*5.1)*0.35));
  vec3 slant = vec3(0.22, -1.0, 0.06);
  vec3 head = start + slant*fall*1.9 + vec3(-0.3, 1.95, 0.0);
  vec3 tail = head - slant*(0.13 + h(id*7.0)*0.08);
  vec4 a = uView*vec4(head,1.0), b = uView*vec4(tail,1.0);
  vec2 dir = normalize((b.xy/b.w - a.xy/a.w)/uPixel);
  vec2 side = vec2(-dir.y, dir.x)*uPixel*0.9;
  float end = (corner == 1 || corner == 2 || corner == 4) ? 1.0 : 0.0;
  float s = (corner == 2 || corner == 4 || corner == 5) ? 1.0 : -1.0;
  vec4 p = mix(a, b, end);
  p.xy += side*s*p.w;
  vAlpha = (1.0-end*0.85) * smoothstep(0.0, 0.12, fall) * (1.0 - smoothstep(0.9, 1.0, fall));
  gl_Position = p;
}`

export const rainFragment = `
in float vAlpha;
out vec4 color;
void main(){ color = vec4(0.24, 0.36, 0.43, vAlpha*0.55); }`
