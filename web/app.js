import * as THREE from 'three';
import {setupAgentLinks} from './agents.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const clone=v=>structuredClone(v),uid=(p='n')=>p+'_'+crypto.randomUUID().slice(0,12),deg=THREE.MathUtils.radToDeg,rad=THREE.MathUtils.degToRad;
const paths={plus:'M12 5v14M5 12h14',folder:'M3 7V5h6l2 2h10v12H3z',save:'M5 3h12l4 4v14H3V3zM7 3v6h10V3M7 21v-8h10v8',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M9 3l-1 3-3 1 1 3-2 2 2 2-1 3 3 1 1 3h6l1-3 3-1-1-3 2-2-2-2 1-3-3-1-1-3z',download:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',search:'M15 15l6 6M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14',cube:'m12 3 9 5v9l-9 5-9-5V8zm-9 5 9 5 9-5M12 13v9M7 5l10 6',mouse:'M12 2c-4 0-7 3-7 7v6a7 7 0 0 0 14 0V9c0-4-3-7-7-7zM12 2v7',undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6',redo:'m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6',layers:'m12 3 10 5-10 5L2 8zm-10 10 10 5 10-5M2 18l10 5 10-5',grid:'M3 3h18v18H3zm6 0v18m6-18v18M3 9h18M3 15h18',move:'M12 2v20M2 12h20m-13-7 3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',rotate:'M20 7a9 9 0 1 0 1 8M20 2v6h-6',scale:'M4 15v5h5M15 4h5v5M4 20l7-7m2-2 7-7',magnet:'M5 4v9a7 7 0 0 0 14 0V4h-4v9a3 3 0 0 1-6 0V4zM5 8h4m6 0h4',focus:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M9 12h6m-3-3v6',copy:'M8 8h13v13H8zM16 8V3H3v13h5',group:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',spark:'m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5zM21 2v4m-2-2h4',link:'m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m4 2 1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0',sliders:'M5 3v4m0 6v8M12 3v10m0 6v2M19 3v1m0 6v11M2 7h6v6H2zm7 6h6v6H9zm7-9h6v6h-6z',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6',lock:'M6 10h12v11H6zm2 0V6a4 4 0 0 1 8 0v4',tree:'m12 2 6 8h-3l5 7h-7v5h-2v-5H4l5-7H6z'};
function icon(name){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.cube}"/></svg>`}
function icons(root=document){root.querySelectorAll('[data-icon]').forEach(e=>{if(!e.querySelector('svg'))e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon))})}icons();
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function toast(message,error=false){const t=el('div','toast'+(error?' error':''),message);$('#toast-stack').append(t);setTimeout(()=>t.remove(),error?8500:4000)}
async function api(path,data){const r=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-XingGou':'1','X-StarScene':'1'},body:JSON.stringify(data)});const value=await r.json();if(!r.ok){const e=new Error(value.error||'请求失败');e.data=value;e.status=r.status;throw e}return value}
function download(data,name,type='application/json'){const url=URL.createObjectURL(new Blob([data],{type}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)}
function busyStatus(text,busy=false){const e=$('#generation-status');e.hidden=!text;e.classList.toggle('busy',busy);e.textContent=text}
function safeName(name){return name.replace(/[<>:"/\\|?*]/g,'_').slice(0,80)||'XingGou'}

let doc,revision=0,catalog=[],byId=new Map(),provider={},dirty=false,saving=false,saveTimer,editVersion=0,conflict=false,history=[],future=[],selection=new Set(),plan=null,aiMode='offline',generationBusy=false,libraryTab='native',category='精选',pageSize=40;
const objects=new Map(),loads=new Map(),modelErrors=new Map(),assetCache=new Map(),loader=new GLTFLoader();
let worldGeneration=0,pendingModels=0;
const viewport=$('#viewport'),scene=new THREE.Scene();scene.background=new THREE.Color('#dfe8e1');scene.fog=new THREE.Fog('#dfe8e1',170,420);
const camera=new THREE.PerspectiveCamera(43,1,.05,1800);camera.position.set(57,49,62);
let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;viewport.append(renderer.domElement)}catch(e){$('#loading-overlay b').textContent='无法启动三维预览';$('#loading-overlay span').textContent='浏览器需要启用 WebGL 2 与硬件加速';throw e}
const light=new THREE.HemisphereLight('#fff9e9','#72866b',2.3);scene.add(light);const sun=new THREE.DirectionalLight('#fff4dd',3.2);sun.position.set(30,65,25);scene.add(sun);
const world=new THREE.Group();world.name='XingGou';scene.add(world);
const grid=new THREE.GridHelper(240,120,'#aebfaf','#c6d2c5');grid.position.y=-.12;grid.material.transparent=true;grid.material.opacity=.55;scene.add(grid);
const orbit=new OrbitControls(camera,renderer.domElement);orbit.target.set(0,1,0);orbit.enableDamping=true;orbit.dampingFactor=.1;orbit.maxDistance=650;orbit.minDistance=1;orbit.mouseButtons={LEFT:null,MIDDLE:THREE.MOUSE.PAN,RIGHT:THREE.MOUSE.ROTATE};orbit.screenSpacePanning=true;
const gizmo=new TransformControls(camera,renderer.domElement);gizmo.setSize(.8);scene.add(gizmo.getHelper());const pivot=new THREE.Object3D();scene.add(pivot);
const boxes=new THREE.Group();scene.add(boxes);const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
let pointerDown=null,dragSnapshot=null,multiStart=null,dragging=false,lastStats=0;
const canvas = renderer.domElement;
let viewMove = null, canvasPointer = null;
const resize=new ResizeObserver(()=>{const r=viewport.getBoundingClientRect();camera.aspect=r.width/r.height;camera.updateProjectionMatrix();renderer.setSize(r.width,r.height)});resize.observe(viewport);
function animate(now){requestAnimationFrame(animate);if(!viewMove)orbit.update();renderer.render(scene,camera);if(now-lastStats>700){lastStats=now;$('#render-stats').textContent=`${(renderer.info.render.triangles/1000).toFixed(0)}k 三角面`;}}
requestAnimationFrame(animate);

function primitive(kind,color){
  let g;const m=new THREE.MeshStandardMaterial({color:color||'#a4ae8e',roughness:.8,metalness:0});
  if(kind==='sphere')g=new THREE.SphereGeometry(.5,24,16);else if(kind==='plane'){g=new THREE.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);m.side=THREE.DoubleSide}
  else if(kind==='cylinder'||kind==='wirecylinder')g=new THREE.CylinderGeometry(.5,.5,1,32);
  else if(kind==='cone')g=new THREE.ConeGeometry(.5,1,32);
  else if(kind?.startsWith('prism'))g=new THREE.CylinderGeometry(.5,.5,1,Number(kind.slice(-1)));
  else if(kind?.startsWith('pyramid'))g=new THREE.ConeGeometry(.5,1,Number(kind.slice(-1)));
  else g=new THREE.BoxGeometry(1,1,1);
  if(kind?.startsWith('wire')){m.dispose();return new THREE.LineSegments(new THREE.EdgesGeometry(g),new THREE.LineBasicMaterial({color:color||'#879a78'}))}
  return new THREE.Mesh(g,m);
}
function disposeTree(o){const geometries=new Set(),materials=new Set(),textures=new Set();o.traverse(x=>{if(x.geometry)geometries.add(x.geometry);for(const m of (Array.isArray(x.material)?x.material:[x.material]).filter(Boolean)){materials.add(m);for(const t of Object.values(m))if(t?.isTexture)textures.add(t)}});textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose())}
function prepareModelPreview(root,a){
  if(Array.isArray(a.previewOffset)&&a.previewOffset.length===3&&a.previewOffset.every(Number.isFinite))root.position.sub(new THREE.Vector3(...a.previewOffset));
  if(a.previewMaterial==='water'){
    const previous=new Set(),textures=new Set(),water=new THREE.MeshStandardMaterial({color:'#4b9b9f',transparent:true,opacity:.66,roughness:.24,metalness:.02,depthWrite:false,side:THREE.DoubleSide});
    root.traverse(x=>{if(!x.isMesh)return;for(const m of (Array.isArray(x.material)?x.material:[x.material]).filter(Boolean))previous.add(m);x.material=water});
    for(const m of previous){for(const t of Object.values(m))if(t?.isTexture)textures.add(t);m.dispose()}textures.forEach(t=>t.dispose());
  }
  root.updateMatrixWorld(true);return root;
}
async function baseModel(a){
  if(!assetCache.has(a.id)){
    const entry={refs:0,touched:Date.now(),promise:null};
    entry.promise=loader.loadAsync(a.modelUrl).then(g=>{entry.base=prepareModelPreview(g.scene,a);return entry.base}).catch(e=>{assetCache.delete(a.id);throw new Error(`无法载入 ${a.name}（${a.id}）：${e.message}`)});assetCache.set(a.id,entry);
  }
  const entry=assetCache.get(a.id);entry.touched=Date.now();const result=await entry.promise;
  const unused=[...assetCache.entries()].filter(([,v])=>v.refs===0&&v.base).sort((a,b)=>a[1].touched-b[1].touched);
  while(assetCache.size>48&&unused.length){const [id,e]=unused.shift();if(id!==a.id){disposeTree(e.base);assetCache.delete(id)}}
  return result;
}
async function visual(assetId,color,definitions=doc.definitions,depth=0){
  if(depth>8)throw new Error('组合层级过深');const d=definitions[assetId];
  if(d){const group=new THREE.Group();group.userData.customVisual=true;await Promise.all(d.components.map(async c=>{if(c.visible===false)return;const wrapper=new THREE.Group();applyTransform(wrapper,c);group.add(wrapper);wrapper.add(await visual(c.assetId,c.color,definitions,depth+1))}));return group}
  const a=byId.get(assetId);if(!a)throw new Error('未找到资产 '+assetId);
  if(a.primitive||!a.modelUrl){const v=primitive(a.primitive,color);v.userData.ownedGeometry=true;return v}
  const base=await baseModel(a),entry=assetCache.get(a.id);if(entry)entry.refs++;
  const v=cloneSkeleton(base);v.userData.cacheKey=a.id;v.traverse(x=>{if(x.isMesh){x.frustumCulled=true;x.castShadow=false;x.receiveShadow=false}});return v;
}
function releaseVisual(o){if(o.userData.cacheKey){const e=assetCache.get(o.userData.cacheKey);if(e)e.refs=Math.max(0,e.refs-1);return}if(o.userData.ownedGeometry){disposeTree(o);return}for(const c of o.children)releaseVisual(c)}
function applyTransform(o,n){o.position.fromArray(n.position);o.rotation.set(...n.rotation.map(rad),'ZYX');o.scale.fromArray(n.scale);o.visible=n.visible!==false;o.name=n.name;o.updateMatrixWorld(true)}
function readTransform(o){const e=new THREE.Euler().setFromQuaternion(o.quaternion,'ZYX');return {position:o.position.toArray(),rotation:[deg(e.x),deg(e.y),deg(e.z)],scale:o.scale.toArray().map(x=>Math.max(.001,x))}}
function placeholder(a,error=false){const b=new THREE.Box3(new THREE.Vector3(-.5,0,-.5),new THREE.Vector3(.5,1,.5)),size=a?.dimensions||[1,1,1];b.min.multiply(new THREE.Vector3(...size));b.max.multiply(new THREE.Vector3(...size));return new THREE.Box3Helper(b,error?0xa36540:0x94ad8d)}
function assetComposition(id,stack=new Set()){
  const counts={native:0,primitive:0,unbound:0},d=doc.definitions[id];
  if(d){if(stack.has(id))return counts;const next=new Set(stack);next.add(id);for(const c of d.components){if(c.visible===false)continue;const part=assetComposition(c.assetId,next);for(const key of Object.keys(counts))counts[key]+=part[key]}}
  else{const a=byId.get(id);counts[a?.primitive?'primitive':a?.exportable?'native':'unbound']=1}return counts;
}
function assetSource(id){const a=byId.get(id);if(!doc.definitions[id])return a?.primitive?'原生基元':a?.exportable?'原生模型':'待绑定模型';const c=assetComposition(id);return c.primitive?(c.native||c.unbound?'混合组合':'基元组合'):c.unbound?'模型组合':'原生资产组合'}
function stats(){if(!doc)return;const counts={native:0,primitive:0,unbound:0};for(const n of doc.nodes){if(n.visible===false)continue;const part=assetComposition(n.assetId);for(const key of Object.keys(counts))counts[key]+=part[key]}$('#object-stats').textContent=`${doc.nodes.length} 个物件 · ${selection.size} 个已选`;$('#object-stats').title=`可见展开组件：${counts.native} 个完整原生模型 · ${counts.primitive} 个基元 · ${counts.unbound} 个待绑定模型。组件数不是游戏官方负载值。`;$('#load-status').textContent=pendingModels?`载入模型 ${pendingModels}…`:modelErrors.size?`${modelErrors.size} 个模型预览失败`:'模型已就绪';$('#load-status').title=[...modelErrors.values()].join('\n');$('#custom-count').textContent=Object.keys(doc.definitions).length}
function syncWorld(force=false){
  if(!doc)return;
  if(force){worldGeneration++;gizmo.detach();for(const o of objects.values()){releaseVisual(o);world.remove(o)}objects.clear();loads.clear();modelErrors.clear()}
  const ids=new Set(doc.nodes.map(n=>n.id));for(const [id,o] of objects)if(!ids.has(id)){releaseVisual(o);world.remove(o);objects.delete(id);modelErrors.delete(id)}
  for(const n of doc.nodes){
    let o=objects.get(n.id);const signature=JSON.stringify([n.assetId,n.color||null,doc.definitions[n.assetId]||null]);
    if(o&&o.userData.signature!==signature){releaseVisual(o);world.remove(o);objects.delete(n.id);o=null}
    if(!o){
      o=new THREE.Group();o.userData.nodeId=n.id;o.userData.signature=signature;objects.set(n.id,o);world.add(o);const tmp=placeholder(byId.get(n.assetId));o.add(tmp);const gen=worldGeneration;pendingModels++;stats();
      const target=o,promise=visual(n.assetId,n.color,doc.definitions).then(v=>{if(gen!==worldGeneration||objects.get(n.id)!==target){releaseVisual(v);return}target.remove(tmp);tmp.geometry.dispose();tmp.material.dispose();target.add(v);target.updateMatrixWorld(true);modelErrors.delete(n.id);if(selection.has(n.id))selectionBoxes()}).catch(e=>{if(objects.get(n.id)!==target)return;tmp.material.color.set('#b06b45');modelErrors.set(n.id,e.message);toast(e.message,true)}).finally(()=>{pendingModels--;stats();loads.delete(n.id)});loads.set(n.id,promise);
    }
    applyTransform(o,n);
  }
  stats();selectionBoxes();
}
function selectionBoxes(){for(const c of [...boxes.children]){boxes.remove(c);c.geometry?.dispose();c.material?.dispose()}for(const id of selection){const o=objects.get(id);if(!o||!o.visible)continue;const box=new THREE.Box3().setFromObject(o);if(!box.isEmpty()){const h=new THREE.Box3Helper(box,0x497959);h.material.depthTest=false;h.material.transparent=true;h.material.opacity=.8;h.renderOrder=99;boxes.add(h)}}}
function updateGizmo(){gizmo.detach();const nodes=movableSelection();if(!nodes.length)return;
  if(nodes.length===1){gizmo.attach(objects.get(nodes[0].id));return}
  const c=new THREE.Vector3();nodes.forEach(n=>c.add(new THREE.Vector3(...n.position)));c.multiplyScalar(1/nodes.length);pivot.position.copy(c);pivot.rotation.set(0,0,0);pivot.scale.set(1,1,1);gizmo.setMode('translate');$$('[data-mode]').forEach(e=>e.classList.toggle('active',e.dataset.mode==='translate'));gizmo.attach(pivot);
}
function selectedNodes(){return doc?.nodes.filter(n=>selection.has(n.id))||[]}
function movableSelection(){return selectedNodes().filter(n=>!n.locked&&n.visible!==false)}
function select(ids,add=false){finishViewMove(false);if(!add)selection.clear();for(const id of ids){const n=doc.nodes.find(n=>n.id===id);if(n){if(add&&selection.has(id))selection.delete(id);else selection.add(id)}}updateGizmo();selectionBoxes();inspector();outliner();stats();const ns=selectedNodes();$('#selection-toolbar').hidden=!ns.length;$('#selection-label').textContent=ns.length===1?ns[0].name:`已选 ${ns.length} 个物件`;$('#ungroup').hidden=ns.length!==1||!doc.definitions[ns[0]?.assetId]}
function remember(snapshot=doc){history.push(JSON.stringify(snapshot));if(history.length>60)history.shift();future=[];historyButtons()}
function historyButtons(){$('#undo').disabled=!history.length;$('#redo').disabled=!future.length}
function markDirty(){dirty=true;editVersion++;$('#save-dot').classList.add('dirty');$('#save-state').textContent='待保存';clearTimeout(saveTimer);saveTimer=setTimeout(save,700);stats()}
function edit(fn,{rebuild=false,library=false}={}){finishViewMove(false);remember();fn();syncWorld(rebuild);outliner();inspector();updateGizmo();if(library)renderLibrary();markDirty();select([...selection])}
async function save(){if(!dirty||saving||conflict)return;saving=true;const version=editVersion;try{const r=await api('/api/project',{project:clone(doc),revision,source:'web'});revision=r.revision;if(version===editVersion){dirty=false;$('#save-dot').classList.remove('dirty');$('#save-state').textContent='已保存本机'}else saveTimer=setTimeout(save,100)}catch(e){$('#save-state').textContent='保存失败';if(e.status===409){conflict=true;$('#external-update').hidden=false}else toast('自动保存：'+e.message,true)}finally{saving=false}}
function loadProject(project,{keepCamera=true,undoable=false}={}){finishViewMove(false);if(undoable)remember();doc=clone(project);doc.definitions??={};doc.settings??={snap:1,rotateSnap:15};ground.constant=-(doc.settings.groundHeight||0);selection.clear();$('#project-name').value=doc.name;syncWorld(true);select([]);renderLibrary();setSnap();if(!keepCamera)overview();if(undoable)markDirty()}
function undo(){if(!history.length)return;const ids=[...selection];future.push(JSON.stringify(doc));const v=JSON.parse(history.pop());loadProject(v);select(ids);historyButtons();markDirty()}
function redo(){if(!future.length)return;const ids=[...selection];history.push(JSON.stringify(doc));loadProject(JSON.parse(future.pop()));select(ids);historyButtons();markDirty()}
gizmo.addEventListener('dragging-changed',e=>{dragging=e.value;orbit.enabled=!e.value;if(e.value){dragSnapshot=clone(doc);multiStart=gizmo.object===pivot?{origin:pivot.position.clone(),nodes:selectedNodes().filter(n=>!n.locked).map(n=>({id:n.id,p:[...n.position]}))}:null}else{if(dragSnapshot&&JSON.stringify(dragSnapshot)!==JSON.stringify(doc)){remember(dragSnapshot);markDirty();outliner()}dragSnapshot=null;multiStart=null;inspector();selectionBoxes()}});
gizmo.addEventListener('objectChange',()=>{if(!doc||!gizmo.object)return;if(multiStart){const delta=pivot.position.clone().sub(multiStart.origin);for(const original of multiStart.nodes){const n=doc.nodes.find(n=>n.id===original.id);if(n){n.position=original.p.map((x,i)=>x+delta.getComponent(i));applyTransform(objects.get(n.id),n)}}}else{const id=gizmo.object.userData.nodeId,n=doc.nodes.find(n=>n.id===id);if(n)Object.assign(n,readTransform(gizmo.object))}selectionBoxes();if(!dragging){inspector();markDirty()}});
function setSnap(){const snap=Number(doc?.settings?.snap||0);gizmo.setTranslationSnap(snap||null);gizmo.setRotationSnap(snap?rad(doc.settings.rotateSnap||15):null);gizmo.setScaleSnap(snap ? .1 : null);$('#snap-toggle').classList.toggle('active',!!snap);$('#snap-toggle').innerHTML=icon('magnet')+(snap?`吸附 ${snap} m`:'自由变换')}
function setPointer(event){const r=renderer.domElement.getBoundingClientRect();pointer.set((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera)}

function startViewMove(){
  if (!doc || dragging || canvasPointer?.buttons) return;
  const nodes = movableSelection();
  if (!nodes.length) {
    toast('请先选择可见且未锁定的物件');
    return;
  }

  camera.updateMatrixWorld();
  const origin = new THREE.Vector3();
  for (const node of nodes) origin.add(objects.get(node.id).position);
  origin.divideScalar(nodes.length);
  const forward = camera.getWorldDirection(new THREE.Vector3());
  const depth = new THREE.Vector3().subVectors(origin, camera.position).dot(forward);
  if (depth <= 0) {
    toast('物件原点在镜头后方，请先按 F 聚焦');
    return;
  }

  viewMove = {
    nodes, origin, depth,
    anchor: new THREE.Vector3(),
    plane: new THREE.Plane(forward),
    minDepth: Math.min(depth, camera.near * 1.1),
    maxDepth: Math.max(depth, camera.far * 0.99),
    pixels: new THREE.Vector2(),
    delta: new THREE.Vector3(),
  };
  pointerDown = null;
  gizmo.detach();
  gizmo.enabled = orbit.enabled = false;
  canvas.style.cursor = 'grabbing';
  $('#transform-toolbar').hidden = true;
  $('#selection-toolbar').hidden = true;
  $('#viewport-help').hidden = true;
  $('#view-move-help').hidden = false;
}

function previewViewMove(){
  const {nodes, origin, depth, anchor, plane, pixels, delta} = viewMove;
  const {width, height} = canvas.getBoundingClientRect();
  if (!width || !height) return;
  anchor.copy(origin).project(camera);
  pointer.set(anchor.x + 2 * pixels.x / width, anchor.y - 2 * pixels.y / height);
  ray.setFromCamera(pointer, camera);
  // Vary the depth on the same screen ray so a wheel step keeps the anchor in place.
  plane.constant = -plane.normal.dot(camera.position) - depth;
  if (!ray.ray.intersectPlane(plane, delta)) return;
  delta.sub(origin);
  // The project document stays available to autosave and export at its last confirmed state.
  for (const node of nodes) objects.get(node.id).position.fromArray(node.position).add(delta);
  selectionBoxes();
}

function finishViewMove(commit){
  if (!viewMove) return;
  const {nodes, delta} = viewMove;
  viewMove = null;
  gizmo.enabled = orbit.enabled = true;
  canvas.style.cursor = '';
  $('#view-move-help').hidden = true;
  $('#transform-toolbar').hidden = false;
  $('#viewport-help').hidden = false;
  $('#selection-toolbar').hidden = !selection.size;

  if (commit && delta.lengthSq() > 1e-12) {
    const positions = nodes.map(node => node.position.map((value, axis) => value + delta.getComponent(axis)));
    if (positions.every(position => position.every(value => Math.abs(value) <= 1_000_000))) {
      edit(() => nodes.forEach((node, i) => {node.position = positions[i]}));
      return;
    }
    toast('位置超出允许范围', true);
  }

  for (const node of nodes) objects.get(node.id).position.fromArray(node.position);
  updateGizmo();
  selectionBoxes();
}

canvas.addEventListener('pointermove', event => {
  if (viewMove && canvasPointer) {
    viewMove.pixels.x += event.clientX - canvasPointer.x;
    viewMove.pixels.y += event.clientY - canvasPointer.y;
    previewViewMove();
  }
  canvasPointer = {x: event.clientX, y: event.clientY, buttons: event.buttons};
});
canvas.addEventListener('pointerleave', () => {canvasPointer = null});
canvas.addEventListener('pointerup', event => {
  if (canvasPointer) canvasPointer.buttons = event.buttons;
});
canvas.addEventListener('pointercancel', () => {
  canvasPointer = null;
  finishViewMove(false);
});
window.addEventListener('pointerdown', event => {
  if (!viewMove) return;
  if (event.target !== canvas) {
    finishViewMove(false);
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (event.button === 0 || event.button === 2) finishViewMove(event.button === 0);
}, {capture: true});
canvas.addEventListener('wheel', event => {
  if (!viewMove) return;
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
  const step = THREE.MathUtils.clamp(event.deltaY * unit * 0.001, -0.7, 0.7);
  viewMove.depth = THREE.MathUtils.clamp(viewMove.depth * Math.exp(step), viewMove.minDepth, viewMove.maxDepth);
  previewViewMove();
}, {passive: false});
window.addEventListener('blur', () => {
  canvasPointer = null;
  finishViewMove(false);
});

canvas.addEventListener('pointerdown',e=>{canvasPointer={x:e.clientX,y:e.clientY,buttons:e.buttons};pointerDown={x:e.clientX,y:e.clientY,button:e.button,axis:gizmo.axis,shift:e.shiftKey}});
renderer.domElement.addEventListener('pointerup',e=>{if(!pointerDown||pointerDown.button!==0||dragging||pointerDown.axis||gizmo.axis)return;if(Math.hypot(e.clientX-pointerDown.x,e.clientY-pointerDown.y)>4)return;setPointer(e);const hit=ray.intersectObjects(world.children,true).find(h=>{let o=h.object;while(o.parent&&o.parent!==world)o=o.parent;return doc.nodes.find(n=>n.id===o.userData.nodeId)?.visible!==false});let o=hit?.object;while(o?.parent&&o.parent!==world)o=o.parent;select(o?[o.userData.nodeId]:[],e.shiftKey);if(o)rightTab('scene')});
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
viewport.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('text/starscene-asset')){e.preventDefault();e.dataTransfer.dropEffect='copy'}});
viewport.addEventListener('drop',e=>{e.preventDefault();const id=e.dataTransfer.getData('text/starscene-asset');if(!id)return;setPointer(e);const p=new THREE.Vector3();if(ray.ray.intersectPlane(ground,p))placeAsset(id,p)});
function overview(){camera.up.set(0,1,0);camera.position.set(57,49,62);orbit.target.set(0,1,0);camera.updateProjectionMatrix();orbit.update()}
function fitSelection(all=false,top=false){finishViewMove(false);const b=new THREE.Box3();for(const n of doc.nodes)if(n.visible!==false&&(all||selection.has(n.id))){const o=objects.get(n.id);if(o)b.union(new THREE.Box3().setFromObject(o))}if(b.isEmpty()){overview();return}const c=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3()),distance=Math.max(s.x,s.z,s.y*1.5,6)*1.25;orbit.target.copy(c);if(top){camera.position.copy(c).add(new THREE.Vector3(.001,distance*1.4,.001));camera.up.set(0,0,-1)}else{camera.up.set(0,1,0);camera.position.copy(c).add(new THREE.Vector3(distance*.84,distance*.8,distance))}camera.updateProjectionMatrix();orbit.update()}

async function placeAsset(id,position=new THREE.Vector3(0,doc.settings.groundHeight||0,0)){
  const a=byId.get(id)||doc.definitions[id];if(!a)return;
  finishViewMove(false);
  const snap=doc.settings.snap||0;if(snap){position.x=Math.round(position.x/snap)*snap;position.z=Math.round(position.z/snap)*snap}
  const n={id:uid(),assetId:id,name:a.name,position:position.toArray(),rotation:[0,0,0],scale:[1,1,1],visible:true,locked:false,layer:doc.definitions[id]?'生成资产':a.tags?.includes('植被')?'自然':a.primitive?'基元':'场景'};
  remember();doc.nodes.push(n);syncWorld();markDirty();select([n.id]);rightTab('scene');
  await loads.get(n.id);
  if (!doc.nodes.includes(n)) return;
  const o = objects.get(n.id);
  if (o && !doc.definitions[id]) {
    const box = new THREE.Box3().setFromObject(o);
    const footOffset = box.min.y - o.position.y;
    if (!box.isEmpty() && Math.abs(footOffset) < 100) {
      n.position[1] -= footOffset;
      if (viewMove?.nodes.includes(n)) previewViewMove();
      else {
        applyTransform(o, n);
        selectionBoxes();
      }
      inspector();
      markDirty();
    }
  }
}
function duplicate(){const ns=selectedNodes();if(!ns.length)return;const ids=[];edit(()=>{for(const n of ns){const c=clone(n);c.id=uid();c.name=n.name+' 副本';c.position[0]+=doc.settings.snap||2;c.position[2]+=doc.settings.snap||2;c.locked=false;doc.nodes.push(c);ids.push(c.id)}selection=new Set(ids)})}
function removeSelection(){if(!selection.size)return;edit(()=>{doc.nodes=doc.nodes.filter(n=>!selection.has(n.id)||n.locked);selection.clear()})}
function groupSelection(){const ns=selectedNodes();if(ns.length<2){toast('按住 Shift 选择至少两个物件');return}if(ns.some(n=>n.locked)){toast('请先解锁所选物件',true);return}if(ns.length>999){toast('单个组合最多 999 个直接组件',true);return}const center=new THREE.Vector3();ns.forEach(n=>center.add(new THREE.Vector3(...n.position)));center.divideScalar(ns.length);edit(()=>{const id=uid('custom');doc.definitions[id]={id,name:'自建组合 '+(Object.keys(doc.definitions).length+1),origin:'manual',components:ns.map(n=>({...clone(n),id:uid(),position:n.position.map((x,i)=>x-center.getComponent(i))}))};doc.nodes=doc.nodes.filter(n=>!selection.has(n.id));const n={id:uid(),assetId:id,name:doc.definitions[id].name,position:center.toArray(),rotation:[0,0,0],scale:[1,1,1],visible:true,locked:false,layer:'生成资产'};doc.nodes.push(n);selection=new Set([n.id])},{library:true})}
function ungroup(){const ns=selectedNodes();if(ns.length!==1||!doc.definitions[ns[0].assetId])return;const n=ns[0],base=objects.get(n.id);base.updateMatrix();const parts=[];try{for(const c of doc.definitions[n.assetId].components){const obj=new THREE.Object3D();applyTransform(obj,c);const mat=new THREE.Matrix4().multiplyMatrices(base.matrix,obj.matrix);const cols=[0,1,2].map(i=>new THREE.Vector3().setFromMatrixColumn(mat,i).normalize());if(Math.abs(cols[0].dot(cols[1]))+Math.abs(cols[1].dot(cols[2]))+Math.abs(cols[0].dot(cols[2]))>1e-5)throw new Error('该组合含剪切变形，请先改为等比缩放');mat.decompose(obj.position,obj.quaternion,obj.scale);parts.push({...clone(c),id:uid(),...readTransform(obj),layer:n.layer})}}catch(e){toast(e.message,true);return}edit(()=>{doc.nodes=doc.nodes.filter(x=>x.id!==n.id);doc.nodes.push(...parts);selection=new Set(parts.map(x=>x.id))})}

function rightTab(name){$$('[data-right]').forEach(b=>b.classList.toggle('active',b.dataset.right===name));$('#design-panel').hidden=name!=='design';$('#scene-panel').hidden=name!=='scene'}
function inspector(){
  const root=$('#object-inspector'),ns=selectedNodes();root.replaceChildren();
  if(!ns.length){const e=el('div','empty-inspector');e.innerHTML=icon('cube')+'<b>选择一个场景物件</b><p>选择后可以编辑坐标、旋转和缩放。<br>Shift 多选可复制、组合与移动。</p>';root.append(e);return}
  if(ns.length>1){root.append(el('h3','',`已选择 ${ns.length} 个物件`),el('p','aside-note','可整体移动、复制、删除。保存为组合后，可整体旋转或缩放。'));const b=el('button','secondary wide','保存为组合资产');b.onclick=groupSelection;root.append(b);return}
  const n=ns[0],a=byId.get(n.assetId),custom=doc.definitions[n.assetId],heading=el('div','selected-heading');heading.insertAdjacentHTML('afterbegin',icon(custom?'group':'cube'));const name=el('input');name.value=n.name;name.setAttribute('aria-label','物件名称');name.onchange=()=>edit(()=>n.name=name.value.slice(0,160));heading.append(name);root.append(heading);
  const meta=el('div','asset-meta'),composition=assetComposition(n.assetId);meta.append(el('div',composition.unbound?'unbound':'bound',assetSource(n.assetId)+(custom?` · ${composition.native} 个原生模型 / ${composition.primitive} 个基元${composition.unbound?' / '+composition.unbound+' 个待绑定模型':''}`:a?.exportable?' · 模板 '+a.templateId+(a.userBinding?' · 用户指定':''):' · 待绑定游戏模板编号')));if(custom)meta.append(el('div','','组件数量不代表游戏官方负载。'));if(a)meta.append(el('div','',a.internalName));if(a?.previewNote)meta.append(el('div','preview-note',a.previewNote));root.append(meta);
  for(const [key,label,unit] of [['position','位置','m'],['rotation','旋转','°'],['scale','缩放','×']]){const g=el('div','transform-group'),l=el('label','',label);l.append(el('small','',unit));g.append(l);const row=el('div','transform-inputs');for(let i=0;i<3;i++){const wrap=el('label'),x=el('span','',['X','Y','Z'][i]),input=el('input');input.type='number';input.step=key==='rotation'?'1':'0.1';input.value=Number(n[key][i].toFixed(3));input.disabled=n.locked;input.setAttribute('aria-label',`${label} ${['X','Y','Z'][i]}`);if(key==='scale')input.min='.001';input.onchange=()=>{const v=Number(input.value);if(!Number.isFinite(v)||Math.abs(v)>1000000||key==='scale'&&(v<.001||v>10000)){toast('参数超出允许范围',true);inspector();return}edit(()=>n[key][i]=v)};wrap.append(x,input);row.append(wrap)}g.append(row);root.append(g)}
  const options=el('div','object-options');for(const [key,text] of [['visible','显示'],['locked','锁定']]){const l=el('label'),i=el('input');i.type='checkbox';i.checked=n[key]!==false;if(key==='locked')i.checked=!!n.locked;i.onchange=()=>edit(()=>n[key]=i.checked);l.append(i,document.createTextNode(text));options.append(l)}
  if(a?.primitive){const l=el('label','color-field','颜色 '),i=el('input');i.type='color';i.value=n.color||'#a4ae8e';i.setAttribute('aria-label','基元颜色');i.onchange=()=>edit(()=>n.color=i.value);l.append(i);options.append(l)}root.append(options);
  if(a&&!a.exportable){const b=el('div','binding-box');b.append(document.createTextNode('本地模型可以预览。GIA 导出前需填入你确认的千星模板编号。'));const input=el('input');input.type='number';input.placeholder='游戏内模板编号';input.setAttribute('aria-label','游戏内模板编号');const button=el('button','','保存编号绑定');button.onclick=async()=>{try{const v=await api('/api/bindings',{assetId:a.id,templateId:Number(input.value)});Object.assign(a,v);renderLibrary();inspector();toast('编号已绑定；请在千星中确认模型对应关系')}catch(e){toast(e.message,true)}};b.append(input,button);root.append(b)}
}
function outliner(){if(!doc)return;const root=$('#outliner');root.replaceChildren();$('#node-count').textContent=doc.nodes.length;const q=$('#outliner-search').value.toLowerCase(),groups=new Map();for(const n of doc.nodes){if(q&&!n.name.toLowerCase().includes(q))continue;const key=n.layer||'场景';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(n)}for(const [layer,ns] of groups){const title=el('div','layer-title',layer);title.append(el('span','',ns.length));root.append(title);for(const n of ns){const row=el('div','outliner-row'+(selection.has(n.id)?' selected':'')+(n.visible===false?' hidden-row':''));row.dataset.nodeId=n.id;const i=el('span');i.innerHTML=icon(doc.definitions[n.assetId]?'group':'cube');row.append(i,el('span','row-label',n.name));if(n.locked){const lk=el('span');lk.innerHTML=icon('lock');row.append(lk)}const b=el('button');b.innerHTML=icon('eye');b.title=n.visible===false?'显示':'隐藏';b.setAttribute('aria-label',b.title+' '+n.name);b.onclick=e=>{e.stopPropagation();edit(()=>n.visible=n.visible===false)};row.append(b);row.onclick=e=>{select([n.id],e.shiftKey);rightTab('scene')};row.ondblclick=()=>fitSelection();root.append(row)}}}

const featured=['20002078','20002218','20002064','20002505','20002087','20002273','20001470','20001002','20002346','20002388','20003043','20003075','20003086','20002204','20002217','20002428'];
let observer,thumbQueue=[],thumbRunning=false,thumbRenderer,thumbScene,thumbCamera;const thumbCache=new Map();let libraryGeneration=0;
function categoryMatch(a){if(category==='全部')return true;if(category==='精选')return featured.includes(a.id);return a.category===category||a.tags?.includes(category)||(category==='基元'&&a.primitive)}
function renderLibrary(){if(!doc)return;libraryGeneration++;thumbQueue=[];observer?.disconnect();const root=$('#asset-list');root.replaceChildren();const q=$('#asset-search').value.trim().toLowerCase(),ready=$('#ready-only').checked;let rows=libraryTab==='custom'?Object.entries(doc.definitions).map(([id,a])=>({...a,id,custom:true})):catalog.filter(a=>(!ready||a.exportable)&&(!q?categoryMatch(a):true));
  if(q)rows=rows.filter(a=>[a.name,a.id,a.internalName,...(a.aliases||[]).map(x=>x.name)].filter(Boolean).join(' ').toLowerCase().includes(q));
  if(libraryTab==='native'&&category==='精选'&&!q)rows.sort((a,b)=>featured.indexOf(a.id)-featured.indexOf(b.id));
  $('#result-count').textContent=rows.length;$('#load-more').hidden=rows.length<=pageSize;$('#ready-only').closest('label').hidden=libraryTab==='custom';$('#categories').hidden=libraryTab==='custom';const generation=libraryGeneration;
  observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);const a=rows.find(a=>a.id===e.target.dataset.assetId);if(a){thumbQueue.push({a,card:e.target,generation});processThumbs()}}},{root,rootMargin:'80px'});
  for(const a of rows.slice(0,pageSize)){const card=el('div','asset-card');card.dataset.assetId=a.id;card.draggable=true;card.tabIndex=0;const source=assetSource(a.id);card.title=a.name+'\n'+source+'\n'+(a.internalName||a.description||'场景资产组合')+'\n双击添加到场景';const thumb=el('div','thumb');thumb.innerHTML=icon(a.custom?'group':a.tags?.includes('植被')?'tree':'cube');card.append(thumb,el('span','badge'+(!a.custom&&!a.exportable?' unbound':''),source),el('div','card-name',a.name),el('div','card-id',a.custom?`${a.components.length} 直接组件`:a.templateId?'#'+a.templateId:a.id.slice(0,16)),el('span','add','＋'));card.ondblclick=()=>placeAsset(a.id);card.onkeydown=e=>{if(e.key==='Enter')placeAsset(a.id)};card.ondragstart=e=>{e.dataTransfer.setData('text/starscene-asset',a.id);e.dataTransfer.effectAllowed='copy'};root.append(card);observer.observe(card)}
  if(!rows.length)root.append(el('p','aside-note',libraryTab==='custom'?'在设计助手中生成一个物件，或多选场景物件后点击“组合”。':category==='地块'&&ready?'原始地块尚未绑定游戏编号。取消上方筛选可预览所有地块。':'没有找到匹配的资产。'));
}
function initThumbRenderer(){if(thumbRenderer)return;thumbRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});thumbRenderer.setSize(210,166);thumbRenderer.setPixelRatio(1);thumbRenderer.outputColorSpace=THREE.SRGBColorSpace;thumbRenderer.toneMapping=THREE.ACESFilmicToneMapping;thumbRenderer.toneMappingExposure=1.2;thumbScene=new THREE.Scene();thumbScene.add(new THREE.HemisphereLight('#fffbe9','#859074',2.4));const l=new THREE.DirectionalLight('#fff6df',3);l.position.set(4,6,5);thumbScene.add(l);thumbCamera=new THREE.PerspectiveCamera(36,210/166,.001,10000)}
async function processThumbs(){if(thumbRunning)return;thumbRunning=true;try{while(thumbQueue.length){const {a,card,generation}=thumbQueue.shift();if(generation!==libraryGeneration||!card.isConnected)continue;let src=thumbCache.get(a.id);if(!src){try{initThumbRenderer();const v=await visual(a.id,null);if(generation!==libraryGeneration){releaseVisual(v);continue}const wrapper=new THREE.Group();wrapper.add(v);const box=new THREE.Box3().setFromObject(wrapper);if(box.isEmpty()){releaseVisual(v);continue}const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),scale=2/Math.max(size.x,size.y,size.z,.001);v.position.sub(center);wrapper.scale.setScalar(scale);thumbScene.add(wrapper);thumbCamera.position.set(2.8,2.1,3.1);thumbCamera.lookAt(0,0,0);thumbRenderer.render(thumbScene,thumbCamera);src=thumbRenderer.domElement.toDataURL('image/png');thumbScene.remove(wrapper);releaseVisual(v);thumbCache.set(a.id,src);if(thumbCache.size>250)thumbCache.delete(thumbCache.keys().next().value)}catch(e){card.title+='\n预览失败：'+e.message;continue}}if(card.isConnected&&generation===libraryGeneration){const img=el('img');img.src=src;img.alt=a.name;card.querySelector('.thumb').replaceChildren(img)}await new Promise(r=>setTimeout(r,15))}}finally{thumbRunning=false}}

function planFields(p){plan=clone(p);plan.nativeFeatures=[...(Array.isArray(p.nativeFeatures)?p.nativeFeatures:Array.isArray(p.customAssets)?p.customAssets:[])];delete plan.customAssets;$('#plan-card').hidden=false;$('#plan-title').value=p.title;$('#plan-summary').value=p.summary;for(const k of ['width','depth','buildings','trees'])$('#plan-'+k).value=p[k];$('#plan-water').checked=p.water;$('#plan-origin').textContent=p.mode==='ai'?'AI 草案':'离线布局';const root=$('#plan-zones');root.replaceChildren();for(const z of p.zones||[]){const e=el('div','zone');e.append(el('strong','',z.name),document.createTextNode(z.purpose));root.append(e)}}
function readPlan(){if(!plan)throw new Error('先生成设计草案');const p=clone(plan);p.title=$('#plan-title').value;p.summary=$('#plan-summary').value;for(const k of ['width','depth','buildings','trees'])p[k]=Number($('#plan-'+k).value);p.water=$('#plan-water').checked;p.nativeFeatures=[...(Array.isArray(p.nativeFeatures)?p.nativeFeatures:Array.isArray(p.customAssets)?p.customAssets:[])];delete p.customAssets;if(p.water&&!p.nativeFeatures.includes('bridge'))p.nativeFeatures.push('bridge');if(!p.water)p.nativeFeatures=p.nativeFeatures.filter(x=>x!=='bridge');return p}
function designNotes(p){return (Array.isArray(p?.notes)?p.notes:[]).map(n=>typeof n==='string'?n:n&&typeof n==='object'?n.message||n.detail||JSON.stringify(n):String(n)).filter(Boolean)}
async function generate(task){if(generationBusy)return;generationBusy=true;$$('#make-plan,#make-scene,#make-asset').forEach(e=>e.disabled=true);try{await task()}catch(e){busyStatus(e.message);toast(e.message,true)}finally{generationBusy=false;$$('#make-plan,#make-scene,#make-asset').forEach(e=>e.disabled=false)}}
function guidedRequest(){try{const r=JSON.parse(localStorage.getItem('xinggou.levelDesignHandoff')||'null');return r&&r.ideaText===$('#idea').value&&r.completed?.includes('brief')?r:null}catch{return null}}
function workflowQuestions(state,title='先确认关卡需求'){
  help(title,root=>{root.append(el('p','','先补齐玩家体验与场地边界，确认二维平面后再搭建。'));for(const q of state.questions||[])root.append(el('p','',q.question));const button=el('button','primary','打开地编教程与需求卡');button.onclick=()=>window.open('/guide','_blank','noopener');root.append(button,el('p','','在需求卡确认后点击“采用需求，送到设计助手”。本次只分析问题，不改动场景。'))});
}
window.addEventListener('storage',e=>{if(e.key==='xinggou.levelDesignHandoff')adoptGuidedBrief()});
function adoptGuidedBrief(){try{const r=JSON.parse(localStorage.getItem('xinggou.levelDesignHandoff')||'null');if(typeof r?.ideaText!=='string')return;$('#idea').value=r.ideaText;rightTab('design');toast('已采用需求卡，当前场景尚未改动')}catch{}}
$('#make-plan').onclick=()=>generate(async()=>{
  const request={idea:$('#idea').value,mode:aiMode},guided=guidedRequest();
  if(aiMode==='ai'&&!guided){busyStatus('AI 先了解需求与关键缺项…',true);const state=await api('/api/workflow/review',{brief:{idea:request.idea},mode:'ai'});workflowQuestions(state);busyStatus('请先确认需求卡，再生成 AI 草案。');return}
  if(guided)request.brief=guided.brief;
  busyStatus(aiMode==='ai'?'正在按已确认需求生成设计草案…':'正在整理离线布局草案…',true);const {plan:p}=await api('/api/ai/plan',request);planFields(p);busyStatus('草案已生成。确认二维平面和动线后，再生成三维布局。');$('#plan-card').scrollIntoView({behavior:'smooth',block:'nearest'});
});
$('#make-scene').onclick=()=>generate(async()=>{if(aiMode==='ai'&&!guidedRequest()?.completed.includes('plan')){workflowQuestions({questions:[{question:'请先画出有尺寸、分区、入口、动线与视线的二维平面，并在教程的“二维平面规划”阶段确认，再重新采用需求。'}]},'先确认二维平面');return}const p=readPlan();busyStatus(aiMode==='ai'?'模型正在选择完整原生资产并生成坐标，通常需要数十秒…':'正在使用千星现成原生资产布置场景…',true);const {project:s}=await api('/api/ai/scene',{plan:p,mode:aiMode});if($('#generation-action').value==='append'){edit(()=>{for(const n of s.nodes){n.id=uid();doc.nodes.push(n)}Object.assign(doc.definitions,s.definitions);doc.design=s.design||p},{library:true})}else loadProject(s,{undoable:true});const notes=designNotes(s.design);busyStatus(`已放置 ${s.nodes.length} 个场景物件。可在画布继续编辑。`+(notes.length?'\n说明 / 待核对：'+notes.join('；'):''));toast(notes.length?`原生资产布局已生成，${notes.length} 条说明或待核对事项。可撤销恢复。`:'原生资产布局已生成，可以撤销恢复上一个版本');});
$('#make-asset').onclick=()=>generate(async()=>{const idea=$('#asset-idea').value.trim(),allowPrimitives=$('#allow-primitive-asset').checked;if(!idea)throw new Error('描述你要添加的物件');busyStatus(allowPrimitives?'先查找现成原生模型；没有匹配时才使用基元补充…':'正在查找匹配的千星现成原生模型…',true);const {asset}=await api('/api/ai/asset',{idea,mode:aiMode,allowPrimitives});if(asset.nativeModel||asset.origin==='native'){const id=String(asset.id),native=byId.get(id);if(!native?.exportable||native.primitive)throw new Error('接口返回的物件未匹配到已绑定的完整原生模型');await placeAsset(id);busyStatus(`已找到并放置原生资产：“${asset.name}”。保留游戏原有模型与材质。`);toast('已找到并放置原生资产');return}if(!allowPrimitives)throw new Error('接口返回了组合资产；当前未允许基元补充');edit(()=>doc.definitions[asset.id]=asset,{library:true});await placeAsset(asset.id);busyStatus(`未找到匹配原生资产。“${asset.name}”已作为基元组合加入我的组合，可重复放置。`);toast(`已添加基元补充：${asset.components.length} 个组件；组件数不是官方负载值`);});
$$('[data-ai-mode]').forEach(e=>e.onclick=()=>{aiMode=e.dataset.aiMode;$$('[data-ai-mode]').forEach(b=>b.classList.toggle('active',b===e));$('#asset-mode-note').textContent=aiMode==='offline'?'默认只添加现成原生模型；基元组合需勾选上方选项。':'先匹配现成原生模型；勾选允许补充且无匹配时，才使用模型接口生成基元组合。';if(aiMode==='ai'&&!provider.model)openSettings()});
$$('[data-idea]').forEach(e=>e.onclick=()=>{$('#idea').value=e.dataset.idea;$('#idea').focus()});

async function exportGia(){const dialog=$('#export-dialog'),root=$('#export-content');root.replaceChildren(el('p','modal-lead','正在展开组合、写入静态单位 GIA 并回读检查…'));dialog.showModal();$('#export').disabled=true;try{const r=await api('/api/export',{project:clone(doc)}),report=r.report,isStatic=report.exportMode==='static_entities';root.replaceChildren();const counts=el('div','export-counts'),values=isStatic?[[report.visibleObjects,'可见场景物件'],[report.staticEntities??report.checks.entities??report.expandedComponents,'独立静态单位'],[report.checks.parents??0,'动态父实体']]:[[report.visibleObjects,'可见场景物件'],[report.expandedComponents,'原生装饰组件'],[report.checks.parents,'场景分组']];for(const [v,t] of values){const e=el('div');e.append(el('b','',v),el('span','',t));counts.append(e)}root.append(counts);for(const text of ['文件头尾与长度',isStatic?'原生编号与静态单位配置':'原生编号与父子引用','模板编号、颜色与世界变换回读'])root.append(el('div','check-result',text+' · 通过'));root.append(el('div','pending-note','文件检查已通过。千星原生编辑器实际导入、碰撞和负载仍需复验。'+(isStatic?' 固定布景使用独立静态单位，不创建动态父实体。':'')+(report.userBindings.length?' 此场景含用户指定的编号绑定，请同时确认模型对应关系。':'')));const a=el('a','download-button','下载场景包 .zip');a.href=r.url;a.download=r.filename;root.append(a);const details=el('details');details.append(el('summary','','如何导入千星奇域'));details.append(el('p','','解压后，将 .gia 放入 Beyond_Local_Export 文件夹，在千星编辑器的“资产导入导出管理 → 加载外部资产”中载入。\n'+(isStatic?'导入独立静态单位，保留文件中各物件的位置、旋转和原缩放；没有父级，不需要改为 0.01。工程中的组合已展开。':'这是旧版动态装饰物格式；按包内说明保留父级变换。')+'\nZIP 内含工程、组件清单、检查报告与完整操作说明。'));root.append(details);toast('GIA 导出完成，文件回读检查通过')}catch(e){root.replaceChildren(el('p','modal-lead',e.message));if(e.data?.blocked){const list=el('div','blocked-list');for(const b of e.data.blocked.slice(0,60))list.append(el('div','',b.name+' · '+b.assetId));root.append(list);const b=el('button','secondary wide','在场景中选择待绑定物件');b.onclick=()=>{select([...new Set(e.data.blocked.map(x=>x.id))]);rightTab('scene');dialog.close()};root.append(b)}}finally{$('#export').disabled=false}}
async function exportGLB(){const button=$('#export-glb');button.disabled=true;toast('正在整理场景模型与贴图…');try{await Promise.all([...loads.values()]);if(modelErrors.size)throw new Error('存在预览加载失败的模型，请先解决再导出 GLB');const output=new THREE.Group();output.name=doc.name;for(const n of doc.nodes)if(n.visible!==false){const v=cloneSkeleton(objects.get(n.id));v.traverse(o=>{if(o.isBox3Helper)throw new Error('仍有模型尚未加载')});applyTransform(v,n);output.add(v)}const result=await new GLTFExporter().parseAsync(output,{binary:true,onlyVisible:true});download(result,safeName(doc.name)+'.glb','model/gltf-binary');toast('GLB 已导出，可拖入 Blender')}catch(e){toast('GLB 导出：'+e.message,true)}finally{button.disabled=false}}
function openSettings(){const d=$('#settings-dialog');$('#provider-url').value=provider.baseUrl||'';$('#provider-model').value=provider.model||'';$('#provider-key').value='';$('#provider-key').placeholder=provider.hasKey?'内存中已有密钥；留空保持':'本地无鉴权服务可以留空';$('#provider-json').checked=provider.jsonMode!==false;$('#provider-token-parameter').value=provider.tokenParameter||'max_tokens';$('#provider-max-tokens').value=provider.maxTokens||12000;d.showModal()}
$('#save-provider').onclick=async()=>{try{provider=await api('/api/provider',{baseUrl:$('#provider-url').value,model:$('#provider-model').value,apiKey:$('#provider-key').value,jsonMode:$('#provider-json').checked,tokenParameter:$('#provider-token-parameter').value,maxTokens:Number($('#provider-max-tokens').value)});$('#provider-key').value='';$('#settings-dialog').close();toast('接口设置已保存，密钥仅保留在服务内存')}catch(e){toast(e.message,true)}};
$('#clear-key').onclick=async()=>{try{provider=await api('/api/provider',{clearKey:true});$('#provider-key').value='';toast('内存密钥已清除')}catch(e){toast(e.message,true)}};
function help(title,build){$('#help-title').textContent=title;$('#help-content').replaceChildren();build($('#help-content'));$('#help-dialog').showModal()}
$('#level-guide').onclick=()=>window.open('/guide','_blank','noopener');
setupAgentLinks(api, async () => {
  if (!doc) throw new Error('请等待工程加载');
  await save();
  if (conflict || saving || dirty) throw new Error('请先完成当前工程的保存或解决版本冲突');
});
$('#agent-manual-help').onclick=()=>help('接入外部 AI 客户端',root=>{root.append(el('p','','先启动本机网页服务，再把 mcp_server.py 配置为支持 stdio MCP 的客户端工具。AI 可检索实际目录、读取和修改当前工程，网页会同步更新。'));const pre=el('pre');pre.textContent=JSON.stringify({mcpServers:{xinggou:{command:'python',args:['<星构目录>/mcp_server.py']}}},null,2);root.append(pre,el('p','','将 <星构目录> 换成此工具的绝对路径。使用有 Python 3.10+ 的解释器；本机接入示例在 examples/mcp-config.example.json。'),el('p','','新建关卡先用 level_design_guide 澄清需求、确认二维平面。工具包括 level_design_guide、catalog_search、scene_get、scene_replace、scene_export、asset_recipes。外部 AI 接口与账户由该客户端自行管理。'));});
$('#about').onclick=e=>{e.preventDefault();help('XingGou｜星构工具箱',root=>{root.append(el('p','','0.4.0 · 本机网页场景编辑器 · GPL-3.0 开源源码'),el('p','','场景预览使用你的本机模型库；默认使用千星现成完整原生资产，固定布景导出为独立静态单位。缺少匹配模型且明确允许时，才以基元组合补充独特造型。完整版包含配套模型和贴图，源码版可配置自己的素材库。游戏资产仍保留原有权利。'),el('p','','Three.js 0.180.0（MIT），GIA 编码与模板来自 Ayn1631/Miliastra-Tools（GPL-3.0）。详细来源、许可和使用方式见工具目录 README.md 与 THIRD_PARTY.md。'));const a=el('a','','Miliastra-Tools 上游源码 ↗');a.href='https://github.com/Ayn1631/Miliastra-Tools';a.target='_blank';a.rel='noreferrer';root.append(a)})};

$('#undo').onclick=undo;$('#redo').onclick=redo;$('#settings').onclick=openSettings;$('#export').onclick=exportGia;$('#export-glb').onclick=exportGLB;$('#duplicate').onclick=duplicate;$('#delete').onclick=removeSelection;$('#group').onclick=groupSelection;$('#ungroup').onclick=ungroup;$('#focus').onclick=()=>fitSelection();$('#view-iso').onclick=()=>fitSelection(true);$('#view-top').onclick=()=>fitSelection(true,true);$('#grid-toggle').onclick=e=>{grid.visible=!grid.visible;e.currentTarget.classList.toggle('active',grid.visible)};
$('#snap-toggle').onclick=()=>{doc.settings.snap=doc.settings.snap?0:1;setSnap();markDirty()};
$$('[data-mode]').forEach(e=>e.onclick=()=>{if(selection.size>1&&e.dataset.mode!=='translate'){toast('先保存为组合，再整体旋转或缩放');return}gizmo.setMode(e.dataset.mode);$$('[data-mode]').forEach(b=>b.classList.toggle('active',b===e))});
$$('[data-right]').forEach(e=>e.onclick=()=>rightTab(e.dataset.right));$$('[data-library]').forEach(e=>e.onclick=()=>{libraryTab=e.dataset.library;pageSize=40;$$('[data-library]').forEach(b=>b.classList.toggle('active',b===e));renderLibrary()});$$('[data-category]').forEach(e=>e.onclick=()=>{category=e.dataset.category;pageSize=40;$$('[data-category]').forEach(b=>b.classList.toggle('active',b===e));renderLibrary()});
let searchTimer;$('#asset-search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{pageSize=40;renderLibrary()},180)};$('#ready-only').onchange=()=>{pageSize=40;renderLibrary()};$('#load-more').onclick=()=>{pageSize+=40;renderLibrary()};$('#outliner-search').oninput=outliner;$('#select-all').onclick=()=>select(doc.nodes.filter(n=>!n.locked).map(n=>n.id));
$('#project-name').onchange=e=>{edit(()=>doc.name=e.target.value.slice(0,120)||'未命名场景')};
function saveProjectFile(){download(JSON.stringify(doc,null,2),safeName(doc.name)+'.starscene.json');toast('工程文件已保存')}
$('#save-project').onclick=saveProjectFile;$('#new-project').onclick=()=>loadProject({schema:'starscene/1',name:'未命名场景',nodes:[],definitions:{},settings:{snap:1,rotateSnap:15},design:null},{undoable:true});$('#open-project').onclick=()=>$('#project-file').click();$('#project-file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>12000000)throw new Error('工程文件应小于 12 MB');const project=JSON.parse(await file.text());const r=await api('/api/project',{project,revision,source:'web-open'});revision=r.revision;loadProject(r.project,{undoable:true});toast('工程已打开')}catch(e){toast(e.message,true)}finally{e.target.value=''}};
$('#reload-remote').onclick=async()=>{try{const r=await api('/api/project');remember();loadProject(r.project);revision=r.revision;dirty=false;conflict=false;$('#external-update').hidden=true;$('#save-state').textContent='已载入另一端工程';$('#save-dot').classList.remove('dirty')}catch(e){toast(e.message,true)}};$('#download-conflict').onclick=saveProjectFile;
window.addEventListener('keydown', e => {
  if (viewMove) {
    e.preventDefault();
    if (e.key === 'Escape' || e.key === 'Enter') finishViewMove(e.key === 'Enter');
    return;
  }
  if (e.isComposing || e.target.closest?.('input,textarea,select,[contenteditable]') || $$('dialog').some(d => d.open)) return;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (!mod && !e.altKey && key === 'g') {
    e.preventDefault();
    if (!e.repeat) startViewMove();
  } else if (mod && key === 'z') {e.preventDefault();e.shiftKey?redo():undo()}
  else if (mod && key === 'y') {e.preventDefault();redo()}
  else if (mod && key === 's') {e.preventDefault();saveProjectFile()}
  else if (mod && key === 'd') {e.preventDefault();duplicate()}
  else if (e.key === 'Delete' || e.key === 'Backspace') {e.preventDefault();removeSelection()}
  else if (key === 'f') fitSelection();
  else if (['w','e','r'].includes(key)) $(`[data-mode="${{w:'translate',e:'rotate',r:'scale'}[key]}"]`).click();
  else if (e.key === '/') {e.preventDefault();$('#asset-search').focus()}
  else if (e.key === 'Escape') select([]);
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
async function boot(){
  try{
    const data=await api('/api/boot');catalog=data.catalog;byId=new Map(catalog.flatMap(a=>[[a.id,a],...(a.aliases||[]).map(x=>[x.id,a])]));provider=data.provider;revision=data.revision;$('#library-count').textContent=`${data.catalogStatus.total.toLocaleString()} 个本机模型 · ${data.catalogStatus.ready.toLocaleString()} 已绑定`;$('#asset-root-info').textContent=data.catalogStatus.assetRoot;loadProject(data.project);if(data.project.design)planFields(data.project.design);historyButtons();$('#save-state').textContent='已保存本机';$('#loading-overlay').hidden=true;if(!data.catalogStatus.libraryAvailable)toast('未找到素材库。完整版请确认 library 目录已完整解压，也可在设置中查看路径。',true);
    setInterval(async () => {
      if (dirty || saving || dragging || generationBusy || conflict) return;
      const requestedRevision = revision;
      try {
        const r = await api('/api/project');
        if (r.revision === revision || revision !== requestedRevision || dirty || saving || dragging || generationBusy || conflict) return;
        revision = r.revision;
        loadProject(r.project);
        toast(r.source === 'mcp' ? '外部 AI 的工程修改已同步' : '工程已从另一端同步');
      } catch {}
    }, 3000);
  }catch(e){$('#loading-overlay b').textContent='本机服务连接失败';$('#loading-overlay span').textContent=e.message;toast(e.message,true)}
}
boot().then(()=>{if(location.hash==='#adopt-brief'){adoptGuidedBrief();window.history.replaceState(null,'',location.pathname)}});
