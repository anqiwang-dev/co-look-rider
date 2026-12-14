import { useNavigate } from 'react-router-dom';
import { HazardRecord } from '../components/HazardRecord';
import { TextLink } from '../components/TextLink';

/* screen 10: the shared hazard record, opened from a marker, a report or a news line */
export function HazardPage() {
  const navigate = useNavigate();
  return (
    <div className="cl-page" style={{ maxWidth: 480 }}>
      <p style={{ marginBottom: 24 }}>
        <TextLink quiet onClick={() => navigate(-1)}>
          back
        </TextLink>
      </p>
      <HazardRecord onOpenReport={(r) => navigate('/reports/' + r.id)} />
    </div>
  );
}
