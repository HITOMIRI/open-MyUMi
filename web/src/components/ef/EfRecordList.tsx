import type { ReactNode } from 'react';

export interface EfRecordItem {
  key: string;
  tag: ReactNode;
  field: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  count?: ReactNode;
  href?: string;
}

/** The reading page's list: number / date / name / count, hairline separated. */
export function EfRecordList({ items }: { items: EfRecordItem[] }) {
  return (
    <ol className="ef-records">
      {items.map((item) => {
        const body = (
          <>
            <span className="ef-tag">{item.tag}</span>
            <span className="ef-field">{item.field}</span>
            <span className="name">
              {item.title}
              {item.meta ? <span className="ef-field name-meta">{item.meta}</span> : null}
            </span>
            {item.count ? <span className="ef-field">{item.count}</span> : null}
          </>
        );
        return (
          <li key={item.key}>
            {item.href ? (
              <a className="ef-record" href={item.href}>
                {body}
              </a>
            ) : (
              <div className="ef-record">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
