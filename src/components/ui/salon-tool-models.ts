import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
export type SalonTool = 'dryer' | 'scissors' | 'comb' | 'brush' | 'polish' | 'spray'
export const isSalonTool = (shape: string): shape is SalonTool => ['dryer','scissors','comb','brush','polish','spray'].includes(shape)
export function createSalonTool(kind: SalonTool, color: string) {
  const group = new THREE.Group()
  const enamel = new THREE.MeshPhongMaterial({color,shininess:90,specular:0xffe7f4})
  const dark = new THREE.MeshPhongMaterial({color:'#342538',shininess:70})
  const metal = new THREE.MeshPhongMaterial({color:'#dbe4ee',shininess:140,specular:0xffffff})
  const cream = new THREE.MeshPhongMaterial({color:'#fff4e8',shininess:50})
  const add=(geo:THREE.BufferGeometry,mat:THREE.Material,x=0,y=0,z=0,angle=0)=>{const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.rotation.z=angle;group.add(mesh);return mesh}
  const box=(w:number,h:number,d:number,mat:THREE.Material,x=0,y=0,z=0,r=.08,angle=0)=>add(new RoundedBoxGeometry(w,h,d,4,r),mat,x,y,z,angle)
  const ball=(x:number,y:number,z:number,sx:number,sy:number,sz:number,mat:THREE.Material)=>{const m=add(new THREE.SphereGeometry(1,28,20),mat,x,y,z);m.scale.set(sx,sy,sz);return m}
  if(kind==='dryer'){
    ball(-.1,.15,0,.4,.32,.27,enamel)
    box(.34,.28,.37,enamel,.35,.13,0,.06,-.07)
    box(.05,.23,.29,dark,.53,.12,.015,.02)
    box(.17,.48,.19,enamel,-.12,-.33,0,.06,-.18)
    box(.07,.12,.025,cream,-.11,-.3,.11,.02)
    for(let i=0;i<5;i++)box(.18,.018,.025,dark,-.2,.04+i*.055,.26,.006)
  }
  if(kind==='scissors'){
    for(const side of [-1,1]){
      const ring=add(new THREE.TorusGeometry(.17,.065,12,36),enamel,side*.23,-.32,.02);ring.scale.y=1.1
      box(.085,.69,.07,metal,side*.14,.16,0,.035,-side*.38)
    }
    ball(0,-.02,.1,.075,.075,.04,enamel)
    ball(0,-.02,.145,.025,.025,.02,metal)
  }
  if(kind==='comb'){
    box(1.07,.28,.21,enamel,0,.2,0,.09)
    for(let i=0;i<10;i++)box(.06,.47,.13,enamel,-.46+i*.102,-.12,0,.025)
    box(.8,.025,.025,cream,0,.3,.11,.01)
  }
  if(kind==='brush'){
    ball(0,.15,0,.36,.43,.16,enamel)
    box(.16,.49,.17,enamel,0,-.4,0,.065)
    ball(0,.17,.155,.285,.34,.055,dark)
    for(let row=0;row<5;row++)for(let col=0;col<5;col++){
      const x=(col-2)*.095,y=.17+(row-2)*.11;
      if((x/.26)**2+((y-.17)/.3)**2<1){add(new THREE.CylinderGeometry(.014,.018,.12,8),cream,x,y,.22,Math.PI/2).rotation.x=Math.PI/2;ball(x,y,.29,.025,.025,.025,enamel)}
    }
  }
  if(kind==='polish'){
    const glass=new THREE.MeshPhongMaterial({color,shininess:150,specular:0xffffff,transparent:true,opacity:.87})
    box(.65,.65,.4,glass,0,-.13,0,.13)
    box(.34,.43,.31,dark,0,.39,0,.07)
    box(.4,.035,.33,metal,0,.17,0,.012)
    box(.4,.25,.02,cream,0,-.14,.215,.045)
    box(.035,.36,.015,cream,-.24,-.08,.21,.01)
  }
  if(kind==='spray'){
    box(.61,.76,.38,enamel,0,-.13,0,.17)
    box(.23,.13,.25,metal,0,.31,0,.025)
    box(.57,.15,.25,dark,.12,.46,0,.055)
    box(.11,.11,.17,cream,.41,.46,0,.025)
    box(.08,.25,.08,dark,.2,.27,.04,.025,-.28)
    box(.36,.28,.025,cream,0,-.16,.2,.055)
    for(let i=0;i<3;i++)ball(.52+i*.07,.48+i*.06,0,.025,.025,.025,cream)
  }
  group.userData.tool=kind
  return group
}
