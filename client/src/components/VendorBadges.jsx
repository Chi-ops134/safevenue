import { fmtDate } from '../lib/format.js';

const LEVEL = { verified: 'Verified', pending: 'Pending', not_available: 'Not available' };

export default function VendorBadges({ verification, showSource = true }) {
  const v = verification;
  return (
    <div className="vendor-badges">
      {v.isVerified
        ? <span className="badge badge-safety-verified">✔ SafeVenue verified · {fmtDate(v.verifiedAt)}</span>
        : <span className="badge badge-safety-unknown">Not yet verified</span>}
      <ul className="vendor-checks" aria-label="Verification details">
        <li><span>ID check</span> <span className={`lvl lvl-${v.id}`}>{LEVEL[v.id]}</span></li>
        <li><span>Business check</span> <span className={`lvl lvl-${v.business}`}>{LEVEL[v.business]}</span></li>
        <li><span>Police verification</span> <span className={`lvl lvl-${v.police}`}>{LEVEL[v.police]}</span></li>
      </ul>
      {showSource && <p className="safety-source">{v.source}{v.note ? ` ${v.note}` : ''}</p>}
    </div>
  );
}
