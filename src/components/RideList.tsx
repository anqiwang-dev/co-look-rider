import type { RideListItem } from '../data/types';
import { sampleRides } from '../data/fixtures';
import { cx } from '../lib/util';
import { TextInput } from './TextInput';
import { EmptyLine } from './EmptyLine';
import './RideList.css';

export interface RideListProps {
  rides?: RideListItem[];
  currentId?: string;
  onSelect?: (ride: RideListItem) => void;
  uploading?: boolean;
  filter?: string;
  onFilterChange?: (value: string) => void;
  className?: string;
}

export function RideList({ rides = sampleRides, currentId, onSelect, uploading, filter, onFilterChange, className }: RideListProps) {
  return (
    <div className={cx('cl-ridelist', className)}>
      <p className="subheading">rides</p>
      <TextInput className="cl-ridelist__filter" placeholder="filter by date or tag" value={filter} onChange={onFilterChange} />
      {uploading ? <p className="small cl-ridelist__up">uploading from phone</p> : null}
      {rides.length ? (
        <ol className="cl-ridelist__rows">
          {rides.map((r) => (
            <li key={r.id}>
              <button type="button" className={cx('cl-row', 'cl-ride', r.id === currentId && 'cl-ride--current')} onClick={() => onSelect && onSelect(r)}>
                <span className="cl-ride__date">{r.date}</span>
                <span className="cl-ride__nums">
                  <b title="alerts">{r.alerts}</b> <b title="confirmations">{r.confirms}</b>
                </span>
                <span className="cl-ride__label">
                  {r.label} · {r.distanceKm} km
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyLine>no rides yet. your first upload will appear here.</EmptyLine>
      )}
    </div>
  );
}
