import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useFetch } from '../lib/useFetch.js';
import { useAuth } from '../lib/auth.jsx';
import { useMeta } from '../lib/meta.jsx';
import { api, errorMessage, fieldErrors } from '../lib/api.js';
import { Async, Alert, Empty } from '../components/States.jsx';
import Gallery from '../components/Gallery.jsx';
import SafetyChecklist from '../components/SafetyChecklist.jsx';
import AvailabilityCalendar, { monthRange } from '../components/AvailabilityCalendar.jsx';
import { Field, Checkbox } from '../components/Field.jsx';
import { Stars } from '../components/Stars.jsx';
import { FOOD_LABEL, SETTING_LABEL, SLOT_SHORT, fmtDate, inr } from '../lib/format.js';

export default function VenueDetail() {
  const { id } = useParams();
  const result = useFetch(`/venues/${id}`);
  return (
    <div className="container section">
      <Async result={result} loadingLabel="Loading venue…">
        {(data) => <VenueView venue={data.venue} safety={data.safety} />}
      </Async>
    </div>
  );
}

function VenueView({ venue, safety }) {
  const [selected, setSelected] = useState(null);
  return (
    <>
      <nav aria-label="Breadcrumb" className="breadcrumb">
        <Link to="/venues">Venues</Link> / <Link to={`/venues?city=${encodeURIComponent(venue.city)}`}>{venue.city}</Link> / <span>{venue.name}</span>
      </nav>
      {venue.status !== 'approved' && (
        <Alert kind="warning">This listing is <strong>{venue.status}</strong> and is not visible to the public yet.</Alert>
      )}
      <div className="venue-head">
        <div>
          <h1>{venue.name}</h1>
          <p className="muted">{venue.area ? `${venue.area}, ` : ''}{venue.city}</p>
        </div>
        <div className="venue-head-price">
          <span className="price">{inr(venue.pricePerHead)}</span> <span className="muted">per head</span>
          <div>{venue.rating ? <Stars value={venue.rating} count={venue.reviewCount} /> : <span className="muted">No reviews yet</span>}</div>
        </div>
      </div>

      <div className="venue-layout">
        <div className="venue-main">
          <Gallery images={venue.images} name={venue.name} />

          <section className="section-sm">
            <h2>About this venue</h2>
            <p>{venue.description}</p>
            <ul className="facts">
              <li><span>Capacity</span><strong>{venue.capacityMin} to {venue.capacityMax} guests</strong></li>
              <li><span>Price</span><strong>{inr(venue.pricePerHead)} per head</strong></li>
              <li><span>Food</span><strong>{FOOD_LABEL[venue.foodType]}</strong></li>
              <li><span>Setting</span><strong>{SETTING_LABEL[venue.setting]}</strong></li>
              <li><span>Parking</span><strong>{venue.hasParking ? 'Available' : 'Not available'}</strong></li>
              <li><span>Good for</span><strong>{venue.eventTypes.map((e) => e.name).join(', ')}</strong></li>
            </ul>
          </section>

          <section className="section-sm">
            <h2>Amenities</h2>
            {venue.amenities.length
              ? <ul className="chips">{venue.amenities.map((a) => <li key={a}>{a}</li>)}</ul>
              : <p className="muted">The venue has not listed amenities yet.</p>}
          </section>

          <section className="section-sm">
            <h2>Location</h2>
            <p>{venue.address}</p>
            <div className="map-placeholder" role="img" aria-label={`Map placeholder for ${venue.address}`}>
              <span>🗺️ Map preview coming soon</span>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.address)}`}
                target="_blank" rel="noreferrer">Open in Google Maps ↗</a>
            </div>
          </section>

          <SafetyChecklist safety={safety} />

          <Reviews venueId={venue.id} />
        </div>

        <aside className="venue-side" aria-labelledby="book-title">
          <div className="card sticky">
            <h2 id="book-title">Check dates and request booking</h2>
            <VenueCalendar venueId={venue.id} selected={selected} onSelect={setSelected} />
            <BookingForm venue={venue} selected={selected} />
            <p className="small muted">{venue.contact}</p>
          </div>
        </aside>
      </div>
    </>
  );
}

function VenueCalendar({ venueId, selected, onSelect }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const range = monthRange(ym.y, ym.m);
  const result = useFetch(`/venues/${venueId}/availability`, range);
  const shift = (d) => setYm(({ y, m }) => {
    const date = new Date(y, m + d, 1);
    return { y: date.getFullYear(), m: date.getMonth() };
  });
  return (
    <>
      {result.error && <Alert kind="error">{result.error}</Alert>}
      <AvailabilityCalendar
        year={ym.y} month={ym.m} onMonthChange={shift}
        slots={result.data?.slots || []} selected={selected} onSelect={onSelect}
      />
      {result.loading && <p className="small muted" role="status">Loading slots…</p>}
    </>
  );
}

function BookingForm({ venue, selected }) {
  const { user } = useAuth();
  const { meta } = useMeta();
  const navigate = useNavigate();
  const location = useLocation();
  const menuOptions = venue.foodType === 'both' ? ['veg', 'non_veg', 'both'] : [venue.foodType];
  const [f, setF] = useState({
    guestCount: '', menuPreference: menuOptions[0], eventTypeId: venue.eventTypes[0]?.id || '', addOns: [], notes: '',
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const estimate = useMemo(() => {
    const guests = Number(f.guestCount) || 0;
    let total = venue.pricePerHead * guests;
    for (const code of f.addOns) {
      const a = meta?.addOns.find((x) => x.code === code);
      if (a) total += a.unit === 'per_head' ? a.price * guests : a.price;
    }
    return total;
  }, [f, meta, venue.pricePerHead]);

  if (!user) {
    return (
      <div className="callout">
        <p>Log in as a customer to request a booking.</p>
        <Link className="btn btn-primary btn-block" to="/login" state={{ from: location.pathname }}>Log in to book</Link>
      </div>
    );
  }
  if (user.role !== 'customer') {
    return <p className="callout small">Only customer accounts can request bookings.</p>;
  }

  const toggleAddOn = (code) => setF((s) => ({
    ...s, addOns: s.addOns.includes(code) ? s.addOns.filter((c) => c !== code) : [...s.addOns, code],
  }));

  const submit = async (e) => {
    e.preventDefault();
    if (!selected) { setError('Choose an open date and slot in the calendar first.'); return; }
    setBusy(true); setError(''); setErrors({});
    try {
      const res = await api.post('/bookings', {
        venueId: venue.id, date: selected.date, slot: selected.slot, guestCount: Number(f.guestCount),
        menuPreference: f.menuPreference, eventTypeId: Number(f.eventTypeId), addOns: f.addOns,
        notes: f.notes || undefined,
      });
      navigate(`/bookings/${res.data.id}`, { state: { justBooked: true } });
    } catch (err) {
      setError(errorMessage(err));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="booking-form" noValidate>
      <p className="selected-slot" aria-live="polite">
        {selected ? <>Selected: <strong>{fmtDate(selected.date)}, {SLOT_SHORT[selected.slot]}</strong></> : 'No slot selected yet.'}
      </p>
      <Alert kind="error">{error}</Alert>
      <Field label="Event type" as="select" required value={f.eventTypeId}
        onChange={(e) => setF({ ...f, eventTypeId: e.target.value })} error={errors.eventTypeId}>
        {venue.eventTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </Field>
      <Field label="Number of guests" type="number" min={1} max={venue.capacityMax} required inputMode="numeric"
        value={f.guestCount} onChange={(e) => setF({ ...f, guestCount: e.target.value })}
        error={errors.guestCount} hint={`Up to ${venue.capacityMax} guests`} />
      <Field label="Menu preference" as="select" value={f.menuPreference}
        onChange={(e) => setF({ ...f, menuPreference: e.target.value })} error={errors.menuPreference}>
        {menuOptions.map((m) => <option key={m} value={m}>{FOOD_LABEL[m]}</option>)}
      </Field>
      <fieldset className="addons">
        <legend>Add-ons (optional)</legend>
        {meta?.addOns.map((a) => (
          <Checkbox key={a.code} checked={f.addOns.includes(a.code)} onChange={() => toggleAddOn(a.code)}
            label={<>{a.name} <span className="muted">{inr(a.price)} {a.unit === 'per_head' ? '/ head' : ''}</span></>} />
        ))}
      </fieldset>
      <Field label="Notes for the venue (optional)" as="textarea" rows={3} maxLength={1000}
        value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      <p className="estimate">Estimated total: <strong>{inr(estimate)}</strong></p>
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Sending request…' : 'Request booking'}
      </button>
      <p className="small muted">No payment now. The venue will accept or decline your request.</p>
    </form>
  );
}

function Reviews({ venueId }) {
  const result = useFetch(`/venues/${venueId}/reviews`);
  return (
    <section className="section-sm" aria-labelledby="reviews-title">
      <h2 id="reviews-title">Reviews</h2>
      <p className="small muted">Only guests whose booking was completed through SafeVenue can leave a review.</p>
      <Async result={result} loadingLabel="Loading reviews…">
        {(data) => data.items.length === 0 ? <Empty title="No reviews yet" /> : (
          <ul className="reviews">
            {data.items.map((r) => (
              <li key={r.id} className="review">
                <div className="review-head">
                  <Stars value={r.rating} />
                  <span className="badge badge-safety-verified">Verified booking</span>
                </div>
                <p>{r.body}</p>
                <p className="small muted">{r.author} · {r.eventType} on {fmtDate(r.eventDate)}</p>
              </li>
            ))}
          </ul>
        )}
      </Async>
    </section>
  );
}
