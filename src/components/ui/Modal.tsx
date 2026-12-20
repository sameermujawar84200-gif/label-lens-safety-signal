import { ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from './Dialog';
import { cn } from '../../lib/utils';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  titleId?: string;
  closeLabel?: string;
  maxWidthClass?: string;
  headerBadge?: ReactNode;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  titleId = 'ui-modal-title',
  maxWidthClass = 'max-w-lg',
  headerBadge,
  children,
}: ModalProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={cn(maxWidthClass)}>
        <DialogHeader>
          {headerBadge && <div className="mb-1.5">{headerBadge}</div>}
          <DialogTitle id={titleId}>{title}</DialogTitle>
        </DialogHeader>
        <div>{children}</div>
      </DialogContent>
    </Dialog>
  );
}
