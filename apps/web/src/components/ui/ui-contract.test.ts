import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Badge } from './badge';
import { Button } from './button';
import { Checkbox } from './checkbox';
import { Input } from './input';
import { Select, SelectTrigger, SelectValue } from './select';
import { Skeleton } from './skeleton';
import { Textarea } from './textarea';
import { cn } from './utils';

describe('ui utilities', () => {
  it('merges falsy and conditional class values', () => {
    expect(cn('wf-button', false && 'hidden', undefined, 'wf-focus')).toBe('wf-button wf-focus');
  });

  it('renders Button variants and forwards native form attributes', () => {
    const button = renderToStaticMarkup(
      createElement(
        Button,
        { variant: 'primary', type: 'submit', disabled: true, 'aria-label': '保存' },
        '保存',
      ),
    );

    expect(button).toContain('data-slot="button"');
    expect(button).toContain('data-variant="primary"');
    expect(button).toContain('type="submit"');
    expect(button).toContain('disabled=""');
    expect(button).toContain('aria-label="保存"');
  });

  it('renders Input and Textarea with their accessible form attributes', () => {
    const input = renderToStaticMarkup(
      createElement(Input, { name: 'model', required: true, 'aria-invalid': true }),
    );
    const textarea = renderToStaticMarkup(
      createElement(Textarea, { name: 'question', maxLength: 2000 }),
    );

    expect(input).toContain('data-slot="input"');
    expect(input).toContain('name="model"');
    expect(input).toContain('required=""');
    expect(input).toContain('aria-invalid="true"');
    expect(textarea).toContain('data-slot="textarea"');
    expect(textarea).toContain('name="question"');
    expect(textarea).toContain('maxLength="2000"');
  });

  it('renders closed Select and checked Checkbox states through Radix', () => {
    const select = renderToStaticMarkup(
      createElement(
        Select,
        { defaultValue: 'strength' },
        createElement(
          SelectTrigger,
          { 'aria-label': '主题' },
          createElement(SelectValue),
        ),
      ),
    );
    const checkbox = renderToStaticMarkup(
      createElement(Checkbox, { defaultChecked: true, 'aria-label': '确认用途' }),
    );

    expect(select).toContain('data-slot="select-trigger"');
    expect(select).toContain('role="combobox"');
    expect(select).toContain('data-state="closed"');
    expect(select).toContain('aria-expanded="false"');
    expect(checkbox).toContain('data-slot="checkbox"');
    expect(checkbox).toContain('role="checkbox"');
    expect(checkbox).toContain('data-state="checked"');
    expect(checkbox).toContain('aria-checked="true"');
  });

  it('renders branded Badge and decorative Skeleton semantics', () => {
    const badge = renderToStaticMarkup(createElement(Badge, { kind: 'energy' }, '知识库依据'));
    const skeleton = renderToStaticMarkup(createElement(Skeleton));

    expect(badge).toContain('data-slot="badge"');
    expect(badge).toContain('data-kind="energy"');
    expect(skeleton).toContain('data-slot="skeleton"');
    expect(skeleton).toContain('aria-hidden="true"');
  });
});
