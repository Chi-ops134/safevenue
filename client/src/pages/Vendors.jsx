import { useSearchParams } from 'react-router-dom';
import { useFetch } from '../lib/useFetch.js';
import { useMeta } from '../lib/meta.jsx';
import VendorCard from '../components/VendorCard.jsx';
import Pagination from '../components/Pagination.jsx';
import { Async, Empty } from '../components/States.jsx';
import { CATEGORY_LABEL } from '../lib/format.js';

export default function Vendors() {
  const [params, setParams] = useSearchParams();
  const { meta } = useMeta();
  const f = { city: params.get('city') || '', category: params.get('category') || '', verified: params.get('verified') || '', page: params.get('page') || '' };
  const result = useFetch('/vendors', Object.fromEntries(Object.entries(f).filter(([, v]) => v)));
  const update = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <div className="container section">
      <h1>Vendors</h1>
      <p className="muted">Caterers, decorators, bakers, DJs, games hosts, photographers and return-gift suppliers. Each card shows exactly which checks SafeVenue has done.</p>
      <form className="inline-filters" onSubmit={(e) => e.preventDefault()} aria-label="Filter vendors">
        <div className="field">
          <label htmlFor="v-cat">Category</label>
          <select id="v-cat" value={f.category} onChange={(e) => update('category', e.target.value)}>
            <option value="">All categories</option>
            {meta?.vendorCategories.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="v-city">City</label>
          <select id="v-city" value={f.city} onChange={(e) => update('city', e.target.value)}>
            <option value="">Any city</option>
            {meta?.cities.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="v-ver">Verification</label>
          <select id="v-ver" value={f.verified} onChange={(e) => update('verified', e.target.value)}>
            <option value="">All</option>
            <option value="true">SafeVenue verified only</option>
          </select>
        </div>
      </form>
      <Async result={result} loadingLabel="Loading vendors…">
        {(data) => data.items.length === 0 ? <Empty title="No vendors match these filters" /> : (
          <>
            <div className="grid grid-3">{data.items.map((v) => <VendorCard key={v.id} vendor={v} />)}</div>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => update('page', String(p))} />
          </>
        )}
      </Async>
    </div>
  );
}
