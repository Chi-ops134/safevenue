import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useFetch } from '../../lib/useFetch.js';
import { api, errorMessage, imageUrl } from '../../lib/api.js';
import { Async, Alert } from '../../components/States.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { Field, Checkbox } from '../../components/Field.jsx';
import AvailabilityCalendar, { monthRange } from '../../components/AvailabilityCalendar.jsx';
import VenueForm from './VenueForm.jsx';
import { SLOT_SHORT, addDays, fmtDate, todayIso, METHOD_LABEL } from '../../lib/format.js';

const TABS = [['details', 'Details'], ['photos', 'Photos'], ['safety', 'Safety checklist'], ['availability', 'Availability']];

export default function ManageVenue() {
  const { id } = useParams();
  const location = useLocation();
  const result = useFetch(`/owner/venues/${id}`);
  const [tab, setTab] = useState('details');

  return (
    <div className="container section">
      <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/owner">← Your venues</Link></nav>
      {location.state?.created && (
        <Alert kind="success">Venue saved and sent for approval. Add photos, safety details and open dates while you wait.</Alert>
      )}
      <Async result={result} loadingLabel="Loading venue…">
        {({ venue, safety }) => (
          <>
            <div className="venue-head">
              <div>
                <h1>{venue.name}</h1>
                <p className="muted">{venue.city} · <Link to={`/venues/${venue.id}`}>View public page</Link></p>
              </div>
              <StatusBadge status={venue.status} />
            </div>
            {venue.status === 'rejected' && <Alert kind="warning">Rejected: {venue.rejectionReason}. Save the details again to resubmit.</Alert>}
            <div className="tabs" role="tablist" aria-label="Manage venue">
              {TABS.map(([k, l]) => (
                <button key={k} type="button" role="tab" id={`tab-${k}`} aria-controls={`panel-${k}`} aria-selected={tab === k}
                  className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{l}</button>
              ))}
            </div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tab-panel">
              {tab === 'details' && <VenueForm initial={venue} venueId={venue.id} onSaved={result.reload} />}
              {tab === 'photos' && <Photos venue={venue} reload={result.reload} />}
              {tab === 'safety' && <SafetyEditor venueId={venue.id} safety={safety} reload={result.reload} />}
              {tab === 'availability' && <AvailabilityEditor venueId={venue.id} />}
            </div>
          </>
        )}
      </Async>
    </div>
  );
}

function Photos({ venue, reload }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const upload = async (e) => {
    e.preventDefault();
    const files = e.target.elements.images.files;
    if (!files.length) { setMsg({ kind: 'error', text: 'Choose at least one image.' }); return; }
    const data = new FormData();
    for (const file of files) data.append('images', file);
    setBusy(true); setMsg({ kind: '', text: '' });
    try {
      await api.post(`/owner/venues/${venue.id}/images`, data);
      e.target.reset();
      setMsg({ kind: 'success', text: 'Photos uploaded.' });
      reload();
    } catch (err) { setMsg({ kind: 'error', text: errorMessage(err) }); } finally { setBusy(false); }
  };
  const remove = async (imageId) => {
    setBusy(true);
    try { await api.delete(`/owner/venues/${venue.id}/images/${imageId}`); reload(); } catch (err) { setMsg({ kind: 'error', text: errorMessage(err) }); } finally { setBusy(false); }
  };
  return (
    <section>
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <form onSubmit={upload} className="card upload-form">
        <Field label="Add photos" type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple
          hint="JPG, PNG or WEBP, up to 5 MB each, 6 at a time." />
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button>
      </form>
      {venue.images.length === 0 ? <p className="muted">No photos yet. Venues with photos get far more requests.</p> : (
        <ul className="photo-grid">
          {venue.images.map((img) => (
            <li key={img.id}>
              <img src={imageUrl(img.url)} alt={img.caption || 'Venue photo'} />
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove(img.id)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SafetyEditor({ venueId, safety, reload }) {
  return (
    <section>
      <Alert kind="info">
        You can tell guests what your venue offers. Only the SafeVenue team can mark a check as <strong>verified</strong>,
        after a site visit, document review or video walkthrough. Changing a verified item removes its verification until we check again.
      </Alert>
      <ul className="safety-edit-list">
        {safety.checks.map((c) => <SafetyRow key={c.type} venueId={venueId} check={c} reload={reload} />)}
      </ul>
    </section>
  );
}

function SafetyRow({ venueId, check, reload }) {
  const [status, setStatus] = useState(check.status === 'not_available' ? 'not_available' : 'claimed');
  const [note, setNote] = useState(check.ownerNote || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const save = async (e) => {
    e.preventDefault();
    if (check.status === 'verified' && !window.confirm('This item is verified. Saving will remove the verification until SafeVenue checks again. Continue?')) return;
    setBusy(true); setMsg({ kind: '', text: '' });
    try {
      await api.put(`/owner/venues/${venueId}/safety/${check.type}`, { status, ownerNote: note || undefined });
      setMsg({ kind: 'success', text: 'Saved.' });
      reload();
    } catch (err) { setMsg({ kind: 'error', text: errorMessage(err) }); } finally { setBusy(false); }
  };
  return (
    <li className="card">
      <form onSubmit={save}>
        <div className="section-head">
          <h3>{check.label}</h3>
          <span className={`badge badge-safety-${{ verified: 'verified', claimed: 'claimed', not_available: 'na', not_provided: 'unknown' }[check.status]}`}>
            {{ verified: 'Verified', claimed: 'Claimed', not_available: 'Not available', not_provided: 'Not provided' }[check.status]}
          </span>
        </div>
        <p className="safety-source">{check.source}</p>
        {check.status === 'verified' && (
          <p className="small muted">{METHOD_LABEL[check.verificationMethod]} on {fmtDate(check.verifiedAt)}: {check.evidenceNote}</p>
        )}
        <div className="form-row">
          <Field label="Your answer" as="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="claimed">We have this</option>
            <option value="not_available">We don't have this</option>
          </Field>
          <Field label="Details for guests (optional)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        </div>
        {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <button type="submit" className="btn btn-outline btn-sm" disabled={busy}>Save</button>
      </form>
    </li>
  );
}

function AvailabilityEditor({ venueId }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const range = monthRange(ym.y, ym.m);
  const slots = useFetch(`/owner/venues/${venueId}/availability`, range);
  const today = todayIso();
  const [f, setF] = useState({ from: today, to: addDays(today, 30), slots: ['afternoon', 'evening'], weekdays: [] });
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);

  const shift = (d) => setYm(({ y, m }) => { const x = new Date(y, m + d, 1); return { y: x.getFullYear(), m: x.getMonth() }; });
  const toggle = (key, value) => setF((s) => ({ ...s, [key]: s[key].includes(value) ? s[key].filter((x) => x !== value) : [...s[key], value] }));

  const act = async (fn, okText) => {
    setBusy(true); setMsg({ kind: '', text: '' });
    try { const r = await fn(); setMsg({ kind: 'success', text: typeof okText === 'function' ? okText(r) : okText }); slots.reload(); } catch (err) { setMsg({ kind: 'error', text: errorMessage(err) }); } finally { setBusy(false); }
  };

  const openSlots = (e) => {
    e.preventDefault();
    act(() => api.post(`/owner/venues/${venueId}/availability`, { ...f, weekdays: f.weekdays.length ? f.weekdays : undefined }),
      (r) => `${r.data.created} new slot${r.data.created === 1 ? '' : 's'} opened. Existing slots were left as they were.`);
  };

  return (
    <section className="availability-editor">
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <form onSubmit={openSlots} className="card">
        <h2 className="h3">Open dates for booking</h2>
        <div className="form-row">
          <Field label="From" type="date" min={today} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} required />
          <Field label="To" type="date" min={f.from} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} required />
        </div>
        <fieldset>
          <legend>Slots</legend>
          <div className="checkbox-row">
            {['morning', 'afternoon', 'evening'].map((s) => (
              <Checkbox key={s} label={SLOT_SHORT[s]} checked={f.slots.includes(s)} onChange={() => toggle('slots', s)} />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Only on these days (leave empty for every day)</legend>
          <div className="checkbox-row">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
              <Checkbox key={d} label={d} checked={f.weekdays.includes(i)} onChange={() => toggle('weekdays', i)} />
            ))}
          </div>
        </fieldset>
        <button type="submit" className="btn btn-primary" disabled={busy || !f.slots.length}>Open slots</button>
      </form>

      {slots.error && <Alert kind="error">{slots.error}</Alert>}
      <AvailabilityCalendar
        year={ym.y} month={ym.m} onMonthChange={shift} slots={slots.data?.slots || []}
        renderSlotAction={(s) => (
          <span className="slot-actions">
            {s.status === 'booked' && <Link to={`/bookings/${s.bookingId}`}>Booked · view booking</Link>}
            {s.status === 'open' && (
              <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                onClick={() => act(() => api.patch(`/owner/availability/${s.id}`, { status: 'blocked' }), 'Slot blocked.')}>Block</button>
            )}
            {s.status === 'blocked' && (
              <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                onClick={() => act(() => api.patch(`/owner/availability/${s.id}`, { status: 'open' }), 'Slot reopened.')}>Reopen</button>
            )}
            {s.status !== 'booked' && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                onClick={() => act(() => api.delete(`/owner/availability/${s.id}`), 'Slot removed.')}>Remove</button>
            )}
          </span>
        )}
      />
      {slots.loading && <p className="small muted" role="status">Loading slots…</p>}
    </section>
  );
}
