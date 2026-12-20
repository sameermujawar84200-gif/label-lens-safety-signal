import { cva, type VariantProps } from 'class-variance-authority';
import { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export type BadgeTone = 'safe' | 'caution' | 'harmful' | 'emerald' | 'neutral' | 'unverified';

export const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none tracking-[0.01em] transition-colors duration-200',
  {
    variants: {
      tone: {
        safe: 'border-safe/35 bg-safe-soft text-safe-foreground',
        caution: 'border-caution/45 bg-caution-soft text-caution-foreground',
        harmful: 'border-harmful/35 bg-harmful-soft text-harmful-foreground',
        emerald: 'border-primary/25 bg-primary/10 text-primary',
        neutral: 'border-border bg-muted text-muted-foreground',
        unverified: 'border-unverified/25 bg-unverified-soft text-unverified-foreground',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  }
);

export interface BadgeProps extends VariantProps<typeof badgeVariants> {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  title?: string;
}

export function Badge({ tone = 'neutral', children, className, title }: BadgeProps) {
  return (
    <span title={title} className={cn(badgeVariants({ tone }), className)}>
      {children}
    </span>
  );
}
