import { Button, Form, Input } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { AuthLayout } from '../components/AuthLayout';
import { api, ApiError } from '../lib/api';

export function RegisterPage() {
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (values: { email: string; password: string; confirm: string }) => {
    setSubmitting(true);
    setError('');
    try {
      await api.register(values.email, values.password);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '注册失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Register"
      title="创建账号"
      footer={<Link to="/login">返回登录</Link>}
    >
      {done ? (
        <p className="ef-notice" data-flag="已发送">
          验证邮件已发送，请查收后登录。
        </p>
      ) : (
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
            <Input.Password autoComplete="new-password" placeholder="至少 8 位密码" />
          </Form.Item>
          <Form.Item
            label="确认密码"
            name="confirm"
            dependencies={['password']}
            rules={[
              { required: true, message: '请再次输入密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  return !value || getFieldValue('password') === value
                    ? Promise.resolve()
                    : Promise.reject(new Error('两次输入的密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" placeholder="再次输入密码" />
          </Form.Item>
          {error ? (
            <p className="ef-notice" data-flag="注册失败">
              {error}
            </p>
          ) : null}
          <Button className="auth-submit" type="primary" htmlType="submit" block loading={submitting}>
            创建账号
          </Button>
        </Form>
      )}
    </AuthLayout>
  );
}
