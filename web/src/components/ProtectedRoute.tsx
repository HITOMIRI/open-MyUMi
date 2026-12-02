import { Spin } from 'antd';
import type { PropsWithChildren } from 'react';
import { Navigate } from 'react-router-dom';

import { useAuth } from '../lib/auth';

export function ProtectedRoute({ children }: PropsWithChildren) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ display: 'grid', minHeight: '100vh', placeItems: 'center' }}>
        <Spin description="正在读取登录状态…" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}
