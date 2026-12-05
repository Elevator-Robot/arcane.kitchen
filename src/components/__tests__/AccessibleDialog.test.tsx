import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccessibleDialog from '../AccessibleDialog';

it('closes on the backdrop but keeps clicks inside the content open', async () => {
  const user = userEvent.setup();
  const close = vi.fn();
  render(
    <AccessibleDialog label="Example dialog" onClose={close}>
      <div>
        <button type="button">Inside</button>
      </div>
    </AccessibleDialog>
  );
  await user.click(screen.getByRole('button', { name: 'Inside' }));
  expect(close).not.toHaveBeenCalled();
  await user.click(screen.getByRole('dialog'));
  expect(close).toHaveBeenCalledOnce();
});

it('still handles Escape when a framework transition loses focus to body', async () => {
  const user = userEvent.setup();
  const close = vi.fn();
  render(
    <AccessibleDialog label="Changing form" onClose={close}>
      <button>Continue</button>
    </AccessibleDialog>
  );
  (document.activeElement as HTMLElement).blur();
  await user.keyboard('{Escape}');
  expect(close).toHaveBeenCalledOnce();
});

it('isolates background controls and restores the previous scroll setting', () => {
  document.body.style.overflow = 'scroll';
  const { unmount } = render(
    <div>
      <button data-testid="background">Background</button>
      <AccessibleDialog label="Modal" onClose={() => undefined}>
        <button>Inside</button>
      </AccessibleDialog>
    </div>
  );
  expect((screen.getByTestId('background') as HTMLElement).inert).toBe(true);
  expect(document.body.style.overflow).toBe('hidden');
  unmount();
  expect(document.body.style.overflow).toBe('scroll');
  document.body.style.overflow = '';
});
