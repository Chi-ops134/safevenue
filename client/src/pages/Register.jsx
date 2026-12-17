import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../lib/auth.jsx';
import { errorMessage, fieldErrors } from '../lib/api.js';
import { Field } from '../components/Field.jsx';
import { Alert } from '../components/States.jsx';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', role: 'customer' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(''); setErrors({});
    try {
      const user = await register(f);
      navigate(homeFor(user.role), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container section auth-page">
      <div className="card auth-card">
        <h1>Create your account</h1>
        <form onSubmit={submit} noValidate>
          <Alert kind="error">{error}</Alert>
          <fieldset className="role-picker">
            <legend>I want to</legend>
            <label className="radio-card">
              <input type="radio" name="role" value="customer" checked={f.role === 'customer'} onChange={set('role')} />
              <span><strong>Book venues</strong><small>Plan an event</small></span>
            </label>
            <label className="radio-card">
              <input type="radio" name="role" value="owner" checked={f.role === 'owner'} onChange={set('role')} />
              <span><strong>List my venue</strong><small>Take bookings</small></span>
            </label>
          </fieldset>
          <Field label="Full name" autoComplete="name" required value={f.name} onChange={set('name')} error={errors.name} />
          <Field label="Email" type="email" autoComplete="email" required value={f.email} onChange={set('email')} error={errors.email} />
          <Field label="Phone (optional)" type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} error={errors.phone}
            hint="Only shared with a venue after it accepts your booking." />
          <Field label="Password" type="password" autoComplete="new-password" required minLength={8} value={f.password}
            onChange={set('password')} error={errors.password} hint="At least 8 characters." />
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        </form>
        <p className="small">Already have an account? <Link to="/login">Log in</Link></p>
      </div>
    </div>
  );
}
