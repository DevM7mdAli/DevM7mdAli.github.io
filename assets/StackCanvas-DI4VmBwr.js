var fe=Object.defineProperty;var pe=(s,e,t)=>e in s?fe(s,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):s[e]=t;var n=(s,e,t)=>pe(s,typeof e!="symbol"?e+"":e,t);import{r as k,j as K}from"./index-CgI9_voJ.js";import{H as _,I as ve,D as he,J as me,C as ue,a as Y,B as ae,K as ge,P as ie,M as W,G as re,L as ye,N as ne,O as Me,R as we,U as xe,X as Z,Y as le,i as Ae,T as Se,x as Fe,E as Ge,y as De,z as V,F as be}from"./materials-CfueNZD8.js";import{R as E,L as Ce,I as q,e as oe,n as ze,t as Pe,a as Ue,l as ke,b as Ne,F as Ie,c as Te}from"./StackScene-8OoKn_oy.js";new ue().setRGB(.31,.32,.345);const H=s=>Math.pow(s,2.2);function Ee(){return{uFogColor:{value:he.clone()},uFogNear:{value:9},uFogDensity:{value:.075}}}const O=`
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogDensity;
  // Exponential-squared fog (THREE.FogExp2's curve) starting at uFogNear.
  float fogAmount(float depth) {
    float d = max(depth - uFogNear, 0.0) * uFogDensity;
    return 1.0 - exp(-d * d);
  }
`,se=`
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`,B={transparent:!0,depthWrite:!1,blending:ve,toneMapped:!1};function ee(s,e){const t={...s,uColor:{value:e},uAlpha:{value:0}},o=new _({uniforms:t,vertexShader:se,fragmentShader:`
      ${O}
      uniform vec3 uColor;
      uniform float uAlpha;
      varying float vDepth;
      void main() {
        vec3 col = uColor * uAlpha * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,...B});return o.depthTest=!0,{material:o,uniforms:t}}function _e(s){const e={...s,uAlpha:{value:0}};return{material:new _({uniforms:e,vertexShader:se,fragmentShader:`
      ${O}
      uniform float uAlpha;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float a = uAlpha * (0.55 + 0.45 * smoothstep(0.2, 1.0, r)) * (1.0 - smoothstep(0.985, 1.0, r));
        vec3 col = vec3(0.9, 0.92, 0.96) * a * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,...B,side:me}),uniforms:e}}function Oe(s,e){const t={...s,uTime:e,uAlpha:{value:0}};return{material:new _({uniforms:t,vertexShader:se,fragmentShader:`
      ${O}
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        float ends = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        // vUv.y = 1 at the top: the pulse travels down the stack.
        float pulse = pow(fract(vUv.y * 1.2 + uTime * 0.09), 22.0);
        vec3 chrome = vec3(0.31, 0.32, 0.345);
        vec3 col = chrome * (0.42 + pulse * 1.1) * ends * uAlpha * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,...B}),uniforms:t}}function je(s){const e={...s,uAlpha:{value:0}};return{material:new _({uniforms:e,vertexShader:`
      varying vec3 vWorld;
      varying float vDepth;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 mv = viewMatrix * w;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,fragmentShader:`
      ${O}
      uniform float uAlpha;
      varying vec3 vWorld;
      varying float vDepth;
      float gridLine(vec2 xz, float step) {
        vec2 q = xz / step;
        vec2 g = abs(fract(q - 0.5) - 0.5) / fwidth(q);
        return 1.0 - min(min(g.x, g.y), 1.0);
      }
      void main() {
        vec2 xz = vWorld.xz;
        float minor = gridLine(xz, 1.0);
        float major = gridLine(xz, 4.0);
        float r = length(xz);
        float fade = 1.0 - smoothstep(3.0, 14.0, r);
        vec3 col = vec3(0.62, 0.64, 0.68) * (minor * 0.0045 + major * 0.0085);
        // A pool of light under the stack.
        col += vec3(0.31, 0.32, 0.345) * exp(-r * r * 0.06) * 0.008;
        col *= fade * uAlpha * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,...B}),uniforms:e}}const $=.22,de=`
  attribute vec3 aPos;
  attribute vec4 aState;
  attribute float aStyle;
  varying vec2 vUv;
  varying float vDepth;
  varying vec4 vState;
  varying float vStyle;
  void main() {
    vUv = uv;
    vState = aState;
    vStyle = aStyle;
    vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
    mv.xy += position.xy * aState.x;
    // Nudged toward the camera so the thread running through the node is
    // hidden behind its dot instead of cutting across it.
    mv.z += 0.22;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;function Le(s,e){const t={...s,uHot:e};return new _({uniforms:t,vertexShader:de,fragmentShader:`
      ${O}
      uniform float uHot;
      varying vec2 vUv;
      varying float vDepth;
      varying vec4 vState;
      varying float vStyle;
      void main() {
        float glow = vState.y;
        float alpha = vState.z;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float aa = fwidth(r) * 1.25;
        float disc = 1.0 - smoothstep(${$.toFixed(3)} - aa, ${$.toFixed(3)} + aa, r);
        float a = disc * alpha;
        if (a < 0.02) discard;
        const float W = 0.034;
        float stroke = 1.0 - smoothstep(W - aa, W + aa, abs(r - (${$.toFixed(3)} - W)));
        float inner = 1.0 - smoothstep(0.105 - aa, 0.105 + aa, r);
        vec3 chrome = vec3(0.31, 0.32, 0.345);
        vec3 col = vec3(0.028, 0.03, 0.034);
        // Stroke: silver at rest (under the bloom threshold), hot when lit.
        col = mix(col, chrome * mix(2.6 * vStyle, uHot, glow), stroke);
        // Lit: the dark core fills with a hot centre.
        col = mix(col, chrome * min(uHot, 2.8), inner * glow);
        float f = fogAmount(vDepth);
        col = mix(col, uFogColor, f);
        gl_FragColor = vec4(col, a * (1.0 - f * 0.6));
        #include <colorspace_fragment>
      }
    `,transparent:!0,depthWrite:!0,toneMapped:!1})}function We(s){const e={...s};return new _({uniforms:e,vertexShader:de,fragmentShader:`
      ${O}
      varying vec2 vUv;
      varying float vDepth;
      varying vec4 vState;
      varying float vStyle;
      void main() {
        float h = vState.w;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float outside = smoothstep(${$.toFixed(3)} - 0.01, ${$.toFixed(3)} + 0.04, r);
        float g = (exp(-r * r * 16.0) + 0.08 * exp(-r * r * 5.0)) * h * outside * (1.0 - smoothstep(0.85, 1.0, r));
        if (g < 0.002) discard;
        vec3 col = vec3(0.82, 0.85, 0.92) * g * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,...B,depthTest:!0})}function He(s,e,t,o){const r={...s,uTime:e,uHot:t,uOn:{value:0},uDraw:{value:0},uBase:{value:0},uPhase:{value:o}};return{material:new _({uniforms:r,vertexShader:`
      varying float vU;
      varying float vDepth;
      void main() {
        vU = uv.x;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,fragmentShader:`
      ${O}
      uniform float uTime;
      uniform float uHot;
      uniform float uOn;
      uniform float uDraw;
      uniform float uBase;
      uniform float uPhase;
      varying float vU;
      varying float vDepth;
      void main() {
        if (vU > uDraw) discard;
        float pk = pow(fract(vU * 1.4 - uTime * 0.55 + uPhase), 16.0);
        float b = uBase * (1.0 - uOn) + uOn * (0.5 + pk * uHot);
        // While drawing, the pen tip glows.
        float tip = smoothstep(uDraw - 0.06, uDraw, vU) * (1.0 - step(0.999, uDraw));
        b += tip * 0.35;
        vec3 col = vec3(0.86, 0.89, 0.95) * b * (1.0 - fogAmount(vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,...B,depthTest:!0}),uniforms:r}}const Be=(s,e,t)=>{const o=Math.min(1,Math.max(0,(t-s)/(e-s)));return o*o*(3-2*o)};class Ye{constructor(){n(this,"toolCache",new WeakMap);n(this,"layerCache",new WeakMap);n(this,"v",new Y)}write(e,t,o,r,l,i,c){const f=e.layout,v=this.v,x=e.spot.size>0,F=e.selectedId,y=document.activeElement,b=l/(2*Math.tan(o.fov*Math.PI/360)),p=o.position,u=e.screen,I=y instanceof HTMLElement&&y.dataset.layer?Number(y.dataset.layer):-1;for(let h=0;h<f.nodes.length;h++){const m=f.nodes[h];v.set(t.nodePos[h*3],t.nodePos[h*3+1],t.nodePos[h*3+2]);const U=v.distanceTo(p);v.project(o);const C=(v.x+1)*.5*r,P=(1-v.y)*.5*l,S=Math.min(1,Math.max(0,t.nodeK[h])),A=t.nodeAct[h],G=t.nodeGlow[h],z=t.nodeFront[h];h*3+2<u.length&&(u[h*3]=C,u[h*3+1]=P,u[h*3+2]=S>.6&&Math.max(A,G)>=.45&&v.z<1?1:0);const w=e.toolEls.get(m.id);if(!w)continue;let D=S*Math.min(1,(A*.85+G)*(.35+.65*z));c&&(D*=Math.max(Be(.55,.95,A),G)),x&&(D*=.35+.65*G),e.highContrast&&(D=Math.max(D,S*.6)),(m.id===F||w===y)&&(D=Math.max(D,S>0?1:0)),v.z>1&&(D=0);const T=m.size*.3125*S*(1+.35*G)*b/Math.max(U,.1)+6;let M=this.toolCache.get(w);M||(M={x:Number.NaN,y:Number.NaN,o:-1,hidden:!1,lit:!1,w:w.offsetWidth,left:i},this.toolCache.set(w,M));const L=i?C-T-M.w>=6:C+T+M.w>r-6,R=L?C-T:C+T;(L!==M.left||!(Math.abs(M.x-R)<=.05&&Math.abs(M.y-P)<=.05))&&(M.x=R,M.y=P,M.left=L,w.style.transform=L?`translate3d(${R.toFixed(1)}px, ${P.toFixed(1)}px, 0) translate(-100%, -50%)`:`translate3d(${R.toFixed(1)}px, ${P.toFixed(1)}px, 0) translateY(-50%)`),Math.abs(M.o-D)>.004&&(M.o=D,w.style.opacity=D.toFixed(3));const J=D<.12;J!==M.hidden&&(M.hidden=J,J?w.dataset.faint="":delete w.dataset.faint);const Q=G>.5;Q!==M.lit&&(M.lit=Q,Q?w.dataset.lit="":delete w.dataset.lit)}const N=Math.hypot(p.x,p.z)||1,j=p.x/N,a=p.z/N,d=i?-1:1,g=!!e.getUi().captionId;for(let h=0;h<f.layerCount;h++){const m=e.layerEls[h];if(!m)continue;const U=t.layerK[h]??0,C=t.layerAct[h]??0,P=E*(.4+.6*U);v.set(-a*P*d,t.layerYNow[h]??0,j*P*d).project(o);const S=(1-v.y)*.5*l;let A=c?U*(.14+.86*C*C):U*(.3+.7*C);e.highContrast&&(A=Math.max(A,U*.75));const G=e.captionBand;g&&G.bottom>G.top&&S>G.top-16&&S<G.bottom+16&&(A*=.12),I===h&&(A=Math.max(A,U));let z=this.layerCache.get(m);z||(z={y:Number.NaN,o:-1,active:!1},this.layerCache.set(m,z)),Math.abs(z.y-S)<=.05||(z.y=S,m.style.transform=`translate3d(0, ${(S-6).toFixed(1)}px, 0)`),Math.abs(z.o-A)>.004&&(z.o=A,m.style.opacity=A.toFixed(3));const w=C>.9;w!==z.active&&(z.active=w,w?m.dataset.active="":delete m.dataset.active)}}reset(){this.toolCache=new WeakMap,this.layerCache=new WeakMap}}const $e=.3125/.22,ce=48,Re=3.2,Ke=.012,te=(s,e,t,o)=>s+(e-s)*(1-Math.exp(-t*o));class Ve{constructor(e){n(this,"group",new re);n(this,"fog",Ee());n(this,"time",{value:0});n(this,"nodeHot",{value:4});n(this,"threadHot",{value:2.2});n(this,"ringGeo");n(this,"innerGeo");n(this,"tickGeo");n(this,"discGeo");n(this,"quadGeo",new ie(2,2));n(this,"floorMesh");n(this,"floorUniforms");n(this,"floorMat");n(this,"floorGeo");n(this,"spineMesh",null);n(this,"spineMat");n(this,"spineUniforms");n(this,"layers",[]);n(this,"structure","");n(this,"layout",null);n(this,"nodeGeo",null);n(this,"aPos",null);n(this,"aState",null);n(this,"aStyle",null);n(this,"coreMat");n(this,"haloMat");n(this,"coreMesh",null);n(this,"haloMesh",null);n(this,"sizes",new Map);n(this,"nodePos",new Float32Array(0));n(this,"nodeK",new Float32Array(0));n(this,"nodeAct",new Float32Array(0));n(this,"nodeGlow",new Float32Array(0));n(this,"nodeFront",new Float32Array(0));n(this,"layerK",[]);n(this,"layerAct",[]);n(this,"layerYNow",[]);n(this,"threads",new Map);n(this,"camDir",new ye);this.lowPower=e;const t=(i,c)=>{const f=[];for(let v=0;v<c;v++){const x=v/c*Math.PI*2;f.push(new Y(Math.cos(x)*i,0,Math.sin(x)*i))}return new ae().setFromPoints(f)};this.ringGeo=t(E,160),this.innerGeo=t(Ue,96);const o=[];for(let i=0;i<ce;i++){const c=i/ce*Math.PI*2,f=i%4?.06:.16;o.push(new Y(Math.cos(c)*E,0,Math.sin(c)*E),new Y(Math.cos(c)*(E+f),0,Math.sin(c)*(E+f)))}this.tickGeo=new ae().setFromPoints(o),this.discGeo=new ge(E,72),this.discGeo.rotateX(-Math.PI/2);const r=je(this.fog);this.floorMat=r.material,this.floorUniforms=r.uniforms,this.floorGeo=new ie(60,60),this.floorGeo.rotateX(-Math.PI/2),this.floorMesh=new W(this.floorGeo,this.floorMat),this.floorMesh.renderOrder=-2,this.floorMesh.frustumCulled=!1,this.group.add(this.floorMesh);const l=Oe(this.fog,this.time);this.spineMat=l.material,this.spineUniforms=l.uniforms,this.coreMat=Le(this.fog,this.nodeHot),this.haloMat=We(this.fog)}setBloom(e){this.nodeHot.value=e?3.5:2.9,this.threadHot.value=e?2.2:.45}sync(e,t){if(e===this.layout)return;const o=this.nodeGlowById;this.layout=e,e.structure!==this.structure||this.layers.length!==e.layerCount?(this.structure=e.structure,this.buildLayers(e),this.buildNodes(e,o)):this.writeStyles(e),this.syncThreads(e,t)}buildLayers(e){for(const i of this.layers){this.group.remove(i.group);for(const c of i.materials)c.dispose()}this.layers=e.layerY.map(i=>{const c=new re;c.position.y=i;const f=new ue(1,1,1),v=ee(this.fog,f),x=ee(this.fog,f),F=ee(this.fog,f),y=_e(this.fog),b=(p,u)=>{p.renderOrder=u,c.add(p)};return b(new W(this.discGeo,y.material),-1),b(new ne(this.ringGeo,v.material),1),b(new ne(this.innerGeo,x.material),1),b(new Me(this.tickGeo,F.material),1),this.group.add(c),{group:c,ring:v.uniforms,inner:x.uniforms,ticks:F.uniforms,disc:y.uniforms,materials:[v.material,x.material,F.material,y.material]}}),this.layerK=e.layerY.map(()=>0),this.layerAct=e.layerY.map(()=>0),this.layerYNow=e.layerY.slice(),this.spineMesh&&(this.group.remove(this.spineMesh),this.spineMesh.geometry.dispose());const t=e.layerY[0]??0,o=e.layerY[e.layerY.length-1]??0,r=t-o+3.2,l=new we(.008,.008,r,6,1,!0);this.spineMesh=new W(l,this.spineMat),this.spineMesh.position.y=(t+o)/2,this.spineMesh.renderOrder=1,this.group.add(this.spineMesh),this.floorMesh.position.y=o-Re-(e.layerCount>1?0:Ce)}buildNodes(e,t){var l;this.coreMesh&&this.group.remove(this.coreMesh),this.haloMesh&&this.group.remove(this.haloMesh),(l=this.nodeGeo)==null||l.dispose();const o=e.nodes.length,r=new xe;r.index=this.quadGeo.index,r.setAttribute("position",this.quadGeo.getAttribute("position")),r.setAttribute("uv",this.quadGeo.getAttribute("uv")),this.aPos=new Z(new Float32Array(o*3),3).setUsage(le),this.aState=new Z(new Float32Array(o*4),4).setUsage(le),this.aStyle=new Z(new Float32Array(o),1),r.setAttribute("aPos",this.aPos),r.setAttribute("aState",this.aState),r.setAttribute("aStyle",this.aStyle),r.instanceCount=o,this.nodeGeo=r,this.coreMesh=new W(r,this.coreMat),this.coreMesh.renderOrder=0,this.coreMesh.frustumCulled=!1,this.haloMesh=new W(r,this.haloMat),this.haloMesh.renderOrder=3,this.haloMesh.frustumCulled=!1,this.group.add(this.coreMesh,this.haloMesh),this.nodePos=new Float32Array(o*3),this.nodeK=new Float32Array(o),this.nodeAct=new Float32Array(o),this.nodeGlow=new Float32Array(o),this.nodeFront=new Float32Array(o),e.nodes.forEach((i,c)=>{this.nodeGlow[c]=t.get(i.id)??0,this.sizes.has(i.id)||this.sizes.set(i.id,i.size)}),this.writeStyles(e)}get nodeGlowById(){var o;const e=new Map,t=((o=this.layout)==null?void 0:o.nodes)??[];for(let r=0;r<Math.min(t.length,this.nodeGlow.length);r++)e.set(t[r].id,this.nodeGlow[r]);return e}writeStyles(e){this.aStyle&&(e.nodes.forEach((t,o)=>{this.aStyle.setX(o,t.uses>0?1:.55)}),this.aStyle.needsUpdate=!0)}syncThreads(e,t){const o=new Map,r=new Map(e.tour.map((l,i)=>[l,i]));e.threads.forEach((l,i)=>{const c=this.threads.get(l.projectId),f=r.get(l.projectId)??e.tour.length+i;if(c&&c.layout.signature===l.signature){c.layout=l,c.order=f,o.set(l.projectId,c),this.threads.delete(l.projectId);return}o.set(l.projectId,this.buildThread(l,e,f,t.introAt>=0?t.time:Number.NEGATIVE_INFINITY))});for(const l of this.threads.values())this.disposeThread(l);this.threads=o}buildThread(e,t,o,r){const l=e.nodes.map(b=>{const p=t.nodes[b];return new Y(p.x,p.y,p.z)}),i=new Ae(l,!1,"centripetal",.5),c=this.lowPower?22:40,f=new Se(i,c*l.length,Ke,this.lowPower?4:6,!1),v=o*.37%1,{material:x,uniforms:F}=He(this.fog,this.time,this.threadHot,v),y=new W(f,x);return y.renderOrder=2,y.frustumCulled=!1,this.group.add(y),{layout:e,mesh:y,geometry:f,material:x,uniforms:F,order:o,bornAt:r,on:0}}disposeThread(e){this.group.remove(e.mesh),e.geometry.dispose(),e.material.dispose()}update(e,t,o,r){const l=this.layout;if(!l||!this.aPos||!this.aState)return;this.time.value=e.time;const i=e.introTime,c=i>=0,f=e.highContrast?1.6:1,v=e.focus,x=e.spot,F=e.selectedId;this.fog.uFogNear.value=o-2.5,this.camDir.set(t.position.x,t.position.z).normalize();const y=this.camDir.x,b=this.camDir.y;for(let a=0;a<this.layers.length;a++){const d=this.layers[a],g=c?ke(i,a):0,h=Ne(v,a);this.layerK[a]=g,this.layerAct[a]=h;const m=l.layerY[a]-(1-g)*q.layerDrop;this.layerYNow[a]=m,d.group.position.y=m,d.group.scale.setScalar(.4+.6*g),d.group.visible=g>.001,d.ring.uAlpha.value=H(g*Math.min(1,(.12+.42*h)*f)),d.ticks.uAlpha.value=H(g*Math.min(1,(.06+.3*h)*f)),d.inner.uAlpha.value=H(g*.09*h*f),d.disc.uAlpha.value=H(g*.045*h)}this.spineUniforms.uAlpha.value=c?oe(i/1.5):0,this.floorUniforms.uAlpha.value=c?oe(i/2.2):0;const p=this.aPos.array,u=this.aState.array;for(let a=0;a<l.nodes.length;a++){const d=l.nodes[a],g=this.layerK[d.layer]??0,h=c?Math.max(0,ze(i,d.layer)):0,m=.4+.6*g,U=d.x*m,C=d.z*m,P=this.layerYNow[d.layer]??d.y;p[a*3]=U,p[a*3+1]=P,p[a*3+2]=C,this.nodePos[a*3]=U,this.nodePos[a*3+1]=P,this.nodePos[a*3+2]=C;let S=d.id===F;if(!S&&x.size){const M=e.model.tools.get(d.id);if(M){for(const L of M.projects)if(x.has(L.id)){S=!0;break}}}const A=te(this.nodeGlow[a],S?1:0,6,r);this.nodeGlow[a]=A;const G=this.layerAct[d.layer]??.28;this.nodeAct[a]=G,this.nodeK[a]=h;const z=Math.hypot(d.x,d.z)||1,w=.5+.5*((d.x*y+d.z*b)/z);this.nodeFront[a]=w;const D=Math.max(G,A),X=d.size,T=te(this.sizes.get(d.id)??X,X,4,r);this.sizes.set(d.id,T),u[a*4]=T*$e*h*(1+.2*A),u[a*4+1]=A,u[a*4+2]=Math.min(1,D*(.55+.45*w)*(e.highContrast?1.3:1)),u[a*4+3]=(.12*D+.26*A)*(.4+.6*w)}this.aPos.needsUpdate=!0,this.aState.needsUpdate=!0;const I=Pe(l.layerCount),N=H(.075)*f,j=H(.042)*f;for(const a of this.threads.values()){const d=x.has(a.layout.projectId);a.on=te(a.on,d?1:0,5,r);const g=a.uniforms;if(g.uOn.value=a.on,g.uBase.value=x.size?j:N,!c)g.uDraw.value=0;else{const h=Math.max(e.introAt+I+a.order*q.threadStagger,a.bornAt),m=Math.min(1,Math.max(0,(e.time-h)/q.threadDur));g.uDraw.value=m<1?m*m*(3-2*m)*1.001:1.001}a.mesh.visible=g.uDraw.value>.001}}dispose(){var e,t;for(const o of this.layers)for(const r of o.materials)r.dispose();for(const o of this.threads.values())this.disposeThread(o);this.threads.clear(),(e=this.spineMesh)==null||e.geometry.dispose(),(t=this.nodeGeo)==null||t.dispose(),this.ringGeo.dispose(),this.innerGeo.dispose(),this.tickGeo.dispose(),this.discGeo.dispose(),this.quadGeo.dispose(),this.floorGeo.dispose(),this.floorMat.dispose(),this.spineMat.dispose(),this.coreMat.dispose(),this.haloMat.dispose(),this.group.clear()}}function et({runtime:s,active:e,lowPower:t,isRtl:o,compact:r,onReady:l}){const[i]=k.useState(()=>t);return K.jsxs(Fe,{frameloop:e?"always":"never",dpr:[1,t?1.5:1.75],flat:!0,camera:{fov:Ie,near:.1,far:120,position:[0,6,20]},gl:{antialias:i,alpha:!1,stencil:!1,powerPreference:"high-performance"},style:{position:"absolute",inset:0},children:[K.jsx(qe,{runtime:s,lowPower:t,isRtl:o,compact:r,onReady:l}),!t&&K.jsx(Ge,{multisampling:4,children:K.jsx(De,{mipmapBlur:!0,luminanceThreshold:1,luminanceSmoothing:.08,intensity:.85,radius:.72})})]})}function qe({runtime:s,lowPower:e,isRtl:t,compact:o,onReady:r}){const l=V(u=>u.gl),i=V(u=>u.scene),c=V(u=>u.camera),f=V(u=>u.advance);k.useEffect(()=>(i.background=he,()=>{i.background=null}),[i]);const[v,x]=k.useState(null),F=k.useRef(null);k.useEffect(()=>{const u=new Ve(e);return u.setBloom(!e),u.sync(s.layout,s),F.current=u,i.add(u.group),x(u),()=>{F.current===u&&(F.current=null),i.remove(u.group),u.dispose()}},[e,s,i]);const y=k.useMemo(()=>new Ye,[]);k.useEffect(()=>{var I;y.reset();let u=!0;return(I=document.fonts)==null||I.ready.then(()=>u&&y.reset()),()=>{u=!1}},[y,t,o]);const b=k.useRef(!1);k.useEffect(()=>{!v||b.current||(l.compile(i,c),f(performance.now()/1e3),b.current=!0,s.ready=!0,r==null||r())},[v,l,i,c,f,s,r]);const p=k.useMemo(()=>({x:0,y:0,z:0,tx:0,ty:0,tz:0,distance:11}),[]);return be((u,I)=>{const N=F.current;if(!N)return;const j=Math.min(Math.max(I,0),.05);s.tick(j),N.sync(s.layout,s);const a=u.camera,{width:d,height:g}=u.size,h=s.introAt<0?0:oe(s.introTime/q.camera);Te({focus:s.focus,layerCount:s.layout.layerCount,time:s.orbit,progress:s.progress(),intro:h,aspect:d/Math.max(1,g)},p),a.position.set(p.x,p.y,p.z),a.lookAt(p.tx,p.ty,p.tz),a.updateMatrixWorld(),N.update(s,a,p.distance,j),y.write(s,N,a,d,g,t,o)}),null}export{et as default};
