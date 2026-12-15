import * as THREE from 'three';
import {clipSettings,appearance} from '../public/sculta/view-core.mjs';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export async function mountViewer(host,bytes){
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});let controls,observer,scene,closed=false;
 function dispose(){if(closed)return;closed=true;renderer.setAnimationLoop(null);observer?.disconnect();controls?.dispose();scene?.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose()}});renderer.dispose();renderer.domElement.remove()}
 try{
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.localClippingEnabled=true;scene=new THREE.Scene();scene.background=new THREE.Color(0xe4ebe9);
  const camera=new THREE.PerspectiveCamera(40,1,0.01,1000);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
  scene.add(new THREE.HemisphereLight(0xffffff,0x536575,2));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(4,7,5);scene.add(light);
  const manager=new THREE.LoadingManager();manager.setURLModifier(url=>{if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw Error('禁止加载外部模型资源');return url});
  const gltf=await new GLTFLoader(manager).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  scene.add(gltf.scene);const box=new THREE.Box3().setFromObject(gltf.scene),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());const span=Math.max(size.x,size.y,size.z);
  if(!Number.isFinite(span)||span<=0)throw Error('模型范围无效');
  // Normalize a wrapper, preserving any imported root transform.
  const wrapper=new THREE.Group();scene.remove(gltf.scene);wrapper.add(gltf.scene);scene.add(wrapper);wrapper.scale.setScalar(1/span);wrapper.position.copy(center).multiplyScalar(-1/span);
  wrapper.updateMatrixWorld(true);
  const normalized=new THREE.Box3().setFromObject(wrapper),bounds={min:normalized.min.toArray(),max:normalized.max.toArray()};
  const original=new Map(),owned=new Set(),clipping=new THREE.Plane();let clippingEnabled=false,overridden=null;
  wrapper.traverse(o=>{if(!o.isMesh)return;const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats)if(m&&!original.has(m)){original.set(m,{color:m.color?.clone(),roughness:m.roughness,metalness:m.metalness,wireframe:m.wireframe,clippingPlanes:m.clippingPlanes});owned.add(m)}});
  function apply(){
   for(const m of owned){
    const o=original.get(m);
    if(o.color&&m.color)m.color.copy(o.color);if(typeof o.roughness==='number')m.roughness=o.roughness;if(typeof o.metalness==='number')m.metalness=o.metalness;if(typeof o.wireframe==='boolean')m.wireframe=o.wireframe;
    if(overridden){if(m.color)m.color.set(overridden.color);if(typeof m.roughness==='number')m.roughness=overridden.roughness;if(typeof m.metalness==='number')m.metalness=overridden.metalness;if(typeof m.wireframe==='boolean')m.wireframe=overridden.wireframe}
    m.clippingPlanes=clippingEnabled?[clipping]:o.clippingPlanes;m.needsUpdate=true;
   }
  }
  function setClip(enabled,axis,percentage,reverse){if(typeof enabled!=='boolean')throw Error('裁切状态无效');const p=clipSettings(axis,percentage,reverse,bounds);clipping.normal.fromArray(p.normal);clipping.constant=p.constant;clippingEnabled=enabled;apply()}
  function setAppearance(raw){overridden=raw===null?null:appearance(raw);apply()}
  function reset(){camera.position.set(1.8,1.4,2.2);controls.target.set(0,0,0);controls.update()}
  reset();controls.minDistance=.2;controls.maxDistance=15;host.replaceChildren(renderer.domElement);
  function resize(){const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)}
  observer=new ResizeObserver(resize);observer.observe(host);resize();renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera)});
  return {dispose,reset,setClip,setAppearance};
 }catch(e){dispose();throw e}
}
