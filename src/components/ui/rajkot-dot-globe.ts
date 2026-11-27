import * as THREE from 'three'
import type { COBEOptions, Globe } from 'cobe'

// Local Rajkot map proportions are preserved on each face of the stylised sphere.
export const rajkotToGlobe=(lng:number,lat:number)=>({lng:(lng-70.795)/.12*124,lat:(lat-22.295)/.12*134})
const pointOnSphere=(lng:number,lat:number,radius=.802)=>{
  const la=lat*Math.PI/180,lo=lng*Math.PI/180-Math.PI,c=Math.cos(la)
  return [-c*Math.cos(lo)*radius,Math.sin(la)*radius,c*Math.sin(lo)*radius]
}
export default function createRajkotGlobe(canvas:HTMLCanvasElement,options:COBEOptions):Globe{
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setPixelRatio(Math.min(options.devicePixelRatio,2));renderer.setSize(options.width,options.height,false)
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=4
  const dark={value:options.dark},size={value:options.width/520*renderer.getPixelRatio()*1.65}
  const sphereMaterial=new THREE.ShaderMaterial({uniforms:{uDark:dark},vertexShader:'varying vec3 vN;void main(){vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 vN;uniform float uDark;void main(){float rim=pow(1.-max(0.,vN.z),2.5);float lower=clamp(-vN.y,0.,1.);vec3 day=vec3(.995)-rim*.075-lower*.038;vec3 night=vec3(.085,.07,.1)+(1.-rim)*.045;gl_FragColor=vec4(mix(day,night,uDark),1.);}'})
  const sphereGeometry=new THREE.SphereGeometry(.8,80,64);scene.add(new THREE.Mesh(sphereGeometry,sphereMaterial))
  const surface=new THREE.Group();scene.add(surface)
  const vertex='uniform float uSize;varying float vFacing;void main(){vFacing=(modelMatrix*vec4(normalize(position),0.)).z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=uSize;}'
  const makeDots=(muted:boolean)=>new THREE.ShaderMaterial({uniforms:{uSize:size,uDark:dark},transparent:true,depthWrite:false,vertexShader:vertex,fragmentShader:`uniform float uDark;varying float vFacing;void main(){float d=length(gl_PointCoord-.5);if(d>.5||vFacing<0.)discard;float alpha=(1.-smoothstep(.32,.5,d))*smoothstep(0.,.25,vFacing);vec3 color=mix(vec3(${muted?'.7,.68,.7':'.16,.13,.18'}),vec3(${muted?'.32,.27,.35':'.85,.76,.85'}),uDark);gl_FragColor=vec4(color,alpha*${muted?'.24':'.8'});}`})
  const baseMaterial=makeDots(true),roadMaterial=makeDots(false)
  const grid:number[]=[]
  // Quiet, evenly spaced dots keep every rotation visually balanced.
  for(let i=0;i<12500;i++){const y=1-2*(i+.5)/12500,a=i*2.39996323,r=Math.sqrt(1-y*y);grid.push(Math.cos(a)*r*.802,y*.802,Math.sin(a)*r*.802)}
  const baseGeometry=new THREE.BufferGeometry();baseGeometry.setAttribute('position',new THREE.Float32BufferAttribute(grid,3));surface.add(new THREE.Points(baseGeometry,baseMaterial))
  let state={...options},disposed=false,roadGeometry:THREE.BufferGeometry|undefined
  const render=()=>{if(disposed)return;surface.rotation.set(state.theta,state.phi,0,'XYZ');renderer.render(scene,camera)}
  void fetch('/maps/rajkot-dots-refined.json').then(response=>{if(!response.ok)throw new Error('Map unavailable');return response.json()}).then((data:{points:[number,number][]})=>{
    if(disposed)return
    const points:number[]=[]
    for(const [lng,lat]of data.points){const mapped=rajkotToGlobe(lng,lat);for(const offset of [0,180])points.push(...pointOnSphere(mapped.lng+offset,mapped.lat,.804))}
    roadGeometry=new THREE.BufferGeometry();roadGeometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));surface.add(new THREE.Points(roadGeometry,roadMaterial));canvas.dataset.map='rajkot';render()
  }).catch(()=>{canvas.dataset.map='unavailable'})
  render()
  return{update(patch){state={...state,...patch};dark.value=state.dark;if(patch.width!==undefined||patch.height!==undefined){renderer.setSize(state.width,state.height,false);size.value=state.width/520*renderer.getPixelRatio()*1.65}render()},destroy(){disposed=true;roadGeometry?.dispose();baseGeometry.dispose();baseMaterial.dispose();roadMaterial.dispose();sphereGeometry.dispose();sphereMaterial.dispose();renderer.dispose()}}
}
