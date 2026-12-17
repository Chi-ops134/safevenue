import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../lib/auth.jsx';
import { errorMessage } from '../lib/api.js';
import { Field } from '../components/Field.jsx';
import { Alert } from '../components/States.jsx';

const DEMO = [
  ['Customer', 'customer@safevenue.test', 'Customer@123'],
  ['Venue owner', 'owner@safevenue.test', 'Owner@123'],
  ['Admin', 'admin@safevenue.test', 'Admin@123'],
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [f, setF] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const user = await login(f.email, f.password);
      navigate(location.state?.from || homeFor(user.role), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container section auth-page">
      <div className="card auth-card">
        <h1>Log in</h1>
        <form onSubmit={submit} noValidate>
          <Alert kind="error">{error}</Alert>
          <Field label="Email" type="email" autoComplete="email" required value={f.email}
            onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Field label="Password" type="password" autoComplete="current-password" required value={f.password}
            onChange={(e) => setF({ ...f, password: e.target.value })} />
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        </form>
        <p className="small">New here? <Link to="/register">Create an account</Link></p>
        <details className="demo-box">
          <summary>Demo accounts</summary>
          <ul>
            {DEMO.map(([role, email, pw]) => (
              <li key={email}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setF({ email, password: pw })}>
                  Use {role}
                </button>
                <code>{email}</code>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
