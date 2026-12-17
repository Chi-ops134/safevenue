import { Link } from 'react-router-dom';
import { useMeta } from '../lib/meta.jsx';

export default function SafetyPromise() {
  const { meta } = useMeta();
  return (
    <div className="container section narrow">
      <h1>How SafeVenue safety checks work</h1>
      <p className="lead">We want you to know exactly how much to rely on each safety badge.</p>
      <p className="disclaimer" role="note">Safety information is provided by the venue and verified on the date shown. It is not a guarantee.</p>

      <h2>What we check</h2>
      <ul className="tick-list">
        {meta && Object.values(meta.safetyLabels).map((l) => <li key={l}>{l}</li>)}
      </ul>

      <h2>The three statuses</h2>
      <dl className="def-list">
        <dt><span className="badge badge-safety-verified">Verified</span></dt>
        <dd>A SafeVenue admin confirmed it by an on-site visit, a document review or a live video walkthrough. The badge shows the date, the method and an evidence note. Checks verified over a year ago are flagged as possibly out of date.</dd>
        <dt><span className="badge badge-safety-claimed">Claimed by venue</span></dt>
        <dd>The venue says it has this, but we have not confirmed it yet.</dd>
        <dt><span className="badge badge-safety-na">Not available</span></dt>
        <dd>The venue told us it does not offer this.</dd>
        <dt><span className="badge badge-safety-unknown">Not provided</span></dt>
        <dd>The venue has not told us either way.</dd>
      </dl>

      <h2>Rules we hold ourselves to</h2>
      <ul className="tick-list">
        <li>Venues can never mark their own checks as verified. If a venue edits a verified check, the verification is removed until we check again.</li>
        <li>The database refuses any "verified" record without a date, method and evidence note.</li>
        <li>Vendors show ID, business and police verification separately, and police verification only where it is available.</li>
        <li>Phone numbers are hidden until a booking is accepted.</li>
        <li>Only customers whose booking was completed can leave a review.</li>
      </ul>
      <p><Link to="/venues" className="btn btn-primary">Find a venue</Link></p>
    </div>
  );
}
