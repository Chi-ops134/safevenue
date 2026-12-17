import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMeta } from '../lib/meta.jsx';
import { todayIso } from '../lib/format.js';

export default function SearchBar({ initial = {} }) {
  const { meta } = useMeta();
  const navigate = useNavigate();
  const [f, setF] = useState({ city: '', eventType: '', date: '', guests: '', ...initial });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    navigate(`/venues?${params}`);
  };

  return (
    <form className="searchbar" onSubmit={submit} role="search" aria-label="Find a venue">
      <div className="field">
        <label htmlFor="sb-city">City</label>
        <select id="sb-city" value={f.city} onChange={set('city')}>
          <option value="">Any city</option>
          {meta?.cities.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="sb-type">Event</label>
        <select id="sb-type" value={f.eventType} onChange={set('eventType')}>
          <option value="">Any event</option>
          {meta?.eventTypes.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="sb-date">Date</label>
        <input id="sb-date" type="date" min={todayIso()} value={f.date} onChange={set('date')} />
      </div>
      <div className="field">
        <label htmlFor="sb-guests">Guests</label>
        <input id="sb-guests" type="number" min="1" inputMode="numeric" placeholder="e.g. 50" value={f.guests} onChange={set('guests')} />
      </div>
      <button type="submit" className="btn btn-primary">Search venues</button>
    </form>
  );
}
