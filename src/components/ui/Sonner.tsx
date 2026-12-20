import { Toaster as SonnerToaster, toast } from 'sonner';

interface ToasterProps {
  theme?: 'light' | 'dark' | 'system';
}

export function Toaster({ theme = 'system' }: ToasterProps) {
  return (
    <SonnerToaster
      theme={theme}
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            '!rounded-[16px] !border !border-border !bg-card !text-card-foreground !shadow-[var(--shadow-soft)] !font-sans',
          title: '!font-semibold !text-sm',
          description: '!text-muted-foreground !text-xs',
        },
      }}
    />
  );
}

export { toast };
