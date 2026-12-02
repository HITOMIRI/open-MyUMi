import { Button, Form, Input } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { AuthLayout } from '../components/AuthLayout';
import { api, ApiError } from '../lib/api';

export function ForgotPasswordPage() {
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (values: { email: string }) => {
    setSubmitting(true);
    setError('');
    try {
      await api.forgotPassword(values.email);
      setSent('重置链接已发送。');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '发送失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Recovery"
      title="找回密码"
      footer={<Link to="/login">返回登录</Link>}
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
        {sent ? (
          <p className="ef-notice" data-flag="已发送">
            {sent}
          </p>
        ) : null}
        {error ? (
          <p className="ef-notice" data-flag="发送失败">
            {error}
          </p>
        ) : null}
        <Button className="auth-submit" type="primary" htmlType="submit" block loading={submitting}>
          发送重置链接
        </Button>
      </Form>
    </AuthLayout>
  );
}
