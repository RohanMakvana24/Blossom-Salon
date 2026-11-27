import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, MapPin, MessageCircle, UserRound, X, Sparkles, Scissors, Heart, WandSparkles, Clock3, ShieldCheck, Plus } from 'lucide-react'
import { whatsappEnquiry } from '@/lib/salon-contact'
import { EXPERIENCES, EMPTY_DRAFT, TIMES, bookingMessage, contactError, dateLabel, indiaNow, isPast, timeLabel, visitError, type BookingDraft, type ExperienceId } from './booking/booking-config'
import { CardBody, CardContainer, CardItem } from '@/components/ui/3d-card'
import './salon-booking.css'
import './salon-booking-modal.css'

export function SalonBooking() {
  const [draft, setDraft] = useState<BookingDraft>({ ...EMPTY_DRAFT })
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<ExperienceId | null>(null)
  const reduced = useReducedMotion()
  const cards = useRef<HTMLDivElement>(null), shell = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null)
  const selected = EXPERIENCES.find(item => item.id === draft.experience)
  const occasion = draft.experience !== 'salon'
  const today = indiaNow().date
  const modal = useRef<HTMLDialogElement>(null)
  const isOpen = step > 0
  useEffect(() => {
    const element = modal.current
    if (!isOpen || !element) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => { element.close(); document.body.style.overflow = previousOverflow }
  }, [isOpen])
  const quickDates = Array.from({ length: 5 }, (_, index) => {
    const date = new Date(today + 'T12:00:00'); date.setDate(date.getDate() + index)
    const value = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0')
    return { value, day: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : new Intl.DateTimeFormat('en', { weekday: 'short' }).format(date), number: date.getDate() }
  })
  const setDate = (date: string) => { setDraft(previous => ({ ...previous, date, time: previous.time && isPast(date, previous.time) ? '' : previous.time })); setError('') }
  const oldStep = useRef(step)
  useEffect(() => {
    if (step === oldStep.current) return
    oldStep.current = step
    if (step > 0) modal.current?.scrollTo({ top: 0, behavior: 'instant' })
    if (step > 0) heading.current?.focus({ preventScroll: true })
  }, [step, reduced])
  const choose = (experience: ExperienceId) => {
    setDraft(previous => previous.experience === experience ? previous : { ...previous, experience, services: [], eventDate: '', location: 'At the salon', venue: '', guests: '1' })
    setPreview(null); setError(''); setStep(1)

  }
  const patch = <K extends keyof BookingDraft>(key: K, value: BookingDraft[K]) => { setDraft(previous => ({ ...previous, [key]: value })); setError('') }
  const toggleService = (service: string) => { setDraft(previous => ({ ...previous, services: previous.services.includes(service) ? previous.services.filter(item => item !== service) : [...previous.services, service] })); setError('') }
  const next = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const message = step === 1 ? visitError(draft) : contactError(draft)
    if (message) { setError(message); return }
    setError(''); setStep(value => Math.min(3, value + 1))
  }
  const send = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const visit = visitError(draft), contact = contactError(draft)
    if (visit || contact) { event.preventDefault(); setStep(visit ? 1 : 2); setError(visit || contact) }
  }
  return <section id="booking" className="salon-booking" aria-labelledby="booking-title">
    <header className="book-section-heading"><div><p className="book-eyebrow"><span /> YOUR NEXT BLOSSOM MOMENT</p><h2 id="booking-title">Make time<br />for <em>beautiful.</em></h2></div><div><p>A little everyday care. A once-in-a-lifetime day.<br />Whatever your moment, let’s make it yours.</p><span className="book-heading-note"><CalendarDays size={13} /> Choose your experience to begin</span></div></header>
    <div className="book-experiences" ref={cards}>
      {EXPERIENCES.map((experience, index) => <motion.div key={experience.id} className={`book-card-wrap book-tone-${experience.id}${preview === experience.id ? ' is-previewing' : ''}`} initial={reduced ? false : { opacity: 0, y: 25 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ duration: .55, delay: index * .08 }}>
        <CardContainer containerClassName="w-full py-0" className="w-full">
          <CardBody className="group/card relative h-auto w-full rounded-2xl border border-[#e6d6dd] bg-[#fffdfa] p-5 dark:border-white/15 dark:bg-[#211820] dark:hover:shadow-2xl dark:hover:shadow-pink-500/10 sm:p-6">
            <CardItem translateZ={30} className="mb-6 flex w-full items-center justify-between text-[9px] tracking-[0.17em] text-[#94677b] dark:text-[#d3a8bc]"><span>{experience.caption}</span><span>{experience.number} / 03</span></CardItem>
            <CardItem as="h3" translateZ={50} className="font-serif text-[32px] font-normal leading-tight tracking-[-0.035em] text-[#3e2834] dark:text-white">{experience.title}</CardItem>
            <CardItem as="p" translateZ={60} className="mt-3 min-h-12 max-w-sm text-xs leading-6 text-neutral-500 dark:text-neutral-300">{experience.description}</CardItem>
            <CardItem translateZ={100} className="mt-6 w-full">
              <div className={`relative h-64 w-full rounded-xl bg-gradient-to-br ${experience.id === 'bridal' ? 'from-[#f2e7d8] to-[#ddc3a5] dark:from-[#4b3a2d] dark:to-[#2e2520]' : experience.id === 'occasion' ? 'from-[#ede5f4] to-[#d1bcdf] dark:from-[#3f304b] dark:to-[#27202e]' : 'from-[#f5e4eb] to-[#dbb5c7] dark:from-[#50313f] dark:to-[#302029]'}`}>
                <span aria-hidden="true" className="absolute right-4 top-4 font-serif text-7xl text-white/50">{experience.number}</span>
                <img src={experience.image} width={1086} height={1448} className="relative h-full w-full rounded-xl object-contain object-bottom group-hover/card:shadow-xl" alt={experience.title} loading="lazy" draggable={false} />
              </div>
            </CardItem>
            <div className="mt-8 flex items-center justify-between gap-3">
              <CardItem as="button" type="button" translateZ={20} className="flex items-center gap-2 rounded-xl py-3 text-[10px] text-neutral-600 dark:text-neutral-200" aria-expanded={preview === experience.id} aria-controls={`book-preview-${experience.id}`} onClick={() => setPreview(current => current === experience.id ? null : experience.id)}>{preview === experience.id ? 'Close services' : 'Explore services'}<ChevronDown size={12} /></CardItem>
              <CardItem as="button" type="button" translateZ={20} className="flex items-center gap-2 rounded-xl bg-[#3e2834] px-4 py-3 text-[10px] font-semibold text-white dark:bg-[#f6e5ed] dark:text-[#30212a]" aria-label={`Book ${experience.title}`} aria-pressed={draft.experience === experience.id} onClick={() => choose(experience.id)}>{draft.experience === experience.id ? 'Selected' : 'Plan my visit'}{draft.experience === experience.id ? <Check size={14} /> : <ArrowUpRight size={14} />}</CardItem>
            </div>
          </CardBody>
        </CardContainer>
        <div className="book-3d-services" id={`book-preview-${experience.id}`} hidden={preview !== experience.id}><p>THE {experience.title.toUpperCase()} EDIT</p><div>{experience.services.map(service => <button type="button" key={service} onClick={() => { setDraft(previous => ({ ...previous, experience: experience.id, services: [service], eventDate: '', location: 'At the salon', venue: '', guests: '1' })); setPreview(null); setError(''); setStep(1) }}>{service}<ArrowUpRight size={12} /></button>)}</div></div>
      </motion.div>)}
    </div>
    <p className="book-start-note"><span /> Choose a card. Plan your visit. Let’s talk on WhatsApp.</p>
    <dialog ref={modal} className="book-modal" aria-labelledby="booking-modal-title" onCancel={() => { setStep(0); setError('') }} onClose={() => { setStep(0); setError('') }} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) modal.current?.close() } }}>
    {step > 0 && selected && <><div className="book-modal-top"><span><Sparkles size={15} /> YOUR BLOSSOM MOMENT</span><span>A LITTLE TIME, JUST FOR YOU</span><button type="button" onClick={() => modal.current?.close()} aria-label="Close booking"><X size={19} /></button></div><motion.div className="book-form-shell" ref={shell} initial={reduced ? false : { opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35 }}>
      <aside className="booking-concierge"><div className="bc-brand"><Sparkles size={20} /><span>BLOSSOM<br /><small>THE APPOINTMENT EDIT</small></span></div><h3>A moment<br />that’s <em>yours.</em></h3><p>Every lovely visit begins with a little plan.</p><div className="bc-experience"><img src={selected.image} alt="" /><div><span>YOUR EXPERIENCE</span><strong>{selected.title}</strong></div></div><div className="book-experience-switch" role="group" aria-label="Change booking experience">{EXPERIENCES.map(experience => <button type="button" key={experience.id} aria-pressed={experience.id === selected.id} onClick={() => choose(experience.id)}>{experience.id === 'salon' ? 'Salon' : experience.id === 'bridal' ? 'Bridal' : 'Occasion'}</button>)}</div><ol className="bc-journey" aria-label="Booking progress">{['Make it your own', 'A little about you', 'The finishing touches'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined} className={step > index + 1 ? 'is-complete' : ''}><span>{step > index + 1 ? <Check size={14} /> : '0' + (index + 1)}</span><div>{label}<small>{['Services, date & time', 'Your details & preferences', 'Review & send on WhatsApp'][index]}</small></div></li>)}</ol><div className="bc-summary"><span>YOUR LITTLE PLAN</span><p>{draft.services.length ? draft.services.join(' / ') : 'Your favourite services go here.'}</p>{draft.date && <p><CalendarDays size={12} />{dateLabel(draft.date)}{draft.time ? ' / ' + timeLabel(draft.time) : ''}</p>}</div><p className="bc-reassurance"><ShieldCheck size={16} /> No payment now. Just a lovely plan.</p></aside>
      <div className="book-form-main"><div className="bc-step-top"><span>YOUR APPOINTMENT</span><span>STEP 0{step} OF 03</span></div><div className="bc-progress-track" aria-hidden="true"><span style={{ width: (step / 3 * 100) + '%' }} /></div>
        <motion.form key={step} onSubmit={next} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .22 }}>
          <p className="book-form-kicker">{selected.title.toUpperCase()} / BOOK A LITTLE JOY</p><h3 ref={heading} id="booking-modal-title" tabIndex={-1} className="book-form-title">{['', 'What feels like you?', 'Let’s get to know you.', 'Your moment, all planned.'][step]}</h3><p className="book-form-intro">{['', 'Choose your services and tell us when you’d love to visit.', 'A few details so our team can help plan your moment.', 'Check the details below, then review and send your request on WhatsApp.'][step]}</p>
          {step === 1 && <div className="book-fields"><fieldset className="bc-service-fieldset"><legend><span className="bc-field-number">01</span> Pick your feel-good essentials <span>Choose one or more</span></legend><div className="book-services">{selected.services.map(service => <label key={service} className={draft.services.includes(service) ? 'is-selected' : ''}><input type="checkbox" checked={draft.services.includes(service)} onChange={() => toggleService(service)} /><span className="bc-service-icon" aria-hidden="true">{selected.id === 'bridal' ? <Heart size={18} /> : /Hair|Beard/.test(service) ? <Scissors size={18} /> : <WandSparkles size={18} />}</span><span>{service}</span><span className="bc-service-check" aria-hidden="true">{draft.services.includes(service) ? <Check size={12} /> : <Plus size={12} />}</span></label>)}</div></fieldset>
            <fieldset className="bc-schedule"><legend><span className="bc-field-number">02</span> Find your moment</legend><div className="bc-date-picks" role="group" aria-label="Quick appointment dates">{quickDates.map(date => <button type="button" key={date.value} aria-pressed={draft.date === date.value} onClick={() => setDate(date.value)}><span>{date.day}</span><strong>{date.number}</strong></button>)}</div><label className="bc-custom-date"><CalendarDays size={15} /> Or choose another date<input aria-label="Preferred appointment date" type="date" min={today} required value={draft.date} onChange={event => setDate(event.target.value)} /></label><fieldset className="bc-time-fieldset"><legend><Clock3 size={14} /> Your preferred time <span>IST</span></legend><div className="bc-time-picks">{TIMES.map(time => <label key={time} className={draft.time === time ? 'is-selected' : ''}><input type="radio" name="appointment-time" required value={time} checked={draft.time === time} disabled={!draft.date || isPast(draft.date, time)} onChange={() => patch('time', time)} /><span>{timeLabel(time)}</span></label>)}</div></fieldset><p className="book-field-hint">{draft.date ? 'Pick a preferred time. Our team will confirm availability.' : 'Choose a date to see the time options.'}</p></fieldset>
            {occasion && <fieldset className="book-event-fields"><legend>A little about your occasion</legend><div className="book-field-row"><label>Wedding / event date {draft.experience !== 'bridal' && <span className="book-optional">(optional)</span>}<input type="date" min={draft.date || today} required={draft.experience === 'bridal'} value={draft.eventDate} onChange={event => patch('eventDate', event.target.value)} /></label><label>Number of people<input type="number" required min={1} max={20} step={1} value={draft.guests} onChange={event => patch('guests', event.target.value)} inputMode="numeric" /></label></div><label>Where would you like the service?<select aria-label="Where would you like the service?" value={draft.location} onChange={event => patch('location', event.target.value)}><option>At the salon</option><option>At my venue — enquire</option></select></label>{draft.location === 'At my venue — enquire' && <label>Venue or area<input required minLength={3} maxLength={150} value={draft.venue} onChange={event => patch('venue', event.target.value)} placeholder="Venue name / area / city" autoComplete="off" /></label>}<p className="book-field-hint">Venue visits and group services will be discussed and confirmed by the team.</p></fieldset>}
            <label>Artist preference<select aria-label="Artist preference" value={draft.preference} onChange={event => patch('preference', event.target.value)}><option>Please recommend</option><option>No preference</option><option>Female artist preferred</option><option>Male artist preferred</option></select></label>
          </div>}
          {step === 2 && <div className="book-fields bc-contact"><div className="bc-contact-note"><UserRound size={20} /><div><strong>Lovely to meet you.</strong><p>Tell us who we’re saving a little time for.</p></div></div><div className="book-field-row"><label>Your name<input required minLength={2} maxLength={80} autoComplete="name" placeholder="Your full name" value={draft.name} onChange={event => patch('name', event.target.value)} /></label><label>Mobile / WhatsApp number<input type="tel" inputMode="tel" required maxLength={22} autoComplete="tel" placeholder="+91 98765 43210" value={draft.phone} onChange={event => patch('phone', event.target.value)} /></label></div><label>Anything you’d like us to know? <span className="book-optional">(optional)</span><textarea rows={4} maxLength={500} value={draft.notes} onChange={event => patch('notes', event.target.value)} placeholder="Your look, skin or hair concerns, occasion details, or a larger group…" /></label><p className="book-field-hint">Your details are added to your WhatsApp draft. This form doesn’t store them on a server.</p></div>}
          {step === 3 && <div className="book-review"><div className="bc-review-seal"><Check size={22} /></div><div className="book-review-heading"><span>YOUR VISIT AT A GLANCE</span><button type="button" onClick={() => { setStep(1); setError('') }}>Edit visit</button></div><h4>{selected.title}</h4><p className="book-review-services">{draft.services.join(' · ')}</p><div className="book-review-grid"><div><CalendarDays size={16} /><span>{dateLabel(draft.date)}<small>{timeLabel(draft.time)} IST</small></span></div><div><UserRound size={16} /><span>{draft.name.trim()}<small>{draft.phone}</small></span></div>{occasion && <><div><HeartSymbol /><span>{draft.eventDate ? dateLabel(draft.eventDate) : 'Event date to discuss'}<small>{draft.guests} {draft.guests === '1' ? 'person' : 'people'}</small></span></div><div><MapPin size={16} /><span>{draft.location}<small>{draft.location === 'At my venue — enquire' ? draft.venue : 'Blossom Family Salon, Rajkot'}</small></span></div></>}</div><p className="book-review-preference">Artist preference: {draft.preference}</p>{draft.notes.trim() && <p className="book-review-notes">{draft.notes}</p>}<button type="button" className="book-edit-contact" onClick={() => setStep(2)}>Edit contact details</button><details className="book-message-preview"><summary>Preview your WhatsApp message <ChevronDown size={14} /></summary><pre>{bookingMessage(draft)}</pre></details></div>}
          {error && <p className="book-error" role="alert">{error}</p>}
          <div className="book-form-actions"><button type="button" className="book-back" onClick={() => { setStep(value => value - 1); setError('') }}><ArrowLeft size={14} /> {step === 1 ? 'Experiences' : 'Back'}</button>{step < 3 ? <button type="submit" className="book-continue">{step === 1 ? 'Your details' : 'Review my request'}<ArrowRight size={16} /></button> : <a href={whatsappEnquiry(bookingMessage(draft))} target="_blank" rel="noopener noreferrer" className="book-continue book-whatsapp" onClick={send}><MessageCircle size={16} /> Continue on WhatsApp <ArrowUpRight size={16} /></a>}</div>
          <p className="book-confirmation-note">No payment now. Our team will confirm your services, price and appointment on WhatsApp. Your request becomes a booking only after confirmation.</p>
        </motion.form>
      </div>
    </motion.div></>}
    </dialog>
  </section>
}
function HeartSymbol() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg> }
