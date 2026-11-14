import { cloneElement, isValidElement, useId } from 'react';
import { cn } from '../../lib/cn.js';
import { tr } from '../../i18n/index.js';

const control = 'w-full rounded-[12px] border border-line-strong bg-white/85 px-3 text-sm text-fg placeholder:text-fg-subtle transition-[border-color,box-shadow] duration-150 hover:border-fg-subtle focus-visible:outline-none focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/15 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/15 disabled:opacity-50';

export function Input({ className, ...props }) {
  return <input className={cn(control, 'h-10', className)} {...props} />;
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn(control, 'min-h-24 py-2.5 leading-relaxed resize-y', className)} {...props} />;
}

export function Select({ className, children, ...props }) {
  return (
    <select className={cn(control, 'h-10 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%23646c8c%27 stroke-width=%272%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27m6 9 6 6 6-6%27/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9', className)} {...props}>
      {children}
    </select>
  );
}

export function Label({ className, ...props }) {
  // eslint-disable-next-line jsx-a11y/label-has-associated-control -- htmlFor is passed by callers
  return <label className={cn('text-sm font-medium text-fg', className)} {...props} />;
}

/**
 * Label + control + hint + error, wired for screen readers.
 * <Field label="E-mail" error={err}><Input ... /></Field>
 */
export function Field({ label, hint, error, optional, className, children }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const child = isValidElement(children)
    ? cloneElement(children, {
      id: children.props.id || id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined,
    })
    : children;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label ? (
        <Label htmlFor={children?.props?.id || id}>
          {label}{optional ? <span className="ml-1 font-normal text-fg-subtle">{tr('(facultatif)')}</span> : null}
        </Label>
      ) : null}
      {child}
      {hint && !error ? <p id={hintId} className="text-xs text-fg-subtle">{hint}</p> : null}
      {error ? <p id={errorId} role="alert" className="text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}
