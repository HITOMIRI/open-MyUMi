import { useCallback, useEffect, useMemo, useState } from 'react';

import { EfSelectField } from '../components/ef/EfBits';
import { EfPageHead, EfReadout } from '../components/ef/EfPageHead';
import { EfRecordList } from '../components/ef/EfRecordList';
import { ResponsiveAppShell } from '../components/ResponsiveAppShell';
import { api, ApiError, type Card, type PlayRecordItem } from '../lib/api';
import { useAuth } from '../lib/auth';
import { loadCardOverview, type CardOverview } from '../lib/network-overview';
import {
  difficultyLabel,
  formatFieldDateTime,
  formatFieldDay,
  formatScore,
} from '../lib/score-display';

const pad = (value: number, length = 2): string => String(value).padStart(length, '0');

interface Sector {
  id: string;
  zh: string;
  en: string;
  to: string;
  meta: string[];
}

function metaOf(list: (string | null | undefined)[]): string[] {
  return list.filter((item): item is string => Boolean(item));
}

/** The console's front door: who you are, where you sit, what each module holds. */
export function OverviewPage() {
  const { user } = useAuth();
  const [cards, setCards] = useState<Card[]>([]);
  const [overviews, setOverviews] = useState<CardOverview[]>([]);
  const [cardId, setCardId] = useState('');
  const [plays, setPlays] = useState<PlayRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [playsLoading, setPlaysLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.listCards();
      setCards(response.cards);
      setCardId((current) => current || response.cards[0]?.id || '');
      setOverviews(await loadCardOverview(response.cards));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : '读取总览失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!cardId) return;
    let cancelled = false;
    setPlaysLoading(true);
    api
      .listCardPlays(cardId, { limit: 5, offset: 0 })
      .then((response) => {
        if (!cancelled) setPlays(response.plays);
      })
      .catch(() => {
        if (!cancelled) setPlays([]);
      })
      .finally(() => {
        if (!cancelled) setPlaysLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cardId]);

  const current = overviews.find((item) => item.card.id === cardId) ?? overviews[0];
  const rating = current?.rating ?? null;
  const enabledCards = cards.filter((card) => !card.disabled).length;
  const latestAdded = [...cards]
    .map((card) => card.createdAt)
    .sort((left, right) => right.localeCompare(left))[0];
  const bestEntry = rating?.entries.reduce(
    (best, entry) => (entry.rating > (best?.rating ?? 0) ? entry : best),
    rating?.entries[0],
  );

  const sectors = useMemo<Sector[]>(
    () => [
      {
        id: 'cards',
        zh: '卡片',
        en: 'Cards',
        to: '/cards',
        meta: metaOf([
          `${cards.length} 张卡`,
          `${enabledCards} 可登录`,
          latestAdded ? `最近添加 ${formatFieldDay(latestAdded)}` : null,
        ]),
      },
      {
        id: 'scores',
        zh: '记录',
        en: 'Records',
        to: '/scores',
        meta: rating
          ? metaOf([
              `${formatScore(rating.total)} 条记录`,
              `${formatScore(rating.playCount)} 次游玩`,
            ])
          : ['暂无记录'],
      },
      {
        id: 'rating',
        zh: 'Rating',
        en: 'Rating',
        to: '/rating',
        meta: rating
          ? metaOf([
              `b50 ${rating.entries.length} 条`,
              bestEntry ? `最高单曲 ${bestEntry.rating.toFixed(2)}` : null,
            ])
          : ['暂无'],
      },
    ],
    [bestEntry, cards.length, enabledCards, latestAdded, rating],
  );

  return (
    <ResponsiveAppShell>
      <EfPageHead title="总览" en="Network" />

      <div className="toolbar">
        <EfSelectField
          label="当前卡片"
          value={cardId}
          options={cards.map((card) => ({
            value: card.id,
            label: card.disabled ? `${card.label}（已停用）` : card.label,
          }))}
          onChange={setCardId}
        />
        <span className="ef-field toolbar-note">账号 {user?.email}</span>
        <button className="ef-btn small toolbar-end" type="button" onClick={() => void refresh()}>
          刷新
        </button>
      </div>

      {error ? (
        <p className="ef-notice" data-flag="读取失败">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="ef-panel">
          <span className="ef-skeleton line" />
          <span className="ef-skeleton line" />
          <span className="ef-skeleton line" />
        </div>
      ) : (
        <>
          <EfReadout
            title="网络读数"
            note={current ? `当前卡片 · ${current.card.label}` : undefined}
            figures={[
              { value: pad(cards.length), label: '卡片' },
              { value: rating ? pad(rating.playCount, 3) : '—', label: '累计游玩' },
              { value: rating ? (rating.playerRating / 100).toFixed(2) : '—', label: '当前 Rating' },
            ]}
            ledger={[
              {
                label: '最高 Rating',
                value: rating ? (rating.playerMaxRating / 100).toFixed(2) : '—',
              },
              {
                label: '曲目记录',
                value: rating ? `${formatScore(rating.total)} 条` : '—',
              },
              {
                label: '可登录卡片',
                value: `${enabledCards} / ${cards.length}`,
              },
            ]}
          />

          <section className="ef-panel" aria-label="功能入口">
            <h2>
              <span className="ef-pair">
                <span className="ef-eyebrow">Modules</span>
                <span>功能入口</span>
              </span>
            </h2>
            <ul className="ef-rows">
              {sectors.map((sector) => (
                <li key={sector.id}>
                  <div>
                    <div className="sector-line">
                      <span className="ef-pair">
                        <span className="ef-eyebrow">{sector.en}</span>
                        <span>{sector.zh}</span>
                      </span>
                    </div>
                    <div className="meta">
                      {sector.meta.map((item) => (
                        <span key={item}>{item}</span>
                      ))}
                    </div>
                  </div>
                  <div className="acts">
                    <a className="ef-btn small" href={sector.to}>
                      查看
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="ef-panel">
            <h2>
              最近记录 <small>共 {formatScore(rating?.total ?? 0)} 条</small>
            </h2>
            {plays.length > 0 ? (
              <EfRecordList
                items={plays.map((play, index) => ({
                  key: play.id,
                  tag: `No.${pad(index + 1, 3)}`,
                  field: formatFieldDateTime(play.playedAt),
                  title: play.musicTitle || play.musicId,
                  meta: `${difficultyLabel(play.musicDiff)} ${play.chartConstant.toFixed(1)}`,
                  count: formatScore(play.score),
                  href: '/scores',
                }))}
              />
            ) : (
              <p className="ef-empty">
                {playsLoading ? '正在读取记录…' : '暂无记录'}
              </p>
            )}
          </section>
        </>
      )}
    </ResponsiveAppShell>
  );
}
