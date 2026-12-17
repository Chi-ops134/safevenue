import { Link } from 'react-router-dom';
import SearchBar from '../components/SearchBar.jsx';
import VenueCard from '../components/VenueCard.jsx';
import HeroCanvas from '../components/three/HeroCanvas.jsx';
import { Async, Empty } from '../components/States.jsx';
import { useFetch } from '../lib/useFetch.js';
import { useMeta } from '../lib/meta.jsx';
import { useReveal } from '../lib/useReveal.js';

const OCCASIONS = [
  { slug: 'wedding', name: 'Weddings', icon: '💍', blurb: 'Lawns, banquets and mandaps for 50 to 800 guests', tone: 'rose' },
  { slug: 'birthday', name: 'Birthdays', icon: '🎂', blurb: 'Rooftops and lounges for every milestone', tone: 'amber' },
  { slug: 'kitty-party', name: 'Kitty parties', icon: '🫖', blurb: 'Per-head packages with housie set up', tone: 'teal', to: '/kitty-party' },
  { slug: 'corporate', name: 'Corporate', icon: '💼', blurb: 'Offsites, launches and town halls', tone: 'indigo' },
];

const STEPS = [
  { n: '01', title: 'Search real dates', text: 'Every listing shows the morning, afternoon and evening slots the venue has actually opened.' },
  { n: '02', title: 'Check the safety record', text: 'See which checks were verified, how, and on what date, and which are only the venue’s claim.' },
  { n: '03', title: 'Request, then confirm', text: 'The venue accepts or declines with a reason. Contact details are shared only after acceptance.' },
];

const SAMPLE_CHECKS = [
  { label: 'CCTV coverage', status: 'verified', note: 'On-site visit · 9 Nov 2026' },
  { label: 'Security guard on duty', status: 'verified', note: 'Document review · 2 Oct 2026' },
  { label: 'Female staff available', status: 'claimed', note: 'Claimed by venue, not yet verified' },
  { label: 'First-aid kit', status: 'unknown', note: 'Not provided by venue' },
];

export default function Home() {
  const { meta } = useMeta();
  const featured = useFetch('/venues', { featured: 'true', limit: 6, sort: 'rating' });
  useReveal([featured.data]);
  const stats = meta?.stats;

  return (
    <>
      <section className="hero3d">
        <HeroCanvas />
        <div className="hero3d-shade" aria-hidden="true" />
        <div className="container hero3d-content">
          <p className="eyebrow"><span className="pulse-dot" aria-hidden="true" /> Venues with dated, sourced safety checks</p>
          <h1 className="display">
            Celebrate somewhere
            <span className="display-accent"> you can trust.</span>
          </h1>
          <p className="lead">
            Weddings, birthdays, kitty parties and corporate events. Real availability, honest prices per head,
            and a safety checklist that tells you who checked what, and when.
          </p>
          <SearchBar />
          {stats && (
            <dl className="hero-stats">
              <div><dt>Venues listed</dt><dd>{stats.venues}</dd></div>
              <div><dt>Cities</dt><dd>{stats.cities}</dd></div>
              <div><dt>Safety checks verified</dt><dd>{stats.verifiedChecks}</dd></div>
              <div><dt>Reviews from real bookings</dt><dd>{stats.reviews}</dd></div>
            </dl>
          )}
        </div>
        <a href="#occasions" className="scroll-cue" aria-label="Scroll to occasions"><span aria-hidden="true" /></a>
      </section>

      <section id="occasions" className="container section-lg" aria-labelledby="cat-title">
        <div className="section-intro" data-reveal>
          <p className="kicker">Plan by occasion</p>
          <h2 id="cat-title" className="section-title">What are you celebrating?</h2>
        </div>
        <div className="occasion-grid">
          {OCCASIONS.map((o, i) => (
            <Link key={o.slug} to={o.to || `/venues?eventType=${o.slug}`} className={`occasion occasion-${o.tone}`}
              data-reveal style={{ '--delay': `${i * 70}ms` }}>
              <span className="occasion-icon" aria-hidden="true">{o.icon}</span>
              <strong>{o.name}</strong>
              <span>{o.blurb}</span>
              <span className="occasion-arrow" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="container section-lg" aria-labelledby="feat-title">
        <div className="section-intro section-intro-row" data-reveal>
          <div>
            <p className="kicker">Hand-picked</p>
            <h2 id="feat-title" className="section-title">Featured venues</h2>
          </div>
          <Link to="/venues" className="link-arrow">Browse all venues <span aria-hidden="true">→</span></Link>
        </div>
        <Async result={featured} loadingLabel="Loading featured venues…">
          {(data) => (data.items.length === 0
            ? <Empty title="No featured venues yet">Browse <Link to="/venues">all venues</Link> instead.</Empty>
            : (
              <div className="grid grid-3">
                {data.items.map((v, i) => (
                  <div key={v.id} data-reveal style={{ '--delay': `${(i % 3) * 80}ms` }}><VenueCard venue={v} /></div>
                ))}
              </div>
            ))}
        </Async>
      </section>

      <section className="how" aria-labelledby="how-title">
        <div className="container section-lg">
          <div className="section-intro" data-reveal>
            <p className="kicker">How it works</p>
            <h2 id="how-title" className="section-title">Book in three calm steps</h2>
          </div>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.n} className="step" data-reveal style={{ '--delay': `${i * 90}ms` }}>
                <span className="step-n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container section-lg promise-split" aria-labelledby="promise-title">
        <div data-reveal>
          <p className="kicker">Our safety promise</p>
          <h2 id="promise-title" className="section-title">No badge without a source.</h2>
          <p className="lead-dark">
            Venues tell us what they offer. Our team verifies it by site visit, document review or a live video walkthrough,
            and every verified badge shows the date and the evidence. Anything unchecked is labelled as the venue’s claim.
          </p>
          <ul className="promise-points">
            <li>Venues can never verify their own checks</li>
            <li>Verifications older than a year are flagged</li>
            <li>Phone numbers stay private until a booking is accepted</li>
            <li>Reviews only from completed bookings</li>
          </ul>
          <Link to="/safety" className="btn btn-primary">How verification works</Link>
        </div>
        <figure className="sample-card" data-reveal style={{ '--delay': '120ms' }}>
          <figcaption><span>Example checklist</span><span className="safety-score">2 of 4 verified</span></figcaption>
          <ul>
            {SAMPLE_CHECKS.map((c) => (
              <li key={c.label} className={`sample-${c.status}`}>
                <span className="sample-icon" aria-hidden="true">{{ verified: '✔', claimed: '!', unknown: '?' }[c.status]}</span>
                <span><strong>{c.label}</strong><small>{c.note}</small></span>
              </li>
            ))}
          </ul>
          <p className="disclaimer">Safety information is provided by the venue and verified on the date shown. It is not a guarantee.</p>
        </figure>
      </section>

      <section className="container section-lg">
        <div className="cta-band" data-reveal>
          <div>
            <h2>Own a venue?</h2>
            <p>List it for free, open your dates, and get booking requests from guests who already know what you offer.</p>
          </div>
          <Link to="/register" className="btn btn-light btn-lg">List your venue</Link>
        </div>
      </section>
    </>
  );
}
