import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage, fieldErrors } from '../../lib/api.js';
import { useMeta } from '../../lib/meta.jsx';
import { Field, Checkbox } from '../../components/Field.jsx';
import { Alert } from '../../components/States.jsx';

const EMPTY = {
  name: '', description: '', city: '', area: '', address: '', capacityMin: 10, capacityMax: 100, pricePerHead: 800,
  foodType: 'both', hasParking: false, setting: 'indoor', contactPhone: '', eventTypeIds: [], amenities: [],
};

// Create (no `initial`) or edit an existing venue
export default function VenueForm({ initial, venueId, onSaved }) {
  const { meta } = useMeta();
  const navigate = useNavigate();
  const [f, setF] = useState(initial ? { ...EMPTY, ...initial } : EMPTY);
  const [amenityText, setAmenityText] = useState((initial?.amenities || []).join(', '));
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const toggleType = (id) => setF((s) => ({
    ...s, eventTypeIds: s.eventTypeIds.includes(id) ? s.eventTypeIds.filter((x) => x !== id) : [...s.eventTypeIds, id],
  }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({}); setMsg({ kind: '', text: '' });
    const body = {
      ...f,
      capacityMin: Number(f.capacityMin), capacityMax: Number(f.capacityMax), pricePerHead: Number(f.pricePerHead),
      amenities: amenityText.split(',').map((a) => a.trim()).filter(Boolean),
    };
    try {
      if (venueId) {
        await api.put(`/owner/venues/${venueId}`, body);
        setMsg({ kind: 'success', text: 'Saved.' });
        onSaved?.();
      } else {
        const res = await api.post('/owner/venues', body);
        navigate(`/owner/venues/${res.data.id}`, { state: { created: true } });
      }
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  const form = (
    <form onSubmit={submit} className="venue-form" noValidate>
      {msg.text && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Field label="Venue name" required value={f.name} onChange={set('name')} error={errors.name} />
      <Field label="Description" as="textarea" rows={4} required value={f.description} onChange={set('description')} error={errors.description} />
      <div className="form-row">
        <Field label="City" required value={f.city} onChange={set('city')} error={errors.city} />
        <Field label="Area / locality" value={f.area} onChange={set('area')} error={errors.area} />
      </div>
      <Field label="Full address" required value={f.address} onChange={set('address')} error={errors.address} />
      <div className="form-row">
        <Field label="Min guests" type="number" min={1} required value={f.capacityMin} onChange={set('capacityMin')} error={errors.capacityMin} />
        <Field label="Max guests" type="number" min={1} required value={f.capacityMax} onChange={set('capacityMax')} error={errors.capacityMax} />
        <Field label="Price per head (₹)" type="number" min={0} required value={f.pricePerHead} onChange={set('pricePerHead')} error={errors.pricePerHead} />
      </div>
      <div className="form-row">
        <Field label="Food" as="select" value={f.foodType} onChange={set('foodType')}>
          <option value="veg">Pure veg</option><option value="non_veg">Non-veg only</option><option value="both">Veg & non-veg</option>
        </Field>
        <Field label="Setting" as="select" value={f.setting} onChange={set('setting')}>
          <option value="indoor">Indoor</option><option value="outdoor">Outdoor</option><option value="both">Indoor & outdoor</option>
        </Field>
      </div>
      <Checkbox label="Parking available" checked={f.hasParking} onChange={set('hasParking')} />
      <Field label="Contact phone" type="tel" required value={f.contactPhone} onChange={set('contactPhone')} error={errors.contactPhone}
        hint="Hidden from the public. Shared only with customers whose booking you accept." />
      <fieldset className={errors.eventTypeIds ? 'has-error' : ''}>
        <legend>Events you host <span className="req" aria-hidden="true">*</span></legend>
        <div className="checkbox-row">
          {meta?.eventTypes.map((t) => (
            <Checkbox key={t.id} label={t.name} checked={f.eventTypeIds.includes(t.id)} onChange={() => toggleType(t.id)} />
          ))}
        </div>
        {errors.eventTypeIds && <small className="field-error">{errors.eventTypeIds}</small>}
      </fieldset>
      <Field label="Amenities" value={amenityText} onChange={(e) => setAmenityText(e.target.value)}
        hint="Separate with commas, e.g. Air conditioning, Stage, Lift" />
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Saving…' : venueId ? 'Save changes' : 'Submit for approval'}
      </button>
    </form>
  );

  if (venueId) return form;
  return (
    <div className="container section narrow">
      <h1>List a venue</h1>
      <p className="muted">New listings are reviewed by our team before they appear in search. You can add photos, safety details and dates right after saving.</p>
      {form}
    </div>
  );
}
