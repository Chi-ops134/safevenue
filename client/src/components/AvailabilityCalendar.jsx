import { useMemo, useState } from 'react';
import { SLOT_SHORT, fmtDate, todayIso } from '../lib/format.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n) => String(n).padStart(2, '0');

export function monthRange(year, month) {
  const last = new Date(year, month + 1, 0).getDate();
  return { from: `${year}-${pad(month + 1)}-01`, to: `${year}-${pad(month + 1)}-${pad(last)}` };
}

// Month calendar showing each day's slots. Open slots are selectable; booked/blocked are shown as unavailable.
export default function AvailabilityCalendar({ year, month, onMonthChange, slots, selected, onSelect, renderSlotAction }) {
  const [focusDate, setFocusDate] = useState(selected?.date || null);
  const byDate = useMemo(() => {
    const map = {};
    for (const s of slots) (map[s.date] ||= []).push(s);
    return map;
  }, [slots]);

  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = todayIso();
  const title = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const now = new Date();
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
  const daySlots = focusDate ? byDate[focusDate] || [] : [];

  return (
    <div className="calendar">
      <div className="calendar-head">
        <button type="button" className="btn btn-ghost btn-sm" disabled={isCurrentMonth && !renderSlotAction}
          onClick={() => onMonthChange(-1)} aria-label="Previous month">‹</button>
        <h3 aria-live="polite">{title}</h3>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onMonthChange(1)} aria-label="Next month">›</button>
      </div>
      <div className="calendar-legend" aria-hidden="true">
        <span><i className="dot dot-open" /> Open</span>
        <span><i className="dot dot-booked" /> Booked</span>
        <span><i className="dot dot-blocked" /> Unavailable</span>
      </div>
      <div className="calendar-grid" role="group" aria-label={`Availability for ${title}`}>
        {WEEKDAYS.map((d) => <div key={d} className="calendar-wd" aria-hidden="true">{d}</div>)}
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} className="calendar-cell empty" />;
          const iso = `${year}-${pad(month + 1)}-${pad(day)}`;
          const list = byDate[iso] || [];
          const openCount = list.filter((s) => s.status === 'open').length;
          const past = iso < today;
          const label = `${fmtDate(iso)}: ${list.length ? `${openCount} of ${list.length} slots open` : 'no slots'}`;
          return (
            <button
              key={iso} type="button"
              className={`calendar-cell ${focusDate === iso ? 'focused' : ''} ${past ? 'past' : ''} ${openCount ? 'has-open' : ''}`}
              aria-label={label} aria-pressed={focusDate === iso}
              disabled={past && !renderSlotAction}
              onClick={() => setFocusDate(iso)}
            >
              <span className="calendar-day">{day}</span>
              <span className="calendar-dots" aria-hidden="true">
                {list.map((s) => <i key={s.slot} className={`dot dot-${s.status}`} />)}
              </span>
            </button>
          );
        })}
      </div>
      <div className="calendar-day-detail" aria-live="polite">
        {!focusDate && <p className="muted">Choose a date to see its slots.</p>}
        {focusDate && (
          <>
            <h4>{fmtDate(focusDate)}</h4>
            {daySlots.length === 0 && <p className="muted">No slots have been opened for this date.</p>}
            <ul className="slot-list">
              {daySlots.map((s) => {
                const isSel = selected?.date === s.date && selected?.slot === s.slot;
                return (
                  <li key={s.slot} className={`slot slot-${s.status}`}>
                    <span>{SLOT_SHORT[s.slot]}</span>
                    {renderSlotAction ? renderSlotAction(s) : s.status === 'open' ? (
                      <button type="button" className={`btn btn-sm ${isSel ? 'btn-primary' : 'btn-outline'}`}
                        aria-pressed={isSel} onClick={() => onSelect?.(s)}>
                        {isSel ? 'Selected' : 'Select'}
                      </button>
                    ) : (
                      <span className="muted">{s.status === 'booked' ? 'Booked' : 'Unavailable'}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
