import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../../lib/useFetch.js';
import { api, errorMessage } from '../../lib/api.js';
import { Async, Alert, Empty } from '../../components/States.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import VendorBadges from '../../components/VendorBadges.jsx';
import { Field, Checkbox } from '../../components/Field.jsx';
import { CATEGORY_LABEL, METHOD_LABEL, SLOT_SHORT, fmtDate, inr, todayIso } from '../../lib/format.js';

const TABS = [
  ['venues', 'Venue approvals'], ['safety', 'Safety checks'], ['vendors', 'Vendors'],
  ['bookings', 'Bookings'], ['disputes', 'Disputes'], ['reviews', 'Reviews'],
];

// Shared helper: run an admin action, show its result, then refresh
function useRunner(...reloads) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const run = async (fn, ok) => {
    setBusy(true); setMsg({ kind: '', text: '' });
    try { await fn(); setMsg({ kind: 'success', text: ok }); reloads.forEach((r) => r?.()); return true; } catch (err) { setMsg({ kind: 'error', text: errorMessage(err) }); return false; } finally { setBusy(false); }
  };
  return { busy, msg, run };
}

export default function AdminDashboard() {
  const stats = useFetch('/admin/stats');
  const [tab, setTab] = useState('venues');
  return (
    <div className="container section">
      <h1>Admin</h1>
      <Async result={stats} loadingLabel="Loading counts…">
        {(s) => (
          <ul className="stats">
            <li><strong>{s.users}</strong><span>Users</span><small>{s.customers} customers · {s.owners} owners</small></li>
            <li><strong>{s.venues}</strong><span>Venues</span><small>{s.approvedVenues} approved</small></li>
            <li><strong>{s.bookings}</strong><span>Bookings</span><small>{s.pendingBookings} pending</small></li>
            <li className={s.pendingVerifications ? 'attention' : ''}><strong>{s.pendingVerifications}</strong><span>Pending verifications</span>
              <small>{s.pendingVenues} venues · {s.pendingSafetyChecks} safety · {s.unverifiedVendors} vendors</small></li>
            <li className={s.openDisputes ? 'attention' : ''}><strong>{s.openDisputes}</strong><span>Open disputes</span></li>
          </ul>
        )}
      </Async>
      <div className="tabs tabs-scroll" role="tablist" aria-label="Admin sections">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <div role="tabpanel" className="tab-panel">
        {tab === 'venues' && <VenuesTab onChange={stats.reload} />}
        {tab === 'safety' && <SafetyTab onChange={stats.reload} />}
        {tab === 'vendors' && <VendorsTab onChange={stats.reload} />}
        {tab === 'bookings' && <BookingsTab />}
        {tab === 'disputes' && <DisputesTab onChange={stats.reload} />}
        {tab === 'reviews' && <ReviewsTab />}
      </div>
    </div>
  );
}

function VenuesTab({ onChange }) {
  const [status, setStatus] = useState('pending');
  const list = useFetch('/admin/venues', status ? { status } : undefined);
  const { busy, msg, run } = useRunner(list.reload, onChange);
  const [rejectFor, setRejectFor] = useState(null);
  const [reason, setReason] = useState('');
  return (
    <>
      <Field label="Show" as="select" className="field-inline" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="pending">Pending approval</option><option value="approved">Approved</option>
        <option value="rejected">Rejected</option><option value="">All</option>
      </Field>
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Async result={list}>
        {(d) => d.items.length === 0 ? <Empty title="Nothing to review here" /> : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Venues</caption>
              <thead><tr><th>Venue</th><th>Owner</th><th>Price / cap.</th><th>Safety</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {d.items.map((v) => (
                  <tr key={v.id}>
                    <td><Link to={`/venues/${v.id}`}>{v.name}</Link><br /><small className="muted">{v.area}, {v.city}</small></td>
                    <td>{v.ownerName}</td>
                    <td>{inr(v.pricePerHead)} · {v.capacityMax}</td>
                    <td>{v.verifiedChecks} verified · {v.claimedChecks} claimed</td>
                    <td><StatusBadge status={v.status} />{v.rejectionReason && <><br /><small>{v.rejectionReason}</small></>}</td>
                    <td className="actions">
                      {v.status !== 'approved' && (
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy}
                          onClick={() => run(() => api.post(`/admin/venues/${v.id}/review`, { action: 'approve' }), `${v.name} approved.`)}>Approve</button>
                      )}
                      {v.status !== 'rejected' && rejectFor !== v.id && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => { setRejectFor(v.id); setReason(''); }}>Reject…</button>
                      )}
                      {rejectFor === v.id && (
                        <form className="inline-form" onSubmit={async (e) => {
                          e.preventDefault();
                          if (await run(() => api.post(`/admin/venues/${v.id}/review`, { action: 'reject', reason }), `${v.name} rejected.`)) setRejectFor(null);
                        }}>
                          <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
                          <button type="submit" className="btn btn-danger btn-sm" disabled={busy || reason.trim().length < 5}>Reject</button>
                        </form>
                      )}
                      {v.status === 'approved' && (
                        <Checkbox label="Featured" checked={v.isFeatured} disabled={busy}
                          onChange={(e) => run(() => api.patch(`/admin/venues/${v.id}/featured`, { featured: e.target.checked }), 'Updated.')} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Async>
    </>
  );
}

function SafetyTab({ onChange }) {
  const [status, setStatus] = useState('claimed');
  const list = useFetch('/admin/safety-checks', status ? { status } : undefined);
  const { busy, msg, run } = useRunner(list.reload, onChange);
  return (
    <>
      <Alert kind="info">To mark a check verified you must record the date, how it was checked and an evidence note. These are shown to the public next to the badge.</Alert>
      <Field label="Show" as="select" className="field-inline" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="claimed">Claimed (awaiting verification)</option><option value="verified">Verified</option>
        <option value="not_available">Not available</option><option value="">All</option>
      </Field>
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Async result={list}>
        {(d) => d.items.length === 0 ? <Empty title="No safety checks here" /> : (
          <ul className="safety-edit-list">
            {d.items.map((c) => <SafetyVerifyRow key={c.id} c={c} run={run} busy={busy} />)}
          </ul>
        )}
      </Async>
    </>
  );
}

function SafetyVerifyRow({ c, run, busy }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ verifiedAt: todayIso(), verificationMethod: 'site_visit', evidenceNote: '' });
  return (
    <li className="card">
      <div className="section-head">
        <div>
          <h3>{c.label}</h3>
          <p className="small muted"><Link to={`/venues/${c.venue.id}`}>{c.venue.name}</Link>, {c.venue.city}</p>
        </div>
        <span className={`badge badge-safety-${c.status === 'not_available' ? 'na' : c.status}`}>{c.status.replace('_', ' ')}</span>
      </div>
      {c.ownerNote && <p className="small">Venue says: “{c.ownerNote}”{c.claimedAt ? ` (${fmtDate(c.claimedAt)})` : ''}</p>}
      {c.status === 'verified' && (
        <p className="small">{METHOD_LABEL[c.verificationMethod]} on {fmtDate(c.verifiedAt)} by {c.verifierName || 'admin'}: {c.evidenceNote}</p>
      )}
      <div className="actions">
        {!open && <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>{c.status === 'verified' ? 'Re-verify' : 'Verify…'}</button>}
        {c.status === 'verified' && (
          <button type="button" className="btn btn-outline btn-sm" disabled={busy}
            onClick={() => run(() => api.put(`/admin/safety-checks/${c.id}`, { status: 'claimed' }), 'Verification removed. Item is back to "claimed".')}>
            Remove verification
          </button>
        )}
      </div>
      {open && (
        <form className="verify-form" onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => api.put(`/admin/safety-checks/${c.id}`, { status: 'verified', ...f }), `${c.label} verified for ${c.venue.name}.`)) setOpen(false);
        }}>
          <div className="form-row">
            <Field label="Date verified" type="date" max={todayIso()} required value={f.verifiedAt} onChange={(e) => setF({ ...f, verifiedAt: e.target.value })} />
            <Field label="Method" as="select" value={f.verificationMethod} onChange={(e) => setF({ ...f, verificationMethod: e.target.value })}>
              {Object.entries(METHOD_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Field>
          </div>
          <Field label="Evidence note (shown publicly)" as="textarea" rows={2} required minLength={10} value={f.evidenceNote}
            onChange={(e) => setF({ ...f, evidenceNote: e.target.value })} hint="What exactly did you see or check? At least 10 characters." />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || f.evidenceNote.trim().length < 10}>Mark verified</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
        </form>
      )}
    </li>
  );
}

function VendorsTab({ onChange }) {
  const list = useFetch('/admin/vendors');
  const { busy, msg, run } = useRunner(list.reload, onChange);
  return (
    <>
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Async result={list}>
        {(d) => d.items.length === 0 ? <Empty title="No vendors yet" /> : (
          <ul className="grid grid-2">
            {d.items.map((v) => <VendorVerifyCard key={v.id} v={v} run={run} busy={busy} />)}
          </ul>
        )}
      </Async>
    </>
  );
}

function VendorVerifyCard({ v, run, busy }) {
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({
    idVerification: v.verification.id, businessVerification: v.verification.business, policeVerification: v.verification.police,
    isVerified: v.verification.isVerified, verificationNote: v.verification.note || '',
  });
  const levels = (k, label) => (
    <Field label={label} as="select" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
      <option value="verified">Verified</option><option value="pending">Pending</option><option value="not_available">Not available</option>
    </Field>
  );
  return (
    <li className="card">
      <div className="section-head">
        <h3>{v.name}</h3><span className="tag">{CATEGORY_LABEL[v.category]}</span>
      </div>
      <p className="small muted">{v.city} · phone (admin only): {v.phone || 'none'}</p>
      <VendorBadges verification={v.verification} />
      {!edit ? <button type="button" className="btn btn-outline btn-sm" onClick={() => setEdit(true)}>Update verification</button> : (
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => api.put(`/admin/vendors/${v.id}`, { ...f, verificationNote: f.verificationNote || undefined }), `${v.name} updated.`)) setEdit(false);
        }}>
          <div className="form-row">{levels('idVerification', 'ID')}{levels('businessVerification', 'Business')}{levels('policeVerification', 'Police')}</div>
          <Checkbox label="Show SafeVenue verified badge" checked={f.isVerified} onChange={(e) => setF({ ...f, isVerified: e.target.checked })} />
          <Field label="Verification note (shown publicly)" as="textarea" rows={2} value={f.verificationNote}
            onChange={(e) => setF({ ...f, verificationNote: e.target.value })} hint="Required to show the badge. Say what was checked." />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Save</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(false)}>Cancel</button>
        </form>
      )}
    </li>
  );
}

function BookingsTab() {
  const [status, setStatus] = useState('');
  const list = useFetch('/admin/bookings', status ? { status } : undefined);
  return (
    <>
      <Field label="Status" as="select" className="field-inline" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All</option>
        {['pending', 'accepted', 'rejected', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
      </Field>
      <Async result={list}>
        {(d) => d.items.length === 0 ? <Empty title="No bookings" /> : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Bookings</caption>
              <thead><tr><th>#</th><th>Venue</th><th>Customer</th><th>Date</th><th>Guests</th><th>Est.</th><th>Status</th></tr></thead>
              <tbody>
                {d.items.map((b) => (
                  <tr key={b.id}>
                    <td><Link to={`/bookings/${b.id}`}>{b.id}</Link></td>
                    <td>{b.venue.name}<br /><small className="muted">{b.venue.city}</small></td>
                    <td>{b.customerName}</td>
                    <td>{fmtDate(b.eventDate)}<br /><small>{SLOT_SHORT[b.slot]}</small></td>
                    <td>{b.guestCount}</td>
                    <td>{inr(b.estimatedTotal)}</td>
                    <td><StatusBadge status={b.status} />{b.openDisputes > 0 && <><br /><span className="badge badge-open">dispute</span></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Async>
    </>
  );
}

function DisputesTab({ onChange }) {
  const [status, setStatus] = useState('open');
  const list = useFetch('/admin/disputes', status ? { status } : undefined);
  const { busy, msg, run } = useRunner(list.reload, onChange);
  return (
    <>
      <Field label="Show" as="select" className="field-inline" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="open">Open</option><option value="resolved">Resolved</option><option value="">All</option>
      </Field>
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Async result={list}>
        {(d) => d.items.length === 0 ? <Empty title="No disputes here" /> : (
          <ul className="booking-list">
            {d.items.map((x) => <DisputeRow key={x.id} d={x} run={run} busy={busy} />)}
          </ul>
        )}
      </Async>
    </>
  );
}

function DisputeRow({ d, run, busy }) {
  const [resolution, setResolution] = useState('');
  return (
    <li className="card">
      <div className="section-head">
        <h3>Booking <Link to={`/bookings/${d.bookingId}`}>#{d.bookingId}</Link> · {d.booking.venueName}</h3>
        <StatusBadge status={d.status} />
      </div>
      <p>{d.reason}</p>
      <p className="small muted">Raised by {d.raisedBy.name} ({d.raisedBy.role}) on {fmtDate(d.createdAt)} · booking {d.booking.status}, event {fmtDate(d.booking.eventDate)}</p>
      {d.resolution && <p className="small">Resolution: {d.resolution}</p>}
      {d.status === 'open' && (
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); run(() => api.post(`/admin/disputes/${d.id}/resolve`, { resolution }), 'Dispute resolved.'); }}>
          <Field label="Resolution" value={resolution} onChange={(e) => setResolution(e.target.value)} required minLength={5} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || resolution.trim().length < 5}>Resolve</button>
        </form>
      )}
    </li>
  );
}

function ReviewsTab() {
  const list = useFetch('/admin/reviews');
  const { busy, msg, run } = useRunner(list.reload);
  return (
    <>
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Async result={list}>
        {(d) => d.items.length === 0 ? <Empty title="No reviews yet" /> : (
          <ul className="reviews">
            {d.items.map((r) => (
              <li key={r.id} className={`card review ${r.isHidden ? 'is-hidden' : ''}`}>
                <div className="review-head">
                  <span>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} · {r.venueName}</span>
                  {r.isHidden && <span className="badge badge-rejected">Hidden</span>}
                </div>
                <p>{r.body}</p>
                <p className="small muted">{r.customerName} · {fmtDate(r.createdAt)}{r.hiddenReason ? ` · hidden: ${r.hiddenReason}` : ''}</p>
                <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                  onClick={() => run(() => api.patch(`/admin/reviews/${r.id}`, r.isHidden ? { hidden: false } : { hidden: true, reason: 'Abusive or off-topic' }),
                    r.isHidden ? 'Review is visible again.' : 'Review hidden from the public.')}>
                  {r.isHidden ? 'Unhide' : 'Hide as abusive'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Async>
    </>
  );
}
