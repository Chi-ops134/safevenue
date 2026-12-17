import { Link, useParams } from 'react-router-dom';
import { useFetch } from '../lib/useFetch.js';
import { Async } from '../components/States.jsx';
import VendorBadges from '../components/VendorBadges.jsx';
import { CATEGORY_LABEL, PRICE_UNIT, inr } from '../lib/format.js';

export default function VendorDetail() {
  const { id } = useParams();
  const result = useFetch(`/vendors/${id}`);
  return (
    <div className="container section narrow">
      <Async result={result} loadingLabel="Loading vendor…">
        {({ vendor }) => (
          <article>
            <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/vendors">Vendors</Link> / {vendor.name}</nav>
            <span className="tag">{CATEGORY_LABEL[vendor.category]}</span>
            <h1>{vendor.name}</h1>
            <p className="muted">{vendor.city}</p>
            <p>{vendor.description}</p>
            <p className="price">{inr(vendor.priceMin)} to {inr(vendor.priceMax)} <span className="muted small">{PRICE_UNIT[vendor.priceUnit]}</span></p>
            <section className="card section-sm">
              <h2>Verification</h2>
              <VendorBadges verification={vendor.verification} />
            </section>
            <p className="callout small">
              To hire this vendor, open one of your bookings and choose “Add vendor”. Their phone number is shared once
              the venue accepts that booking.
            </p>
          </article>
        )}
      </Async>
    </div>
  );
}
