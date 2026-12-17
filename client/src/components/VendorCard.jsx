import { Link } from 'react-router-dom';
import { CATEGORY_LABEL, PRICE_UNIT, inr } from '../lib/format.js';
import VendorBadges from './VendorBadges.jsx';

export default function VendorCard({ vendor, action }) {
  return (
    <article className="card vendor-card">
      <div className="vendor-card-head">
        <span className="tag">{CATEGORY_LABEL[vendor.category]}</span>
        <span className="muted">{vendor.city}</span>
      </div>
      <h3><Link to={`/vendors/${vendor.id}`}>{vendor.name}</Link></h3>
      <p className="muted small">{vendor.description}</p>
      <p><strong>{inr(vendor.priceMin)} to {inr(vendor.priceMax)}</strong> <span className="muted">{PRICE_UNIT[vendor.priceUnit]}</span></p>
      <VendorBadges verification={vendor.verification} showSource={false} />
      {action}
    </article>
  );
}
