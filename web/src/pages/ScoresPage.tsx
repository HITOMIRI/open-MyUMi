import { useCallback, useEffect, useState } from 'react';

import { EfSegmented, EfSelectField } from '../components/ef/EfBits';
import { EfRecordList, type EfRecordItem } from '../components/ef/EfRecordList';
import { EfSheetHead } from '../components/ef/EfPageHead';
import { ResponsiveAppShell } from '../components/ResponsiveAppShell';
import {
  api,
  ApiError,
  type Card as CardRecord,
  type PlayRecordItem,
  type ScoreRecordItem,
} from '../lib/api';
import {
  difficultyLabel,
  formatFieldDateTime,
  formatScore,
} from '../lib/score-display';

type Section = 'recent' | 'all';

const pad = (value: number): string => String(value).padStart(3, '0');

/** Reading page: every play is one record row. */
export function ScoresPage() {
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [cardId, setCardId] = useState('');
  const [section, setSection] = useState<Section>('recent');
  const [plays, setPlays] = useState<PlayRecordItem[]>([]);
  const [records, setRecords] = useState<ScoreRecordItem[]>([]);
  const [playTotal, setPlayTotal] = useState(0);
  const [recordTotal, setRecordTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api
      .listCards()
      .then((response) => {
        if (cancelled) return;
        setCards(response.cards);
        setCardId((current) => current || response.cards[0]?.id || '');
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : '读取卡片失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadScores = useCallback(
    async (targetCardId: string, targetSection: Section, offset: number) => {
      if (!targetCardId) return;
      setBusy(true);
      setError('');
      try {
        if (targetSection === 'recent') {
          const response = await api.listCardPlays(targetCardId, { limit: 50, offset });
          setPlayTotal(response.total);
          setPlays((current) => (offset === 0 ? response.plays : [...current, ...response.plays]));
        } else {
          const response = await api.listCardRecords(targetCardId, { limit: 100, offset });
          setRecordTotal(response.total);
          setRecords((current) =>
            offset === 0 ? response.records : [...current, ...response.records],
          );
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '读取记录失败');
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!cardId) return;
    setPlays([]);
    setRecords([]);
    setPlayTotal(0);
    setRecordTotal(0);
    void loadScores(cardId, section, 0);
  }, [cardId, section, loadScores]);

  const items: EfRecordItem[] =
    section === 'recent'
      ? plays.map((play, index) => ({
          key: play.id,
          tag: `No.${pad(index + 1)}`,
          field: formatFieldDateTime(play.playedAt),
          title: play.musicTitle || play.musicId,
          meta: `${difficultyLabel(play.musicDiff)} ${play.chartConstant.toFixed(1)}`,
          count: formatScore(play.score),
        }))
      : records.map((record, index) => ({
          key: `${record.musicId}:${record.musicDiff}`,
          tag: `No.${pad(index + 1)}`,
          field: formatFieldDateTime(record.updatedAt),
          title: record.musicTitle || record.musicId,
          meta: `${difficultyLabel(record.musicDiff)} ${record.chartConstant.toFixed(1)}`,
          count: formatScore(record.score),
        }));

  const total = section === 'recent' ? playTotal : recordTotal;
  const loaded = items.length;

  return (
    <ResponsiveAppShell>
      <EfSheetHead
        eyebrow="Records"
        title="记录"
        field={<>共 {formatScore(total)} 条</>}
      />

      <div className="toolbar">
        <EfSelectField
          label="卡片"
          value={cardId}
          options={cards.map((card) => ({ value: card.id, label: card.label }))}
          onChange={setCardId}
        />
        <EfSegmented
          label="记录范围"
          value={section}
          options={[
            { value: 'recent', label: `最近记录${playTotal > 0 ? ` ${formatScore(playTotal)}` : ''}` },
            { value: 'all', label: `全部记录${recordTotal > 0 ? ` ${formatScore(recordTotal)}` : ''}` },
          ]}
          onChange={(value) => setSection(value === 'all' ? 'all' : 'recent')}
        />
        <button
          className="ef-btn small toolbar-end"
          type="button"
          onClick={() => void loadScores(cardId, section, 0)}
        >
          刷新
        </button>
      </div>

      {error ? (
        <p className="ef-notice" data-flag="读取失败">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div>
          <span className="ef-skeleton line" />
          <span className="ef-skeleton line" />
          <span className="ef-skeleton line" />
        </div>
      ) : !cardId ? (
        <div className="empty-frame">
          <p className="ef-empty">暂无卡片</p>
          <p className="ef-actions">
            <a className="ef-btn go" href="/cards">
              去添加卡片
            </a>
          </p>
        </div>
      ) : loaded === 0 && !busy ? (
        <div className="empty-frame">
          <p className="ef-empty">暂无记录</p>
        </div>
      ) : (
        <EfRecordList items={items} />
      )}

      {loaded > 0 && loaded < total ? (
        <p className="ef-actions load-more">
          <button
            className="ef-btn"
            type="button"
            onClick={() => void loadScores(cardId, section, loaded)}
            aria-busy={busy}
          >
            加载更多（剩余 {formatScore(total - loaded)} 条）
          </button>
        </p>
      ) : null}
    </ResponsiveAppShell>
  );
}
