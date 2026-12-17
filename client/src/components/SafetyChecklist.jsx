import { fmtDate, METHOD_LABEL } from '../lib/format.js';

const STATUS = {
  verified: { icon: '✔', label: 'Verified', cls: 'verified' },
  claimed: { icon: '!', label: 'Claimed by venue', cls: 'claimed' },
  not_available: { icon: '✕', label: 'Not available', cls: 'na' },
  not_provided: { icon: '?', label: 'Not provided', cls: 'unknown' },
};

// Every row shows its status AND where that status comes from, with dates. No unsourced badges.
export default function SafetyChecklist({ safety, compact = false }) {
  const verified = safety.checks.filter((c) => c.status === 'verified').length;
  return (
    <section className="safety" aria-labelledby="safety-title">
      <div className="safety-head">
        <h2 id="safety-title">Safety checklist</h2>
        <span className="safety-score">{verified} of {safety.checks.length} verified</span>
      </div>
      <p className="disclaimer" role="note"><strong>Please note:</strong> {safety.disclaimer}</p>
      <ul className="safety-list">
        {safety.checks.map((c) => {
          const s = STATUS[c.status];
          return (
            <li key={c.type} className={`safety-item safety-${s.cls}`}>
              <span className="safety-icon" aria-hidden="true">{s.icon}</span>
              <div className="safety-body">
                <div className="safety-row">
                  <strong>{c.label}</strong>
                  <span className={`badge badge-safety-${s.cls}`}>{s.label}</span>
                </div>
                <p className="safety-source"><span className="sr-only">Source: </span>{c.source}</p>
                {!compact && c.status === 'verified' && (
                  <dl className="safety-meta">
                    <div><dt>Last verified</dt><dd>{fmtDate(c.verifiedAt)}{c.stale && <span className="stale"> (over a year ago, may be out of date)</span>}</dd></div>
                    <div><dt>Method</dt><dd>{METHOD_LABEL[c.verificationMethod]}</dd></div>
                    <div><dt>Evidence</dt><dd>{c.evidenceNote}</dd></div>
                  </dl>
                )}
                {!compact && c.status !== 'verified' && c.status !== 'not_provided' && (
                  <p className="safety-note muted">
                    Venue's note: {c.ownerNote || 'none'}{c.claimedAt ? ` · stated ${fmtDate(c.claimedAt)}` : ''}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
