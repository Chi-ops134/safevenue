import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../lib/auth.jsx';
import { IS_PREVIEW } from '../lib/api.js';

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const close = () => setOpen(false);

  return (
    <>
      {IS_PREVIEW && (
        <div className="preview-bar" role="note">
          Preview: browse freely. Sign-in, booking and dashboards work in the full app (<code>npm run dev</code>).
        </div>
      )}
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand" onClick={close}>
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="28" height="28" />
            <span>SafeVenue</span>
          </Link>
          <button
            type="button" className="menu-toggle" aria-expanded={open} aria-controls="main-nav"
            onClick={() => setOpen((o) => !o)}
          >
            <span className="sr-only">Menu</span>
            <span aria-hidden="true">{open ? '✕' : '☰'}</span>
          </button>
          <nav id="main-nav" className={`main-nav ${open ? 'open' : ''}`} aria-label="Main">
            <NavLink to="/venues" onClick={close}>Venues</NavLink>
            <NavLink to="/kitty-party" onClick={close}>Kitty parties</NavLink>
            <NavLink to="/vendors" onClick={close}>Vendors</NavLink>
            <NavLink to="/safety" onClick={close}>Our safety promise</NavLink>
            {user ? (
              <>
                <NavLink to={homeFor(user.role)} onClick={close}>
                  {user.role === 'admin' ? 'Admin' : user.role === 'owner' ? 'My venues' : 'My bookings'}
                </NavLink>
                <button type="button" className="btn btn-ghost btn-sm"
                  onClick={() => { logout(); close(); navigate('/'); }}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" onClick={close}>Log in</NavLink>
                <Link to="/register" className="btn btn-primary btn-sm" onClick={close}>Sign up</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <strong>SafeVenue</strong>
            <p>Find venues with honest, dated safety information.</p>
          </div>
          <p className="small">
            Safety information is provided by the venue and verified on the date shown. It is not a guarantee.
            Payments on this site are a demo (mock) flow. No real money is charged.
          </p>
        </div>
      </footer>
    </>
  );
}
