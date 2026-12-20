import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/utils';

export const cardVariants = cva(
  'rounded-[20px] border border-border transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
  {
    variants: {
      tone: {
        default: 'bg-card text-card-foreground card-soft-shadow',
        subtle: 'bg-muted/60 text-card-foreground',
        emerald:
          'border-primary/20 bg-linear-to-br from-primary/10 via-accent/5 to-card text-card-foreground card-soft-shadow',
        glass:
          'bg-card/80 text-card-foreground backdrop-blur-xl card-soft-shadow',
      },
      interactive: {
        true: 'hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[var(--shadow-soft-hover)] active:translate-y-0 active:scale-[0.99]',
        false: '',
      },
    },
    defaultVariants: {
      tone: 'default',
      interactive: false,
    },
  }
);

export interface CardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  children: ReactNode;
  interactive?: boolean;
  tone?: 'default' | 'subtle' | 'emerald' | 'glass';
}

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { children, interactive = false, tone = 'default', className, ...props },
  ref
) {
  return (
    <div ref={ref} className={cn(cardVariants({ tone, interactive }), className)} {...props}>
      {children}
    </div>
  );
});

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('font-display text-lg font-bold tracking-tight text-foreground', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm leading-relaxed text-muted-foreground', className)} {...props} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-6 pt-0', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-center p-6 pt-0', className)} {...props} />;
}
