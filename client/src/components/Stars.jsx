export function Stars({ value, count }) {
  const full = Math.round(value);
  return (
    <span className="stars" aria-label={`Rated ${value} out of 5${count !== undefined ? ` from ${count} reviews` : ''}`}>
      <span aria-hidden="true">{'★'.repeat(full)}{'☆'.repeat(5 - full)}</span>
      <span className="muted"> {value}{count !== undefined ? ` (${count})` : ''}</span>
    </span>
  );
}
