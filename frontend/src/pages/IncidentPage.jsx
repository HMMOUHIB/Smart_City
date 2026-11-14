import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../features/auth/AuthProvider.jsx';
import { IncidentDetail } from '../features/incidents/IncidentDetail.jsx';
import { Button } from '../components/ui/button.jsx';
import { tr } from '../i18n/index.js';

export default function IncidentPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const back = user.role === 'CITIZEN' ? { to: '/mes-incidents', label: 'Mes incidents' } : { to: '/operations', label: 'Opérations' };
  return (
    <div className="flex flex-col gap-5">
      <Button asChild variant="ghost" size="sm" className="self-start"><Link to={back.to}><ArrowLeft /> {tr(back.label)}</Link></Button>
      <IncidentDetail id={id} />
    </div>
  );
}
