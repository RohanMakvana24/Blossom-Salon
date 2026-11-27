import { useCallback, useEffect, useRef, useState } from 'react'

/** Absorb the opening gesture's inertia; a fresh gesture continues the page. */
export function useRevealPause(reducedMotion:boolean){
 const state=useRef({used:false,active:false,y:0,started:0,lastWheel:0,touchY:0,freshTouch:false,oldBehavior:''})
 const [paused,setPaused]=useState(false)
 useEffect(()=>{if(!paused)return;const timeout=window.setTimeout(()=>{const s=state.current;if(s.active){s.active=false;document.documentElement.style.scrollBehavior=s.oldBehavior;setPaused(false)}},2400);return()=>window.clearTimeout(timeout)},[paused])
 const finish=useCallback(()=>{
  const s=state.current;if(!s.active)return
  s.active=false;document.documentElement.style.scrollBehavior=s.oldBehavior;setPaused(false)
 },[])
 const arm=useCallback((y:number)=>{
  const s=state.current;if(s.used)return
  s.used=true;s.active=true;s.y=y;s.started=performance.now();s.lastWheel=s.started
  s.oldBehavior=document.documentElement.style.scrollBehavior
  document.documentElement.style.scrollBehavior='auto';setPaused(true)
  window.scrollTo({top:y,behavior:'instant'})
 },[])
 useEffect(()=>{
  const minimum=reducedMotion?600:1800
  const scroll=()=>{const s=state.current;if(s.active&&Math.abs(scrollY-s.y)>1)window.scrollTo({top:s.y,behavior:'instant'})}
  const wheel=(event:WheelEvent)=>{
   const s=state.current;if(!s.active)return
   const now=performance.now(),quiet=now-s.lastWheel;s.lastWheel=now
   if(event.deltaY<0 || (now-s.started>=minimum&&quiet>220)){finish();return}
   event.preventDefault()
  }
  const touchStart=(event:TouchEvent)=>{const s=state.current;s.touchY=event.touches[0]?.clientY??0;s.freshTouch=s.active&&performance.now()-s.started>=minimum}
  const touchMove=(event:TouchEvent)=>{
   const s=state.current;if(!s.active)return
   if((event.target as Element).closest('input[type=range]'))return
   const distance=s.touchY-(event.touches[0]?.clientY??s.touchY)
   if(distance< -10 || (s.freshTouch&&Math.abs(distance)>10)){finish();return}
   event.preventDefault()
  }
  const key=(event:KeyboardEvent)=>{
   const s=state.current;if(!s.active)return
   const target=event.target as Element
   if(target.closest('input,textarea,select,[contenteditable=true]'))return
   if(event.key===' '&&target.closest('button,a'))return
   if(['Escape','ArrowUp','PageUp','Home','End'].includes(event.key)){finish();return}
   if(!['ArrowDown','PageDown',' '].includes(event.key))return
   if(!event.repeat&&performance.now()-s.started>=minimum){finish();return}
   event.preventDefault()
  }
  const click=(event:MouseEvent)=>{if((event.target as Element).closest('a[href]')){state.current.used=true;finish()}}
  const layout=()=>{const s=state.current;if(s.active){const node=document.querySelector<HTMLElement>('[data-curtain-scroll-end]');if(node)s.y=Number(node.dataset.curtainScrollEnd)+1;scroll()}}
  window.addEventListener('scroll',scroll,{passive:true})
  window.addEventListener('wheel',wheel,{passive:false,capture:true})
  window.addEventListener('touchstart',touchStart,{passive:true,capture:true})
  window.addEventListener('touchmove',touchMove,{passive:false,capture:true})
  window.addEventListener('keydown',key)
  window.addEventListener('click',click)
  window.addEventListener('curtain-layout',layout)
  return()=>{
   window.removeEventListener('scroll',scroll);window.removeEventListener('wheel',wheel,true)
   window.removeEventListener('touchstart',touchStart,true);window.removeEventListener('touchmove',touchMove,true)
   window.removeEventListener('keydown',key);window.removeEventListener('click',click);window.removeEventListener('curtain-layout',layout)
   if(state.current.active){state.current.active=false;document.documentElement.style.scrollBehavior=state.current.oldBehavior}
  }
 },[finish,reducedMotion])
 return{arm,paused}
}
