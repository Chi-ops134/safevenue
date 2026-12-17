import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useFetch } from '../../lib/useFetch.js';
import { api, errorMessage } from '../../lib/api.js';
import { Async, Alert, Empty } from '../../components/States.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import VendorCard from '../../components/VendorCard.jsx';
import { Field } from '../../components/Field.jsx';
import { FOOD_LABEL, SLOT_SHORT, fmtDate, inr } from '../../lib/format.js';

// One page for the customer, the venue owner and admins. Actions shown depend on viewerRole.
export default function BookingDetail() {
  const { id } = useParams();
  const location = useLocation();
  const result = useFetch(`/bookings/${id}`);
  return (
    <div className="container section">
      {location.state?.justBooked && (
        <Alert kind="success">Your request has been sent. The venue will accept or decline it, and you'll see the update here.</Alert>
      )}
      <Async result={result} loadingLabel="Loading booking…">
        {({ booking }) => <BookingView b={booking} reload={result.reload} />}
      </Async>
    </div>
  );
}

function useAction(reload) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const run = async (fn, success) => {
    setBusy(true); setMsg({ kind: '', text: '' });
    try {
      await fn();
      setMsg({ kind: 'success', text: success });
      await reload();
      return true;
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, run };
}

function BookingView({ b, reload }) {
  const { busy, msg, run } = useAction(reload);
  const isCustomer = b.viewerRole === 'customer';
  const isOwner = b.viewerRole === 'owner';
  const back = isCustomer ? '/dashboard' : isOwner ? '/owner' : '/admin';

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb"><Link to={back}>← Back</Link></nav>
      <div className="venue-head">
        <div>
          <h1>Booking #{b.id}</h1>
          <p><Link to={`/venues/${b.venue.id}`}>{b.venue.name}</Link> · {b.venue.city}</p>
        </div>
        <StatusBadge status={b.status} />
      </div>
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}

      <div className="venue-layout">
        <div className="venue-main">
          <section className="card">
            <h2>Event details</h2>
            <ul className="facts">
              <li><span>Date</span><strong>{fmtDate(b.eventDate)}</strong></li>
              <li><span>Slot</span><strong>{SLOT_SHORT[b.slot]}</strong></li>
              <li><span>Event</span><strong>{b.eventType?.name}</strong></li>
              <li><span>Guests</span><strong>{b.guestCount}</strong></li>
              <li><span>Menu</span><strong>{FOOD_LABEL[b.menuPreference]}</strong></li>
              <li><span>Estimated total</span><strong>{inr(b.estimatedTotal)}</strong></li>
            </ul>
            {b.addOnDetails.length > 0 && (
              <p>Add-ons: {b.addOnDetails.map((a) => a.name).join(', ')}</p>
            )}
            {b.notes && <p className="muted">Notes: {b.notes}</p>}
            {b.statusReason && <Alert kind={b.status === 'rejected' ? 'warning' : 'info'}>Reason: {b.statusReason}</Alert>}
          </section>

          <section className="card">
            <h2>Contact details</h2>
            {b.contactVisible ? (
              <ul className="facts">
                {!isOwner && <li><span>Venue phone</span><strong><a href={`tel:${b.venueContact.phone}`}>{b.venueContact.phone}</a></strong></li>}
                {!isOwner && <li><span>Venue address</span><strong>{b.venueContact.address}</strong></li>}
                {!isCustomer && <li><span>Customer</span><strong>{b.customer.name}{b.customer.phone ? ` · ${b.customer.phone}` : ''}</strong></li>}
              </ul>
            ) : (
              <p className="muted">🔒 Phone numbers are shared once the venue accepts this booking.</p>
            )}
          </section>

          <VendorsSection b={b} isCustomer={isCustomer} run={run} busy={busy} />

          {isCustomer && b.canReview && <ReviewForm bookingId={b.id} run={run} busy={busy} />}
          {b.review && (
            <section className="card">
              <h2>{isCustomer ? 'Your review' : 'Review'}</h2>
              <p>{'★'.repeat(b.review.rating)}{'☆'.repeat(5 - b.review.rating)}</p>
              <p>{b.review.body}</p>
              {b.review.is_hidden && <p className="small muted">This review has been hidden by a moderator.</p>}
            </section>
          )}
        </div>

        <aside className="venue-side">
          {isCustomer && <CustomerActions b={b} run={run} busy={busy} />}
          {isOwner && <OwnerActions b={b} run={run} busy={busy} />}
          <PaymentsCard b={b} isCustomer={isCustomer} run={run} busy={busy} />
          <DisputeCard b={b} canRaise={(isCustomer || isOwner) && b.status !== 'pending'} run={run} busy={busy} />
        </aside>
      </div>
    </>
  );
}

function CustomerActions({ b, run, busy }) {
  const [reason, setReason] = useState('');
  if (!['pending', 'accepted'].includes(b.status)) return null;
  return (
    <section className="card">
      <h2>Need to cancel?</h2>
      <Field label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
      <button type="button" className="btn btn-danger btn-block" disabled={busy}
        onClick={() => window.confirm('Cancel this booking?') && run(() => api.post(`/bookings/${b.id}/cancel`, { reason: reason || undefined }), 'Booking cancelled.')}>
        Cancel booking
      </button>
    </section>
  );
}

export function OwnerActions({ b, run, busy }) {
  const [reason, setReason] = useState('');
  const [showReject, setShowReject] = useState(false);
  const decide = (body, okMsg) => run(() => api.post(`/owner/bookings/${b.id}/decision`, body), okMsg);
  if (b.status === 'pending') {
    return (
      <section className="card">
        <h2>Respond to this request</h2>
        <button type="button" className="btn btn-primary btn-block" disabled={busy}
          onClick={() => decide({ action: 'accept' }, 'Booking accepted. The slot is now marked booked.')}>Accept</button>
        {!showReject ? (
          <button type="button" className="btn btn-outline btn-block" onClick={() => setShowReject(true)}>Decline…</button>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); decide({ action: 'reject', reason }, 'Request declined.'); }}>
            <Field label="Reason for declining" as="textarea" rows={2} required minLength={5} value={reason}
              onChange={(e) => setReason(e.target.value)} hint="The customer will see this." />
            <button type="submit" className="btn btn-danger btn-block" disabled={busy || reason.trim().length < 5}>Decline request</button>
          </form>
        )}
      </section>
    );
  }
  if (b.status === 'accepted') {
    return (
      <section className="card">
        <h2>After the event</h2>
        <button type="button" className="btn btn-outline btn-block" disabled={busy}
          onClick={() => decide({ action: 'complete' }, 'Marked completed. The customer can now leave a review.')}>
          Mark as completed
        </button>
        <p className="small muted">Available on or after the event date.</p>
      </section>
    );
  }
  return null;
}

function VendorsSection({ b, isCustomer, run, busy }) {
  const [adding, setAdding] = useState(false);
  const editable = isCustomer && ['pending', 'accepted'].includes(b.status);
  return (
    <section className="card">
      <div className="section-head">
        <h2>Vendors</h2>
        {editable && !adding && <button type="button" className="btn btn-outline btn-sm" onClick={() => setAdding(true)}>Add vendor</button>}
      </div>
      {b.vendors.length === 0 && !adding && <p className="muted">No vendors attached.</p>}
      <div className="grid grid-2">
        {b.vendors.map((v) => (
          <VendorCard key={v.id} vendor={v} action={(
            <>
              {v.phone ? <p className="small">📞 <a href={`tel:${v.phone}`}>{v.phone}</a></p>
                : <p className="small muted">Phone shared after acceptance.</p>}
              {editable && (
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                  onClick={() => run(() => api.delete(`/bookings/${b.id}/vendors/${v.id}`), 'Vendor removed.')}>Remove</button>
              )}
            </>
          )} />
        ))}
      </div>
      {adding && <VendorPicker b={b} onDone={() => setAdding(false)} run={run} busy={busy} />}
    </section>
  );
}

function VendorPicker({ b, onDone, run, busy }) {
  const result = useFetch('/vendors', { city: b.venue.city, limit: 50 });
  const all = useFetch('/vendors', { limit: 50 });
  const [showAll, setShowAll] = useState(false);
  const source = showAll ? all : result;
  const attachedIds = new Set(b.vendors.map((v) => v.id));
  return (
    <div className="picker">
      <div className="section-head">
        <h3>{showAll ? 'All vendors' : `Vendors in ${b.venue.city}`}</h3>
        <div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAll((s) => !s)}>
            {showAll ? `Only ${b.venue.city}` : 'Show all cities'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>Close</button>
        </div>
      </div>
      <Async result={source}>
        {(data) => {
          const list = data.items.filter((v) => !attachedIds.has(v.id));
          return list.length === 0 ? <Empty title="No more vendors to add here" /> : (
            <div className="grid grid-2">
              {list.map((v) => (
                <VendorCard key={v.id} vendor={v} action={(
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy}
                    onClick={async () => { if (await run(() => api.post(`/bookings/${b.id}/vendors`, { vendorId: v.id }), `${v.name} added.`)) onDone(); }}>
                    Add to booking
                  </button>
                )} />
              ))}
            </div>
          );
        }}
      </Async>
    </div>
  );
}

function PaymentsCard({ b, isCustomer, run, busy }) {
  if (!b.payments.length && !(isCustomer && b.advanceDue > 0)) return null;
  return (
    <section className="card">
      <h2>Payments</h2>
      <p className="small muted">Demo only: this is a mock payment flow. No real money is charged.</p>
      {isCustomer && b.advanceDue > 0 && (
        <>
          <p>Advance due (20%): <strong>{inr(b.advanceDue)}</strong></p>
          <button type="button" className="btn btn-primary btn-block" disabled={busy}
            onClick={() => run(() => api.post('/payments/mock', { bookingId: b.id }), 'Mock payment recorded.')}>
            Pay advance (mock)
          </button>
          <button type="button" className="btn btn-ghost btn-sm btn-block" disabled={busy}
            onClick={() => run(() => api.post('/payments/mock', { bookingId: b.id, simulate: 'failure' }), '')}>
            Simulate a failed payment
          </button>
        </>
      )}
      {b.payments.length > 0 && (
        <ul className="plain-list">
          {b.payments.map((p) => (
            <li key={p.id}>
              {inr(p.amount)} · <span className={`lvl lvl-${p.status === 'succeeded' ? 'verified' : 'pending'}`}>{p.status}</span>
              <br /><small className="muted">{p.reference} · {fmtDate(p.created_at)}</small>
            </li>
          ))}
        </ul>
      )}
      {b.paid > 0 && <p>Total paid: <strong>{inr(b.paid)}</strong></p>}
    </section>
  );
}

function DisputeCard({ b, canRaise, run, busy }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (!b.disputes.length && !canRaise) return null;
  return (
    <section className="card">
      <h2>Disputes</h2>
      {b.disputes.map((d) => (
        <div key={d.id} className="dispute">
          <p><span className={`badge badge-${d.status}`}>{d.status}</span> {d.reason}</p>
          {d.resolution && <p className="small">Resolution: {d.resolution}</p>}
        </div>
      ))}
      {canRaise && !open && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Report a problem</button>}
      {open && (
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => api.post(`/bookings/${b.id}/disputes`, { reason }), 'Dispute raised. Our team will review it.')) { setOpen(false); setReason(''); }
        }}>
          <Field label="What went wrong?" as="textarea" rows={3} required minLength={10} value={reason}
            onChange={(e) => setReason(e.target.value)} hint="At least 10 characters." />
          <button type="submit" className="btn btn-danger btn-sm" disabled={busy || reason.trim().length < 10}>Submit</button>
        </form>
      )}
    </section>
  );
}

function ReviewForm({ bookingId, run, busy }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  return (
    <section className="card">
      <h2>Review your experience</h2>
      <form onSubmit={(e) => { e.preventDefault(); run(() => api.post('/reviews', { bookingId, rating, body }), 'Thanks! Your review is live.'); }}>
        <fieldset className="rating-input">
          <legend>Rating</legend>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
              <span aria-hidden="true">{n <= rating ? '★' : '☆'}</span>
              <span className="sr-only">{n} star{n > 1 ? 's' : ''}</span>
            </label>
          ))}
        </fieldset>
        <Field label="Your review" as="textarea" rows={4} required minLength={10} maxLength={2000} value={body}
          onChange={(e) => setBody(e.target.value)} hint="At least 10 characters. Please be respectful." />
        <button type="submit" className="btn btn-primary" disabled={busy || !rating || body.trim().length < 10}>Post review</button>
      </form>
    </section>
  );
}
