'use client';

import { useEffect, useRef } from 'react';
import styles from './login-experience.module.css';

type ContactDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function ContactDialog({ open, onClose }: ContactDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      titleRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="contact-title"
      onClose={onClose}
    >
      <p className={styles.dialogEyebrow}>ACCESS REQUEST / 04</p>
      <h2 id="contact-title" ref={titleRef} tabIndex={-1}>
        联系管理员
      </h2>
      <p>
        当前是本地演示，尚未接入真实客服。管理员联系方式会在正式内测前单独批准。
      </p>
      <button type="button" onClick={onClose}>
        知道了
      </button>
    </dialog>
  );
}
