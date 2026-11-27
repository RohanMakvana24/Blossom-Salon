import { useId } from 'react'
import LogoIcon from '@/assets/logo/logo-icon'
interface CurtainFallbackProps { referenceTextureUrl:string;progress:number;reducedMotion:boolean }
export function CurtainFallback({referenceTextureUrl,progress,reducedMotion}:CurtainFallbackProps){
 const uid=useId().replace(/:/g,'');
 const p=Math.max(0,Math.min(1,progress));
 if(p>=.995)return null;
 return <div className="curtain-fallback" aria-hidden="true" style={{opacity:reducedMotion?1-p:1}}>
  {[-1,1].map(side=><div key={side} className="curtain-fallback-panel" style={{transform:`translateX(${reducedMotion?0:side*p*104}%)`}}><div className="curtain-fallback-art" style={{left:side<0?0:'-100%',backgroundImage:`url("${referenceTextureUrl}")`}}><div className="curtain-fallback-logo"><LogoIcon variant="obsidian" id={`curtain-${uid}-${side}`}/></div></div></div>)}
 </div>
}
