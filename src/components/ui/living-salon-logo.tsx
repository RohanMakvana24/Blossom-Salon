import { useEffect, useRef, useState } from 'react'
import LogoIcon from '@/assets/logo/logo-icon'

/** A small, independent canvas: the footer's fur shader, with far fewer strands. */
export function LivingSalonLogo() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const root = useRef<HTMLSpanElement>(null)
  const [ready,setReady] = useState(false)
  useEffect(()=>{
    let disposed=false, cleanup=()=>{}
    void Promise.all([import('three'),import('./fuzzy-critter-footer'),import('three/examples/jsm/math/MeshSurfaceSampler.js')]).then(([T,shared,{MeshSurfaceSampler}])=>{
      if(disposed || !canvas.current) return
      let renderer: InstanceType<typeof T.WebGLRenderer>
      try {renderer=new T.WebGLRenderer({canvas:canvas.current,alpha:true,antialias:true,powerPreference:'low-power'})} catch {return}
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(128,128,false)
      const scene=new T.Scene(), camera=new T.OrthographicCamera(-.8,.8,.8,-.8,.1,10)
      camera.position.z=4
      const mascot=new T.Group();scene.add(mascot)
      const body=new T.SphereGeometry(.55,48,36);body.scale(1,1.06,.58)
      const core=new T.Mesh(body,new T.MeshBasicMaterial({color:'#d40769'}));mascot.add(core)
      const sampler=new MeshSurfaceSampler(core).build(),point=new T.Vector3(),normal=new T.Vector3()
      const count=6500,roots=new Float32Array(count*3),normals=new Float32Array(count*3),hair=new Float32Array(count*4),petals=new Float32Array(count)
      for(let i=0;i<count;i++){
        sampler.sample(point,normal);normal.normalize();
        const px=point.x,py=point.y,pz=point.z,angle=Math.random()*Math.PI*2;
        roots.set([px,py,pz],i*3);normals.set(normal.toArray(),i*3);
        const bud=Math.abs(px)+Math.abs(py-.36)<.13;
        const left=px<-.035&&px>-.43&&py<.34&&py>-.43&&Math.abs(px+.22+py*.25)<.14*Math.sqrt(Math.max(0,1-((py+.02)/.42)**2));
        const right=px>.045&&px<.43&&py<.32&&py>-.43&&Math.abs(px-.22-py*.25)<.15*Math.sqrt(Math.max(0,1-((py+.02)/.42)**2));
        petals[i]=pz>.12&&(bud||left||right)?1:0;
        let length=.15*(.86+Math.random()*.28);
        if(normal.z>.4&&pz>.119){const distance=Math.min(Math.hypot(px-.115,py+.04),Math.hypot(px+.115,py+.04)),clear=.213;if(distance<clear)length*=.08+.92*(distance/clear)**2;}
        const bend=normal.z>.55?(.42+Math.random()*.36)*Math.min(1,length/.12):(Math.random()-.5)*.38;
        hair.set([angle,length,bend,Math.random()],i*4);
      }
      const card=shared.strandCard(),geometry=new T.InstancedBufferGeometry()
      geometry.setAttribute('position',new T.Float32BufferAttribute(card.pos,3));geometry.setIndex(card.idx)
      geometry.setAttribute('aRoot',new T.InstancedBufferAttribute(roots,3));geometry.setAttribute('aNrm',new T.InstancedBufferAttribute(normals,3));geometry.setAttribute('aHair',new T.InstancedBufferAttribute(hair,4));geometry.setAttribute('aPetal',new T.InstancedBufferAttribute(petals,1));geometry.instanceCount=count
      const clock={value:0}
      const material=new T.ShaderMaterial({vertexShader:shared.FUR_VERT,fragmentShader:shared.FUR_FRAG,side:T.DoubleSide,uniforms:{uTime:clock,uWind:{value:.3},uJolt:{value:0},uStroke:{value:0},uHand:{value:new T.Vector3(9,9,9)},uSun:{value:new T.Vector3(.4,1,.8)},uRoot:{value:new T.Vector3(.665,.022,.329)},uMid:{value:new T.Vector3(.831,.027,.412)},uTip:{value:new T.Vector3(1,.502,.749)}}})
      mascot.add(new T.Mesh(geometry,material))
      scene.add(new T.HemisphereLight(0xfff5fa,0x584064,2.2));
      const key=new T.DirectionalLight(0xffffff,3);key.position.set(-400,800,900);scene.add(key);
      const rim=new T.DirectionalLight(0xffb9da,1.3);rim.position.set(500,200,300);scene.add(rim);
      const eyes: InstanceType<typeof T.Group>[]=[];
      for(const side of [-1,1]){
        const eye=new T.Group();eye.position.set(side*.135,-.04,.404);
        const white=new T.Mesh(new T.SphereGeometry(.105,24,18),new T.MeshPhongMaterial({color:0xfffcf8,shininess:110,specular:0xffffff}));white.scale.z=.65;eye.add(white);
        const iris=new T.Mesh(new T.SphereGeometry(.057,24,18),new T.MeshPhongMaterial({color:0x69452f,shininess:100,specular:0xffffff}));iris.position.z=.067;iris.scale.z=.5;eye.add(iris);
        const pupil=new T.Mesh(new T.SphereGeometry(.032,20,16),new T.MeshBasicMaterial({color:0x17101c}));pupil.position.z=.047;pupil.scale.z=.45;iris.add(pupil);
        const glint=new T.Mesh(new T.SphereGeometry(.013,10,8),new T.MeshBasicMaterial({color:'white'}));glint.position.set(-.017,.02,.069);iris.add(glint);
        mascot.add(eye);eyes.push(eye);
      }
      let frame=0,visible=true;const reduced=matchMedia('(prefers-reduced-motion:reduce)')
      const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting});observer.observe(canvas.current)
      const draw=(now:number)=>{
        if(disposed)return
        if(visible&&!document.hidden){const t=reduced.matches?0:now/1000,hover=root.current?.matches(':hover');clock.value=t;mascot.rotation.z=Math.sin(t*(hover?6:2))*(hover?.13:.035);mascot.position.y=hover?Math.abs(Math.sin(t*5))*.08:0;eyes.forEach(eye=>eye.scale.y=!reduced.matches&&Math.sin(t*1.8)>.996?.15:1);renderer.render(scene,camera)}
        frame=requestAnimationFrame(draw)
      }
      draw(performance.now());setReady(true)
      cleanup=()=>{cancelAnimationFrame(frame);observer.disconnect();scene.traverse(object=>{if(object instanceof T.Mesh){object.geometry.dispose();const mats=Array.isArray(object.material)?object.material:[object.material];mats.forEach(mat=>mat.dispose())}});renderer.dispose()}
    }).catch(()=>{})
    return()=>{disposed=true;cleanup()}
  },[])
  return <span ref={root} className="bnav-living-logo" data-ready={ready||undefined}><LogoIcon variant="auto"/><canvas ref={canvas} aria-hidden="true"/></span>
}
