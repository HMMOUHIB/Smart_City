import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getIncidentMainPhoto, incidentPhotoAlt } from '../utils/incidentPhoto.js';
import { m as motion } from 'motion/react';
import { IconVoices } from './icons.jsx';
import { fadeUp } from '../lib/motion.js';
import { timeAgo } from '../lib/format.js';
import { IncidentId, PriorityBadge, StatusBadge } from './badges.jsx';
import { IncidentArt } from './IncidentArt.jsx';
import { toneOf } from '../lib/categoryTone.js';
import { Lifecycle } from './lifecycle.jsx';
import { tr } from '../i18n/index.js';

/** Corner thumbnail: own photo, else an example photo of the incident's type + severity (see utils/incidentPhoto.js), else the old pastel one. */
function Thumb({ report, label, id, severity }) {
  const [failed, setFailed] = useState(false);
  const main = getIncidentMainPhoto({ id, categoryCode: report.categoryCode, severity, photoUrls: [report.photoUrl] });
  const src = failed ? report.photoUrl : main || report.photoUrl;
  if (!src) return null;
  return (
    <img src={src} loading="lazy" onError={() => setFailed(true)} alt={src === main ? incidentPhotoAlt(severity, label) : ''}
      className="absolute -right-2 bottom-3 size-12 rotate-6 rounded-[14px] border-[3px] border-white object-cover shadow-[0_10px_20px_-10px_rgb(30_36_90/0.5)] transition-transform duration-300 group-hover:rotate-0" />
  );
}

/** Citizen card: pastel card tinted by category, organic illustration, status and progress. */
export function IncidentCard({ report }) {
  const inc = report.incident || {};
  const merged = inc.status === 'MERGED';
  const target = merged ? inc.mergedInto : report.incidentId;
  const tone = toneOf(report.categoryCode);
  return (
    <motion.li variants={fadeUp} layout className="list-none">
      <Link to={`/incidents/${target}`}
        style={{ '--tone': tone.c, '--tone-bg': tone.bg }}
        className="incident-card group relative flex h-full flex-col items-center rounded-[34px] px-5 pb-5 pt-4 text-center outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <div className="flex w-full items-center justify-between gap-2">
          <IncidentId className="bg-white/70">{target}</IncidentId>
          <StatusBadge status={inc.status} className="bg-white/80" />
        </div>
        <h3 className="mt-3 line-clamp-1 font-display text-[15px] font-bold">{inc.categoryLabel}</h3>

        <div className="relative my-1">
          <IncidentArt code={report.categoryCode} seed={target} size={150} />
          <Thumb report={report} label={inc.categoryLabel} id={target} severity={inc.severity ?? report.severity} />
        </div>

        <p className="line-clamp-2 max-w-[32ch] text-sm leading-relaxed text-fg-muted">{report.description}</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-fg-subtle">
          <PriorityBadge level={inc.priorityLevel} className="bg-white/80" />
          {inc.reportCount > 1 ? <span className="flex items-center gap-1"><IconVoices className="size-3.5" aria-hidden="true" />{tr('{n} signalements', { n: inc.reportCount })}</span> : null}
          <span>{tr('mis à jour {when}', { when: timeAgo(inc.updatedAt || report.createdAt) })}</span>
        </div>
        {!merged && inc.status ? <div className="mt-auto w-full max-w-xs pt-4"><Lifecycle status={inc.status} compact /></div> : null}
      </Link>
    </motion.li>
  );
}
