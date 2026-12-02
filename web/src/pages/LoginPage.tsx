import { Button, Form, Input } from 'antd';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { AuthLayout } from '../components/AuthLayout';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';

export function LoginPage() {
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const submit = async (values: { email: string; password: string }) => {
    setSubmitting(true);
    setError('');
    try {
      const response = await api.login(values.email, values.password);
      setUser(response.user);
      navigate('/overview', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '登录失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Sign In"
      title="登录"
      footer={
        <>
          <Link to="/register">注册账号</Link>
          <Link to="/forgot-password">忘记密码</Link>
        </>
      }
    >
      <Form className="auth-form" layout="vertical" requiredMark={false} onFinish={submit}>
        <Form.Item
          label="邮箱"
          name="email"
          rules={[
            { required: true, message: '请输入邮箱' },
            { type: 'email', message: '邮箱格式不正确' },
          ]}
        >
          <Input autoComplete="email" placeholder="name@example.com" />
        </Form.Item>
        <Form.Item
          label="密码"
          name="password"
          rules={[
            { required: true, message: '请输入密码' },
            { min: 8, message: '密码至少 8 位' },
          ]}
        >
          <Input.Password autoComplete="current-password" placeholder="至少 8 位密码" />
        </Form.Item>
        {error ? (
          <p className="ef-notice" data-flag="登录失败">
            {error}
          </p>
        ) : null}
        <Button className="auth-submit" type="primary" htmlType="submit" block loading={submitting}>
          登录
        </Button>
      </Form>
    </AuthLayout>
  );
}
