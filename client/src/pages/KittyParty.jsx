import { Link } from 'react-router-dom';
import { useMeta } from '../lib/meta.jsx';
import { useFetch } from '../lib/useFetch.js';
import VenueCard from '../components/VenueCard.jsx';
import { Async, Empty, Loading, ErrorState } from '../components/States.jsx';
import { inr } from '../lib/format.js';

export default function KittyParty() {
  const { meta, loading, error, reload } = useMeta();
  const venues = useFetch('/venues', { eventType: 'kitty-party', limit: 6, sort: 'rating' });
  return (
    <>
      <section className="hero hero-kitty">
        <div className="container">
          <h1>Kitty parties, sorted.</h1>
          <p className="lead">Simple per-head packages, housie and games, and venues that show their safety checks up front.</p>
          <a href="#packages" className="btn btn-light">See packages</a>
        </div>
      </section>

      <section id="packages" className="container section" aria-labelledby="pkg-title">
        <h2 id="pkg-title">Per-head packages</h2>
        <p className="muted">Indicative prices. The final price depends on the venue you choose.</p>
        {loading && <Loading />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {meta && (
          <div className="grid grid-3">
            {meta.kittyPackages.map((p, i) => (
              <article key={p.code} className={`card package ${i === 1 ? 'package-popular' : ''}`}>
                {i === 1 && <span className="tag tag-featured">Most popular</span>}
                <h3>{p.name}</h3>
                <p className="price">{inr(p.price_per_head)} <span className="muted small">per head</span></p>
                <p className="small muted">Minimum {p.min_guests} guests</p>
                <ul className="tick-list">{p.includes.map((x) => <li key={x}>{x}</li>)}</ul>
                <Link to="/venues?eventType=kitty-party" className="btn btn-outline btn-block">Find a venue</Link>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="container section" aria-labelledby="addons-title">
        <h2 id="addons-title">Add-ons</h2>
        {meta && (
          <ul className="addon-grid">
            {meta.addOns.map((a) => (
              <li key={a.code} className="card addon">
                <strong>{a.name}</strong>
                <span>{inr(a.price)} {a.unit === 'per_head' ? 'per head' : 'per event'}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">Add-ons are picked when you request a booking. Prefer your own vendor? <Link to="/vendors">Browse vendors</Link>.</p>
      </section>

      <section className="container section" aria-labelledby="kv-title">
        <div className="section-head">
          <h2 id="kv-title">Venues for kitty parties</h2>
          <Link to="/venues?eventType=kitty-party">See all →</Link>
        </div>
        <Async result={venues}>
          {(data) => data.items.length === 0
            ? <Empty title="No kitty party venues yet" />
            : <div className="grid grid-3">{data.items.map((v) => <VenueCard key={v.id} venue={v} />)}</div>}
        </Async>
      </section>
    </>
  );
}
