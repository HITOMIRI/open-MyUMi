import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { AuthLayout } from '../components/AuthLayout';
import { api, ApiError } from '../lib/api';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setState('error');
      setMessage('验证链接缺少令牌');
      return;
    }
    api
      .verifyEmail(token)
      .then(() => setState('done'))
      .catch((error) => {
        setState('error');
        setMessage(error instanceof ApiError ? error.message : '验证失败');
      });
  }, [token]);

  return (
    <AuthLayout eyebrow="Verify" title="邮箱验证">
      {state === 'loading' ? (
        <p className="ef-field">正在验证邮箱…</p>
      ) : state === 'done' ? (
        <div className="auth-status">
          <p className="ef-notice" data-flag="已验证">
            邮箱验证成功。
          </p>
          <p className="ef-actions">
            <Link className="ef-btn go" to="/login">
              前往登录
            </Link>
          </p>
        </div>
      ) : (
        <div className="auth-status">
          <p className="ef-notice" data-flag="验证失败">
            {message}
          </p>
          <p className="ef-actions">
            <Link className="ef-btn go" to="/login">
              返回登录
            </Link>
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
