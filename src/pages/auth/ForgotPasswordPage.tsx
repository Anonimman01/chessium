import React, {useState} from 'react';
import {AlertCircle, ArrowLeft, CheckCircle2, Mail} from 'lucide-react';
import {Link} from 'react-router-dom';
import {ChessiumLogoIcon} from '../../components/Icons';
import {Button, Card, Input} from '../../components/ui';
import {useAuth} from '../../contexts/AuthContext';
import {validateEmail} from '../../lib/supabase/authValidation';

export const ForgotPasswordPage: React.FC = () => {
  const {isConfigured, resetPassword} = useAuth();

  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setFieldError(emailErr);
      return;
    }

    setFieldError(undefined);
    setSubmitting(true);
    const result = await resetPassword(email);
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.error ?? 'Не удалось отправить письмо восстановления.');
      return;
    }

    setSentEmail(email.trim().toLowerCase());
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
            Восстановление пароля
          </h1>
          <p className="text-[13px] text-text-secondary">
            Укажите email от аккаунта, и мы отправим ссылку для сброса пароля.
          </p>
        </div>

        <Card as="section" padding="lg" className="space-y-4">
          {!isConfigured && (
            <div
              role="status"
              className="rounded-subcard bg-elevated border border-border-strong px-3.5 py-2.5 text-[12.5px] text-text-secondary leading-relaxed"
            >
              Подключение к серверу аккаунтов не настроено в этом окружении.
            </div>
          )}

          {sentEmail ? (
            <div className="space-y-4 py-1">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-subcard bg-success-surface border border-border-success px-3.5 py-3 text-[13px] text-success-text leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                <div>
                  <p className="font-semibold">Письмо отправлено</p>
                  <p className="mt-1 text-text-secondary">
                    Если аккаунт с адресом{' '}
                    <span className="font-mono text-text-primary">{sentEmail}</span>{' '}
                    существует, на него отправлена ссылка для установки нового пароля.
                  </p>
                </div>
              </div>

              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => setSentEmail(null)}
              >
                Отправить на другой адрес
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

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  label="Email"
                  placeholder="player@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={fieldError}
                  disabled={submitting}
                  leftIcon={<Mail className="w-4 h-4" strokeWidth={1.75} />}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={submitting}
                  disabled={!isConfigured}
                >
                  Отправить ссылку
                </Button>
              </form>
            </>
          )}

          <div className="pt-3 border-t border-border-divider flex items-center justify-between text-[12.5px] text-text-secondary">
            <span>Вспомнили пароль?</span>
            <Link
              to="/login"
              className="font-semibold text-accent-text hover:underline rounded-sm focus-ring"
            >
              Вернуться ко входу
            </Link>
          </div>
        </Card>

        <div className="text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted hover:text-text-primary transition-colors rounded-sm focus-ring"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Вернуться на главную</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
