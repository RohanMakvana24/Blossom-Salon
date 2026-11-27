import {lazy,Suspense,useEffect,useRef,useState} from 'react'
import {whatsappEnquiry} from '@/lib/salon-contact'
import './salon-apothecary.css'
const Gallery=lazy(()=>import('./SalonProductsGallerySection').then(module=>({default:module.SalonProductsGallerySection})))
export function SalonApothecary(){
 const ref=useRef<HTMLDivElement>(null)
 const [ready,setReady]=useState(false)
 useEffect(()=>{const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setReady(true);observer.disconnect()}},{rootMargin:'700px'});if(ref.current)observer.observe(ref.current);return()=>observer.disconnect()},[])
 const placeholder=<div className="h-[88svh] min-h-[640px] max-h-[920px] bg-[#FFF9F2]" aria-label="Blossom Apothecary product gallery loading"/>
 return <div ref={ref} id="products">{ready?<Suspense fallback={placeholder}><Gallery onOpenContact={note=>window.open(whatsappEnquiry(note||'Hello Blossom, I would like to enquire about salon products.'),'_blank','noopener,noreferrer')}/></Suspense>:placeholder}</div>
}
