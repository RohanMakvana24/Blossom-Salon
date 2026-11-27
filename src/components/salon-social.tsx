import { useState, useRef, type CSSProperties, type PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Facebook, Instagram, Star, Youtube, ScanLine, Sparkles, X, Play } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { SpatialCardCarousel, type SpatialCardItem } from '@/components/ui/spatial-card-carousel';
import './salon-social.css';

// Demo destinations only. Replace these URLs with the salon's profiles before launch.
export const SOCIAL_CHANNELS = [
  { id: 'instagram', name: 'Instagram', eyebrow: 'THE DAILY DOSE', headline: 'A little scroll. A lot of inspiration.', description: 'Fresh looks, little transformations and life at Blossom.', action: 'Explore Instagram', url: 'https://www.instagram.com/', icon: Instagram, color: '#b53578', background: '#f4e3ec', dark: '#51253b', tag: 'LOOKS / REELS / INSPIRATION' },
  { id: 'google', name: 'Google Reviews', eyebrow: 'LOVE YOUR VISIT?', headline: 'Good moments deserve a good word.', description: 'Your experience matters. Share a little love with a review.', action: 'Explore Google Maps', url: 'https://maps.google.com/', icon: Star, color: '#947033', background: '#f4eddd', dark: '#493c28', tag: 'YOUR VOICE / OUR INSPIRATION' },
  { id: 'facebook', name: 'Facebook', eyebrow: 'A LITTLE MORE CONNECTED', headline: 'Your neighbourhood. Your people.', description: 'Salon stories, community moments and a familiar hello.', action: 'Explore Facebook', url: 'https://www.facebook.com/', icon: Facebook, color: '#3a63a5', background: '#e3eaf5', dark: '#283750', tag: 'STORIES / NEWS / COMMUNITY' },
  { id: 'youtube', name: 'YouTube', eyebrow: 'BEHIND THE BEAUTIFUL', headline: 'Press play on your next look.', description: 'Makeovers, beauty rituals and a closer look at our craft.', action: 'Explore YouTube', url: 'https://www.youtube.com/', icon: Youtube, color: '#b34848', background: '#f3e2df', dark: '#502b2c', tag: 'WATCH / LEARN / GET INSPIRED' },
];

function SocialCard({ channel, index }: { channel: typeof SOCIAL_CHANNELS[number]; index: number }) {
  const [showQR, setShowQR] = useState(false);
  const qrTrigger = useRef<HTMLButtonElement>(null);
  const qrClose = useRef<HTMLButtonElement>(null);
  const toggleQR = (open: boolean) => { setShowQR(open); requestAnimationFrame(() => (open ? qrClose : qrTrigger).current?.focus()); };
  const Icon = channel.icon;
  const tilt = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--sx', ((event.clientX - rect.left) / rect.width * 100) + '%');
    event.currentTarget.style.setProperty('--sy', ((event.clientY - rect.top) / rect.height * 100) + '%');
  };
  return <article className={`social-card social-card--${channel.id}`} style={{ '--social-color': channel.color, '--social-bg': channel.background, '--social-dark': channel.dark } as CSSProperties} onPointerMove={tilt} onKeyDown={event => { if (event.key === 'Escape' && showQR) { event.stopPropagation(); toggleQR(false); } }}>
    <div className="sc-top"><span className="sc-icon"><Icon size={23} /></span><span>{channel.name}<small>BLOSSOM FAMILY SALON</small></span><span className="sc-number">0{index + 1} / CONNECT</span></div>
    <div className="sc-content"><div className="sc-copy"><p>{channel.eyebrow}</p><h3>{channel.id === 'instagram' ? <>Your next look.<br /><em>Starts here.</em></> : channel.id === 'google' ? <>A little love.<br /><em>Goes a long way.</em></> : channel.id === 'facebook' ? <>Good people.<br /><em>Great company.</em></> : <>Behind every<br /><em>beautiful.</em></>}</h3><p className="sc-description">{channel.description}</p><a href={channel.url} target="_blank" rel="noopener noreferrer" className="sc-follow">{channel.action}<ArrowUpRight size={16} /></a></div>
    <div className="sc-visual">
      {channel.id === 'instagram' ? <div className="sc-insta-art"><img src="/images/services/looks/hair-color.webp" alt="Hair colour inspiration" loading="lazy" /><img src="/images/services/looks/nails.webp" alt="Nail art inspiration" loading="lazy" /><span><Instagram size={12} /> THE BLOSSOM EDIT</span></div> : channel.id === 'google' ? <div className="sc-review-art"><span className="sc-google-mark" aria-hidden="true"><span>G</span></span><div className="sc-stars" aria-label="Share your experience">{Array.from({length:5},(_,i)=><Star key={i} size={17} fill="currentColor" />)}</div><strong>Your words.<br />Our favourite<br /><em>kind of love.</em></strong><span className="sc-review-note">TELL YOUR BLOSSOM STORY</span></div> : channel.id === 'facebook' ? <div className="sc-community-art"><span className="sc-community-orbit" /><span className="sc-community-orbit sc-community-orbit--inner" /><span className="sc-fb-centre"><Facebook size={43} /></span><img src="/images/hero-women.webp" alt="" loading="lazy" /><img src="/images/hero-men.webp" alt="" loading="lazy" /><img src="/images/hero-kids.webp" alt="" loading="lazy" /><span className="sc-community-note">A LITTLE MORE CONNECTED.</span></div> : <a className="sc-video-art" href={channel.url} target="_blank" rel="noopener noreferrer" aria-label="Explore YouTube demo"><img src="/images/booking/bridal-wedding.webp" alt="Bridal style inspiration" loading="lazy" /><span className="sc-video-label"><span /> THE MAKING OF A MOMENT</span><span className="sc-play"><Play size={25} fill="currentColor" /></span><span className="sc-video-bottom">The beauty of the process.<ArrowUpRight size={14} /></span></a>}
    </div></div>
    <div className="sc-footer"><span>{channel.tag}</span><button type="button" ref={qrTrigger} aria-expanded={showQR} aria-controls={`social-qr-${channel.id}`} onClick={() => toggleQR(!showQR)}><ScanLine size={15} /> Scan to connect</button></div>
    <div id={`social-qr-${channel.id}`} className="sc-qr-panel" hidden={!showQR}><button type="button" className="sc-qr-close" ref={qrClose} onClick={() => toggleQR(false)} aria-label={`Close ${channel.name} QR code`}><X size={18} /></button><Icon size={27} /><h3>Meet us on {channel.name}.</h3><div className="sc-qr-code"><QRCodeSVG value={channel.url} size={150} level="M" marginSize={4} title={`Demo QR for ${channel.name}`} /></div><p>Scan with your camera to connect.</p><a href={channel.url} target="_blank" rel="noopener noreferrer">Or open {channel.name}<ArrowUpRight size={14} /></a><small>DEMO QR / OPENS PLATFORM HOMEPAGE</small></div>
  </article>;
}

const socialItems: SpatialCardItem[] = SOCIAL_CHANNELS.map((channel, index) => ({ id: channel.id, title: channel.name, renderContent: () => <SocialCard channel={channel} index={index} /> }));

export function SalonSocial() {
  const [active, setActive] = useState(0);
  return <section id="social" className="blossom-social" aria-labelledby="social-title"><div className="social-inner"><header className="social-heading"><div><p className="social-eyebrow"><Sparkles size={13} /> A LITTLE BLOSSOM, EVERY DAY</p><h2 id="social-title">Follow the <em>Blossom effect.</em></h2></div><div className="social-intro"><span>FIND US IN YOUR EVERYDAY</span><p>New looks. Real moments. A little inspiration.<br />There’s more to Blossom than your next appointment.</p></div></header><div className="social-spatial-wrap"><div className="social-spatial-top"><span>LET'S STAY CONNECTED</span><span>04 PLATFORMS / ONE BLOSSOM</span></div><SpatialCardCarousel items={socialItems} initialIndex={active} onActiveChange={setActive} autoPlay={false} ariaLabel="Blossom social media cards" className="social-spatial" /><p className="social-spatial-hint">SWIPE / SELECT A CARD / FIND YOUR BLOSSOM</p></div><div className="social-spatial-controls"><button type="button" aria-label="Previous social platform" onClick={() => setActive(index => (index + 3) % 4)}><ArrowLeft size={16} /></button><div role="group" aria-label="Choose social platform">{SOCIAL_CHANNELS.map((channel,index) => { const Icon = channel.icon; return <button key={channel.id} type="button" aria-pressed={active === index} onClick={() => setActive(index)}><Icon size={14} /><span>{channel.name}</span></button>; })}</div><button type="button" aria-label="Next social platform" onClick={() => setActive(index => (index + 1) % 4)}><ArrowRight size={16} /></button></div><p className="social-demo-note"><ScanLine size={13} /> Demo links & QR codes open platform homepages. Salon profiles coming later.</p></div></section>;
}
