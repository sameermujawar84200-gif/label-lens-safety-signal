import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion } from 'motion/react';
import { ButtonHTMLAttributes, forwardRef, ReactNode } from 'react';
import { cn } from '../../lib/utils';

export type ButtonVariant =
  | 'primary'
  | 'gradient'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[12px] font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground shadow-[0_6px_20px_-6px_hsl(160_84%_39%/0.45)] hover:brightness-95',
        gradient:
          'bg-gradient-brand text-white shadow-[0_8px_24px_-8px_hsl(166_82%_38%/0.55)] hover:shadow-[0_12px_28px_-8px_hsl(166_82%_38%/0.65)]',
        secondary:
          'border border-border bg-card text-foreground shadow-[var(--shadow-soft)] hover:bg-muted/70',
        outline:
          'border border-primary/35 bg-card/80 text-foreground hover:border-primary/60 hover:bg-primary/5',
        ghost:
          'text-muted-foreground hover:bg-muted/80 hover:text-foreground',
        danger:
          'border border-harmful/25 bg-harmful-soft text-harmful-foreground hover:brightness-95',
        link:
          'text-primary underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-9 px-3.5 text-xs',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-sm',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onAnimationStart'>,
    VariantProps<typeof buttonVariants> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
  children: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    asChild = false,
    className,
    type = 'button',
    disabled,
    children,
    ...props
  },
  ref
) {
  if (asChild) {
    return (
      <Slot ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props}>
        {children}
      </Slot>
    );
  }

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      className={cn(buttonVariants({ variant, size }), className)}
      {...(props as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
});
