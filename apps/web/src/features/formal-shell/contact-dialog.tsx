'use client';

import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../../components/ui/dialog';
import styles from './login-experience.module.css';

type ContactDialogProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
};

export function ContactDialog({ open, onClose, children }: ContactDialogProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className={styles.dialog} onOpenAutoFocus={(event) => { event.preventDefault(); titleRef.current?.focus(); }}>
        <DialogHeader>
          <p className={styles.dialogEyebrow}>ACCESS REQUEST / 04</p>
          <DialogTitle ref={titleRef} tabIndex={-1}>联系管理员</DialogTitle>
          <DialogDescription>
            当前是本地演示，尚未接入真实客服。管理员联系方式会在正式内测前单独批准。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="primary" onClick={onClose}>知道了</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
