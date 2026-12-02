import { useCallback, useEffect, useMemo, useState } from 'react';

import { EfSelectField } from '../components/ef/EfBits';
import { EfReadout, EfSheetHead } from '../components/ef/EfPageHead';
import { ResponsiveAppShell } from '../components/ResponsiveAppShell';
import { api, ApiError, type Card as CardRecord, type PlayerRating } from '../lib/api';
import {
  difficultyLabel,
  formatChartConstant,
  formatFieldDay,
  formatRating,
  formatScore,
} from '../lib/score-display';

const pad = (value: number): string => String(value).padStart(2, '0');

/** Reading page with a readout band: the b50 as a real data table. */
export function RatingPage() {
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [cardId, setCardId] = useState('');
  const [rating, setRating] = useState<PlayerRating | null>(null);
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

  const loadRating = useCallback(async (targetCardId: string) => {
    if (!targetCardId) return;
    setBusy(true);
    setError('');
    try {
      setRating(await api.getCardRating(targetCardId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '读取 Rating 失败');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!cardId) return;
    setRating(null);
    void loadRating(cardId);
  }, [cardId, loadRating]);

  const cardOptions = useMemo(
    () => cards.map((card) => ({ value: card.id, label: card.label })),
    [cards],
  );
  const newestEntry = rating?.entries.reduce(
    (best, entry) => (entry.updatedAt > (best?.updatedAt ?? '') ? entry : best),
    rating?.entries[0],
  );
  const updatedAt = newestEntry ? formatFieldDay(newestEntry.updatedAt) : '—';

  return (
    <ResponsiveAppShell>
      <EfSheetHead eyebrow="Rating" title="Rating" field={<>b50 │ 更新 {updatedAt}</>} />

      {error ? (
        <p className="ef-notice" data-flag="读取失败">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div>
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
      ) : (
        <>
          <EfReadout
            title="玩家 Rating"
            figures={
              rating
                ? [
                    { value: formatRating(rating.playerRating), label: '当前 Rating' },
                    { value: formatRating(rating.playerMaxRating), label: '最高 Rating' },
                    { value: String(rating.playerLevel), label: '等级' },
                  ]
                : [
                    { value: '—', label: '当前 Rating' },
                    { value: '—', label: '最高 Rating' },
                    { value: '—', label: '等级' },
                  ]
            }
            ledger={[
              { label: '曲目记录', value: rating ? formatScore(rating.total) : '—' },
              { label: '游玩次数', value: rating ? formatScore(rating.playCount) : '—' },
              { label: '最近更新', value: updatedAt },
            ]}
          />

          <div className="toolbar">
            <EfSelectField label="卡片" value={cardId} options={cardOptions} onChange={setCardId} />
            <button
              className="ef-btn small toolbar-end"
              type="button"
              onClick={() => void loadRating(cardId)}
              aria-busy={busy}
            >
              刷新
            </button>
          </div>

          <section className="ef-panel">
            <h2>
              b50 <small>共 {rating?.entries.length ?? 0} 条</small>
            </h2>
            {rating && rating.entries.length === 0 ? (
              <p className="ef-empty">暂无 Rating 记录</p>
            ) : (
              <>
                <div className="ef-table-wrap only-desktop">
                  <table className="ef-table">
                    <thead>
                      <tr>
                        <th>序</th>
                        <th>曲目</th>
                        <th>难度</th>
                        <th className="num">定数</th>
                        <th className="num hide-sm">分数</th>
                        <th className="num">Rating</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(rating?.entries ?? []).map((entry, index) => (
                        <tr key={`${entry.musicId}:${entry.musicDiff}`}>
                          <td className="num">{pad(index + 1)}</td>
                          <td>{entry.musicTitle || entry.musicId}</td>
                          <td>{difficultyLabel(entry.musicDiff)}</td>
                          <td className="num">{formatChartConstant(entry.chartConstant)}</td>
                          <td className="num hide-sm">{formatScore(entry.score)}</td>
                          <td className="num rating-cell">{entry.rating.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ol className="ef-records only-mobile">
                  {(rating?.entries ?? []).map((entry, index) => (
                    <li key={`${entry.musicId}:${entry.musicDiff}-m`}>
                      <div className="ef-record">
                        <span className="ef-tag">No.{pad(index + 1)}</span>
                        <span className="ef-field">定数 {formatChartConstant(entry.chartConstant)}</span>
                        <span className="name">
                          {entry.musicTitle || entry.musicId}
                          <span className="ef-field name-meta">{difficultyLabel(entry.musicDiff)}</span>
                        </span>
                        <span className="ef-field">{entry.rating.toFixed(2)}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>
        </>
      )}
    </ResponsiveAppShell>
  );
}
