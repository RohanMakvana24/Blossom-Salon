/** Replace these preview entries with client-approved reviews and portraits. */
export interface SalonReview {
  id: string
  name: string
  service: string
  quote: string
  initials: string
  image?: string
  rating: number
  coordinates: [number, number]
  color: string
  preview: boolean
}
// Illustrative pins within Rajkot; these are not customers' home locations.
export const salonReviews: SalonReview[] = [
  {id:'hair',name:'Preview guest',service:'Haircut & styling',quote:'A fresh shape, a lovely finish, and time to feel like myself again. Exactly the little reset I needed.',initials:'HG',rating:5,coordinates:[70.776,22.305],color:'#ac507e',preview:true},
  {id:'bridal',name:'Preview bride',service:'Bridal artistry',quote:'A look that still felt like me, with every little detail thoughtfully brought together for my special day.',initials:'BG',rating:5,coordinates:[70.794,22.321],color:'#8c78b7',preview:true},
  {id:'skin',name:'Preview guest',service:'Skin & self-care',quote:'A calm little pause in a busy week. I left feeling refreshed, cared for, and ready for the rest of my day.',initials:'SG',rating:5,coordinates:[70.811,22.304],color:'#6c957f',preview:true},
  {id:'occasion',name:'Preview guest',service:'Occasion makeup',quote:'From the hair to the finishing touches, the whole look came together beautifully. Such a lovely experience.',initials:'OG',rating:5,coordinates:[70.797,22.281],color:'#bf875e',preview:true},
  {id:'grooming',name:'Preview guest',service:'Grooming & care',quote:'Thoughtful service, a comfortable atmosphere, and a clean finish. A little care goes a long way.',initials:'GG',rating:5,coordinates:[70.766,22.284],color:'#7294b6',preview:true},
]
