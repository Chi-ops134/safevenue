import { Link } from 'react-router-dom';
import { imageUrl } from '../lib/api.js';
import { inr, FOOD_LABEL } from '../lib/format.js';
import { Stars } from './Stars.jsx';

export default function VenueCard({ venue }) {
  return (
    <article className="card venue-card">
      <Link to={`/venues/${venue.id}`} className="venue-card-link">
        <div className="venue-card-img">
          {venue.coverUrl
            ? <img src={imageUrl(venue.coverUrl)} alt="" loading="lazy" />
            : <div className="img-placeholder" aria-hidden="true">No photo yet</div>}
          {venue.isFeatured && <span className="tag tag-featured">Featured</span>}
        </div>
        <div className="venue-card-body">
          <h3>{venue.name}</h3>
          <p className="muted">{venue.area ? `${venue.area}, ` : ''}{venue.city}</p>
          <div className="venue-card-meta">
            <span><strong>{inr(venue.pricePerHead)}</strong> / head</span>
            <span>Up to {venue.capacityMax} guests</span>
          </div>
          <div className="venue-card-meta">
            {venue.rating ? <Stars value={venue.rating} count={venue.reviewCount} /> : <span className="muted">No reviews yet</span>}
            <span className="muted">{FOOD_LABEL[venue.foodType]}</span>
          </div>
          <p className="safety-mini">
            <span aria-hidden="true">🛡️</span> {venue.verifiedChecks} of 8 safety checks verified
          </p>
        </div>
      </Link>
    </article>
  );
}
