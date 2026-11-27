import { useCallback } from 'react'
import { HeroSection } from './bridal-studio/HeroSection'
import { whatsappEnquiry } from '@/lib/salon-contact'

export function BridalHero({revealToken=0}:{revealToken?:number}){
 const openContact=useCallback((note='')=>{window.open(whatsappEnquiry('Hello Blossom, I would like to plan my bridal look. '+note),'_blank','noopener,noreferrer')},[])
 return <HeroSection onOpenContact={openContact} revealToken={revealToken}/>
}
