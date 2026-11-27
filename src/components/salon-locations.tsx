import { useState } from 'react';
import { ArrowUpRight, Check, Copy, MapPin, Navigation, Phone } from 'lucide-react';
import { SALON_ADDRESS, SALON_PHONE } from '@/lib/salon-contact';
import './salon-locations.css';

// Addresses cross-checked against published salon listings and promotional posts.
const branches = [
  { id: 'shital-park', number: '01', name: 'Shital Park', road: '150 Feet Ring Road', address: '109–110, 1st Floor, The Spire 2, near Shital Park bus stop, 150 Feet Ring Road, Rajkot', landmark: 'The Spire 2 · Near Shital Park bus stop', phone: '+91 88665 46262', dial: '918866546262', query: 'Blossom Family Salon The Spire 2 Shital Park 150 Feet Ring Road Rajkot' },
  { id: 'kotecha-circle', number: '02', name: 'Kotecha Circle', road: 'Near University Road', address: SALON_ADDRESS, landmark: 'Karunanidhan Complex · Above Fitness 5 Gym', phone: SALON_PHONE, dial: '919638055173', query: 'Blossom Family Salon Karunanidhan Complex Fitness 5 Gym Kotecha Circle Rajkot' },
];

export function SalonLocations() {
  const [selected, setSelected] = useState(0);
  const [copyState, setCopyState] = useState('');
  const [mapLoaded, setMapLoaded] = useState(false);
  const branch = branches[selected];
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(branch.query)}`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(branch.query)}`;
  const selectBranch = (index: number) => { if (index !== selected) { setSelected(index); setCopyState(''); setMapLoaded(false); } };
  const copyAddress = async () => {
    try { await navigator.clipboard.writeText(branch.address); setCopyState('Address copied'); }
    catch { setCopyState('Please select the address above to copy.'); }
  };

  return <section id="locations" className="bloom-locations" aria-labelledby="locations-title">
    <div className="bl-inner">
      <div className="bl-heading"><div><p className="bl-eyebrow"><span /> FIND YOUR BLOSSOM</p><h2 id="locations-title">Two addresses.<br /><em>One Blossom.</em></h2></div><div className="bl-heading-note"><span className="bl-city">RAJKOT, GUJARAT <ArrowUpRight size={14} /></span><p>A familiar welcome, a little closer to you.<br />Choose your neighbourhood. We’ll see you there.</p></div></div>
      <div className="bl-explorer">
        <div className="bl-sidebar"><div className="bl-sidebar-label"><span>CHOOSE YOUR SALON</span><span>02 LOCATIONS</span></div>
          <div className="bl-branches" role="group" aria-label="Choose a branch">{branches.map((item, index) => <button key={item.id} type="button" className="bl-branch" aria-pressed={selected === index} aria-controls="branch-details branch-map" onClick={() => selectBranch(index)}><span className="bl-branch-number">{item.number}</span><span className="bl-branch-name">{item.name}<small>{item.road}</small></span><span className="bl-branch-indicator"><ArrowUpRight size={18} /></span></button>)}</div>
          <div id="branch-details" className="bl-details" aria-live="polite"><span className="bl-detail-kicker"><MapPin size={14} /> YOUR WAY HERE</span><h3>{branch.name}</h3><address>{branch.address}</address><p className="bl-landmark">{branch.landmark}</p><div className="bl-detail-links"><a href={`tel:+${branch.dial}`}><Phone size={14} />{branch.phone}</a><button type="button" onClick={copyAddress}>{copyState === 'Address copied' ? <Check size={14} /> : <Copy size={14} />}{copyState === 'Address copied' ? 'Copied' : 'Copy address'}</button></div><span className="bl-copy-status" role="status">{copyState}</span><a className="bl-directions" href={directionsUrl} target="_blank" rel="noopener noreferrer"><Navigation size={16} /> Get directions <ArrowUpRight size={18} /></a></div>
          <div className="bl-sidebar-bottom"><span className="bl-flower" aria-hidden="true">✳</span><p>A LITTLE TIME FOR YOU.<br />RIGHT HERE IN RAJKOT.</p></div>
        </div>
        <div id="branch-map" className="bl-map-panel"><div className="bl-map-top"><span><span className="bl-map-dot" /> EXPLORING {branch.name.toUpperCase()}</span><a href={mapsUrl} target="_blank" rel="noopener noreferrer">Open Google Maps <ArrowUpRight size={14} /></a></div><div className="bl-map-canvas">{!mapLoaded && <div className="bl-map-loading" role="status"><MapPin size={28} /><span>Finding your Blossom…</span></div>}<iframe key={branch.id} title={`Blossom Family Salon ${branch.name} map`} src={`https://maps.google.com/maps?q=${encodeURIComponent(branch.query)}&z=16&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen onLoad={() => setMapLoaded(true)} /><a className="bl-map-ticket" href={mapsUrl} target="_blank" rel="noopener noreferrer"><span className="bl-ticket-pin"><MapPin size={20} /></span><span><small>BLOSSOM FAMILY SALON</small><strong>{branch.name}</strong></span><ArrowUpRight size={20} /></a></div><div className="bl-map-footer"><span>YOUR NEXT GOOD HAIR DAY STARTS HERE.</span><span>GUJARAT / INDIA</span></div></div>
      </div>
      <div className="bl-bottom"><p>Hair, beauty & a little time for yourself. At either address.</p><a href="#booking">Plan your visit <ArrowUpRight size={14} /></a></div>
    </div>
  </section>;
}
