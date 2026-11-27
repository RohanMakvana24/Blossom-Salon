import { SalonApothecary } from '@/components/salon-apothecary'
import { BridalRunwaySection } from '@/components/bridal-runway/BridalRunwaySection'
import { whatsappEnquiry } from '@/lib/salon-contact'
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SalonNavbar } from "@/components/ui/salon-navbar"
import { BlossomCurtainReveal } from "@/components/BlossomCurtainReveal"
import { BridalHero } from "@/components/bridal-hero"
import { SalonCombos } from "@/components/salon-combos"
import { SalonServices } from "@/components/salon-services"
import { SalonArtists } from "@/components/salon-artists"
import { SalonRituals } from "@/components/salon-rituals"
import { SalonBooking } from "@/components/salon-booking"
import { SalonFaq } from "@/components/salon-faq"
import { SalonReviews } from "@/components/salon-reviews"
import { SalonLocations } from "@/components/salon-locations"
import { SalonSocial } from "@/components/salon-social"
import { SalonFinalCta } from "@/components/salon-final-cta"
import { SalonFooter } from "@/components/salon-footer"
import { SalonWordmark } from "@/components/salon-wordmark"
import { ThemeProvider } from "next-themes"
import { useCallback, useEffect, useState } from "react"

function InitialHashScroll() {
  useEffect(() => {
    if (!window.location.hash) return
    let frame = 0
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        let id: string
        try { id = decodeURIComponent(window.location.hash.slice(1)) }
        catch { return }
        document.getElementById(id)?.scrollIntoView({ behavior: "instant" })
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return null
}

export default function App() {
  const [skipIntro] = useState(()=>Boolean(window.location.hash && window.location.hash !== '#home'));
  const [heroReveal,setHeroReveal]=useState(0);
  const [navbarReady,setNavbarReady]=useState(skipIntro);
  const onCurtainProgress=useCallback((progress:number)=>setNavbarReady(progress>=.85),[]);
  const welcomeHero=useCallback(()=>{setNavbarReady(true);setHeroReveal(value=>value+1)},[]);
  return (
    <ThemeProvider defaultTheme="light">
      <div className="min-h-screen bg-background text-foreground transition-colors duration-200">
        <InitialHashScroll />
        <SalonNavbar className={navbarReady ? undefined : "curtain-nav-hidden"} inert={!navbarReady || undefined} />
        <main>
          {skipIntro ? <BridalHero /> : <BlossomCurtainReveal modelUrl="" scrollDistance="125vh" onProgressChange={onCurtainProgress} onReveal={welcomeHero}><BridalHero revealToken={heroReveal} /></BlossomCurtainReveal>}
          <SalonServices />
          <BridalRunwaySection onOpenContact={note=>window.open(whatsappEnquiry(note || "Hello Blossom, I would like to book a bridal look."), "_blank", "noopener,noreferrer")} />
          <SalonApothecary />
          <SalonCombos />

          <SalonRituals />
          <SalonArtists />
          <SalonBooking />
          <SalonSocial />
          <SalonReviews />
          <SalonLocations />
          <SalonFaq />
          <SalonFinalCta />
        </main>
        <SalonFooter />
        <SalonWordmark />
      </div>
    </ThemeProvider>
  )
}
