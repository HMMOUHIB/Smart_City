// Photo pipeline: drag & drop / camera -> type & size check -> compression -> upload with progress
// through the presigned URL -> retry on failure. Upload starts as soon as a photo is chosen,
// so it is usually finished by the time the citizen has typed the description.
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { IconPhoto, IconResolved } from '../../components/icons.jsx';
import { checkImage, compressImage, kb } from '../../lib/image.js';
import { uploadPhoto } from '../../lib/upload.js';
import { describeError } from '../../lib/errors.js';
import { cn } from '../../lib/cn.js';
import { Button } from '../../components/ui/button.jsx';
import { Progress } from '../../components/ui/misc.jsx';
import { tr } from '../../i18n/index.js';

/**
 * value: { key, preview } once uploaded (kept by the parent, so going back a step keeps the photo).
 * onChange({ key, preview } | null). onBusyChange(bool) while compressing/uploading.
 */
export function PhotoPicker({ purpose = 'REPORT', incidentId, value = null, onChange, onBusyChange, compact = false }) {
  const [state, setState] = useState(() => (value ? { phase: 'done', key: value.key, preview: value.preview, progress: 1 } : { phase: 'idle' }));
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => { onBusyChange?.(state.phase === 'compressing' || state.phase === 'uploading'); }, [state.phase, onBusyChange]);

  const start = useCallback(async (file) => {
    const problem = checkImage(file);
    if (problem) { setState({ phase: 'invalid', message: problem }); onChange(null); return; }
    fileRef.current = file;
    abortRef.current?.abort();
    if (state.preview) URL.revokeObjectURL(state.preview);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const preview = URL.createObjectURL(file);
    setState({ phase: 'compressing', preview });
    onChange(null);
    try {
      const out = await compressImage(file);
      setState({ phase: 'uploading', preview, progress: 0, before: out.originalSize, after: out.blob.size });
      const key = await uploadPhoto(out.blob, {
        purpose, incidentId, signal: ctrl.signal,
        onProgress: (p) => setState((s) => (s.phase === 'uploading' ? { ...s, progress: p } : s)),
      });
      setState((s) => ({ ...s, phase: 'done', progress: 1, key }));
      onChange({ key, preview });
    } catch (error) {
      if (error?.name === 'AbortError') return;
      setState((s) => ({ ...s, phase: 'error', error }));
      onChange(null);
    }
  }, [purpose, incidentId, onChange, state.preview]);

  const remove = () => {
    abortRef.current?.abort();
    if (state.preview) URL.revokeObjectURL(state.preview);
    fileRef.current = null;
    setState({ phase: 'idle' });
    onChange(null);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) start(file);
  };

  if (state.phase === 'idle' || state.phase === 'invalid') {
    return (
      <div>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn('flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-4 text-center transition-colors duration-150',
            compact ? 'py-5' : 'py-8', dragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-bg/30')}
        >
          <IconPhoto className="size-7 text-fg-subtle" aria-hidden="true" />
          <p className="text-sm text-fg-muted"><span className="hidden sm:inline">{tr('Glissez une photo ici, ou')} </span>{tr('choisissez une image (JPEG, PNG, WebP)')}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => inputRef.current?.click()}><IconPhoto /> {tr('Choisir une photo')}</Button>
            <Button type="button" variant="secondary" size="sm" className="sm:hidden" onClick={() => { inputRef.current?.setAttribute('capture', 'environment'); inputRef.current?.click(); inputRef.current?.removeAttribute('capture'); }}><IconPhoto /> {tr('Prendre une photo')}</Button>
          </div>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={tr('Choisir une photo')} onChange={(e) => { const f = e.target.files?.[0]; if (f) start(f); e.target.value = ''; }} />
        </div>
        {state.phase === 'invalid' ? <p role="alert" className="mt-2 text-xs font-medium text-danger">{state.message}</p> : null}
      </div>
    );
  }

  const info = state.phase === 'error' ? describeError(state.error) : null;
  return (
    <div className="flex gap-4 rounded-lg border border-line bg-bg/30 p-3">
      <img src={state.preview} alt={tr('Aperçu du fichier choisi')} className="size-24 shrink-0 rounded-md object-cover sm:size-28" />
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className="text-sm" aria-live="polite">
          {state.phase === 'compressing' ? <p className="text-fg-muted">{tr('Optimisation de la photo…')}</p> : null}
          {state.phase === 'uploading' ? <p className="text-fg-muted">{tr('Envoi… {n} %', { n: Math.round(state.progress * 100) })}</p> : null}
          {state.phase === 'done' ? <p className="flex items-center gap-1.5 font-medium text-success"><IconResolved className="size-4" aria-hidden="true" /> {tr('Photo prête')}</p> : null}
          {state.phase === 'error' ? <p className="font-medium text-danger">{info?.title} : {info?.message}</p> : null}
          {state.before ? <p className="text-xs text-fg-subtle">{kb(state.before)} → {kb(state.after)}</p> : null}
        </div>
        {state.phase === 'uploading' || state.phase === 'compressing' ? <Progress value={state.progress || 0.04} label={tr('Progression de l\'envoi')} /> : null}
        <div className="flex gap-2">
          {state.phase === 'error' ? <Button type="button" size="sm" variant="secondary" onClick={() => start(fileRef.current)}><RefreshCw /> {tr('Réessayer')}</Button> : null}
          <Button type="button" size="sm" variant="ghost" onClick={remove}><Trash2 /> {tr('Retirer')}</Button>
        </div>
      </div>
    </div>
  );
}
