import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export async function mountViewer(host,bytes){
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});let controls,observer,scene,closed=false;
 function dispose(){if(closed)return;closed=true;renderer.setAnimationLoop(null);observer?.disconnect();controls?.dispose();scene?.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose()}});renderer.dispose();renderer.domElement.remove()}
 try{
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));scene=new THREE.Scene();scene.background=new THREE.Color(0xe4ebe9);
  const camera=new THREE.PerspectiveCamera(40,1,0.01,1000);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
  scene.add(new THREE.HemisphereLight(0xffffff,0x536575,2));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(4,7,5);scene.add(light);
  const manager=new THREE.LoadingManager();manager.setURLModifier(url=>{if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw Error('禁止加载外部模型资源');return url});
  const gltf=await new GLTFLoader(manager).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  scene.add(gltf.scene);const box=new THREE.Box3().setFromObject(gltf.scene),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());const span=Math.max(size.x,size.y,size.z);
  if(!Number.isFinite(span)||span<=0)throw Error('模型范围无效');
  gltf.scene.position.sub(center);gltf.scene.scale.setScalar(1/span);gltf.scene.position.divideScalar(span);
  function reset(){camera.position.set(1.8,1.4,2.2);controls.target.set(0,0,0);controls.update()}
  reset();controls.minDistance=.2;controls.maxDistance=15;host.replaceChildren(renderer.domElement);
  function resize(){const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)}
  observer=new ResizeObserver(resize);observer.observe(host);resize();renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera)});
  return {dispose,reset};
 }catch(e){dispose();throw e}
}
