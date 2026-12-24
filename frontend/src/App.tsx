import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { SocketProvider } from './socket';
import { Header } from './components/Header';
import { FeedPage } from './pages/FeedPage';
import { LoginPage } from './pages/LoginPage';
import { MessagesPage } from './pages/MessagesPage';
import { PostPage } from './pages/PostPage';
import { ProfilePage } from './pages/ProfilePage';
import { SignupPage } from './pages/SignupPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function Booting() {
  return (
    <div className="boot">
      <span className="boot-mark" aria-hidden="true" />
      <p>Opening Midad</p>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Booting />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <Booting />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function NotFoundPage() {
  return (
    <div className="shell page narrow">
      <p className="eyebrow">404</p>
      <h1 className="page-title">That page does not exist</h1>
      <p className="hero-copy">The link may be old, or the post was removed.</p>
      <Link className="button button-primary" to="/">
        Back to the feed
      </Link>
    </div>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <span>Midad</span>
        <span className="footer-dot" aria-hidden="true" />
        <span>React, Express, MongoDB</span>
      </div>
    </footer>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
          <ScrollToTop />
          <Header />
          <main className="site-main">
            <Routes>
              <Route
                path="/"
                element={
                  <RequireAuth>
                    <FeedPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/post/:postId"
                element={
                  <RequireAuth>
                    <PostPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/u/:userId"
                element={
                  <RequireAuth>
                    <ProfilePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/messages"
                element={
                  <RequireAuth>
                    <MessagesPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/messages/:userId"
                element={
                  <RequireAuth>
                    <MessagesPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/login"
                element={
                  <GuestOnly>
                    <LoginPage />
                  </GuestOnly>
                }
              />
              <Route
                path="/signup"
                element={
                  <GuestOnly>
                    <SignupPage />
                  </GuestOnly>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          <Footer />
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
