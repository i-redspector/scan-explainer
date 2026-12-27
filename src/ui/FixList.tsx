// The fix list. The AI can add to it only after the visitor approves, and the visitor removes items here.
import type { Finding, FixItem } from '../scan/types.ts';

interface Props {
  items: FixItem[];
  findings: Finding[];
  onRemove: (id: string) => void;
}

export function FixList({ items, findings, onRemove }: Props) {
  if (items.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="fixes" className="fixes">
      <h2 id="fixes">Fix list ({items.length})</h2>
      <ul>
        {items.map((item) => {
          const finding = findings.find((entry) => entry.id === item.findingId);
          return (
            <li key={item.id}>
              <span><strong>{finding?.title}</strong> <code>{finding?.address}:{finding?.port}</code><br />{item.note}</span>
              <button type="button" onClick={() => onRemove(item.id)} aria-label={`Remove ${finding?.title}`}>Remove</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
