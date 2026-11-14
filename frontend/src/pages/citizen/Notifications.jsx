import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { m as motion } from 'motion/react';
import { Link2 } from 'lucide-react';
import { IconAnnounce } from '../../components/icons.jsx';
import { useAuth } from '../../features/auth/AuthProvider.jsx';
import { useNotifications } from '../../features/incidents/queries.js';
import { storage } from '../../lib/storage.js';
import { dateTime, timeAgo } from '../../lib/format.js';
import { fadeUp, stagger } from '../../lib/motion.js';
import { Panel } from '../../components/ui/misc.jsx';
import { CardSkeletons, EmptyState, ErrorState, PageHeader } from '../../components/states.jsx';
import { StatusBadge } from '../../components/badges.jsx';
import { tr } from '../../i18n/index.js';
import { getLang } from '../../i18n/index.js';
import { STATUS } from '../../lib/constants.js';

// The message is written by the server in French; in English it is rebuilt from the kind and the incident id.
function notifText(n) {
  if (getLang() === 'fr' || !n.incidentId) return n.message;
  if (n.kind === 'CREATED') return tr('Incident {id} was received.', { id: n.incidentId });
  if (n.kind === 'LINKED') return tr('Your report was grouped with incident {id}.', { id: n.incidentId });
  return tr('Incident {id} is now: {status}.', { id: n.incidentId, status: (STATUS[n.kind]?.label || n.kind).toLowerCase() });
}

export default function Notifications() {
  const { user } = useAuth();
  const { data, error, isLoading, refetch } = useNotifications();
  const [seenBefore] = useState(() => storage.get(`sc_seen_${user.id}`, 0));

  // Opening the page marks everything as read (the badge in the menu disappears).
  useEffect(() => {
    if (!data) return;
    storage.set(`sc_seen_${user.id}`, Date.now());
    window.dispatchEvent(new Event('sc:notifications-seen'));
  }, [data, user.id]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader eyebrow={tr('Espace citoyen')} title={tr('Notifications')} description={tr('Vous êtes prévenu à chaque changement d\'étape des incidents que vous suivez.')} />
      {isLoading ? <CardSkeletons count={4} className="h-20" /> : null}
      {error ? <ErrorState error={error} onRetry={refetch} /> : null}
      {data && !data.length ? <EmptyState icon={IconAnnounce} title={tr('Rien de nouveau')} description={tr('Dès qu\'un opérateur avance sur l\'un de vos incidents, vous le verrez ici.')} /> : null}
      {data?.length ? (
        <motion.ul className="flex flex-col gap-3" variants={stagger(0.035)} initial="hidden" animate="show">
          {data.map((n) => {
            const fresh = new Date(n.createdAt).getTime() > seenBefore;
            return (
              <motion.li key={n.id} variants={fadeUp}>
                <Panel className={`flex flex-col gap-2 p-4 ${fresh ? 'border-accent/35' : ''}`}>
                  <div className="flex items-center justify-between gap-3">
                    {['CREATED', 'LINKED'].includes(n.kind)
                      ? <span className="flex items-center gap-1.5 text-xs font-semibold text-accent"><Link2 className="size-3.5" aria-hidden="true" />{n.kind === 'LINKED' ? tr('Regroupé') : tr('Reçu')}</span>
                      : <StatusBadge status={n.kind} />}
                    <time className="text-xs text-fg-subtle" dateTime={n.createdAt} title={dateTime(n.createdAt)}>{fresh ? <span className="mr-2 font-semibold text-accent">{tr('Nouveau')}</span> : null}{timeAgo(n.createdAt)}</time>
                  </div>
                  <p className="text-sm">{notifText(n)}</p>
                  {n.incidentId ? <Link className="self-start text-sm font-medium text-accent hover:underline" to={`/incidents/${n.incidentId}`}>{tr('Voir l\'incident')}</Link> : null}
                </Panel>
              </motion.li>
            );
          })}
        </motion.ul>
      ) : null}
    </div>
  );
}
