interface ErrorLike {
  code?: string;
  status?: number;
  message?: string;
  name?: string;
}

function asErrorLike(error: unknown): ErrorLike {
  if (error && typeof error === 'object') {
    return error as ErrorLike;
  }
  if (typeof error === 'string') {
    return {message: error};
  }
  return {};
}

export function translateAuthError(error: unknown): string {
  const err = asErrorLike(error);
  const code = (err.code ?? '').toLowerCase();
  const message = (err.message ?? '').toLowerCase();
  const status = err.status;

  if (
    code === 'invalid_credentials' ||
    message.includes('invalid login credentials') ||
    message.includes('invalid email or password')
  ) {
    return 'Неверный email или пароль.';
  }

  if (
    code === 'email_not_confirmed' ||
    message.includes('email not confirmed')
  ) {
    return 'Подтвердите email по ссылке из письма, прежде чем войти в аккаунт.';
  }

  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('user already registered') ||
    message.includes('already been registered')
  ) {
    return 'Аккаунт с таким email уже зарегистрирован.';
  }

  if (
    code === '23505' ||
    message.includes('username_taken') ||
    message.includes('profiles_username_lower_uidx') ||
    (message.includes('duplicate key') && message.includes('username'))
  ) {
    return 'Этот username уже занят. Выберите другой.';
  }

  if (
    code === 'weak_password' ||
    message.includes('password should be at least')
  ) {
    return 'Пароль слишком простой. Используйте минимум 8 символов, буквы и цифры.';
  }

  if (
    code === 'same_password' ||
    message.includes('new password should be different from the old password')
  ) {
    return 'Новый пароль должен отличаться от текущего.';
  }

  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    status === 429 ||
    message.includes('rate limit') ||
    message.includes('too many requests')
  ) {
    return 'Слишком много запросов. Подождите немного и повторите попытку.';
  }

  if (
    code === 'validation_failed' ||
    message.includes('unable to validate email') ||
    message.includes('invalid format')
  ) {
    return 'Проверьте правильность заполнения полей формы.';
  }

  if (
    code === 'session_expired' ||
    code === 'refresh_token_not_found' ||
    code === 'bad_jwt' ||
    message.includes('auth session missing') ||
    message.includes('refresh token not found') ||
    message.includes('jwt expired')
  ) {
    return 'Сессия истекла или ссылка недействительна. Повторите вход или запросите новую ссылку.';
  }

  if (
    message.includes('database error saving new user') ||
    message.includes('handle_new_user')
  ) {
    return 'Не удалось создать профиль игрока. Проверьте, что username свободен и соответствует требованиям.';
  }

  if (
    code === '42501' ||
    message.includes('row-level security') ||
    message.includes('permission denied')
  ) {
    return 'Недостаточно прав для выполнения операции.';
  }

  if (
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network request failed') ||
    message.includes('fetch failed')
  ) {
    return 'Не удалось подключиться к серверу. Проверьте интернет-соединение и попробуйте снова.';
  }

  if (
    code === 'validation_failed' &&
    (message.includes('provider is not enabled') || message.includes('unsupported provider'))
  ) {
    return 'Вход через Google не включён в настройках Supabase.';
  }

  if (
    message.includes('provider is not enabled') ||
    message.includes('unsupported provider')
  ) {
    return 'Вход через Google пока не включён в настройках Supabase.';
  }

  if (message.includes('переменные окружения') || message.includes('не настроен')) {
    return 'Сервис аккаунтов не настроен в этом окружении.';
  }

  return 'Произошла ошибка при обращении к сервису аккаунтов. Попробуйте снова позже.';
}
