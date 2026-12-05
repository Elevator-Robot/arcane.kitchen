import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, screen, within, waitFor } from '@testing-library/react';
import { kitchenTheme } from '../../utils/kitchenIdentity';
import {
  EMPTY_RECIPE_DRAFT,
  loadRecipeDraftsForOwner,
  saveRecipeDraft,
} from '../../utils/recipeDrafts';
import userEvent from '@testing-library/user-event';
import {
  render,
  defaultRecipeBuilderProps,
  unauthenticatedRecipeBuilderProps,
  mockUserAttributes,
} from '../../test/test-utils';

const createMockRecipe = (overrides: Record<string, unknown> = {}) => ({
  id: 'recipe-1',
  ownerId: 'user-1',
  name: 'Test Recipe',
  description: 'A test recipe',
  createdBy: 'Test Cook',
  createdAt: new Date().toISOString(),
  imageUrl: undefined,
  prepTime: undefined,
  tags: [],
  instructions: ['Mix ingredients'],
  utensils: [],
  ratings: [],
  recipeFingerprint: undefined,
  recipeNameKey: undefined,
  notes: undefined,
  ...overrides,
});

const {
  mockRecipeList,
  mockRecipeGet,
  mockFavoriteList,
  mockUserProfileList,
  mockUserProfileUpdate,
  mockCommentList,
  mockRecipeGetUrl,
  mockRecipeUploadData,
  mockIngredientGet,
  mockRecipeIngredientList,
  mockFeaturedRecipeGet,
  mockRecipeCreate,
  mockRecipeDelete,
  mockFavoriteCreate,
  mockFavoriteDelete,
  mockCommentCreate,
  mockCommentDelete,
} = vi.hoisted(() => ({
  mockRecipeCreate: vi.fn().mockResolvedValue({ data: { id: 'new-id' } }),
  mockRecipeDelete: vi.fn().mockResolvedValue({ data: {} }),
  mockFavoriteCreate: vi
    .fn()
    .mockResolvedValue({ data: { id: 'new-favorite' } }),
  mockFavoriteDelete: vi.fn().mockResolvedValue({ data: {} }),
  mockCommentCreate: vi.fn().mockResolvedValue({ data: { id: 'new-comment' } }),
  mockCommentDelete: vi.fn().mockResolvedValue({ data: {} }),
  mockRecipeList: vi.fn().mockResolvedValue({ data: [], errors: undefined }),
  mockRecipeGet: vi.fn().mockResolvedValue({ data: null, errors: undefined }),
  mockFeaturedRecipeGet: vi.fn().mockResolvedValue({ data: null }),
  mockIngredientGet: vi.fn().mockResolvedValue({
    data: { name: 'Test Ingredient' },
    errors: undefined,
  }),
  mockRecipeIngredientList: vi
    .fn()
    .mockResolvedValue({ data: [], errors: undefined }),
  mockFavoriteList: vi.fn().mockResolvedValue({ data: [], errors: undefined }),
  mockUserProfileUpdate: vi
    .fn()
    .mockResolvedValue({ data: {}, errors: undefined }),
  mockUserProfileList: vi
    .fn()
    .mockResolvedValue({ data: [], errors: undefined }),
  mockCommentList: vi.fn().mockResolvedValue({ data: [], errors: undefined }),
  mockRecipeGetUrl: vi
    .fn()
    .mockResolvedValue({ url: new URL('https://example.com/image.jpg') }),
  mockRecipeUploadData: vi
    .fn()
    .mockReturnValue({ result: Promise.resolve({ path: 'test-path' }) }),
}));

const mockRecipeStorageConfig = vi.hoisted(() =>
  vi.fn(() => ({ Storage: {} }))
);
const mockCreateObjectURL = vi.fn(
  (value: Blob | File) => `blob:${value.size ?? 'mock'}`
);
const mockRevokeObjectURL = vi.fn();
const NativeURL = globalThis.URL;

vi.mock('aws-amplify', () => ({
  Amplify: {
    getConfig: mockRecipeStorageConfig,
  },
}));

vi.mock('aws-amplify/data', () => ({
  generateClient: () => ({
    models: {
      FeaturedRecipe: { get: mockFeaturedRecipeGet },
      Recipe: {
        list: mockRecipeList,
        get: mockRecipeGet,
        create: mockRecipeCreate,
        update: vi.fn().mockResolvedValue({ data: {}, errors: undefined }),
        delete: mockRecipeDelete,
      },
      Ingredient: {
        create: vi.fn().mockResolvedValue({
          data: { id: 'ing-1' },
          errors: undefined,
        }),
        get: mockIngredientGet,
      },
      RecipeIngredient: {
        list: mockRecipeIngredientList,
        create: vi.fn().mockResolvedValue({ data: {}, errors: undefined }),
        delete: vi.fn().mockResolvedValue({ data: {}, errors: undefined }),
      },
      Favorite: {
        list: mockFavoriteList,
        create: mockFavoriteCreate,
        delete: mockFavoriteDelete,
      },
      UserProfile: {
        list: mockUserProfileList,
        create: vi.fn().mockResolvedValue({ data: {}, errors: undefined }),
        update: mockUserProfileUpdate,
        delete: vi.fn().mockResolvedValue({ data: {}, errors: undefined }),
      },
      Comment: {
        list: mockCommentList,
        create: mockCommentCreate,
        update: vi.fn().mockResolvedValue({ data: {}, errors: undefined }),
        delete: mockCommentDelete,
      },
    },
  }),
}));

vi.mock('aws-amplify/storage', () => ({
  getUrl: mockRecipeGetUrl,
  uploadData: mockRecipeUploadData,
}));

const { mockUpdateUserAttributes } = vi.hoisted(() => ({
  mockUpdateUserAttributes: vi.fn().mockResolvedValue({}),
}));

vi.mock('aws-amplify/auth', async () => {
  const actual =
    await vi.importActual<typeof import('aws-amplify/auth')>(
      'aws-amplify/auth'
    );
  return {
    ...actual,
    updateUserAttributes: mockUpdateUserAttributes,
  };
});

Object.defineProperty(globalThis, 'URL', {
  configurable: true,
  value: class extends NativeURL {
    static createObjectURL = mockCreateObjectURL;
    static revokeObjectURL = mockRevokeObjectURL;
  },
});

const renderRecipeBuilder = async (props: Record<string, unknown> = {}) => {
  const { default: RecipeBuilder } = await import('../RecipeBuilder');
  return render(<RecipeBuilder {...(props as any)} />);
};

describe('RecipeBuilder Component', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    mockRecipeList.mockResolvedValue({ data: [], errors: undefined });
    mockRecipeGet.mockResolvedValue({ data: null, errors: undefined });
    mockFeaturedRecipeGet.mockResolvedValue({ data: null });
    mockIngredientGet.mockReset().mockResolvedValue({
      data: { name: 'Test Ingredient' },
      errors: undefined,
    });
    mockRecipeIngredientList
      .mockReset()
      .mockResolvedValue({ data: [], errors: undefined });
    mockFavoriteList.mockResolvedValue({ data: [], errors: undefined });
    mockUserProfileList.mockResolvedValue({ data: [], errors: undefined });
    mockCommentList.mockResolvedValue({ data: [], errors: undefined });
    mockUserProfileUpdate
      .mockReset()
      .mockResolvedValue({ data: {}, errors: undefined });
    mockUpdateUserAttributes.mockClear();
    mockRecipeCreate.mockClear().mockResolvedValue({ data: { id: 'new-id' } });
    mockRecipeDelete.mockClear().mockResolvedValue({ data: {} });
    mockFavoriteCreate
      .mockClear()
      .mockResolvedValue({ data: { id: 'new-favorite' } });
    mockFavoriteDelete.mockClear().mockResolvedValue({ data: {} });
    mockCommentCreate
      .mockClear()
      .mockResolvedValue({ data: { id: 'new-comment' } });
    mockCommentDelete.mockClear().mockResolvedValue({ data: {} });
    if (typeof indexedDB !== 'undefined') {
      indexedDB.deleteDatabase('arcaneKitchenDraft');
    }
  });

  it('renders the social recipe workspace', async () => {
    await renderRecipeBuilder(defaultRecipeBuilderProps);

    expect(await screen.findByText('Arcane Kitchen')).toBeInTheDocument();
    expect(screen.getByText('Emporium')).toBeInTheDocument();
    expect(screen.getByTitle('Create a recipe')).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Search recipes' })
    ).toBeInTheDocument();
  }, 40000);

  it('keeps owner actions on the photo and preserves guarded deletion without opening the recipe', async () => {
    mockRecipeList.mockResolvedValue({
      data: [
        createMockRecipe({ ownerId: 'testuser' }),
        createMockRecipe({ id: 'other', name: 'Another cook’s recipe' }),
      ],
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    const ownedCard = (
      await screen.findByRole('button', {
        name: 'Test Recipe',
      })
    ).closest('article')!;
    const otherCard = (
      await screen.findByRole('button', {
        name: 'Another cook’s recipe',
      })
    ).closest('article')!;

    for (const name of ['Edit', 'Delete']) {
      expect(
        within(ownedCard)
          .getByRole('button', { name })
          .closest('.ak-feed-photo')
      ).not.toBeNull();
      expect(
        within(otherCard).queryByRole('button', { name })
      ).not.toBeInTheDocument();
    }
    for (const card of [ownedCard, otherCard]) {
      expect(
        card.querySelector('.ak-feed-card-body')!.lastElementChild
      ).toHaveClass('ak-card-footer');
    }

    await user.click(within(ownedCard).getByRole('button', { name: 'Delete' }));
    expect(mockRecipeDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
    await user.click(
      within(ownedCard).getByRole('button', {
        name: 'Delete permanently',
      })
    );
    await waitFor(() =>
      expect(mockRecipeDelete).toHaveBeenCalledExactlyOnceWith(
        { id: 'recipe-1' },
        { authMode: 'userPool' }
      )
    );
    expect(ownedCard).not.toBeInTheDocument();
    expect(otherCard).toBeInTheDocument();
  });

  it('keeps a cached own profile and in-progress editor mounted during refresh', async () => {
    const profile = {
      userId: 'testuser',
      username: 'test',
      displayName: 'Test cook',
      avatar: 'witch.webp',
      bio: 'Kitchen lore',
      createdAt: '2020-01-01',
      updatedAt: '2020-01-01',
      needsUsernameSetup: false,
    };
    localStorage.setItem('arcaneKitchen.currentView', 'Build');
    localStorage.setItem(
      'arcaneKitchen.userProfiles',
      JSON.stringify({ testuser: profile })
    );
    window.history.replaceState({}, '', '/u/test');
    let resolveLookup!: (result: unknown) => void;
    const lookup = new Promise((resolve) => {
      resolveLookup = resolve;
    });
    mockUserProfileList.mockImplementation((options) =>
      options?.filter?.username ? lookup : Promise.resolve({ data: [profile] })
    );
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    const section = document.getElementById('profile')!;
    expect(section).not.toHaveClass('hidden');
    expect(document.getElementById('build')).toHaveClass('hidden');
    expect(
      within(section).queryByRole('status', { name: 'Loading profile' })
    ).not.toBeInTheDocument();
    expect(
      within(section).getByRole('heading', { name: 'test' })
    ).toBeInTheDocument();
    await user.click(
      within(section).getByRole('button', { name: 'A note from the chef' })
    );
    await user.click(within(section).getByRole('button', { name: 'edit bio' }));
    const editor = within(section).getByRole('textbox', { name: 'bio' });
    await user.clear(editor);
    await user.type(editor, 'Still writing my kitchen story');
    await act(async () => resolveLookup({ data: [profile] }));
    expect(within(section).getByRole('textbox', { name: 'bio' })).toBe(editor);
    expect(editor).toHaveValue('Still writing my kitchen story');
  });

  it('shows one profile skeleton for an uncached route instead of the viewer’s profile', async () => {
    window.history.replaceState({}, '', '/u/another_cook');
    let resolveLookup!: (result: unknown) => void;
    const lookup = new Promise((resolve) => {
      resolveLookup = resolve;
    });
    mockUserProfileList.mockImplementation((options) =>
      options?.filter?.username ? lookup : Promise.resolve({ data: [] })
    );
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    const section = document.getElementById('profile')!;
    expect(
      within(section).getByRole('status', { name: 'Loading profile' })
    ).toBeInTheDocument();
    expect(
      within(section).queryByRole('heading', { name: 'test' })
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByText('Profile not found')
    ).not.toBeInTheDocument();
    await act(async () =>
      resolveLookup({
        data: [
          {
            id: 'other',
            userId: 'other',
            username: 'another_cook',
            displayName: 'Another cook',
          },
        ],
      })
    );
    expect(
      await within(section).findByRole('heading', { name: 'another_cook' })
    ).toBeInTheDocument();
    expect(
      within(section).queryByRole('status', { name: 'Loading profile' })
    ).not.toBeInTheDocument();
  });

  it.each(['/discover', '/saved', '/build', '/u/other_chef'])(
    'uses the viewer’s saved atmosphere on %s',
    async (path) => {
      window.history.replaceState({}, '', path);
      const profiles = {
        data: [
          {
            id: 'own-profile',
            userId: 'testuser',
            username: 'test',
            displayName: 'Test cook',
            kitchenIdentity: JSON.stringify({
              theme: 'grove',
              calling: 'dough-artificer',
            }),
          },
          {
            id: 'other-profile',
            userId: 'other-user',
            username: 'other_chef',
            displayName: 'Other cook',
            kitchenIdentity: JSON.stringify({
              theme: 'ember',
              calling: 'feast-bard',
            }),
          },
        ],
      };
      mockUserProfileList.mockImplementation(async (options) => ({
        data: profiles.data.filter(
          (profile) =>
            !options?.filter?.username?.eq ||
            profile.username === options.filter.username.eq
        ),
      }));
      await renderRecipeBuilder(defaultRecipeBuilderProps);
      await waitFor(() =>
        expect(
          screen
            .getByRole('main')
            .style.getPropertyValue('--sanctuary-background')
        ).toBe(kitchenTheme('grove').background)
      );
      expect(
        screen.getByRole('main').style.getPropertyValue('--theme-accent')
      ).toBe(kitchenTheme('grove').accent);
      expect(
        screen.getByRole('main').style.getPropertyValue('--theme-surface')
      ).toBe(kitchenTheme('grove').surface);
      const discoverBanner = screen
        .getByRole('heading', { name: 'Emporium' })
        .closest('.ak-discover-intro');
      await waitFor(() =>
        expect(
          discoverBanner?.querySelector('.ak-color-scheme-image-dark')
        ).toHaveAttribute('src', expect.stringContaining('garden-dark.webp'))
      );
      expect(
        discoverBanner?.querySelector('.ak-color-scheme-image-light')
      ).toHaveAttribute('src', expect.stringContaining('garden-light.webp'));
      if (path === '/u/other_chef') {
        expect(
          await screen.findByRole('heading', { name: 'other_chef' })
        ).toBeInTheDocument();
        await waitFor(() =>
          expect(
            document.querySelector('img[src*="manor-light.webp"]')
          ).toBeInTheDocument()
        );
        const banner = document
          .querySelector('img[src*="manor-light.webp"]')
          ?.closest('[style]') as HTMLElement;
        expect(banner).toHaveStyle({
          background: kitchenTheme('ember').background,
        });
        expect(screen.queryByText('The Wyrm')).not.toBeInTheDocument();
      }
    }
  );

  it('applies a successfully saved atmosphere immediately', async () => {
    window.history.replaceState({}, '', '/u/test');
    mockUserProfileList.mockResolvedValue({
      data: [
        {
          id: 'own-profile',
          userId: 'testuser',
          username: 'test',
          displayName: 'Test cook',
          kitchenIdentity: JSON.stringify({ theme: 'grove' }),
        },
      ],
    });
    mockUserProfileUpdate.mockImplementation(async (input) => {
      const profile = {
        id: 'own-profile',
        userId: 'testuser',
        username: 'test',
        displayName: 'Test cook',
        kitchenIdentity:
          input.kitchenIdentity || JSON.stringify({ theme: 'grove' }),
      };
      mockUserProfileList.mockResolvedValue({ data: [profile] });
      return { data: profile };
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await user.click(
      await screen.findByRole('button', { name: 'A note from the chef' })
    );
    await user.click(
      await screen.findByRole('button', { name: 'Change sign' })
    );
    await user.click(screen.getByRole('button', { name: 'The Wyrm' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(
        screen
          .getByRole('main')
          .style.getPropertyValue('--sanctuary-background')
      ).toBe(kitchenTheme('ember').background)
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('clears search and reverses recipe sorting from the search control', async () => {
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);

    const searchInput = screen.getByRole('textbox', { name: 'Search recipes' });
    await user.type(searchInput, 'soup');
    expect(searchInput).toHaveValue('soup');

    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(searchInput).toHaveValue('');

    await user.click(
      screen.getByRole('button', { name: /Sort recipes: newest first/i })
    );
    expect(
      screen.getByRole('button', { name: /Sort recipes: oldest first/i })
    ).toBeInTheDocument();
  });

  it('reports successful searches accurately and clears an empty search', async () => {
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe({ name: 'Lemon pasta' })],
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await screen.findByRole('heading', { name: 'Lemon pasta' });
    const search = screen.getByRole('textbox', { name: 'Search recipes' });
    await user.type(search, 'lemon');
    expect(
      await screen.findByText('1 recipe found for “lemon”')
    ).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'zzzzzz');
    expect(
      await screen.findByText('No recipes match these filters')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(
      await screen.findByRole('heading', { name: 'Lemon pasta' })
    ).toBeInTheDocument();
  });

  it('does not match unrelated recipes against the viewing cook username', async () => {
    mockRecipeList.mockResolvedValue({
      data: [
        createMockRecipe({
          name: 'Lemon pasta',
          description: 'Zesty citrus noodles',
          createdBy: 'another_cook',
        }),
      ],
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await screen.findByRole('heading', { name: 'Lemon pasta' });
    await user.type(
      screen.getByRole('textbox', { name: 'Search recipes' }),
      '@test'
    );
    expect(
      await screen.findByText('No recipes match these filters')
    ).toBeInTheDocument();
  });

  it('shows a recoverable feed failure and retries successfully', async () => {
    mockRecipeList.mockRejectedValue(new Error('network unavailable'));
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Recipes unavailable'
    );
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe({ name: 'Recovered recipe' })],
    });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'Recovered recipe' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps initial and retry loading empty without placeholder tiles or artwork', async () => {
    let finish!: (result: unknown) => void;
    mockRecipeList.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const user = userEvent.setup();
    await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);
    const results = screen.getByRole('region', { name: 'Recipe results' });
    expect(results).toHaveAttribute('aria-busy', 'true');
    expect(results).toBeEmptyDOMElement();
    await act(async () =>
      finish({ data: [], errors: [{ message: 'Network error' }] })
    );
    const error = await within(results).findByRole('alert');
    expect(within(error).queryByRole('img')).not.toBeInTheDocument();
    let retry!: (result: unknown) => void;
    mockRecipeList.mockReturnValue(
      new Promise((resolve) => {
        retry = resolve;
      })
    );
    await user.click(within(error).getByRole('button', { name: 'Try again' }));
    expect(results).toHaveAttribute('aria-busy', 'true');
    expect(results).toBeEmptyDOMElement();
    await act(async () =>
      retry({ data: [createMockRecipe({ name: 'Back in the kitchen' })] })
    );
    expect(
      await within(results).findByRole('heading', {
        name: 'Back in the kitchen',
      })
    ).toBeInTheDocument();
  });

  it('keeps loaded recipe cards mounted during a background refresh', async () => {
    const recipe = createMockRecipe({ name: 'A recipe to keep' });
    mockRecipeList.mockResolvedValue({ data: [recipe] });
    const { rerender } = await renderRecipeBuilder(
      unauthenticatedRecipeBuilderProps
    );
    const title = await screen.findByRole('heading', {
      name: 'A recipe to keep',
    });
    let finish!: (result: unknown) => void;
    mockRecipeList.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const { default: RecipeBuilder } = await import('../RecipeBuilder');
    rerender(<RecipeBuilder {...defaultRecipeBuilderProps} />);
    await waitFor(() =>
      expect(
        screen.getByRole('region', { name: 'Recipe results' })
      ).toHaveAttribute('aria-busy', 'true')
    );
    expect(screen.getByRole('heading', { name: 'A recipe to keep' })).toBe(
      title
    );
    await act(async () => finish({ data: [recipe] }));
  });

  it('closes a recipe with Escape and returns to its base route', async () => {
    mockRecipeList.mockResolvedValue({ data: [createMockRecipe()] });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await user.click(
      await screen.findByRole('heading', { name: 'Test Recipe' })
    );
    expect(
      await screen.findByRole('dialog', { name: 'Test Recipe' })
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('renders comment usernames plainly and inserts one mention marker', async () => {
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe()],
      errors: undefined,
    });
    mockCommentList.mockResolvedValue({
      data: [
        {
          id: 'comment-1',
          recipeId: 'recipe-1',
          userId: 'commenter-1',
          author: '@aphexlog',
          content: 'Looks delicious',
          parentId: null,
          createdAt: new Date().toISOString(),
        },
      ],
      errors: undefined,
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await user.click(
      await screen.findByRole('button', { name: 'Test Recipe' })
    );

    expect(
      await screen.findByRole('button', { name: 'aphexlog' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '@aphexlog' })
    ).not.toBeInTheDocument();

    const commentInput = screen.getByRole('textbox', { name: 'Add a comment' });
    await user.type(commentInput, '@aph');
    await user.click(await screen.findByRole('button', { name: '@aphexlog' }));
    expect(commentInput).toHaveValue('@aphexlog ');

    await user.click(screen.getByRole('button', { name: 'aphexlog' }));
    expect(window.location.pathname).toBe('/u/aphexlog');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Test Recipe' })
      ).not.toBeInTheDocument()
    );
  });

  it('uses community tags without shortcut filters and lets guests deselect a tag', async () => {
    const onRequestAuth = vi.fn();
    const user = userEvent.setup();
    mockRecipeList.mockResolvedValue({
      data: [
        createMockRecipe({ name: 'Cozy soup', tags: ['Comfort', 'comfort'] }),
        createMockRecipe({
          id: 'salad',
          name: 'Garden salad',
          tags: ['Fresh'],
        }),
      ],
    });
    await renderRecipeBuilder({
      ...unauthenticatedRecipeBuilderProps,
      onRequestAuth,
    });
    const tag = await screen.findByRole('button', {
      name: 'Filter by Comfort',
    });
    expect(tag).toHaveAttribute('title', '1 recipe');
    for (const name of ['All', 'Favorites', 'New', 'My recipes']) {
      expect(
        within(document.getElementById('discover')!).queryByRole('button', {
          name,
        })
      ).not.toBeInTheDocument();
    }
    expect(
      within(document.getElementById('discover')!).queryByText('New')
    ).not.toBeInTheDocument();
    await user.click(tag);
    expect(tag).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.queryByRole('heading', { name: 'Garden salad' })
    ).not.toBeInTheDocument();
    await user.click(tag);
    expect(tag).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.getByRole('heading', { name: 'Garden salad' })
    ).toBeInTheDocument();
    expect(onRequestAuth).not.toHaveBeenCalled();
  });

  it.each([
    ['guests', unauthenticatedRecipeBuilderProps],
    ['members', defaultRecipeBuilderProps],
  ])(
    'lets %s combine tags with search, deselect independently, and clear empty results',
    async (_role, props) => {
      const user = userEvent.setup();
      mockRecipeList.mockResolvedValue({
        data: [
          createMockRecipe({
            name: 'Quick garden soup',
            tags: ['Vegetarian', 'Quick'],
          }),
          createMockRecipe({
            id: 'roast',
            name: 'Garden roast',
            tags: ['vegetarian'],
          }),
          createMockRecipe({ id: 'eggs', name: 'Quick eggs', tags: ['Quick'] }),
          createMockRecipe({
            id: 'cake',
            name: 'Chocolate cake',
            tags: ['Dessert'],
          }),
        ],
      });
      await renderRecipeBuilder(props);
      const vegetarian = await screen.findByRole('button', {
        name: 'Filter by Vegetarian',
      });
      const quick = screen.getByRole('button', { name: 'Filter by Quick' });
      await user.click(vegetarian);
      await user.click(quick);
      expect(vegetarian).toHaveAttribute('aria-pressed', 'true');
      expect(quick).toHaveAttribute('aria-pressed', 'true');
      expect(
        screen.getByRole('heading', { name: 'Quick garden soup' })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Garden roast' })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Quick eggs' })
      ).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(
        '1 recipe found matching all 2 selected tags'
      );

      await user.type(
        screen.getByRole('textbox', { name: 'Search recipes' }),
        'roast'
      );
      expect(
        screen.getByText('No recipes match these filters')
      ).toBeInTheDocument();
      await user.click(quick);
      expect(vegetarian).toHaveAttribute('aria-pressed', 'true');
      expect(quick).toHaveAttribute('aria-pressed', 'false');
      expect(
        screen.getByRole('heading', { name: 'Garden roast' })
      ).toBeInTheDocument();
      await user.click(
        screen.getByRole('button', { name: 'Clear tag filters' })
      );
      expect(
        screen.getByRole('textbox', { name: 'Search recipes' })
      ).toHaveValue('roast');
      expect(vegetarian).toHaveAttribute('aria-pressed', 'false');

      await user.click(vegetarian);
      await user.click(
        screen.getByRole('button', { name: 'Filter by Dessert' })
      );
      await user.click(
        screen.getByRole('button', { name: 'Clear all filters' })
      );
      expect(
        screen.getByRole('textbox', { name: 'Search recipes' })
      ).toHaveValue('');
      for (const name of [
        'Quick garden soup',
        'Garden roast',
        'Quick eggs',
        'Chocolate cake',
      ]) {
        expect(screen.getByRole('heading', { name })).toBeInTheDocument();
      }
      expect(vegetarian).toHaveAttribute('aria-pressed', 'false');
      expect(
        screen.getByRole('button', { name: 'Filter by Dessert' })
      ).toHaveAttribute('aria-pressed', 'false');
    }
  );

  it('treats community tags named All as real tags rather than a shortcut', async () => {
    const user = userEvent.setup();
    mockRecipeList.mockResolvedValue({
      data: [
        createMockRecipe({ name: 'Tagged recipe', tags: ['All'] }),
        createMockRecipe({
          id: 'other',
          name: 'Other recipe',
          tags: ['Fresh'],
        }),
      ],
    });
    await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);
    await user.click(
      await screen.findByRole('button', { name: 'Filter by All' })
    );
    expect(
      screen.queryByRole('heading', { name: 'Other recipe' })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Tagged recipe' })
    ).toBeInTheDocument();
  });

  it('activates editor tag suggestions from the keyboard', async () => {
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe({ tags: ['Vegetarian', 'Quick'] })],
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await user.click(screen.getByRole('button', { name: 'Create a recipe' }));
    await user.click(screen.getByText('Tags', { selector: 'summary' }));
    await user.type(screen.getByLabelText('Tags'), 'Vege');
    const suggestion = screen.getByRole('button', { name: /^Vegetarian/ });
    suggestion.focus();
    await user.keyboard('{Enter}');
    expect(
      screen.getByRole('button', { name: 'Remove tag Vegetarian' })
    ).toBeInTheDocument();
  });

  it('shows catwitch recovery for unavailable recipes linked from a collection', async () => {
    window.history.replaceState({}, '', '/saved?recipe=missing');
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    const dialog = await screen.findByRole('dialog', {
      name: 'Recipe unavailable',
    });
    expect(
      within(dialog).getByRole('img', { name: /Two cats in witch hats/ })
    ).toHaveAttribute('src', '/images/catwitch.webp');
    await user.click(
      within(dialog).getByRole('button', { name: 'Back to collection' })
    );
    expect(window.location.pathname).toBe('/u/test');
    expect(window.location.search).toBe('?collection=saved');
  });

  it('opens the editor from search and returns contextually', async () => {
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);

    await user.click(screen.getByRole('button', { name: 'Create a recipe' }));

    expect(window.location.pathname).toBe('/build');
    const buildHeading = screen.getByRole('heading', { name: 'New recipe' });
    expect(buildHeading).toHaveClass('ak-banner-title');
    const buildBanner = buildHeading.closest('header');
    expect(
      buildBanner?.querySelector('.ak-color-scheme-image-light')
    ).toBeInTheDocument();
    expect(
      buildBanner?.querySelector('.ak-color-scheme-image-dark')
    ).toBeInTheDocument();
    expect(screen.queryByText('From your grimoire')).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        'Record the recipe. Let the next keeper make it their own.'
      )
    ).not.toBeInTheDocument();
    expect(screen.getByText('by test')).toBeInTheDocument();
    expect(screen.queryByText('by @test')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to recipes' }));

    expect(window.location.pathname).toBe('/discover');
    expect(screen.getByText('Emporium')).toBeInTheDocument();
  });

  it('updates the post preview as recipe fields change', async () => {
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);

    const nameInput = screen.getAllByPlaceholderText(
      'e.g., Black garlic & wild mushroom broth'
    )[0];
    await user.type(nameInput, 'Roasted Corn Salad');

    expect(
      screen.getByRole('heading', { name: 'Roasted Corn Salad' })
    ).toBeInTheDocument();
  }, 20000);

  it('converts prep minutes to a saved duration and retains optional notes when collapsed', async () => {
    window.history.replaceState({}, '', '/build');
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    const duration = screen.getByRole('spinbutton', {
      name: 'Prep time (minutes)',
    });
    await user.type(duration, '90');
    expect(screen.getByText('1 hr 30 min')).toBeInTheDocument();
    await user.clear(duration);
    expect(screen.queryByText('1 hr 30 min')).not.toBeInTheDocument();
    const disclosure = screen.getByText('Notes & equipment');
    await user.click(disclosure);
    await user.type(screen.getByLabelText('Notes'), 'Keep refrigerated.');
    await user.click(disclosure);
    await user.click(disclosure);
    expect(screen.getByLabelText('Notes')).toHaveValue('Keep refrigerated.');
    expect(screen.getByLabelText('Recipe photo')).toHaveAttribute(
      'type',
      'file'
    );
  });

  it('allows ingredients to be added and removed', async () => {
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);

    const addButtons = screen.getAllByRole('button', {
      name: '+ Add ingredient',
    });
    await user.click(addButtons[0]);
    const ingredientFields = screen.getAllByLabelText('Ingredient');

    expect(ingredientFields.length).toBeGreaterThan(0);

    await user.click(screen.getAllByLabelText('Remove ingredient')[1]);

    expect(screen.getAllByLabelText('Ingredient').length).toBeLessThanOrEqual(
      ingredientFields.length
    );
  }, 10000);

  it('updates the browser URL when a recipe is opened', async () => {
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe()],
      errors: undefined,
    });
    window.history.replaceState({}, '', '/');

    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);

    await user.click(await screen.findByText('Test Recipe'));

    expect(window.location.pathname + window.location.search).toBe(
      '/discover?recipe=recipe-1'
    );
  });

  it('opens a recipe in-place from the profile page without a hard navigation', async () => {
    const user = userEvent.setup();
    mockRecipeList.mockResolvedValue({
      data: [
        createMockRecipe({
          ownerId: 'testuser',
          name: 'Test Recipe',
          createdBy: '@test',
        }),
      ],
      errors: undefined,
    });
    mockUserProfileList.mockResolvedValue({
      data: [
        {
          id: 'own-profile',
          userId: 'testuser',
          username: 'test',
          displayName: 'Test cook',
        },
      ],
      errors: undefined,
    });

    await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      onSignOut: vi.fn(),
    });

    await user.click(
      screen.getByRole('link', { name: 'View your profile, test' })
    );

    const card = (await screen.findAllByText('Test Recipe'))[0];
    await user.click(card);

    expect(window.location.pathname + window.location.search).toBe(
      '/u/test?recipe=recipe-1'
    );
    const dialog = await screen.findByRole('dialog', { name: 'Test Recipe' });
    await user.click(within(dialog).getByRole('button', { name: 'by @test' }));
    expect(window.location.pathname).toBe('/discover');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Test Recipe' })
      ).not.toBeInTheDocument()
    );
    expect(
      await screen.findByRole('button', {
        name: 'Clear author collection @test',
      })
    ).toBeInTheDocument();
  });

  it('filters by recipe author before opening the public profile page', async () => {
    const authorProfile = {
      userId: 'author-user',
      username: 'recipe_author',
      displayName: 'Recipe Author',
      bio: 'Author bio',
      avatar: null,
      needsUsernameSetup: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockRecipeList.mockResolvedValue({
      data: [
        createMockRecipe({
          ownerId: authorProfile.userId,
          createdBy: '@recipe_author',
        }),
        createMockRecipe({
          id: 'recipe-2',
          ownerId: 'another-user',
          name: 'Another Recipe',
          createdBy: '@another_author',
        }),
      ],
      errors: undefined,
    });
    mockFavoriteList.mockResolvedValue({
      data: [
        {
          id: 'favorite-1',
          recipeId: 'recipe-1',
          userId: 'testuser',
        },
      ],
      errors: undefined,
    });
    mockUserProfileList.mockImplementation(async (options = {}) => {
      const username = (options as any).filter?.username?.eq;
      return {
        data:
          !username || username === authorProfile.username
            ? [authorProfile]
            : [],
        errors: undefined,
      };
    });
    window.history.replaceState({}, '', '/saved');

    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);

    await screen.findByRole('heading', { name: 'Saved recipes' });
    const savedSection = document.getElementById('profile');
    expect(savedSection).not.toBeNull();
    await user.click(await within(savedSection!).findByText('Test Recipe'));
    await user.click(
      await within(
        await screen.findByRole('dialog', { name: 'Test Recipe' })
      ).findByRole('button', {
        name: 'by @recipe_author',
      })
    );

    expect(window.location.pathname).toBe('/discover');
    expect(
      await screen.findByRole('button', {
        name: 'Clear author collection @recipe_author',
      })
    ).toBeInTheDocument();
    expect(screen.queryByText('Another Recipe')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: 'Clear author collection @recipe_author',
      })
    );
    expect(await screen.findByText('Another Recipe')).toBeInTheDocument();

    const discoverSection = document.getElementById('discover');
    expect(discoverSection).not.toBeNull();
    await user.click(
      within(discoverSection!).getByRole('button', { name: 'Test Recipe' })
    );
    const recipeDialog = await screen.findByRole('dialog', {
      name: 'Test Recipe',
    });
    expect(
      within(recipeDialog).queryByText('The recipe')
    ).not.toBeInTheDocument();
    expect(
      within(recipeDialog).queryByText('Around the table')
    ).not.toBeInTheDocument();
    await user.click(
      within(recipeDialog).getByRole('button', { name: 'by @recipe_author' })
    );
    expect(
      screen.queryByRole('dialog', { name: 'Test Recipe' })
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole('button', {
        name: 'Clear author collection @recipe_author',
      })
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: 'Clear author collection @recipe_author',
      })
    );
    await user.click(
      within(discoverSection!).getByRole('button', {
        name: 'by @recipe_author',
      })
    );
    await user.click(
      await screen.findByRole('link', { name: 'View author profile' })
    );

    expect(window.location.pathname).toBe('/u/recipe_author');
    expect(await screen.findByLabelText('recipe_author')).toBeInTheDocument();
    const profileSection = document.getElementById('profile');
    expect(profileSection).not.toBeNull();
    expect(
      within(profileSection!).queryByRole('button', { name: 'Drafts' })
    ).not.toBeInTheDocument();
    expect(
      within(profileSection!).queryByRole('button', { name: 'Saved' })
    ).not.toBeInTheDocument();
  });

  it('keeps an invalid shared recipe on its route instead of redirecting home', async () => {
    mockRecipeGet.mockResolvedValue({
      data: null,
      errors: [{ message: 'not found' }],
    });

    window.history.replaceState({}, '', '/recipe/does-not-exist');

    await renderRecipeBuilder(defaultRecipeBuilderProps);

    expect(
      await screen.findByText('Recipe could not be found.')
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/recipe/does-not-exist');
  });

  it('uploads photos to the current identity and saves ingredients in one recipe write', async () => {
    const user = userEvent.setup();
    mockRecipeUploadData.mockClear();

    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await user.click(screen.getByRole('button', { name: 'Create a recipe' }));

    const titleInput = screen.getAllByPlaceholderText(
      'e.g., Black garlic & wild mushroom broth'
    )[0];
    await user.type(titleInput, 'Cloudy Pie');

    const addIngredientButton = screen.getAllByRole('button', {
      name: '+ Add ingredient',
    })[0];
    await user.click(addIngredientButton);

    const ingredientInput = screen.getAllByLabelText('Ingredient')[0];
    await user.type(ingredientInput, 'Flour');
    await user.type(screen.getByLabelText('Step 1'), 'Mix and bake.');

    const fileInput =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();

    const imageFile = new File(['image-data'], 'cloudy-pie.png', {
      type: 'image/png',
    });
    await user.upload(fileInput!, imageFile);

    await user.click(screen.getByRole('button', { name: /publish/i }));

    expect(mockRecipeUploadData).toHaveBeenCalledWith(
      expect.objectContaining({
        path: expect.any(Function),
        data: imageFile,
        options: expect.objectContaining({
          contentType: 'image/png',
        }),
      })
    );
    const path = mockRecipeUploadData.mock.calls[0][0].path({
      identityId: 'identity-123',
    });
    expect(path).toMatch(/^recipe-uploads\/identity-123\/[^/]+\.png$/);
    await waitFor(() => expect(mockRecipeCreate).toHaveBeenCalled());
    expect(JSON.parse(mockRecipeCreate.mock.calls[0][0].ingredients)).toEqual([
      { name: 'Flour', amount: '', unit: '' },
    ]);
  });

  it('copies the shared recipe link with immediate feedback', async () => {
    const user = userEvent.setup();
    const clipboardWriteText = vi.fn().mockResolvedValue(undefined);

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: clipboardWriteText },
    });

    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe()],
      errors: undefined,
    });
    window.history.replaceState({}, '', '/');

    await renderRecipeBuilder(defaultRecipeBuilderProps);

    await user.click(await screen.findByText('Test Recipe'));
    await user.click(await screen.findByRole('button', { name: 'Share' }));

    expect(await screen.findByText('Copied!')).toBeInTheDocument();
    expect(clipboardWriteText).toHaveBeenCalledWith(
      expect.stringContaining('recipe-1')
    );
  }, 20000);

  it('loads checkable ingredients for guests using identity-pool authorization', async () => {
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe()],
      errors: undefined,
    });
    mockRecipeIngredientList.mockResolvedValue({
      data: [{ ingredientId: 'flour', quantity: { amount: '500', unit: 'g' } }],
      errors: undefined,
    });
    mockIngredientGet.mockResolvedValue({
      data: { name: 'flour' },
      errors: undefined,
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);
    await user.click(
      await screen.findByRole('button', { name: 'Test Recipe' })
    );
    expect(
      await screen.findByRole('checkbox', { name: '500 g flour' })
    ).toBeInTheDocument();
    expect(mockIngredientGet).toHaveBeenCalledWith(
      { id: 'flour' },
      { authMode: 'identityPool' }
    );
  });

  it('does not match unrelated possessives when searching for a dish', async () => {
    mockRecipeList.mockResolvedValue({
      data: [
        createMockRecipe({ id: 'mushroom', name: 'Mushroom pasta' }),
        createMockRecipe({ id: 'garden', name: 'The gardener’s bowl' }),
      ],
      errors: undefined,
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);
    await screen.findByRole('button', { name: 'Mushroom pasta' });
    await user.type(
      screen.getByRole('textbox', { name: 'Search recipes' }),
      'mushroom'
    );
    expect(
      screen.getByRole('button', { name: 'Mushroom pasta' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'The gardener’s bowl' })
    ).not.toBeInTheDocument();
  });

  it('opens an admin-selected feature even when it is outside the loaded feed', async () => {
    const featured = createMockRecipe({
      id: 'featured-recipe',
      name: 'Featured hearth bread',
    });
    mockFeaturedRecipeGet.mockResolvedValue({
      data: { id: 'emporium', recipeId: featured.id },
    });
    mockRecipeGet.mockResolvedValue({ data: featured });
    const user = userEvent.setup();
    await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);
    const feature = await screen.findByRole('region', {
      name: 'Featured recipe',
    });
    expect(
      within(feature).getByRole('heading', { name: featured.name })
    ).toBeInTheDocument();
    expect(
      within(feature).queryByRole('link', { name: 'Manage featured recipe' })
    ).not.toBeInTheDocument();
    await user.click(
      within(feature).getByRole('button', { name: 'View recipe' })
    );
    expect(
      await screen.findByRole('dialog', { name: featured.name })
    ).toBeInTheDocument();
  });

  it('restores search, selected tags, their colors, and sorting after reopening the workspace', async () => {
    mockRecipeList.mockResolvedValue({
      data: [
        createMockRecipe({
          id: 'older',
          name: 'Lemon soup',
          tags: ['Dinner'],
          createdAt: '2026-01-01T00:00:00Z',
        }),
        createMockRecipe({
          id: 'newer',
          name: 'Lemon pasta',
          tags: ['Dinner'],
          createdAt: '2026-02-01T00:00:00Z',
        }),
        createMockRecipe({ id: 'other', name: 'Berry pie', tags: ['Dessert'] }),
      ],
      errors: undefined,
    });
    const user = userEvent.setup();
    const view = await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);
    await user.type(
      screen.getByRole('textbox', { name: 'Search recipes' }),
      'lemon'
    );
    await user.click(
      await screen.findByRole('button', { name: 'Filter by Dinner' })
    );
    const color = screen.getByRole('button', { name: 'Filter by Dinner' }).style
      .backgroundColor;
    await user.click(
      screen.getByRole('button', { name: /Sort recipes: newest first/ })
    );
    view.unmount();
    await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);
    expect(screen.getByRole('textbox', { name: 'Search recipes' })).toHaveValue(
      'lemon'
    );
    const tag = await screen.findByRole('button', { name: 'Filter by Dinner' });
    expect(tag).toHaveAttribute('aria-pressed', 'true');
    expect(tag.style.backgroundColor).toBe(color);
    expect(
      screen.getByRole('button', { name: /Sort recipes: oldest first/ })
    ).toBeInTheDocument();
    const results = within(
      screen.getByRole('region', { name: 'Recipe results' })
    );
    expect(results.getAllByRole('heading')[1]).toHaveTextContent('Lemon soup');
    expect(
      results.queryByRole('button', { name: 'Berry pie' })
    ).not.toBeInTheDocument();
  });

  it('shows saved recipes from existing favorites', async () => {
    const user = userEvent.setup();
    mockFavoriteList.mockResolvedValue({
      data: [
        { id: 'legacy-favorite', userId: 'testuser', recipeId: 'recipe-1' },
      ],
    });
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe({ name: 'Saved Recipe' })],
      errors: undefined,
    });

    await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      onSignOut: vi.fn(),
    });

    await user.click(
      screen.getByRole('link', { name: 'View your profile, test' })
    );
    expect(
      screen.queryByRole('link', { name: 'Saved recipes' })
    ).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Saved' }));

    expect(await screen.findByText('Saved recipes')).toBeInTheDocument();
    expect(screen.getAllByText('Saved Recipe').length).toBeGreaterThan(0);
  }, 20000);

  it('does not import another account’s unscoped favorite cache', async () => {
    localStorage.setItem(
      'arcaneKitchen.favoriteRecipeIds',
      JSON.stringify(['recipe-1'])
    );
    mockRecipeList.mockResolvedValue({ data: [createMockRecipe()] });
    window.history.replaceState({}, '', '/u/test?collection=saved');
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await screen.findByRole('heading', { name: 'Saved recipes' });
    expect(
      within(document.getElementById('profile')!).queryByText('Test Recipe')
    ).not.toBeInTheDocument();
    expect(mockFavoriteCreate).not.toHaveBeenCalled();
  });

  it('unsaves existing records using their actual backend IDs', async () => {
    mockFavoriteList.mockResolvedValue({
      data: [
        { id: 'legacy-favorite', userId: 'testuser', recipeId: 'recipe-1' },
      ],
    });
    mockRecipeList.mockResolvedValue({ data: [createMockRecipe()] });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await user.click(
      await screen.findByRole('button', { name: 'Unsave Test Recipe' })
    );
    expect(mockFavoriteDelete).toHaveBeenCalledWith(
      { id: 'legacy-favorite' },
      { authMode: 'userPool' }
    );
  });

  it('ignores an old account’s delayed favorites response', async () => {
    let resolve!: (result: unknown) => void;
    mockFavoriteList.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    );
    mockRecipeList.mockResolvedValue({ data: [createMockRecipe()] });
    const { default: RecipeBuilder } = await import('../RecipeBuilder');
    const view = render(<RecipeBuilder {...defaultRecipeBuilderProps} />);
    await screen.findByText('Test Recipe');
    view.rerender(
      <RecipeBuilder
        {...defaultRecipeBuilderProps}
        currentUser={{ userId: 'another-user', username: 'another' }}
        userAttributes={{ nickname: 'another' }}
      />
    );
    await act(async () =>
      resolve({
        data: [
          { id: 'old-favorite', recipeId: 'recipe-1', userId: 'testuser' },
        ],
      })
    );
    expect(
      await screen.findByRole('button', { name: 'Save Test Recipe' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Unsave Test Recipe' })
    ).not.toBeInTheDocument();
  });

  it('restores an existing recipe photo in an unfinished edit', async () => {
    await saveRecipeDraft({
      ownerId: 'testuser',
      draftId: 'unfinished-edit',
      editingRecipeId: 'recipe-1',
      draft: {
        ...EMPTY_RECIPE_DRAFT,
        name: 'Edited bread',
        imageUrl: 'https://example.com/bread.jpg',
      },
    });
    window.history.replaceState({}, '', '/build');
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await screen.findByDisplayValue('Edited bread');
    expect(screen.getByRole('img', { name: 'Edited bread' })).toHaveAttribute(
      'src',
      'https://example.com/bread.jpg'
    );
  });

  it('loads every feed page without refetching recipes when authors hydrate', async () => {
    mockRecipeList
      .mockClear()
      .mockImplementation(async ({ nextToken, filter }) =>
        filter
          ? { data: [] }
          : nextToken
            ? {
                data: [
                  createMockRecipe({ id: 'second', name: 'Second-page soup' }),
                ],
              }
            : { data: [], nextToken: 'second' }
      );
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    expect(await screen.findByText('Second-page soup')).toBeInTheDocument();
    expect(
      mockRecipeList.mock.calls.filter(([options]) => !options.filter)
    ).toHaveLength(2);
  });

  it('does not reopen a stale shared recipe after navigating away', async () => {
    let resolve!: (result: unknown) => void;
    mockRecipeGet.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      })
    );
    window.history.replaceState({}, '', '/recipe/slow');
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await waitFor(() => expect(mockRecipeGet).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Go to Home' }));
    await act(async () => resolve({ data: createMockRecipe({ id: 'slow' }) }));
    expect(window.location.pathname + window.location.search).toBe('/discover');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not expose hidden recipes through shared links', async () => {
    mockRecipeGet.mockResolvedValue({
      data: createMockRecipe({ isHidden: true }),
    });
    window.history.replaceState({}, '', '/recipe/recipe-1');
    await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);
    expect(
      await screen.findByText('Recipe could not be found.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps a comment draft when GraphQL reports a failed create', async () => {
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe({ ingredients: [] })],
    });
    mockCommentCreate.mockResolvedValue({
      data: null,
      errors: [{ message: 'private diagnostic' }],
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await user.click(await screen.findByText('Test Recipe'));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Test Recipe' })
    );
    await user.type(
      dialog.getByRole('textbox', { name: 'Add a comment' }),
      'Keep my note'
    );
    await user.click(dialog.getByRole('button', { name: 'Post' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'could not be posted'
    );
    expect(dialog.getByRole('textbox', { name: 'Add a comment' })).toHaveValue(
      'Keep my note'
    );
  });

  it('does not remove a comment when backend deletion is rejected', async () => {
    mockRecipeList.mockResolvedValue({
      data: [createMockRecipe({ ingredients: [] })],
    });
    mockCommentList.mockResolvedValue({
      data: [
        {
          id: 'comment',
          userId: 'testuser',
          recipeId: 'recipe-1',
          author: '@test',
          content: 'Existing note',
        },
      ],
    });
    mockCommentDelete.mockResolvedValue({
      data: null,
      errors: [{ message: 'private diagnostic' }],
    });
    const user = userEvent.setup();
    await renderRecipeBuilder(defaultRecipeBuilderProps);
    await user.click(await screen.findByText('Test Recipe'));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Test Recipe' })
    );
    await user.click(await dialog.findByRole('button', { name: 'Delete' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'could not be deleted'
    );
    expect(dialog.getByText('Existing note')).toBeInTheDocument();
  });

  it('autosaves unfinished recipes across navigation and restores them directly in the editor', async () => {
    const user = userEvent.setup();
    const view = await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      onSignOut: vi.fn(),
    });

    await user.click(screen.getByRole('button', { name: 'Create a recipe' }));

    const titleInput = screen.getAllByPlaceholderText(
      'e.g., Black garlic & wild mushroom broth'
    )[0];
    await user.type(titleInput, 'Moonlit Porridge');

    await user.click(screen.getByRole('button', { name: 'Back to recipes' }));
    await waitFor(async () => {
      const records = await loadRecipeDraftsForOwner('testuser');
      expect(records[0]?.draft.name).toBe('Moonlit Porridge');
    });
    await user.click(screen.getByRole('button', { name: 'Create a recipe' }));

    expect(
      screen.getAllByDisplayValue('Moonlit Porridge')[0]
    ).toBeInTheDocument();

    view.unmount();
    await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      onSignOut: vi.fn(),
    });
    expect(
      await screen.findByDisplayValue('Moonlit Porridge')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'View your profile, test' })
    ).toHaveAttribute('href', '/u/test');
    expect(
      screen.queryByRole('link', { name: 'Drafts' })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await user.click(screen.getByRole('button', { name: 'Discard draft' }));
    await waitFor(async () =>
      expect(await loadRecipeDraftsForOwner('testuser')).toEqual([])
    );
  }, 20000);

  it('removes the active draft after publishing', async () => {
    const user = userEvent.setup();
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test-draft');
    const revokeObjectUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);

    await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      onSignOut: vi.fn(),
    });

    await user.click(screen.getByRole('button', { name: 'Create a recipe' }));

    const titleInput = screen.getAllByPlaceholderText(
      'e.g., Black garlic & wild mushroom broth'
    )[0];
    await user.type(titleInput, 'Published Draft');

    const descriptionInput = screen.getByLabelText('Description');
    await user.type(descriptionInput, 'A draft that will be published');

    const ingredientAmount = screen.getByLabelText('Amount');
    const ingredientUnit = screen.getByLabelText('Unit');
    const ingredientName = screen.getByLabelText('Ingredient');
    await user.type(ingredientAmount, '2');
    await user.type(ingredientUnit, 'cups');
    await user.type(ingredientName, 'Flour');

    await user.type(screen.getByLabelText('Step 1'), 'Mix and bake.');
    const fileInput = screen.getByLabelText('Recipe photo') as HTMLInputElement;
    expect(fileInput).not.toBeNull();

    const imageFile = new File(['draft-image'], 'draft-image.jpg', {
      type: 'image/jpeg',
    });
    await user.upload(fileInput as HTMLInputElement, imageFile);

    await waitFor(async () => {
      const records = await loadRecipeDraftsForOwner('testuser');
      expect(records[0]?.draft.name).toBe('Published Draft');
      expect(records[0]?.imageDataUrl).toBeTruthy();
    });
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(window.location.pathname).toBe('/discover'));
    await waitFor(async () =>
      expect(await loadRecipeDraftsForOwner('testuser')).toEqual([])
    );

    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
  }, 20000);

  it('prompts unauthenticated users to sign in before creating', async () => {
    await renderRecipeBuilder(unauthenticatedRecipeBuilderProps);

    expect(
      screen.getAllByRole('button', { name: 'Sign in to create' })[0]
    ).toBeInTheDocument();
    expect(
      screen.getByText('Start publishing your own recipes')
    ).toBeInTheDocument();
  }, 10000);

  it('saves and displays the selected profile picture preset', async () => {
    const user = userEvent.setup();
    await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      onSignOut: vi.fn(),
    });

    await user.click(
      screen.getByRole('link', { name: 'View your profile, test' })
    );

    await user.click(
      await screen.findByRole('button', { name: /edit name and portrait/i })
    );

    const modal = (await screen.findByText('Who are you?')).closest(
      'div.fixed'
    );
    expect(modal).not.toBeNull();

    const presetImg = within(modal as HTMLElement).getAllByRole('img', {
      name: /\.webp$/i,
    })[0];
    const chosenFile = presetImg.getAttribute('alt');
    expect(chosenFile).toBeTruthy();

    await user.click(presetImg);
    await user.click(
      within(modal as HTMLElement).getByRole('button', { name: 'Save changes' })
    );

    const saved = JSON.parse(
      window.localStorage.getItem('arcaneKitchen.userProfiles') || '{}'
    );
    expect(saved['testuser'].avatar).toBe(chosenFile);

    const headerAvatar = screen
      .getByRole('link', { name: 'View your profile, test' })
      .querySelector('img')!;
    expect(headerAvatar.getAttribute('src')).toContain(chosenFile as string);

    expect(mockUpdateUserAttributes).toHaveBeenCalledWith({
      userAttributes: { 'custom:avatar': chosenFile },
    });
  }, 20000);

  it('updates and persists the username from the profile header', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      'arcaneKitchen.userProfiles',
      JSON.stringify({
        testuser: {
          userId: 'testuser',
          username: 'test',
          displayName: 'Test cook',
          bio: '',
          avatar: null,
          createdAt: '2020-01-01T00:00:00.000Z',
          updatedAt: '2020-01-01T00:00:00.000Z',
          needsUsernameSetup: false,
          lastUsernameChange: new Date('2020-01-01').getTime(),
        },
      })
    );
    await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      onSignOut: vi.fn(),
    });

    await user.click(
      screen.getByRole('link', { name: 'View your profile, test' })
    );

    await user.click(
      await screen.findByRole('button', { name: /edit name and portrait/i })
    );
    const nameInput = screen.getByRole('textbox', { name: 'Name' });
    expect(nameInput).toHaveValue('test');
    await user.clear(nameInput);
    await user.type(nameInput, 'mystic_chef');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByRole('heading', { name: 'mystic_chef' })
    ).toBeInTheDocument();

    const saved = JSON.parse(
      window.localStorage.getItem('arcaneKitchen.userProfiles') || '{}'
    );
    expect(saved['testuser'].username).toBe('mystic_chef');
    expect(window.location.pathname).toBe('/u/mystic_chef');
  }, 20000);

  it('shows a newly selected picture even when a stale avatar was synced to Cognito', async () => {
    const user = userEvent.setup();
    await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      userAttributes: { ...mockUserAttributes, 'custom:avatar': 'old.webp' },
      onSignOut: vi.fn(),
    });

    await user.click(
      screen.getByRole('link', { name: 'View your profile, test' })
    );

    await user.click(
      await screen.findByRole('button', { name: /edit name and portrait/i })
    );

    const modal = (await screen.findByText('Who are you?')).closest(
      'div.fixed'
    );
    const presetImg = within(modal as HTMLElement)
      .getAllByRole('img', {
        name: /\.webp$/i,
      })
      .find((img) => img.getAttribute('alt') !== 'old.webp')!;
    const chosenFile = presetImg.getAttribute('alt');
    expect(chosenFile).toBeTruthy();

    await user.click(presetImg);
    await user.click(
      within(modal as HTMLElement).getByRole('button', { name: 'Save changes' })
    );

    const headerAvatar = screen
      .getByRole('link', { name: 'View your profile, test' })
      .querySelector('img')!;
    expect(headerAvatar.getAttribute('src')).toContain(chosenFile as string);
  }, 20000);

  it('adds and persists the profile bio', async () => {
    const user = userEvent.setup();
    await renderRecipeBuilder({
      ...defaultRecipeBuilderProps,
      onSignOut: vi.fn(),
    });

    await user.click(
      screen.getByRole('link', { name: 'View your profile, test' })
    );

    await user.click(
      screen.getByRole('button', { name: 'A note from the chef' })
    );
    await user.click(await screen.findByRole('button', { name: /edit bio/i }));
    await user.type(screen.getByLabelText('bio'), 'Brewer of arcane stews');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Brewer of arcane stews')
    ).toBeInTheDocument();

    const saved = JSON.parse(
      window.localStorage.getItem('arcaneKitchen.userProfiles') || '{}'
    );
    expect(saved['testuser'].bio).toBe('Brewer of arcane stews');

    expect(mockUpdateUserAttributes).toHaveBeenCalledWith({
      userAttributes: { 'custom:bio': 'Brewer of arcane stews' },
    });
  }, 20000);
});
