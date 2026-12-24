import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';

export function SignupPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | undefined>(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const createAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (form.password !== form.confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api.signup({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      const code = result.data.devOtp;
      setDevOtp(code);
      if (code) setOtp(code);
      setStep('code');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not create that account.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.confirmEmail(form.email.trim(), otp.trim());
      await signIn(form.email.trim(), form.password);
      navigate('/', { replace: true });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That code did not work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <Link to="/" className="brand auth-brand">
          <span className="brand-mark" aria-hidden="true" />
          Midad
        </Link>

        {step === 'details' ? (
          <>
            <h1 className="auth-title">Create your account</h1>
            <p className="auth-sub">A quiet place to post, comment and talk.</p>
            <form className="auth-form" onSubmit={createAccount}>
              <div className="field-row">
                <label className="field">
                  <span>First name</span>
                  <input className="input" value={form.firstName} onChange={set('firstName')} required minLength={2} />
                </label>
                <label className="field">
                  <span>Last name</span>
                  <input className="input" value={form.lastName} onChange={set('lastName')} required minLength={2} />
                </label>
              </div>
              <label className="field">
                <span>Email</span>
                <input className="input" type="email" value={form.email} onChange={set('email')} required />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  className="input"
                  type="password"
                  value={form.password}
                  onChange={set('password')}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </label>
              <label className="field">
                <span>Confirm password</span>
                <input
                  className="input"
                  type="password"
                  value={form.confirmPassword}
                  onChange={set('confirmPassword')}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </label>
              {error ? <p className="form-error">{error}</p> : null}
              <button type="submit" className="button button-primary button-full" disabled={busy}>
                {busy ? 'Creating' : 'Create account'}
              </button>
            </form>
            <p className="auth-switch">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </>
        ) : (
          <>
            <h1 className="auth-title">Confirm your email</h1>
            <p className="auth-sub">
              We sent a six digit code to <strong>{form.email}</strong>.
            </p>
            <form className="auth-form" onSubmit={confirm}>
              <label className="field">
                <span>Code</span>
                <input
                  className="input input-code"
                  value={otp}
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  placeholder="000000"
                  required
                />
              </label>
              {devOtp ? (
                <p className="form-note">
                  No mail server is configured here, so the code was returned by the API and filled in for you.
                </p>
              ) : null}
              {error ? <p className="form-error">{error}</p> : null}
              <button type="submit" className="button button-primary button-full" disabled={busy || otp.length !== 6}>
                {busy ? 'Confirming' : 'Confirm and sign in'}
              </button>
            </form>
            <button type="button" className="link-button" onClick={() => setStep('details')}>
              Use a different email
            </button>
          </>
        )}
      </div>
    </div>
  );
}
