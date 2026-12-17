export interface CloudAuthCallbackError {
  error: string;
  errorCode: string;
  description: string;
}

export interface FormattedAuthCallbackError {
  title: string;
  detail: string;
  suggestRecovery: boolean;
}

const AUTH_ERROR_KEYS = ['error', 'error_code', 'error_description', 'sb'] as const;

function sanitizeParam(raw: string | null, maxLen = 220): string {
  if (!raw) return '';
  return raw.replace(/\+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Parses Supabase Auth redirect error parameters from query string and/or URL hash.
 * Example: `?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired#error=...`
 */
export function parseAuthCallbackError(
  search: string,
  hash: string
): CloudAuthCallbackError | null {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(rawHash);

  const error = sanitizeParam(searchParams.get('error') || hashParams.get('error'), 80);
  const errorCode = sanitizeParam(
    searchParams.get('error_code') || hashParams.get('error_code'),
    80
  );
  const description = sanitizeParam(
    searchParams.get('error_description') || hashParams.get('error_description'),
    200
  );

  if (!error && !errorCode && !description) return null;
  return { error, errorCode, description };
}

/**
 * Removes Supabase Auth callback error parameters from query string and hash while
 * preserving all app routing params (`view`, `lang`, `room`, `cloudMock`, etc.).
 * Returns null if the URL has no auth error parameters to strip.
 */
export function stripAuthErrorParamsFromUrl(href: string): string | null {
  try {
    const url = new URL(href);
    let changed = false;

    for (const key of AUTH_ERROR_KEYS) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }

    if (url.hash && url.hash.length > 1) {
      const rawHash = url.hash.slice(1);
      if (rawHash.includes('=')) {
        const hashParams = new URLSearchParams(rawHash);
        let hashChanged = false;
        for (const key of AUTH_ERROR_KEYS) {
          if (hashParams.has(key)) {
            hashParams.delete(key);
            hashChanged = true;
          }
        }
        if (hashChanged) {
          changed = true;
          const nextHash = hashParams.toString();
          url.hash = nextHash ? `#${nextHash}` : '';
        }
      }
    }

    if (!changed) return null;
    const qs = url.searchParams.toString();
    return `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`;
  } catch {
    return null;
  }
}

export function formatAuthCallbackError(
  err: CloudAuthCallbackError,
  isZh: boolean
): FormattedAuthCallbackError {
  const code = err.errorCode.toLowerCase();
  const desc = err.description.toLowerCase();

  if (code === 'otp_expired' || desc.includes('expired') || desc.includes('invalid')) {
    return isZh
      ? {
          title: '验证链接已失效或已使用',
          detail:
            '邮件链接仅限单次使用且会很快过期。如果你刚确认过邮箱，直接登录即可；如需新链接，可在云同步弹窗中重新发送或重置密码。',
          suggestRecovery: true,
        }
      : {
          title: 'Email link expired or already used',
          detail:
            'Email links are single-use and expire shortly. If you already confirmed your email, sign in directly — or request a fresh link or password reset.',
          suggestRecovery: true,
        };
  }

  if (code === 'access_denied' || err.error.toLowerCase() === 'access_denied') {
    return isZh
      ? {
          title: '无法完成邮件链接登录',
          detail:
            err.description ||
            '请返回云同步弹窗重新登录，或请求新的验证邮件。你的本机进度未受影响。',
          suggestRecovery: true,
        }
      : {
          title: 'Sign-in link could not be completed',
          detail:
            err.description ||
            'Open Cloud Sync to sign in again or request a fresh link. Your local progress is safe.',
          suggestRecovery: true,
        };
  }

  return isZh
    ? {
        title: '云同步验证未完成',
        detail: err.description || '请重新尝试登录或发送新的邮件链接。',
        suggestRecovery: false,
      }
    : {
        title: 'Cloud sign-in could not be completed',
        detail: err.description || 'Please try signing in again or request a new email link.',
        suggestRecovery: false,
      };
}
