import { useEffect, useRef, type ReactNode } from 'react';

import { settleReadouts } from './scramble';

/** Console page name: heavy Chinese, small wide English, hatched band beside it. */
export function EfPageHead({
  title,
  en,
  lede,
}: {
  title: string;
  en: string;
  lede?: ReactNode;
}) {
  return (
    <header className="ef-head">
      <h1>
        {title} <small>{en}</small>
      </h1>
      {lede ? <p>{lede}</p> : null}
    </header>
  );
}

/** Reading page name: `// EYEBROW` over the title, a field on the right, ink rule under. */
export function EfSheetHead({
  eyebrow,
  title,
  field,
}: {
  eyebrow: string;
  title: string;
  field: ReactNode;
}) {
  return (
    <header className="ef-sheet-head">
      <div>
        <p className="ef-eyebrow slash">{eyebrow}</p>
        <h1>{title}</h1>
      </div>
      <p className="ef-field">{field}</p>
    </header>
  );
}

export interface ReadoutFigure {
  value: string;
  label: string;
  alert?: boolean;
}

export interface ReadoutRow {
  label: string;
  value: ReactNode;
}

/** A plate of big figures plus an optional ledger; figures settle once on mount. */
export function EfReadout({
  title,
  note,
  figures,
  ledger,
}: {
  title: string;
  note?: ReactNode;
  figures: ReadoutFigure[];
  ledger?: ReadoutRow[];
}) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (ref.current) settleReadouts(ref.current);
  }, []);

  return (
    <section className="ef-panel readout-band" ref={ref}>
      <h2>
        {title}
        {note ? <small>{note}</small> : null}
      </h2>
      <div className="ef-figs">
        {figures.map((figure) => (
          <div key={figure.label} className={figure.alert ? 'is-alert' : undefined}>
            <b data-fx-load>{figure.value}</b>
            <span>{figure.label}</span>
          </div>
        ))}
      </div>
      {ledger && ledger.length > 0 ? (
        <ul className="ef-ledger">
          {ledger.map((row) => (
            <li key={row.label}>
              <span>{row.label}</span>
              <span className="ef-field">{row.value}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
