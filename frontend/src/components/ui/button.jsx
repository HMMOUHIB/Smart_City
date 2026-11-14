import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '../../lib/cn.js';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium select-none transition-[background,color,box-shadow,transform,opacity] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // Own v4 styles in index.css (.btn-primary, .btn-soft, .btn-icon). `hud` and `frost` kept as aliases.
        primary: 'btn-primary rounded-full font-semibold',
        soft: 'btn-soft rounded-full font-semibold',
        hud: 'btn-soft rounded-full font-semibold',
        frost: 'btn-icon',
        secondary: 'btn-soft rounded-full',
        ghost: 'rounded-full text-fg-muted hover:text-fg hover:bg-panel-hover',
        outline: 'rounded-full border border-line-strong text-fg hover:border-accent hover:text-accent',
        danger: 'rounded-full bg-danger text-white shadow-[0_10px_22px_-10px_var(--color-danger)] hover:brightness-110 font-semibold',
        link: 'text-accent underline-offset-4 hover:underline px-0 h-auto',
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'size-10',
        'icon-sm': 'size-8',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export function Button({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp className={cn(buttonVariants({ variant, size }), className)} disabled={asChild ? undefined : disabled || loading} aria-busy={loading || undefined} {...props}>
      {asChild ? children : (
        <>
          {loading ? <span className="spinner-dual text-base" aria-hidden="true" /> : null}
          {children}
        </>
      )}
    </Comp>
  );
}
