import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, Waves } from 'lucide-react';
import { Button, Card, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function LoginPage() {
  useDocumentTitle('Sign In');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!password) {
      next.password = 'Password is required.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    if (!validate() || submitting) return;

    setSubmitting(true);
    try {
      const user = await login({ email: email.trim().toLowerCase(), password });
      toast.success('Welcome back', `Signed in as ${user.name}.`);

      const nextParam = searchParams.get('next');
      if (nextParam && nextParam.startsWith('/')) {
        navigate(nextParam, { replace: true });
      } else if (user.role === 'admin') {
        navigate('/admin', { replace: true });
      } else if (user.role === 'sales') {
        navigate('/sales', { replace: true });
      } else {
        navigate('/products', { replace: true });
      }
    } catch (err) {
      setFormError(err?.message || 'Unable to sign in. Please verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="tide-container py-12 lg:py-20">
      <div className="max-w-md mx-auto">
        <div className="text-center mb-8">
          <div className="h-12 w-12 rounded-xl bg-tide-secondary text-tide-accent inline-flex items-center justify-center mb-4">
            <Waves className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-page text-tide-text">Sign in to TIDE</h1>
          <p className="text-supporting text-tide-muted mt-2">
            Access your profile and role-authorized workspace.
          </p>
        </div>

        <Card className="p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
            {formError && (
              <div
                role="alert"
                className="p-3 rounded-md bg-tide-danger-soft border border-tide-danger-border text-supporting text-tide-danger font-medium"
              >
                {formError}
              </div>
            )}

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
              }}
              leftIcon={<Mail className="h-4 w-4" />}
              error={errors.email}
              disabled={submitting}
              required
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
              }}
              leftIcon={<Lock className="h-4 w-4" />}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="text-tide-muted hover:text-tide-secondary p-1 rounded-sm"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              error={errors.password}
              disabled={submitting}
              required
            />

            <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full mt-2">
              Sign In
            </Button>
          </form>

          <p className="text-supporting text-tide-muted text-center mt-6 pt-6 border-t border-tide-border">
            New to TIDE?{' '}
            <Link
              to="/register"
              className="font-semibold text-tide-secondary hover:text-tide-accent-hover transition-colors"
            >
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
