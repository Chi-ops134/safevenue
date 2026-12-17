import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../../lib/useFetch.js';
import { api, errorMessage, imageUrl } from '../../lib/api.js';
import { Async, Alert, Empty } from '../../components/States.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { Field } from '../../components/Field.jsx';
import { SLOT_SHORT, fmtDate, inr } from '../../lib/format.js';

export default function OwnerDashboard() {
  const venues = useFetch('/owner/venues');
  const [status, setStatus] = useState('pending');
  const bookings = useFetch('/owner/bookings', status ? { status } : undefined);

  return (
    <div className="container section">
      <div className="section-head">
        <h1>Your venues</h1>
        <Link to="/owner/venues/new" className="btn btn-primary">+ List a venue</Link>
      </div>
      <Async result={venues} loadingLabel="Loading your venues…">
        {(data) => data.items.length === 0 ? (
          <Empty title="You have not listed a venue yet"><Link to="/owner/venues/new">List your first venue</Link></Empty>
        ) : (
          <div className="grid grid-3">
            {data.items.map((v) => (
              <article key={v.id} className="card owner-venue">
                {v.coverUrl ? <img src={imageUrl(v.coverUrl)} alt="" /> : <div className="img-placeholder">No photo</div>}
                <div className="owner-venue-body">
                  <div className="section-head"><h2 className="h3">{v.name}</h2><StatusBadge status={v.status} /></div>
                  <p className="muted small">{v.area ? `${v.area}, ` : ''}{v.city} · {inr(v.pricePerHead)}/head</p>
                  {v.status === 'rejected' && <p className="small field-error">Rejected: {v.rejectionReason}. Edit and save to resubmit.</p>}
                  {v.status === 'pending' && <p className="small muted">Awaiting admin approval.</p>}
                  <p className="small">{v.pendingRequests} pending request{v.pendingRequests === 1 ? '' : 's'} · {v.verifiedChecks}/8 safety checks verified</p>
                  <Link to={`/owner/venues/${v.id}`} className="btn btn-outline btn-sm">Manage</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </Async>

      <section className="section" aria-labelledby="req-title">
        <h2 id="req-title">Booking requests</h2>
        <div className="tabs" role="tablist" aria-label="Filter requests">
          {[['pending', 'Pending'], ['accepted', 'Accepted'], ['completed', 'Completed'], ['', 'All']].map(([k, l]) => (
            <button key={k || 'all'} type="button" role="tab" aria-selected={status === k} className={status === k ? 'active' : ''}
              onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
        <Async result={bookings} loadingLabel="Loading requests…">
          {(data) => data.items.length === 0 ? <Empty title="No requests here" /> : (
            <ul className="booking-list">
              {data.items.map((b) => <OwnerBookingRow key={b.id} b={b} reload={bookings.reload} />)}
            </ul>
          )}
        </Async>
      </section>
    </div>
  );
}

function OwnerBookingRow({ b, reload }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const decide = async (body) => {
    setBusy(true); setError('');
    try { await api.post(`/owner/bookings/${b.id}/decision`, body); await reload(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <li className="card booking-item">
      <div>
        <h3><Link to={`/bookings/${b.id}`}>{b.venue.name}</Link> · {b.eventType}</h3>
        <p>{fmtDate(b.eventDate)}, {SLOT_SHORT[b.slot]} · {b.guestCount} guests · {b.customerFirstName}</p>
        <p className="small muted">Est. {inr(b.estimatedTotal)}{b.addOns.length ? ` · add-ons: ${b.addOns.join(', ')}` : ''}</p>
        {b.notes && <p className="small">“{b.notes}”</p>}
        {b.statusReason && <p className="small muted">Reason: {b.statusReason}</p>}
        <Alert kind="error">{error}</Alert>
        {rejecting && (
          <form className="inline-form" onSubmit={(e) => { e.preventDefault(); decide({ action: 'reject', reason }); }}>
            <Field label="Reason for declining" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
            <button className="btn btn-danger btn-sm" type="submit" disabled={busy || reason.trim().length < 5}>Decline</button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setRejecting(false)}>Back</button>
          </form>
        )}
      </div>
      <div className="booking-item-side">
        <StatusBadge status={b.status} />
        {b.status === 'pending' && !rejecting && (
          <>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => decide({ action: 'accept' })}>Accept</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setRejecting(true)}>Decline…</button>
          </>
        )}
        {b.status === 'accepted' && (
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => decide({ action: 'complete' })}>Mark completed</button>
        )}
      </div>
    </li>
  );
}
