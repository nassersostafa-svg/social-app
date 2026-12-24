import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { Avatar } from './Avatar';

export function Header() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          Midad
        </Link>

        {user ? (
          <nav className="header-nav" aria-label="Main">
            <NavLink to="/" end className="nav-link">
              Feed
            </NavLink>
            <NavLink to="/messages" className="nav-link">
              Messages
            </NavLink>
          </nav>
        ) : null}

        <div className="header-right">
          {user ? (
            <div className="menu" ref={menuRef}>
              <button
                type="button"
                className="avatar-button"
                onClick={() => setOpen((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label="Account menu"
              >
                <Avatar user={user} size={34} />
              </button>
              {open ? (
                <div className="menu-panel" role="menu">
                  <div className="menu-identity">
                    <strong>
                      {user.firstName} {user.lastName}
                    </strong>
                    <span>{user.email}</span>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => {
                      setOpen(false);
                      navigate(`/u/${user._id}`);
                    }}
                  >
                    Your profile
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => {
                      setOpen(false);
                      signOut();
                      navigate('/login');
                    }}
                  >
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="header-auth">
              <Link to="/login" className="nav-link">
                Sign in
              </Link>
              <Link to="/signup" className="button button-primary button-small">
                Create account
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
