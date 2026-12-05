import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import WorkspaceScroll from '../WorkspaceScroll';

const content = (
  <>
    <div className="ak-editor-fields">
      <textarea aria-label="Method" />
    </div>
    <div className="ak-editor-preview">Preview</div>
  </>
);

function workspace(isBuild = true, pageKey = 'build') {
  return (
    <WorkspaceScroll isBuild={isBuild} pageKey={pageKey}>
      {content}
    </WorkspaceScroll>
  );
}

describe('WorkspaceScroll', () => {
  it('adds the left-hand step column only when requested', () => {
    const view = render(
      <WorkspaceScroll isBuild withEditorNavigation pageKey="build">
        {content}
      </WorkspaceScroll>
    );
    const rail = view.container.querySelector('.ak-workspace')!;
    expect(rail.className).toContain('lg:grid-cols-[160px_minmax(0,1fr)]');
    view.rerender(workspace());
    expect(rail.className).not.toContain('160px');
  });

  it.each([true, false])(
    'uses a full-width native scroll frame with Build=%s',
    (isBuild) => {
      const { container } = render(workspace(isBuild));
      const frame = container.firstElementChild!;
      expect(frame).toHaveClass('overflow-y-auto', 'flex-1', 'min-h-0');
      expect(frame).not.toHaveClass('ak-page-rail');
      expect(frame.firstElementChild).toHaveClass('ak-page-rail');
      expect(
        frame.firstElementChild?.classList.contains('ak-workspace-build')
      ).toBe(isBuild);
    }
  );

  it('does not intercept native wheel, zoom, horizontal, or field input', () => {
    const { container } = render(workspace());
    for (const target of [
      container.firstElementChild!,
      container.querySelector('textarea')!,
    ]) {
      for (const init of [
        {},
        { ctrlKey: true },
        { shiftKey: true },
        { deltaX: 120 },
        { deltaMode: 1 },
      ]) {
        const event = new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          deltaY: 80,
          ...init,
        });
        target.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
      }
    }
  });

  it('resets page navigation without resetting an unchanged page for overlays', () => {
    const view = render(workspace());
    const frame = view.container.firstElementChild!;
    frame.scrollTop = 120;
    view.rerender(workspace());
    expect(frame.scrollTop).toBe(120);
    view.rerender(workspace(false, 'profile'));
    expect(frame.scrollTop).toBe(0);
  });
});
