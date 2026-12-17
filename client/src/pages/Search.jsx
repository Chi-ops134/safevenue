import { useSearchParams, Link } from 'react-router-dom';
import { useFetch } from '../lib/useFetch.js';
import { useMeta } from '../lib/meta.jsx';
import VenueCard from '../components/VenueCard.jsx';
import Pagination from '../components/Pagination.jsx';
import { Async, Empty } from '../components/States.jsx';
import { todayIso } from '../lib/format.js';

const FILTER_KEYS = ['city', 'eventType', 'date', 'guests', 'budget', 'food', 'parking', 'setting', 'q', 'sort', 'page'];

export default function Search() {
  const [params, setParams] = useSearchParams();
  const { meta } = useMeta();
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']));
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const result = useFetch('/venues', query);

  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };
  const bind = (key) => ({ value: filters[key], onChange: (e) => update(key, e.target.value) });
  const activeCount = Object.keys(query).filter((k) => !['sort', 'page'].includes(k)).length;

  return (
    <div className="container section">
      <h1>Find a venue</h1>
      <div className="search-layout">
        <aside className="filters" aria-labelledby="filters-title">
          <details open={typeof window !== 'undefined' && window.innerWidth > 800}>
            <summary id="filters-title">Filters {activeCount > 0 && <span className="badge">{activeCount}</span>}</summary>
            <form onSubmit={(e) => e.preventDefault()} className="filters-form">
              <div className="field">
                <label htmlFor="f-q">Name or area</label>
                <input id="f-q" type="search" placeholder="e.g. Bandra" defaultValue={filters.q}
                  onBlur={(e) => update('q', e.target.value.trim())}
                  onKeyDown={(e) => e.key === 'Enter' && update('q', e.currentTarget.value.trim())} />
              </div>
              <div className="field">
                <label htmlFor="f-city">City</label>
                <select id="f-city" {...bind('city')}>
                  <option value="">Any city</option>
                  {meta?.cities.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="f-type">Event type</label>
                <select id="f-type" {...bind('eventType')}>
                  <option value="">Any event</option>
                  {meta?.eventTypes.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="f-date">Date (has an open slot)</label>
                <input id="f-date" type="date" min={todayIso()} {...bind('date')} />
              </div>
              <div className="field">
                <label htmlFor="f-guests">Guest count</label>
                <input id="f-guests" type="number" min="1" inputMode="numeric" {...bind('guests')} />
              </div>
              <div className="field">
                <label htmlFor="f-budget">Max budget per head (₹)</label>
                <input id="f-budget" type="number" min="1" step="50" inputMode="numeric" {...bind('budget')} />
              </div>
              <div className="field">
                <label htmlFor="f-food">Food</label>
                <select id="f-food" {...bind('food')}>
                  <option value="">Any</option>
                  <option value="veg">Veg available</option>
                  <option value="non_veg">Non-veg available</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="f-setting">Indoor / outdoor</label>
                <select id="f-setting" {...bind('setting')}>
                  <option value="">Any</option>
                  <option value="indoor">Indoor</option>
                  <option value="outdoor">Outdoor</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="f-parking">Parking</label>
                <select id="f-parking" {...bind('parking')}>
                  <option value="">Any</option>
                  <option value="true">Has parking</option>
                  <option value="false">No parking</option>
                </select>
              </div>
              {activeCount > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setParams(new URLSearchParams())}>
                  Clear all filters
                </button>
              )}
            </form>
          </details>
        </aside>

        <section className="results" aria-labelledby="results-title">
          <div className="results-head">
            <h2 id="results-title" className="sr-only">Results</h2>
            <p aria-live="polite">
              {result.data ? `${result.data.total} venue${result.data.total === 1 ? '' : 's'} found` : ' '}
            </p>
            <div className="field field-inline">
              <label htmlFor="f-sort">Sort by</label>
              <select id="f-sort" value={filters.sort || 'rating'} onChange={(e) => update('sort', e.target.value)}>
                <option value="rating">Top rated</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
                <option value="capacity">Capacity: largest first</option>
              </select>
            </div>
          </div>
          <Async result={result} loadingLabel="Searching venues…">
            {(data) => data.items.length === 0 ? (
              <Empty title="No venues match these filters">
                Try removing a filter or picking another date. <Link to="/venues">Reset search</Link>
              </Empty>
            ) : (
              <>
                <div className="grid grid-3">{data.items.map((v) => <VenueCard key={v.id} venue={v} />)}</div>
                <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => update('page', String(p))} />
              </>
            )}
          </Async>
        </section>
      </div>
    </div>
  );
}
