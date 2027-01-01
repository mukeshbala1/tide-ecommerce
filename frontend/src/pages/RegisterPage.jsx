import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, User, Waves } from 'lucide-react';
import { Button, Card, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function RegisterPage() {
  useDocumentTitle('Create Account');
  const navigate = useNavigate();
  const { register } = useAuth();
  const toast = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (name.trim().length < 2) {
      next.name = 'Please enter your full name (at least 2 characters).';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      next.password = 'Password must include both letters and numbers.';
    }
    if (confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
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
      // Strictly creates a standard 'user' account — no role field exposed or sent
      const user = await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      toast.success('Account created', `Welcome to TIDE, ${user.name}.`);
      navigate('/products', { replace: true });
    } catch (err) {
      setFormError(err?.message || 'Unable to create your account. Please try again.');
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
          <h1 className="font-display text-page text-tide-text">Create your account</h1>
          <p className="text-supporting text-tide-muted mt-2">
            Join TIDE to save favourites and manage future orders.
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
              label="Full Name"
              autoComplete="name"
              placeholder="Aarav Mehta"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
              }}
              leftIcon={<User className="h-4 w-4" />}
              error={errors.name}
              disabled={submitting}
              required
            />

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
              autoComplete="new-password"
              placeholder="At least 8 chars with letters & numbers"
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

            <Input
              label="Confirm Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (errors.confirmPassword) {
                  setErrors((p) => ({ ...p, confirmPassword: undefined }));
                }
              }}
              leftIcon={<Lock className="h-4 w-4" />}
              error={errors.confirmPassword}
              disabled={submitting}
              required
            />

            <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full mt-2">
              Create Account
            </Button>
          </form>

          <p className="text-supporting text-tide-muted text-center mt-6 pt-6 border-t border-tide-border">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-tide-secondary hover:text-tide-accent-hover transition-colors"
            >
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
