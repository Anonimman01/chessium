import React, {useEffect, useState} from 'react';
import {AlertCircle, ArrowLeft, Eye, EyeOff, Lock, Mail} from 'lucide-react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {ChessiumLogoIcon} from '../../components/Icons';
import {Button, Card, Input} from '../../components/ui';
import {useAuth} from '../../contexts/AuthContext';
import {validateEmail} from '../../lib/supabase/authValidation';
import {GoogleOAuthButton} from './GoogleOAuthButton';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {authStatus, isConfigured, signIn} = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{email?: string; password?: string}>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirectTo =
    (location.state as {from?: string; notice?: string} | null)?.from ?? '/profile';
  const stateNotice =
    (location.state as {notice?: string} | null)?.notice ?? null;

  useEffect(() => {
    if (authStatus === 'authenticated') {
      navigate(redirectTo, {replace: true});
    }
  }, [authStatus, navigate, redirectTo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const errors: {email?: string; password?: string} = {};
    const emailError = validateEmail(email);
    if (emailError) errors.email = emailError;
    if (!password) errors.password = 'Введите пароль';

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const result = await signIn({email, password});
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.error ?? 'Не удалось выполнить вход.');
      return;
    }

    navigate(redirectTo, {replace: true});
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center py-6">
      <div className="w-full max-w-[420px] space-y-4">
        <div className="flex flex-col items-center text-center space-y-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 rounded-control px-2 py-1 focus-ring"
          >
            <ChessiumLogoIcon className="w-8 h-8" />
            <span className="text-[20px] font-bold tracking-[-0.025em] text-white">
              Chessium
            </span>
          </Link>
          <h1 className="text-[22px] font-semibold tracking-tight text-text-primary">
            Вход в аккаунт
          </h1>
          <p className="text-[13px] text-text-secondary">
            Войдите, чтобы использовать профиль игрока Chessium.
          </p>
        </div>

        <Card as="section" padding="lg" className="space-y-4">
          {!isConfigured && (
            <div
              role="status"
              className="rounded-subcard bg-elevated border border-border-strong px-3.5 py-2.5 text-[12.5px] text-text-secondary leading-relaxed"
            >
              Подключение к серверу аккаунтов не настроено в этом окружении. Вы можете продолжить игру в локальном режиме.
            </div>
          )}

          {stateNotice && (
            <div
              role="status"
              className="rounded-subcard bg-success-surface border border-border-success px-3.5 py-2.5 text-[12.5px] text-success-text leading-relaxed"
            >
              {stateNotice}
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-[12.5px] text-[#f08b8b] leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              label="Email"
              placeholder="player@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              disabled={submitting}
              leftIcon={<Mail className="w-4 h-4" strokeWidth={1.75} />}
            />

            <div className="space-y-1.5">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                label="Пароль"
                placeholder="Введите пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                disabled={submitting}
                leftIcon={<Lock className="w-4 h-4" strokeWidth={1.75} />}
                rightAction={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    className="w-7 h-7 rounded-sm flex items-center justify-center text-text-muted hover:text-text-primary cursor-pointer focus-ring"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                }
              />

              <div className="flex justify-end">
                <Link
                  to="/forgot-password"
                  className="text-[12px] font-medium text-accent-text hover:underline rounded-sm focus-ring"
                >
                  Забыли пароль?
                </Link>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!isConfigured}
            >
              Войти
            </Button>
          </form>

          <GoogleOAuthButton
            redirectTo={redirectTo}
            disabled={!isConfigured || submitting}
            onError={setSubmitError}
          />

          <div className="pt-3 border-t border-border-divider flex flex-col sm:flex-row items-center justify-between gap-2 text-[12.5px] text-text-secondary">
            <span>Нет аккаунта?</span>
            <Link
              to="/register"
              state={location.state}
              className="font-semibold text-accent-text hover:underline rounded-sm focus-ring"
            >
              Зарегистрироваться
            </Link>
          </div>
        </Card>

        <div className="text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-text-primary transition-colors rounded-sm focus-ring"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Вернуться на главную (без входа)</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
