import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {ChessiumLogoIcon} from '../../components/Icons';
import {Button, Card, Input} from '../../components/ui';
import {useAuth} from '../../contexts/AuthContext';
import {
  validatePassword,
  validatePasswordConfirmation,
} from '../../lib/supabase/authValidation';

function parseRecoveryUrlError(search: string, hash: string): string | null {
  const queryParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const errCode = queryParams.get('error_code') ?? hashParams.get('error_code');
  const err = queryParams.get('error') ?? hashParams.get('error');

  if (!err && !errCode) return null;
  if (errCode === 'otp_expired') {
    return 'Срок действия ссылки для сброса пароля истёк. Запросите новую ссылку.';
  }
  return 'Ссылка для сброса пароля недействительна или уже была использована.';
}

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const {search, hash} = useLocation();
  const {authStatus, session, isConfigured, updatePassword} = useAuth();

  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    passwordConfirmation?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [updatedSuccess, setUpdatedSuccess] = useState(false);

  const urlError = useMemo(() => parseRecoveryUrlError(search, hash), [search, hash]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const errors: {password?: string; passwordConfirmation?: string} = {};
    const passwordErr = validatePassword(password, {requireComplexity: true});
    const confirmErr = validatePasswordConfirmation(password, passwordConfirmation);
    if (passwordErr) errors.password = passwordErr;
    if (confirmErr) errors.passwordConfirmation = confirmErr;

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const result = await updatePassword(password);
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.error ?? 'Не удалось обновить пароль.');
      return;
    }

    setUpdatedSuccess(true);
  };

  const hasActiveSession = Boolean(session);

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
            Новый пароль
          </h1>
          <p className="text-[13px] text-text-secondary">
            Установите надёжный пароль для вашего аккаунта Chessium.
          </p>
        </div>

        <Card as="section" padding="lg" className="space-y-4">
          {!isConfigured ? (
            <div
              role="status"
              className="rounded-subcard bg-elevated border border-border-strong px-3.5 py-2.5 text-[12.5px] text-text-secondary leading-relaxed"
            >
              Подключение к серверу аккаунтов не настроено в этом окружении.
            </div>
          ) : updatedSuccess ? (
            <div className="space-y-4 py-1">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-subcard bg-success-surface border border-border-success px-3.5 py-3 text-[13px] text-success-text leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                <div>
                  <p className="font-semibold">Пароль успешно обновлён</p>
                  <p className="mt-1 text-text-secondary">
                    Теперь вы можете продолжить работу с вашим аккаунтом Chessium.
                  </p>
                </div>
              </div>

              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => navigate('/profile', {replace: true})}
              >
                Перейти в профиль
              </Button>
            </div>
          ) : urlError || (authStatus !== 'loading' && !hasActiveSession) ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="flex items-start gap-2 rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-3 text-[12.5px] text-[#f08b8b] leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                <span>
                  {urlError ??
                    'Активная сессия восстановления не найдена. Перейдите по ссылке из письма или запросите новую.'}
                </span>
              </div>

              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => navigate('/forgot-password')}
              >
                Запросить новую ссылку
              </Button>
            </div>
          ) : authStatus === 'loading' ? (
            <div className="py-6 text-center text-[13px] text-text-secondary">
              Проверка ссылки восстановления...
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

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <Input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  label="Новый пароль"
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
                  id="reset-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  label="Подтверждение нового пароля"
                  placeholder="Повторите новый пароль"
                  value={passwordConfirmation}
                  onChange={(e) => setPasswordConfirmation(e.target.value)}
                  error={fieldErrors.passwordConfirmation}
                  disabled={submitting}
                  leftIcon={<Lock className="w-4 h-4" strokeWidth={1.75} />}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={submitting}
                >
                  Сохранить новый пароль
                </Button>
              </form>
            </>
          )}
        </Card>

        <div className="text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-text-primary transition-colors rounded-sm focus-ring"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Ко входу</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
