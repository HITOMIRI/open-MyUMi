import { normalizeCardUid } from '@myumi/shared';
import { Form, Input, QRCode } from 'antd';
import { App } from 'antd';
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';

import { EfDialog } from '../components/ef/EfDialog';
import { EfReadout } from '../components/ef/EfPageHead';
import { EfPageHead } from '../components/ef/EfPageHead';
import { EfState } from '../components/ef/EfBits';
import { ResponsiveAppShell } from '../components/ResponsiveAppShell';
import { api, ApiError, type Card as CardRecord } from '../lib/api';
import { formatFieldDay } from '../lib/score-display';

interface QrState {
  payload: string;
  token: string;
  expiresAt: string;
  statusPath: string;
}

type QrStatus = 'pending' | 'consumed' | 'expired' | 'invalid';

interface AddCardValues {
  cardUid: string;
  label?: string;
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** Console page: the card registry as working rows, not a wall of cards. */
export function CardsPage() {
  const { message, modal } = App.useApp();
  const [addForm] = Form.useForm<AddCardValues>();
  const [renameForm] = Form.useForm<{ label: string }>();
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingCard, setEditingCard] = useState<CardRecord | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [qrCard, setQrCard] = useState<CardRecord | null>(null);
  const [qr, setQr] = useState<QrState | null>(null);
  const [qrStatus, setQrStatus] = useState<QrStatus>('pending');
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.listCards();
      setCards(response.cards);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '读取卡片失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!qr) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [qr]);

  useEffect(() => {
    if (!qr || qrStatus !== 'pending') return;
    const timer = window.setInterval(() => {
      api
        .qrStatus(qr.statusPath)
        .then((response) => setQrStatus(response.status))
        .catch(() => {});
    }, 2000);
    return () => window.clearInterval(timer);
  }, [qr, qrStatus]);

  const expiresIn = useMemo(() => {
    if (!qr) return 0;
    return Math.max(0, Math.ceil((new Date(qr.expiresAt).getTime() - now) / 1000));
  }, [qr, now]);

  useEffect(() => {
    if (qr && qrStatus === 'pending' && expiresIn === 0) setQrStatus('expired');
  }, [expiresIn, qr, qrStatus]);

  const counts = useMemo(() => {
    const latest = [...cards].map((card) => card.createdAt).sort((a, b) => b.localeCompare(a))[0];
    return {
      total: cards.length,
      enabled: cards.filter((card) => !card.disabled).length,
      disabled: cards.filter((card) => card.disabled).length,
      latest,
    };
  }, [cards]);

  const addCard = async (values: AddCardValues) => {
    setAdding(true);
    try {
      const response = await api.addCard(values.cardUid, values.label ?? '');
      setCards((current) => {
        const existing = current.findIndex((card) => card.id === response.card.id);
        if (existing < 0) return [response.card, ...current];
        return current.map((card) => (card.id === response.card.id ? response.card : card));
      });
      addForm.resetFields();
      setAddOpen(false);
      message.success('卡片已添加或认领');
    } catch (err) {
      message.error(err instanceof ApiError ? err.message : '添加卡片失败');
    } finally {
      setAdding(false);
    }
  };

  const openRename = (card: CardRecord) => {
    setEditingCard(card);
    renameForm.setFieldsValue({ label: card.label });
  };

  const renameCard = async (values: { label: string }) => {
    if (!editingCard) return;
    setRenaming(true);
    try {
      const response = await api.updateCard(editingCard.id, { label: values.label });
      setCards((current) => current.map((card) => (card.id === editingCard.id ? response.card : card)));
      setEditingCard(null);
      message.success('卡片名称已更新');
    } catch (err) {
      message.error(err instanceof ApiError ? err.message : '重命名失败');
    } finally {
      setRenaming(false);
    }
  };

  const toggleCard = async (card: CardRecord) => {
    try {
      const response = await api.updateCard(card.id, { disabled: !card.disabled });
      setCards((current) => current.map((item) => (item.id === card.id ? response.card : item)));
      message.success(response.card.disabled ? '卡片已停用' : '卡片已启用');
    } catch (err) {
      message.error(err instanceof ApiError ? err.message : '更新卡片失败');
    }
  };

  const confirmDisable = (card: CardRecord) => {
    modal.confirm({
      title: '停用这张卡？',
      content: '停用后将无法登录 HITOMIRI，历史数据保留。',
      okText: '停用',
      cancelText: '取消',
      onOk: () => toggleCard(card),
    });
  };

  const createQr = async (card: CardRecord) => {
    setQrCard(card);
    setQr(null);
    setQrStatus('pending');
    try {
      const response = await api.createQr(card.id);
      setNow(Date.now());
      setQr(response);
    } catch (err) {
      message.error(err instanceof ApiError ? err.message : '生成二维码失败');
      setQrCard(null);
    }
  };

  const closeQr = () => {
    setQrCard(null);
    setQr(null);
  };

  return (
    <ResponsiveAppShell>
      <EfPageHead title="卡片" en="Cards" />

      <EfReadout
        title="卡片状态"
        figures={[
          { value: pad(counts.total), label: '张卡' },
          { value: pad(counts.enabled), label: '可登录' },
          { value: pad(counts.disabled), label: '已停用', alert: counts.disabled > 0 },
        ]}
        ledger={[
          { label: '最近添加', value: counts.latest ? formatFieldDay(counts.latest) : '—' },
        ]}
      />

      {error ? (
        <p className="ef-notice" data-flag="读取失败">
          {error}
        </p>
      ) : null}

      <div className="toolbar">
        <span className="ef-field">共 {counts.total} 张卡</span>
        <button className="ef-btn go toolbar-end" type="button" onClick={() => setAddOpen(true)}>
          添加卡片
        </button>
      </div>

      <section className="ef-panel">
        <h2>
          <span className="ef-pair">
            <span className="ef-eyebrow">Cards</span>
            <span>登录卡</span>
          </span>
        </h2>

        {loading ? (
          <div>
            <span className="ef-skeleton line" />
            <span className="ef-skeleton line" />
            <span className="ef-skeleton line" />
          </div>
        ) : cards.length === 0 ? (
          <div className="empty-frame">
            <p className="ef-empty">暂无登录卡</p>
            <p className="ef-actions">
              <button className="ef-btn go" type="button" onClick={() => setAddOpen(true)}>
                添加第一张卡
              </button>
            </p>
          </div>
        ) : (
          <ul className="ef-rows">
            {cards.map((card, index) => (
              <li key={card.id}>
                <div>
                  <div className="card-line">
                    <span className="ef-tag">No.{pad(index + 1)}</span>
                    <b>{card.label}</b>
                    <EfState tone={card.disabled ? 'draft' : undefined}>
                      {card.disabled ? '已停用' : '可登录'}
                    </EfState>
                  </div>
                  <div className="meta">
                    <span>{card.cardUidDisplay}</span>
                    <span>{formatFieldDay(card.createdAt)} 添加</span>
                  </div>
                </div>
                <div className="acts">
                  {card.disabled ? (
                    <button className="ef-btn small go" type="button" onClick={() => void toggleCard(card)}>
                      启用
                    </button>
                  ) : (
                    <button className="ef-btn small go" type="button" onClick={() => void createQr(card)}>
                      扫码登录
                    </button>
                  )}
                  <button className="ef-btn small" type="button" onClick={() => openRename(card)}>
                    重命名
                  </button>
                  {card.disabled ? null : (
                    <button className="ef-btn small" type="button" onClick={() => confirmDisable(card)}>
                      停用
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <EfDialog open={addOpen} onClose={() => setAddOpen(false)} labelledBy="add-card-title">
        <div className="ef-panel cut-br">
          <p className="ef-eyebrow slash">Cards / 新卡</p>
          <h2 id="add-card-title">添加卡片</h2>
          <Form form={addForm} layout="vertical" requiredMark={false} onFinish={addCard}>
            <Form.Item
              label="AIME 卡号"
              name="cardUid"
              rules={[
                { required: true, message: '请输入 AIME 卡号' },
                {
                  validator(_, value) {
                    return normalizeCardUid(value)
                      ? Promise.resolve()
                      : Promise.reject(new Error('请输入 20 位十六进制卡号'));
                  },
                },
              ]}
            >
              <Input placeholder="请输入20位数字" autoFocus />
            </Form.Item>
            <Form.Item label="名称（可选）" name="label">
              <Input maxLength={64} placeholder="主力卡" />
            </Form.Item>
            <p className="ef-actions">
              <button className="ef-btn" type="button" onClick={() => setAddOpen(false)}>
                取消
              </button>
              <button className="ef-btn go" type="submit" aria-busy={adding}>
                添加或认领
              </button>
            </p>
          </Form>
        </div>
      </EfDialog>

      <EfDialog
        open={Boolean(editingCard)}
        onClose={() => setEditingCard(null)}
        labelledBy="rename-title"
      >
        <div className="ef-panel cut-br">
          <p className="ef-eyebrow slash">Cards / 重命名</p>
          <h2 id="rename-title">重命名卡片</h2>
          <Form form={renameForm} layout="vertical" requiredMark={false} onFinish={renameCard}>
            <Form.Item label="名称" name="label" rules={[{ required: true, message: '请输入卡片名称' }]}>
              <Input maxLength={64} autoFocus />
            </Form.Item>
            <p className="ef-actions">
              <button className="ef-btn" type="button" onClick={() => setEditingCard(null)}>
                取消
              </button>
              <button className="ef-btn go" type="submit" aria-busy={renaming}>
                保存
              </button>
            </p>
          </Form>
        </div>
      </EfDialog>

      <EfDialog open={Boolean(qrCard && qr)} onClose={closeQr} labelledBy="qr-title" className="qr-dialog">
        <div className="ef-panel cut-br">
          <p className="ef-eyebrow slash">Sign in / {qrCard?.label ?? ''}</p>
          <h2 id="qr-title">扫码登录</h2>
          {qr ? (
            <div className="qr-body">
              <div className="qr-code">
                <QRCode
                  type="svg"
                  role="img"
                  aria-label="登录二维码"
                  value={qr.payload}
                  size={220}
                  errorLevel="M"
                  bordered={false}
                  color="#10283A"
                  bgColor="#ffffff"
                  /* the column is rem-sized, so let the symbol follow it instead of
                     keeping a fixed 220px box that can outgrow the plate */
                  style={{ width: '100%', height: 'auto' }}
                />
              </div>
              <div className="qr-side">
                {qrStatus === 'pending' ? (
                  <EfState tone="alert">等待扫描</EfState>
                ) : qrStatus === 'consumed' ? (
                  <EfState>已登录</EfState>
                ) : (
                  <EfState tone="alert">{qrStatus === 'expired' ? '已过期' : '无效二维码'}</EfState>
                )}
                <p className="ef-field">
                  剩余 {String(expiresIn).padStart(3, '0')} 秒 │ {qrCard?.cardUidDisplay}
                </p>
                <div
                  className="ef-progress"
                  role="progressbar"
                  aria-label="二维码剩余有效期"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round((expiresIn / 120) * 100)}
                  style={{ '--p': Math.max(0, Math.min(1, expiresIn / 120)) } as CSSProperties}
                >
                  <span className="ef-eyebrow">Refresh / 有效期</span>
                  <span className="ef-field">{String(expiresIn).padStart(3, '0')} 秒</span>
                  <i />
                </div>
                <p className="ef-actions">
                  <button className="ef-btn" type="button" onClick={closeQr}>
                    关闭
                  </button>
                  <button
                    className="ef-btn go"
                    type="button"
                    onClick={() => qrCard && void createQr(qrCard)}
                  >
                    刷新二维码
                  </button>
                </p>
              </div>
            </div>
          ) : (
            <div>
              <span className="ef-skeleton line" />
              <span className="ef-skeleton line" />
            </div>
          )}
        </div>
      </EfDialog>
    </ResponsiveAppShell>
  );
}
