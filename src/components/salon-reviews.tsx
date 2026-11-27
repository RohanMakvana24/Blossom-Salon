import { TestimonialGlobe } from '@/components/ui/testimonial-globe'
import { salonGlobeReviews } from '@/lib/salon-globe-reviews'
import './salon-reviews.css'
export function SalonReviews(){
  return <TestimonialGlobe id="reviews" className="salon-reviews-globe" items={salonGlobeReviews} eyebrow="ROOTED IN RAJKOT" heading="Kind words. From our city." caption="A little care goes a long way. Preview stories, with real guest reviews coming soon." autoRotate rotationSpeed={0.015} autoplay interval={6500} size={520} action={<a href="#booking" className="br-globe-action">Plan your visit</a>}/>
}
