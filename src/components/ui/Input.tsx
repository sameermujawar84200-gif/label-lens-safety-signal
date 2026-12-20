import { forwardRef, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

const CONTROL_BASE =
  'w-full rounded-[12px] border border-border bg-card text-foreground placeholder:text-muted-foreground/75 transition-all focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/25';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(CONTROL_BASE, 'h-11 px-3.5 text-sm', className)} {...props} />;
  }
);

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea ref={ref} className={cn(CONTROL_BASE, 'px-3.5 py-2.5 text-sm', className)} {...props} />
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, ...props }, ref) {
    return <select ref={ref} className={cn(CONTROL_BASE, 'h-11 px-3 text-sm', className)} {...props} />;
  }
);
