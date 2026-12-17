import { Link } from 'react-router-dom';
export default function NotFound() {
  return (
    <div className="container section narrow">
      <h1>Page not found</h1>
      <p>That page does not exist. <Link to="/">Go to the homepage</Link>.</p>
    </div>
  );
}
