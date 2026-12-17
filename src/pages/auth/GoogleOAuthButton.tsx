import React, {useState} from 'react';
import {Button} from '../../components/ui';
import {useAuth} from '../../contexts/AuthContext';

export interface GoogleOAuthButtonProps {
  redirectTo?: string;
  disabled?: boolean;
  onError?: (error: string | null) => void;
}

const GoogleMarkSvg: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.4c-.2 1.3-.9 2.4-2 3.1l3.2 2.5c1.9-1.7 3-4.3 3-7.3 0-.7-.1-1.4-.2-2.2H12z"
    />
    <path
      fill="#34A853"
      d="M12 21c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 .9-3.4.9-2.6 0-4.9-1.8-5.7-4.2l-3.3 2.5C4.6 18.6 8 21 12 21z"
    />
    <path
      fill="#4A90E2"
      d="M6.3 12.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8L3 6.7C2.4 8 2 9.4 2 11s.4 3 1 4.3l3.3-2.5z"
    />
    <path
      fill="#FBBC05"
      d="M12 5.4c1.5 0 2.8.5 3.8 1.5l2.8-2.8C16.9 2.5 14.7 1.6 12 1.6 8 1.6 4.6 4 3 7.3l3.3 2.5C7.1 7.2 9.4 5.4 12 5.4z"
    />
  </svg>
);

export const GoogleOAuthButton: React.FC<GoogleOAuthButtonProps> = ({
  redirectTo = '/profile',
  disabled = false,
  onError,
}) => {
  const {signInWithGoogle} = useAuth();
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    onError?.(null);
    setLoading(true);
    const res = await signInWithGoogle(redirectTo);
    if (!res.ok) {
      setLoading(false);
      onError?.(res.error ?? 'Не удалось начать вход через Google.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative flex items-center py-0.5">
        <span className="flex-1 border-t border-border-divider" aria-hidden="true" />
        <span className="px-3 text-[11.5px] uppercase tracking-wider text-text-muted">
          или
        </span>
        <span className="flex-1 border-t border-border-divider" aria-hidden="true" />
      </div>

      <Button
        type="button"
        variant="secondary"
        size="lg"
        fullWidth
        loading={loading}
        disabled={disabled}
        onClick={() => void handleClick()}
        leftIcon={<GoogleMarkSvg />}
        className="min-h-[44px]"
      >
        Продолжить с Google
      </Button>
    </div>
  );
};
