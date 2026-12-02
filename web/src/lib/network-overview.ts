import { api, type Card, type PlayerRating } from './api';

/** The overview fans out per card; beyond this many we only show the newest. */
export const OVERVIEW_CARD_LIMIT = 8;

export interface CardOverview {
  card: Card;
  rating: PlayerRating | null;
}

/**
 * Load the per-card readings the overview shows. Each card is independent:
 * a failed request leaves that card's reading null instead of failing the page.
 */
export async function loadCardOverview(cards: Card[]): Promise<CardOverview[]> {
  const slice = cards.slice(0, OVERVIEW_CARD_LIMIT);
  return Promise.all(
    slice.map(async (card) => {
      try {
        return {
          card,
          rating: await api.getCardRating(card.id),
        } satisfies CardOverview;
      } catch {
        return {
          card,
          rating: null,
        } satisfies CardOverview;
      }
    }),
  );
}
