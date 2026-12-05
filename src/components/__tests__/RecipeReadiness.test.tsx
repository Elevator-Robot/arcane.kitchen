import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RecipeReadiness from '../RecipeReadiness';
import { EMPTY_RECIPE_DRAFT } from '../../utils/recipeDrafts';

describe('RecipeReadiness', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows four real completeness states without claiming empty work is ready', () => {
    const view = render(
      <RecipeReadiness draft={EMPTY_RECIPE_DRAFT} hasPhoto={false} />
    );
    expect(
      screen.getByText('0 of 4 requirements complete.')
    ).toBeInTheDocument();
    expect(screen.queryByText('Recipe checklist')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(view.container.querySelectorAll('.is-ready')).toHaveLength(0);
    view.rerender(
      <RecipeReadiness
        draft={{
          ...EMPTY_RECIPE_DRAFT,
          name: 'Soup',
          ingredients: [{ id: 1, name: 'Beans', amount: '1', unit: 'cup' }],
          instructions: ['Simmer until tender.'],
        }}
        hasPhoto
      />
    );
    expect(
      screen.getByText('4 of 4 requirements complete.')
    ).toBeInTheDocument();
    expect(view.container.querySelectorAll('.is-ready')).toHaveLength(3);
  });

  for (const reducedMotion of [true, false]) {
    it.each([
      {
        label: 'Essentials: name and photo needed',
        id: 'recipe-name',
        type: 'text',
        hasName: false,
      },
      {
        label: 'Essentials: photo needed',
        id: 'recipe-photo-input',
        type: 'file',
        hasName: true,
      },
      {
        label: 'Ingredients: ingredient needed',
        id: 'recipe-ingredient-0',
        type: 'text',
        hasName: false,
      },
      {
        label: 'Method: step needed',
        id: 'recipe-step-0',
        type: 'text',
        hasName: false,
      },
    ])(
      `jumps to $label with reduced motion=${reducedMotion}`,
      async ({ label, id, type, hasName }) => {
        vi.spyOn(window, 'matchMedia').mockReturnValue({
          matches: reducedMotion,
        } as MediaQueryList);
        render(
          <>
            <RecipeReadiness
              draft={
                hasName
                  ? { ...EMPTY_RECIPE_DRAFT, name: 'Soup' }
                  : EMPTY_RECIPE_DRAFT
              }
              hasPhoto={false}
            />
            <input id={id} type={type} aria-label="Destination" />
          </>
        );
        const field = document.getElementById(id)!;
        const scroll = vi.fn();
        field.scrollIntoView = scroll;
        await userEvent.setup().click(
          screen.getByRole('button', {
            name: `${label}. Go to section.`,
          })
        );
        expect(scroll).toHaveBeenCalledWith({
          block: 'start',
          behavior: reducedMotion ? 'auto' : 'smooth',
        });
        expect(field).toHaveFocus();
      }
    );
  }

  it('tracks the current form section without intercepting native scrolling', () => {
    const view = render(
      <div className="ak-workspace-scroll">
        <fieldset className="ak-editor-fields">
          <RecipeReadiness draft={EMPTY_RECIPE_DRAFT} hasPhoto={false} />
          <h3 id="recipe-essentials-heading">Essentials heading</h3>
          <h3 id="recipe-ingredients-heading">Ingredients heading</h3>
          <h3 id="recipe-method-heading">Method heading</h3>
        </fieldset>
      </div>
    );
    const root = view.container.firstElementChild!;
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({
      top: 100,
    } as DOMRect);
    let positions = [300, 900, 1500];
    screen
      .getAllByRole('heading')
      .forEach((heading, index) =>
        vi
          .spyOn(heading, 'getBoundingClientRect')
          .mockImplementation(() => ({ top: positions[index] }) as DOMRect)
      );
    fireEvent.scroll(root);
    expect(screen.getAllByRole('button')[0]).toHaveAttribute(
      'aria-current',
      'step'
    );
    positions = [-300, 150, 700];
    fireEvent.scroll(root);
    expect(screen.getAllByRole('button')[1]).toHaveAttribute(
      'aria-current',
      'step'
    );
    expect(screen.getAllByRole('button')[0]).not.toHaveAttribute(
      'aria-current'
    );
    Object.defineProperties(root, {
      clientHeight: { value: 400 },
      scrollHeight: { value: 1000 },
    });
    root.scrollTop = 600;
    fireEvent.scroll(root);
    expect(screen.getAllByRole('button')[2]).toHaveAttribute(
      'aria-current',
      'step'
    );
  });
});
