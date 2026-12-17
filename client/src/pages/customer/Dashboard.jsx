import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../../lib/useFetch.js';
import { useAuth } from '../../lib/auth.jsx';
import { Async, Empty } from '../../components/States.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { SLOT_SHORT, fmtDate, inr } from '../../lib/format.js';

const TABS = [
  ['all', 'All'], ['pending', 'Pending'], ['accepted', 'Accepted'], ['completed', 'Completed'], ['closed', 'Rejected / cancelled'],
];

export default function CustomerDashboard() {
  const { user } = useAuth();
  const result = useFetch('/bookings/mine');
  const [tab, setTab] = useState('all');

  return (
    <div className="container section">
      <h1>Hi {user.name.split(' ')[0]}, here are your bookings</h1>
      <div className="tabs" role="tablist" aria-label="Filter bookings">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      <Async result={result} loadingLabel="Loading your bookings…">
        {(data) => {
          const items = data.items.filter((b) => tab === 'all' || b.status === tab
            || (tab === 'closed' && ['rejected', 'cancelled'].includes(b.status)));
          if (!data.items.length) {
            return <Empty title="No bookings yet">Find a place for your next celebration. <Link to="/venues">Browse venues</Link></Empty>;
          }
          if (!items.length) return <Empty title="Nothing in this tab" />;
          return (
            <ul className="booking-list">
              {items.map((b) => (
                <li key={b.id} className="card booking-item">
                  <div>
                    <h2 className="h3"><Link to={`/bookings/${b.id}`}>{b.venue.name}</Link></h2>
                    <p className="muted">{b.venue.city} · {b.eventType?.name}</p>
                    <p>{fmtDate(b.eventDate)}, {SLOT_SHORT[b.slot]} · {b.guestCount} guests · est. {inr(b.estimatedTotal)}</p>
                    {b.statusReason && <p className="small muted">Reason: {b.statusReason}</p>}
                  </div>
                  <div className="booking-item-side">
                    <StatusBadge status={b.status} />
                    {b.status === 'completed' && !b.hasReview && <span className="small">Ready for your review</span>}
                    {b.paid > 0 && <span className="small muted">Advance paid {inr(b.paid)}</span>}
                    <Link to={`/bookings/${b.id}`} className="btn btn-outline btn-sm">View details</Link>
                  </div>
                </li>
              ))}
            </ul>
          );
        }}
      </Async>
    </div>
  );
}
