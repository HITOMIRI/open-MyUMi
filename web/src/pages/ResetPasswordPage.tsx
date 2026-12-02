import { Button, Form, Input } from 'antd';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { AuthLayout } from '../components/AuthLayout';
import { api, ApiError } from '../lib/api';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = async (values: { password: string }) => {
    try {
      await api.resetPassword(token, values.password);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '重置失败');
    }
  };

  return (
    <AuthLayout
      eyebrow="Reset"
      title="重置密码"
      footer={!done ? <Link to="/login">返回登录</Link> : undefined}
    >
      {done ? (
        <div className="auth-status">
          <p className="ef-notice" data-flag="已更新">
            密码已更新。
          </p>
          <p className="ef-actions">
            <Link className="ef-btn go" to="/login">
              返回登录
            </Link>
          </p>
        </div>
      ) : (
        <Form className="auth-form" layout="vertical" requiredMark={false} onFinish={submit}>
          <Form.Item
            label="新密码"
            name="password"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 8, message: '密码至少 8 位' },
            ]}
          >
            <Input.Password autoComplete="new-password" placeholder="至少 8 位密码" />
          </Form.Item>
          <Form.Item
            label="确认新密码"
            name="confirm"
            dependencies={['password']}
            rules={[
              { required: true, message: '请再次输入新密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  return !value || getFieldValue('password') === value
                    ? Promise.resolve()
                    : Promise.reject(new Error('两次输入的密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" placeholder="再次输入新密码" />
          </Form.Item>
          {error ? (
            <p className="ef-notice" data-flag="重置失败">
              {error}
            </p>
          ) : null}
          <Button className="auth-submit" type="primary" htmlType="submit" block>
            更新密码
          </Button>
        </Form>
      )}
    </AuthLayout>
  );
}
