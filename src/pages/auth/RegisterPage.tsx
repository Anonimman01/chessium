import React, {useEffect, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {ChessiumLogoIcon} from '../../components/Icons';
import {Button, Card, Input} from '../../components/ui';
import {useAuth} from '../../contexts/AuthContext';
import {
  validateSignUpInput,
  type SignUpValidationErrors,
} from '../../lib/supabase/authValidation';
import {GoogleOAuthButton} from './GoogleOAuthButton';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {authStatus, isConfigured, signUp} = useAuth();

  const redirectTo =
    (location.state as {from?: string} | null)?.from ?? '/profile';

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SignUpValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      navigate(redirectTo, {replace: true});
    }
  }, [authStatus, navigate, redirectTo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const check = validateSignUpInput({
      email,
      username,
      displayName,
      password,
      passwordConfirmation,
    });

    if (!check.ok) {
      setFieldErrors(check.errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const result = await signUp({
      email,
      username,
      displayName,
      password,
      passwordConfirmation,
    });
    setSubmitting(false);

    if (!result.ok) {
      if (result.fieldErrors) {
        setFieldErrors(result.fieldErrors);
      }
      setSubmitError(result.error ?? 'Не удалось создать аккаунт.');
      return;
    }

    if (result.requiresEmailConfirmation) {
      setConfirmationSentTo(check.normalized.email);
      return;
    }

    navigate(redirectTo, {replace: true});
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center py-6">
      <div className="w-full max-w-[440px] space-y-4">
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
            Регистрация аккаунта
          </h1>
          <p className="text-[13px] text-text-secondary">
            Создайте личный профиль игрока Chessium.
          </p>
        </div>

        <Card as="section" padding="lg" className="space-y-4">
          {!isConfigured && (
            <div
              role="status"
              className="rounded-subcard bg-elevated border border-border-strong px-3.5 py-2.5 text-[12.5px] text-text-secondary leading-relaxed"
            >
              Подключение к серверу аккаунтов не настроено в этом окружении. Вы можете продолжить игру локально без регистрации.
            </div>
          )}

          {confirmationSentTo ? (
            <div className="space-y-4 py-2">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-subcard bg-success-surface border border-border-success px-3.5 py-3 text-[13px] text-success-text leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                <div>
                  <p className="font-semibold">Подтвердите email</p>
                  <p className="mt-1 text-text-secondary">
                    Мы отправили письмо со ссылкой подтверждения на адрес{' '}
                    <span className="font-mono text-text-primary">{confirmationSentTo}</span>.
                    После подтверждения вы сможете войти в аккаунт.
                  </p>
                </div>
              </div>

              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => navigate('/login', {state: location.state})}
              >
                Перейти ко входу
              </Button>
            </div>
          ) : (
            <>
              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-[12.5px] text-[#f08b8b] leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                <Input
                  id="register-email"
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

                <Input
                  id="register-username"
                  type="text"
                  autoComplete="username"
                  label="Username"
                  placeholder="grand_knight"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  maxLength={20}
                  error={fieldErrors.username}
                  helperText="3–20 символов: латинские буквы, цифры, _ и -"
                  disabled={submitting}
                  leftIcon={<AtSign className="w-4 h-4" strokeWidth={1.75} />}
                />

                <Input
                  id="register-display-name"
                  type="text"
                  autoComplete="name"
                  label="Отображаемое имя"
                  placeholder="Например, Alex"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={32}
                  error={fieldErrors.displayName}
                  helperText="От 2 до 32 символов"
                  disabled={submitting}
                  leftIcon={<User className="w-4 h-4" strokeWidth={1.75} />}
                />

                <Input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  label="Пароль"
                  placeholder="Минимум 8 символов"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={fieldErrors.password}
                  helperText="Минимум 8 символов, хотя бы одна буква и одна цифра"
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

                <Input
                  id="register-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  label="Подтверждение пароля"
                  placeholder="Повторите пароль"
                  value={passwordConfirmation}
                  onChange={(e) => setPasswordConfirmation(e.target.value)}
                  error={fieldErrors.passwordConfirmation}
                  disabled={submitting}
                  leftIcon={<Lock className="w-4 h-4" strokeWidth={1.75} />}
                />

                <div className="pt-1">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={submitting}
                    disabled={!isConfigured}
                  >
                    Создать аккаунт
                  </Button>
                </div>
              </form>

              <GoogleOAuthButton
                redirectTo={redirectTo}
                disabled={!isConfigured || submitting}
                onError={setSubmitError}
              />
            </>
          )}

          <div className="pt-3 border-t border-border-divider flex flex-col sm:flex-row items-center justify-between gap-2 text-[12.5px] text-text-secondary">
            <span>Уже есть аккаунт?</span>
            <Link
              to="/login"
              state={location.state}
              className="font-semibold text-accent-text hover:underline rounded-sm focus-ring"
            >
              Войти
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
