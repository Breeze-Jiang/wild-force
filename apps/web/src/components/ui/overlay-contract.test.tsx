import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './alert-dialog';
import { Button } from './button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from './dialog';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from './sheet';

describe('overlay component contracts', () => {
  it('renders a closed Dialog trigger through the project Button', () => {
    const html = renderToStaticMarkup(
      <Dialog>
        <DialogTrigger asChild>
          <Button type="button">打开联系窗口</Button>
        </DialogTrigger>
      </Dialog>,
    );

    expect(html).toContain('data-slot="button"');
    expect(html).toContain('data-state="closed"');
    expect(DialogContent).toBeDefined();
    expect(DialogTitle).toBeDefined();
    expect(DialogDescription).toBeDefined();
    expect(DialogClose).toBeDefined();
  });

  it('renders a closed AlertDialog trigger and exports cancel/action boundaries', () => {
    const html = renderToStaticMarkup(
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button">删除会话</Button>
        </AlertDialogTrigger>
      </AlertDialog>,
    );

    expect(html).toContain('data-slot="button"');
    expect(html).toContain('data-state="closed"');
    expect(AlertDialogContent).toBeDefined();
    expect(AlertDialogTitle).toBeDefined();
    expect(AlertDialogDescription).toBeDefined();
    expect(AlertDialogCancel).toBeDefined();
    expect(AlertDialogAction).toBeDefined();
  });

  it('renders a closed Sheet trigger and exports side-aware content', () => {
    const html = renderToStaticMarkup(
      <Sheet>
        <SheetTrigger asChild>
          <Button type="button">打开会话栏</Button>
        </SheetTrigger>
      </Sheet>,
    );

    expect(html).toContain('data-slot="button"');
    expect(html).toContain('data-state="closed"');
    expect(SheetContent).toBeDefined();
    expect(SheetTitle).toBeDefined();
    expect(SheetDescription).toBeDefined();
    expect(SheetClose).toBeDefined();
  });
});
