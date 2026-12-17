const LABELS = {
  pending: 'Pending', accepted: 'Accepted', rejected: 'Rejected', completed: 'Completed', cancelled: 'Cancelled',
  approved: 'Approved', open: 'Open', resolved: 'Resolved', booked: 'Booked', blocked: 'Blocked',
};
export default function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{LABELS[status] || status}</span>;
}
