import {
  test,
  expect,
  visit,
  inspect,
  previewScenario,
  seedMoreRecipes,
} from './helpers';

test('discovery, search, tags, sort, empty state, and copy', async ({
  checkedPage: page,
}, info) => {
  await visit(page);
  await expect(page.locator('.ak-feed-card')).toHaveCount(7);
  await inspect(page, info, 'emporium');
  await expect(
    page.getByText(
      /Every recipe has a story|From our kitchens to yours|Good food is better shared|A gathering of curious cooks|Pull up a chair/
    )
  ).toHaveCount(0);
  await page
    .getByRole('textbox', { name: 'Search recipes', exact: true })
    .fill('mushroom');
  await expect(page.locator('.ak-feed-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await page
    .getByRole('button', { name: 'Filter by Vegetarian', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Filter by Vegetarian', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Sort recipes/ }).click();
  await expect(
    page.getByRole('button', { name: /Sort recipes: oldest/ })
  ).toBeVisible();
  await page
    .getByRole('textbox', { name: 'Search recipes', exact: true })
    .fill('no-such-recipe');
  await expect(page.getByText('No recipes match these filters')).toBeVisible();
  await inspect(page, info, 'empty-search');
  await page
    .getByRole('button', { name: 'Clear all filters', exact: true })
    .click();
  await expect(page.locator('.ak-feed-card')).toHaveCount(7);
});

test('card rows align with mixed ownership, multiline titles and short descriptions', async ({
  checkedPage: page,
}, info) => {
  await visit(page, 'member');
  await page.evaluate(
    async ({ modulePath }) => {
      const { mockClient } = await import(modulePath);
      await mockClient.models.Recipe.update({
        id: 'preview-recipe-1',
        name: 'Slow-roasted vegetables with white beans, lemon and a toasted seed dressing',
      });
      await mockClient.models.Recipe.update({
        id: 'preview-recipe-2',
        description: '',
      });
    },
    { modulePath: '/src/preview/client.ts' }
  );
  await page.reload();
  await expect(page.locator('.ak-feed-card')).toHaveCount(7);
  await expect(
    page.locator('.ak-feed-photo > .ak-card-owner-actions')
  ).toHaveCount(3);
  await expect(
    page.locator('.ak-feed-card-body > :last-child:not(.ak-card-footer)')
  ).toHaveCount(0);
  const verifyRows = async () => {
    await page.evaluate(() => document.fonts.ready);
    const rows = await page.locator('.ak-feed-card').evaluateAll((cards) => {
      const groups: Record<string, Record<string, number>[]> = {};
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        const item: Record<string, number> = { height: box.height };
        for (const selector of [
          '.ak-feed-photo',
          '.ak-card-byline',
          '.ak-feed-title',
          '.ak-card-description',
          '.ak-card-footer',
        ])
          item[selector] =
            card.querySelector(selector)!.getBoundingClientRect().top - box.top;
        item.footerBottomGap =
          box.bottom -
          card.querySelector('.ak-card-footer')!.getBoundingClientRect().bottom;
        // A decorative hover/focus lift must not change the logical grid row.
        (groups[String((card as HTMLElement).offsetTop)] ||= []).push(item);
      }
      return Object.values(groups);
    });
    for (const row of rows) {
      for (const card of row) {
        expect(
          card.footerBottomGap,
          'Time and hearts stay at the bottom'
        ).toBeLessThanOrEqual(18);
      }
      for (const key of Object.keys(row[0])) {
        const positions = row.map((card) => card[key]);
        expect(
          Math.max(...positions) - Math.min(...positions),
          `${key} must align within a card row`
        ).toBeLessThanOrEqual(1);
      }
    }
    const controls = await page
      .locator('.ak-card-owner-actions button')
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const box = button.getBoundingClientRect();
          const photo = button
            .closest('.ak-feed-photo')!
            .getBoundingClientRect();
          return {
            height: box.height,
            contained:
              box.top >= photo.top &&
              box.bottom <= photo.bottom &&
              box.left >= photo.left &&
              box.right <= photo.right,
          };
        })
      );
    for (const control of controls) {
      expect(
        control.height,
        'Owner controls remain touch-sized'
      ).toBeGreaterThanOrEqual(44);
      expect(control.contained, 'Owner controls stay inside the photo').toBe(
        true
      );
    }
    return rows;
  };
  const memberLayout = await verifyRows();
  await page.locator('.ak-feed-card').nth(3).scrollIntoViewIfNeeded();
  await inspect(page, info, 'aligned-member-cards');
  const deleteButton = page
    .locator('.ak-card-owner-actions')
    .first()
    .getByRole('button', { name: 'Delete', exact: true });
  await deleteButton.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Delete permanently', exact: true })
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Delete permanently', exact: true })
    .evaluate((button) => button.blur());
  await page.mouse.move(0, 0);
  expect(
    await verifyRows(),
    'Delete confirmation cannot move card content'
  ).toEqual(memberLayout);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await inspect(page, info, 'aligned-owner-confirmation');
  await page
    .getByRole('button', { name: 'View as guest', exact: true })
    .click();
  await expect(page.locator('.ak-card-owner-actions')).toHaveCount(0);
  expect(
    await verifyRows(),
    'Ownership cannot change card content positions'
  ).toEqual(memberLayout);
  await inspect(page, info, 'aligned-guest-cards');
});

test('both page gutters scroll in either direction without bypassing dialogs or trapping the editor', async ({
  checkedPage: page,
}, info) => {
  await visit(page, 'admin');
  await seedMoreRecipes(page, 30);
  await page.reload();
  const viewport = page.viewportSize()!;
  const checkGutters = async (
    selector = '.ak-workspace-scroll',
    sides = [1, viewport.width - 2]
  ) => {
    const scroller = page.locator(selector);
    await expect
      .poll(() =>
        scroller.evaluate(
          (element) => element.scrollHeight - element.clientHeight
        )
      )
      .toBeGreaterThan(100);
    const frame = (await page.locator('.ak-workspace-scroll').boundingBox())!;
    for (const x of sides) {
      await scroller.evaluate((element) => {
        element.scrollTop = 0;
      });
      await page.mouse.move(x, frame.y + Math.min(frame.height / 2, 300));
      await page.mouse.wheel(0, 250);
      await expect
        .poll(() => scroller.evaluate((element) => element.scrollTop))
        .toBeGreaterThan(0);
      await page.mouse.wheel(0, -350);
      await expect
        .poll(() => scroller.evaluate((element) => element.scrollTop))
        .toBe(0);
    }
  };
  await checkGutters();
  const opener = page.locator('.ak-feed-title button').first();
  const recipeName = await opener.innerText();
  await opener.click();
  const dialog = page.getByRole('dialog', {
    name: recipeName,
    exact: true,
  });
  await expect(dialog).toBeVisible();
  const scrollBefore = await page
    .locator('.ak-workspace-scroll')
    .evaluate((element) => element.scrollTop);
  await page.mouse.move(1, viewport.height / 2);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(() => dialog.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  expect(
    await page
      .locator('.ak-workspace-scroll')
      .evaluate((element) => element.scrollTop)
  ).toBe(scrollBefore);
  await page.keyboard.press('Escape');
  expect(
    await page
      .locator('.ak-workspace-scroll')
      .evaluate((element) => element.scrollTop)
  ).toBe(scrollBefore);
  for (const path of [
    '/u/rowan',
    '/u/rowan?collection=saved',
    '/u/rowan?workspace=backrooms',
  ]) {
    await page.goto(path);
    await checkGutters();
  }
  await inspect(page, info, 'full-width-profile-scroll');
  await page.goto('/build');
  await page
    .getByRole('button', { name: 'Load an example', exact: true })
    .click();
  await checkGutters();
  for (const selector of ['.ak-editor-fields', '.ak-editor-preview']) {
    const pane = await page.locator(selector).evaluate((element) => ({
      overflow: getComputedStyle(element).overflowY,
      extraHeight: element.scrollHeight - element.clientHeight,
    }));
    expect(pane.overflow).toBe('visible');
    expect(pane.extraHeight).toBeLessThanOrEqual(1);
  }
  await inspect(page, info, 'full-width-editor-scroll');
});

test('recipe cooking progress, nested lightbox, keyboard, author and profile routes', async ({
  checkedPage: page,
}, info) => {
  await visit(page);
  const opener = page.getByRole('button', {
    name: 'Forest mushroom tagliatelle',
    exact: true,
  });
  await opener.click();
  const dialog = page.getByRole('dialog', {
    name: 'Forest mushroom tagliatelle',
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await inspect(page, info, 'recipe');
  await page
    .getByRole('button', { name: 'View full-size image', exact: true })
    .click();
  await expect(
    page.getByRole('dialog', {
      name: 'Full-size image of Forest mushroom tagliatelle',
    })
  ).toBeVisible();
  await inspect(page, info, 'lightbox');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'View full-size image', exact: true })
  ).toBeFocused();
  const checks = dialog.getByRole('checkbox');
  await expect(checks).toHaveCount(10);
  await checks.nth(0).check();
  await checks.nth(6).check();
  await expect(dialog.getByText('1 of 4 steps complete')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox').nth(0)).toBeChecked();
  await expect(page.getByRole('checkbox').nth(6)).toBeChecked();
  await page.getByRole('button', { name: 'Close recipe', exact: true }).click();
  await expect(page).toHaveURL(/\/discover$/);
  await opener.click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'by @rowan', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Recipes by @rowan')).toBeVisible();
  await page.getByRole('link', { name: 'View author profile' }).click();
  await expect(page).toHaveURL(/\/u\/rowan$/);
  await page
    .getByRole('button', { name: 'A note from the chef', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'About', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Edit name and portrait' })
  ).toHaveCount(0);
  await inspect(page, info, 'public-profile');
});

test('member editor validation, immediate refresh recovery, discard guard, publish and preview', async ({
  checkedPage: page,
}, info) => {
  await visit(page, 'member', '/build');
  const checklist = page.locator('.ak-readiness-items button');
  await expect(checklist).toHaveCount(3);
  await expect(page.locator('.ak-step-connector')).toHaveCount(2);
  await expect(page.getByText('Recipe checklist', { exact: true })).toHaveCount(
    0
  );
  await expect(page.getByText('Before you share', { exact: true })).toHaveCount(
    0
  );
  await expect(
    page.getByRole('heading', { name: 'Preview', exact: true })
  ).toHaveCount(0);
  if (page.viewportSize()!.width >= 1024) {
    const navigationBox = (await page
      .getByRole('navigation', { name: 'Recipe sections' })
      .boundingBox())!;
    const formBox = (await page
      .locator('#recipe-essentials-section')
      .boundingBox())!;
    expect(navigationBox.x + navigationBox.width).toBeLessThanOrEqual(
      formBox.x
    );
  }
  const verifySectionAlignment = async () => {
    if (page.viewportSize()!.width < 1024) return;
    const offsets = await checklist.evaluateAll((buttons) =>
      buttons.map((button) => {
        const marker = button
          .querySelector('.ak-readiness-marker')!
          .getBoundingClientRect();
        const heading = document
          .getElementById(button.getAttribute('data-heading')!)!
          .getBoundingClientRect();
        return Math.abs(
          marker.top + marker.height / 2 - heading.top - heading.height / 2
        );
      })
    );
    for (const offset of offsets)
      expect(
        offset,
        'Step markers align with their form headings'
      ).toBeLessThanOrEqual(6);
  };
  await verifySectionAlignment();
  const rows = await checklist.evaluateAll((buttons) =>
    buttons.map((button) => {
      const box = button.getBoundingClientRect();
      return {
        top: box.top,
        bottom: box.bottom,
        left: box.left,
        width: box.width,
      };
    })
  );
  for (let index = 1; index < rows.length; index++) {
    expect(rows[index].top).toBeGreaterThanOrEqual(rows[index - 1].bottom);
    expect(rows[index].left).toBe(rows[0].left);
    expect(rows[index].width).toBe(rows[0].width);
  }
  await checklist.first().scrollIntoViewIfNeeded();
  await inspect(page, info, 'vertical-recipe-checklist');
  await checklist.first().click();
  await expect(page.getByLabel('Recipe name', { exact: true })).toBeFocused();
  await checklist.last().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Step 1', { exact: true })).toBeFocused();
  await expect(checklist.last()).toHaveAttribute('aria-current', 'step');
  const actions = page.getByRole('region', { name: 'Recipe actions' });
  await expect(
    actions.getByRole('button', { name: 'Publish', exact: true })
  ).toBeInViewport();
  const actionsBox = (await actions.boundingBox())!;
  const scrollBox = (await page.locator('.ak-workspace-scroll').boundingBox())!;
  expect(actionsBox.y + actionsBox.height).toBeLessThanOrEqual(scrollBox.y + 1);
  await expect(
    page.getByRole('button', { name: 'Publish', exact: true })
  ).toBeEnabled();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('recipe name');
  await expect(page.getByLabel('Recipe name', { exact: true })).toBeFocused();
  await page
    .getByLabel('Recipe name', { exact: true })
    .fill('Release review recipe');
  await checklist.first().click();
  await expect(page.getByLabel('Recipe photo', { exact: true })).toBeFocused();
  await page.reload();
  await expect(page.getByLabel('Recipe name', { exact: true })).toHaveValue(
    'Release review recipe'
  );
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Discard this draft?' })
  ).toBeVisible();
  await inspect(page, info, 'discard-confirmation');
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await page
    .getByRole('button', { name: 'Back to recipes', exact: true })
    .click();
  await page
    .locator('.ak-card-owner-actions')
    .first()
    .getByRole('button', { name: 'Edit', exact: true })
    .click();
  await expect(page).toHaveURL(/\/build$/);
  await expect(page.getByLabel('Recipe name', { exact: true })).toHaveValue(
    'Release review recipe'
  );
  await expect(page.getByRole('alert')).toContainText('unfinished recipe');
  await page
    .getByLabel('Description', { exact: true })
    .fill('A recipe for the release review.');
  await page.getByLabel('Ingredient', { exact: true }).first().fill('Flour');
  await page.getByLabel('Amount', { exact: true }).first().fill('2');
  await page.getByLabel('Unit', { exact: true }).first().fill('cups');
  await page
    .getByRole('button', { name: '+ Add ingredient', exact: true })
    .click();
  await page.getByLabel('Ingredient', { exact: true }).last().fill('Salt');
  await page.getByLabel('Amount', { exact: true }).last().fill('1');
  await page.getByLabel('Unit', { exact: true }).last().fill('pinch');
  await verifySectionAlignment();
  await page
    .getByLabel('Step 1', { exact: true })
    .fill('Mix and bake for 20 minutes.');
  await page.getByLabel('Prep time (minutes)', { exact: true }).fill('90');
  await page
    .getByLabel('Recipe photo', { exact: true })
    .setInputFiles('src/preview/images/pasta.webp');
  await expect(
    page.getByRole('button', { name: 'Publish', exact: true })
  ).toBeEnabled();
  await page.reload();
  await expect(page.getByLabel('Recipe name', { exact: true })).toHaveValue(
    'Release review recipe'
  );
  await expect(
    page
      .getByRole('region', { name: 'Recipe preview' })
      .getByRole('img', { name: 'Release review recipe', exact: true })
  ).toBeVisible();
  await page.locator('summary').filter({ hasText: /^Tags/ }).click();
  await page.getByLabel('Tags', { exact: true }).fill('Review');
  await page.getByLabel('Tags', { exact: true }).press('Enter');
  await page
    .locator('summary')
    .filter({ hasText: /^Notes & equipment/ })
    .click();
  await page
    .getByLabel('Notes', { exact: true })
    .fill('Keep refrigerated for up to two days.');
  await page
    .getByRole('button', { name: '+ Add utensil', exact: true })
    .click();
  await page.getByLabel('Utensil', { exact: true }).fill('Mixing bowl');
  await verifySectionAlignment();
  await inspect(page, info, 'editor-optionals');
  await expect(
    actions.getByRole('button', { name: 'Publish', exact: true })
  ).toBeInViewport();
  await expect(
    actions.getByRole('button', { name: 'Discard', exact: true })
  ).toBeInViewport();
  await page
    .getByLabel('Recipe name', { exact: true })
    .scrollIntoViewIfNeeded();
  await inspect(page, info, 'editor');
  await page
    .getByRole('region', { name: 'Recipe preview', exact: true })
    .locator('.ak-recipe-media')
    .scrollIntoViewIfNeeded();
  await inspect(page, info, 'recipe-preview');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page).toHaveURL(/\/discover$/);
  await expect(
    page.getByRole('button', { name: 'Release review recipe', exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Published to the shared recipe feed.' })
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Release review recipe', exact: true })
  ).toBeVisible();
});

test('profile identity, bio, sign, familiar, sanctuary, saved collection and share', async ({
  checkedPage: page,
  context,
}, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await visit(page, 'member', '/u/rowan');
  await page.getByRole('button', { name: 'Edit name and portrait' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Who are you?' })
  ).toBeVisible();
  await inspect(page, info, 'portrait-picker');
  await page.getByRole('button', { name: 'juniper', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page
    .getByRole('button', { name: 'A note from the chef', exact: true })
    .click();
  await page.getByRole('button', { name: 'edit bio', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'bio', exact: true })
    .fill('A short biography. '.repeat(20));
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Change sign', exact: true }).click();
  await inspect(page, info, 'sign-picker');
  await page.getByRole('button', { name: 'The Mage', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Change familiar', exact: true })
    .click();
  await inspect(page, info, 'familiar-picker');
  await page.getByRole('button', { name: 'Luna', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByText('Luna', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Change sanctuary', exact: true })
    .click();
  await inspect(page, info, 'sanctuary-picker');
  await page
    .getByRole('button', { name: 'The Observatory', exact: true })
    .click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Saved', exact: true }).click();
  await expect(page).toHaveURL(/collection=saved/);
  await expect(page.locator('.ak-profile-recipe-grid > div')).toHaveCount(3);
  await inspect(page, info, 'private-saved');
  await page
    .getByRole('button', { name: 'Share profile', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Share profile' })
  ).toContainText('Copied!');
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('/u/rowan');
});

test('bounded pagination across community, profile, saved, comments, replies and admin', async ({
  checkedPage: page,
}, info) => {
  await visit(page, 'admin');
  await seedMoreRecipes(page);
  await page.reload();
  await expect(page.locator('.ak-feed-card')).toHaveCount(24);
  await page
    .getByRole('button', { name: 'Load more recipes', exact: true })
    .click();
  await expect(page.locator('.ak-feed-card')).toHaveCount(48);
  await inspect(page, info, 'feed-pagination');
  await page.goto('/u/rowan');
  await expect(page.locator('.ak-profile-recipe-grid > div')).toHaveCount(25);
  await page
    .getByRole('button', { name: 'Load more recipes', exact: true })
    .click();
  await expect(page.locator('.ak-profile-recipe-grid > div')).toHaveCount(49);
  await page.getByRole('button', { name: 'Saved', exact: true }).click();
  await expect(page.locator('.ak-profile-recipe-grid > div')).toHaveCount(24);
  await page
    .getByRole('button', { name: 'Load more recipes', exact: true })
    .click();
  await expect(page.locator('.ak-profile-recipe-grid > div')).toHaveCount(48);
  await page.goto('/discover?recipe=preview-recipe-0');
  const dialog = page.getByRole('dialog', {
    name: 'Forest mushroom tagliatelle',
    exact: true,
  });
  await expect(dialog.getByText('Comment 54', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Comment 45', { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Load more comments' }).click();
  await expect(dialog.getByText('Comment 45', { exact: true })).toBeVisible();
  while (
    await dialog.getByRole('button', { name: 'Load more comments' }).count()
  ) {
    await dialog.getByRole('button', { name: 'Load more comments' }).click();
  }
  await dialog
    .getByText('Made this with chestnut mushrooms', { exact: false })
    .scrollIntoViewIfNeeded();
  const root = dialog.locator('div').filter({
    has: page.getByText('Made this with chestnut mushrooms', {
      exact: false,
    }),
  });
  await root
    .getByRole('button', { name: 'View replies', exact: true })
    .last()
    .click();
  await expect(dialog.getByText('Reply 0', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Reply 14', { exact: true })).toHaveCount(0);
  await dialog
    .getByRole('button', { name: 'Load more replies', exact: true })
    .click();
  await expect(dialog.getByText('Reply 14', { exact: true })).toBeVisible();
  await inspect(page, info, 'comment-pagination');
  await page.getByRole('button', { name: 'Close recipe', exact: true }).click();
  await page.goto('/u/rowan?workspace=backrooms');
  await expect(
    page.getByRole('region', { name: 'Backrooms' }).locator('article')
  ).toHaveCount(10);
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.getByText('Page 2', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Previous page', exact: true })
    .click();
  await expect(page.getByText('Page 1', { exact: true })).toBeVisible();
  await inspect(page, info, 'admin-pagination');
});

test('Backrooms sections, featured recipe, transfer search and guarded mutations', async ({
  checkedPage: page,
}, info) => {
  await visit(page, 'admin', '/u/rowan?workspace=backrooms');
  const admin = page.getByRole('region', { name: 'Backrooms', exact: true });
  await expect(admin.locator('article')).toHaveCount(7);
  await admin.scrollIntoViewIfNeeded();
  await inspect(page, info, 'admin-recipes');
  await admin
    .getByRole('button', { name: /^Transfer Forest mushroom/ })
    .click();
  await expect(
    page.getByRole('button', { name: /sage.*sage@example.test/ })
  ).toBeVisible();
  await inspect(page, info, 'transfer');
  await page.getByRole('button', { name: 'Close transfer panel' }).click();
  for (const name of ['Comments', 'Users', 'Activity log', 'Reports']) {
    await page
      .getByRole('navigation', { name: 'Admin sections' })
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .click();
    await expect(
      admin.getByRole('heading', { name, exact: true }).first()
    ).toBeVisible();
    await admin.scrollIntoViewIfNeeded();
    await inspect(
      page,
      info,
      `admin-${name.toLowerCase().replaceAll(' ', '-')}`
    );
  }
  await page
    .getByRole('navigation', { name: 'Admin sections' })
    .getByRole('button', { name: /^Users/ })
    .click();
  await expect(admin.getByRole('table')).toBeVisible();
  await admin
    .getByRole('row')
    .filter({ hasText: 'sage@example.test' })
    .getByRole('button', { name: 'Delete user', exact: true })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Confirm user deletion' })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Delete account', exact: true })
  ).toBeDisabled();
  await inspect(page, info, 'delete-user');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
});

test('native authentication forms: choices, email, error, recovery and code', async ({
  checkedPage: page,
}, info) => {
  await visit(page);
  await page
    .getByRole('button', { name: 'Preview sign-in', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Sign in to Arcane Kitchen',
  });
  await expect(
    dialog.getByRole('button', { name: 'Continue with email' })
  ).toBeVisible();
  await inspect(page, info, 'sign-in-options');
  await dialog.getByRole('button', { name: 'Continue with email' }).click();
  const email = dialog.getByRole('textbox', { name: 'Email', exact: true });
  await expect(email).toBeFocused();
  await email.fill('error@example.test');
  await dialog.getByLabel('Password', { exact: true }).fill('WrongPassword1!');
  await inspect(page, info, 'sign-in-email');
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await inspect(page, info, 'sign-in-error');
  await dialog.getByRole('button', { name: 'Forgot your password?' }).click();
  await inspect(page, info, 'password-recovery');
  await dialog.getByRole('textbox').first().fill('cook@example.test');
  await dialog.getByRole('button', { name: /Send code/i }).click();
  await inspect(page, info, 'password-reset');
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Preview sign-in', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Continue with email' }).click();
  await dialog
    .getByRole('textbox', { name: 'Email', exact: true })
    .fill('cook@example.test');
  await dialog.getByLabel('Password', { exact: true }).fill('Password1!');
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    dialog.getByRole('textbox', { name: 'Confirmation code', exact: true })
  ).toBeVisible();
  await expect(
    dialog.getByRole('textbox', { name: 'Confirmation code', exact: true })
  ).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(
    dialog.getByRole('heading', { name: 'Confirm your email', exact: true })
  ).toHaveCount(1);
  await inspect(page, info, 'email-confirmation');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('saved selections, count failures and isolated pin pagination', async ({
  checkedPage: page,
}, info) => {
  await visit(page, 'admin');
  const save = page
    .locator('.ak-feed-card')
    .filter({
      has: page.getByRole('button', {
        name: 'Forest mushroom tagliatelle',
        exact: true,
      }),
    })
    .getByRole('button', {
      name: 'Save Forest mushroom tagliatelle',
      exact: true,
    });
  await expect(save).toHaveText('24');
  await save.click();
  const saved = page.getByRole('button', {
    name: 'Unsave Forest mushroom tagliatelle',
    exact: true,
  });
  await expect(saved).toHaveText('25');
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  await expect(saved.locator('svg')).toHaveAttribute('fill', 'currentColor');
  await expect(saved).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(saved).toHaveCSS('background-image', 'none');
  await expect(saved).toHaveCSS('box-shadow', 'none');
  await page.goto('/u/rowan?collection=saved');
  await expect(page.locator('.ak-profile-recipe-grid > div')).toHaveCount(4);
  await page
    .getByRole('button', {
      name: 'Unsave Forest mushroom tagliatelle',
      exact: true,
    })
    .click();
  await expect(page.locator('.ak-profile-recipe-grid > div')).toHaveCount(3);
  await seedMoreRecipes(page);
  await page.goto('/u/rowan?collection=saved&workspace=backrooms');
  await page
    .getByRole('button', { name: 'Change pinned recipe', exact: true })
    .click();
  const pin = page.getByRole('dialog', { name: 'Pin a recipe' });
  await expect(
    pin.getByRole('combobox', { name: 'Pinned recipe' })
  ).toBeVisible();
  await pin
    .getByRole('button', { name: 'Load more recipes', exact: true })
    .click();
  await pin
    .getByRole('combobox', { name: 'Pinned recipe' })
    .selectOption('page-recipe-20');
  await inspect(page, info, 'pin-pagination');
  await pin.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(pin).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Recipes', exact: true })
    .first()
    .click();
  await expect(
    page.locator('.ak-profile-recipe-grid > div').first()
  ).toContainText('Pagination recipe 020');
  await previewScenario(page, 'stats', 'error');
  await page.goto('/discover');
  // Force a new set of IDs; a failed statistics page must not look like zero saves.
  await previewScenario(page, 'stats', 'error');
  await page
    .getByRole('button', { name: 'Load more recipes', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('Save counts');
  await inspect(page, info, 'save-count-error');
  await previewScenario(page, 'stats');
  await page.getByRole('button', { name: 'Retry save counts' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('admin actions update records, visibility filters, featured selection and activity', async ({
  checkedPage: page,
}, info) => {
  await visit(page, 'admin', '/u/rowan?workspace=backrooms');
  const admin = page.getByRole('region', { name: 'Backrooms', exact: true });
  await admin
    .getByRole('button', {
      name: 'Feature Forest mushroom tagliatelle',
      exact: true,
    })
    .click();
  await expect(
    admin.getByRole('button', {
      name: 'Feature Forest mushroom tagliatelle',
      exact: true,
    })
  ).toHaveAttribute('aria-pressed', 'true');
  await admin
    .getByRole('button', {
      name: 'Hide Forest mushroom tagliatelle',
      exact: true,
    })
    .click();
  await expect(
    admin.getByRole('button', {
      name: 'Unhide Forest mushroom tagliatelle',
      exact: true,
    })
  ).toBeVisible();
  await admin
    .getByRole('combobox', { name: 'Visibility', exact: true })
    .selectOption('Hidden');
  await expect(admin.locator('article')).toHaveCount(1);
  await admin
    .getByRole('button', {
      name: 'Unhide Forest mushroom tagliatelle',
      exact: true,
    })
    .click();
  await expect(admin.locator('article')).toHaveCount(0);
  await admin
    .getByRole('combobox', { name: 'Visibility', exact: true })
    .selectOption('All');
  await admin
    .getByRole('button', { name: /^Transfer Forest mushroom/ })
    .click();
  await page.getByRole('button', { name: /sage.*sage@example.test/ }).click();
  await page
    .getByRole('button', { name: 'Reassign to sage', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Confirm action', exact: true })
    .click();
  await expect(
    admin.getByRole('button', { name: /^Transfer Forest mushroom.*sage/ })
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Admin sections' })
    .getByRole('button', { name: /^Activity log/ })
    .click();
  await expect(
    admin.getByText('Transferred ownership', { exact: true })
  ).toHaveCount(2);
  await admin.scrollIntoViewIfNeeded();
  await inspect(page, info, 'activity-after-transfer');
  await page
    .getByRole('navigation', { name: 'Admin sections' })
    .getByRole('button', { name: /^Users/ })
    .click();
  const sage = admin.getByRole('row').filter({ hasText: 'sage@example.test' });
  await sage.getByRole('button', { name: 'Ban', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Confirm action', exact: true })
    .click();
  await expect(sage.getByText('Banned', { exact: true })).toBeVisible();
  await admin
    .getByRole('combobox', { name: 'Account state', exact: true })
    .selectOption('Banned');
  await expect(admin.getByRole('row')).toHaveCount(2);
  await sage.getByRole('button', { name: 'Unban', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Confirm action', exact: true })
    .click();
  await expect(
    admin.getByRole('heading', { name: 'No matching users', exact: true })
  ).toBeVisible();
  await expect(admin.getByRole('row')).toHaveCount(0);
});

test('all sign palettes, dark artwork and readable long content', async ({
  checkedPage: page,
}, info) => {
  test.skip(
    !['desktop', 'narrow'].includes(info.project.name),
    'Palette review at desktop and the narrowest supported width.'
  );
  await visit(page, 'member');
  for (const [index, theme] of [
    'moonlit',
    'grove',
    'ember',
    'celestial',
    'sunroom',
    'tidepool',
    'berry',
    'frost',
    'moth',
  ].entries()) {
    await page.evaluate(
      async ({ theme, modulePath }) => {
        const { mockClient, getPreviewProfile } = await import(modulePath);
        const profile = getPreviewProfile();
        await mockClient.models.UserProfile.update({
          id: profile.id,
          kitchenIdentity: JSON.stringify({
            ...JSON.parse(profile.kitchenIdentity),
            theme,
          }),
        });
      },
      { theme, modulePath: '/src/preview/client.ts' }
    );
    await page.emulateMedia({
      colorScheme: index % 2 ? 'dark' : 'light',
      reducedMotion: index % 2 ? 'no-preference' : 'reduce',
    });
    await page.reload();
    await expect(page.locator('.ak-feed-card')).toHaveCount(7);
    await inspect(page, info, `palette-${theme}`);
  }
  await page.evaluate(
    async ({ modulePath }) => {
      const { mockClient } = await import(modulePath);
      await mockClient.models.Recipe.update({
        id: 'preview-recipe-0',
        name: 'AnExtremelyLongUnbrokenRecipeTitle'.repeat(8),
        description: 'Detailed recipe description. '.repeat(35),
        imageUrl: '/images/missing-review-photo.webp',
        instructions: [
          'AReallyLongUnbrokenInstruction'.repeat(15),
          'Mix, cover and rest. '.repeat(30),
        ],
      });
    },
    { modulePath: '/src/preview/client.ts' }
  );
  await page.goto('/discover?recipe=preview-recipe-0');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('No photo', { exact: true })).toBeVisible();
  await inspect(page, info, 'long-recipe-title');
  await dialog
    .getByRole('heading', { name: 'Instructions', exact: true })
    .scrollIntoViewIfNeeded();
  await inspect(page, info, 'long-method');
});

test('iOS installation hint, short authentication viewport and startup recovery', async ({
  checkedPage: page,
}, info) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' })
  );
  await visit(page);
  await expect(
    page.getByRole('region', { name: 'Install Arcane Kitchen' })
  ).toBeVisible();
  await inspect(page, info, 'installation-hint');
  await page
    .getByRole('button', { name: 'Preview sign-in', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Install Arcane Kitchen' })
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Continue with email', exact: true })
    .click();
  await page.setViewportSize({
    width: page.viewportSize()!.width,
    height: 440,
  });
  await expect(
    page.getByRole('button', { name: 'Close sign-in' })
  ).toBeVisible();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Sign in', exact: true })
    .scrollIntoViewIfNeeded();
  await inspect(page, info, 'keyboard-sized-authentication');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.route(/\/src\/main\.tsx(?:\?.*)?$/, (route) => route.abort());
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Unable to load Arcane Kitchen' })
  ).toBeVisible();
  await inspect(page, info, 'startup-recovery');
});

test('loading and failure recovery never show false empty results or raw errors', async ({
  checkedPage: page,
}, info) => {
  await visit(page);
  await expect(page.locator('.ak-feed-card')).toHaveCount(7);
  await previewScenario(page, 'recipes', 'error');
  await page
    .getByRole('textbox', { name: 'Search recipes', exact: true })
    .fill('bread');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(
    page.getByText('Private preview backend diagnostic.', { exact: true })
  ).toHaveCount(0);
  await inspect(page, info, 'feed-error');
  await previewScenario(page, 'recipes', 'hold');
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Loading shared recipes' })
  ).toBeAttached();
  await expect(page.getByText('No recipes match these filters')).toHaveCount(0);
  await previewScenario(page, 'recipes');
  await expect(page.locator('.ak-feed-card')).toHaveCount(1);
  await page.goto('/not-a-page');
  await expect(
    page.getByRole('heading', { name: 'Page not found', exact: true })
  ).toBeVisible();
  await inspect(page, info, 'not-found');
  await page.goto('/u/missing_cook');
  await expect(
    page.getByRole('heading', { name: 'Profile not found', exact: true })
  ).toBeVisible();
  await inspect(page, info, 'profile-unavailable');
  await previewScenario(page, 'UserProfile', 'error');
  await page.goto('/u/unavailable_review');
  await expect(
    page.getByRole('heading', { name: 'Profile unavailable', exact: true })
  ).toBeVisible();
  await expect(
    page.getByText('Private preview backend diagnostic.', { exact: true })
  ).toHaveCount(0);
  await inspect(page, info, 'profile-request-error');
  await previewScenario(page, 'UserProfile');
  await page
    .getByRole('button', { name: 'Retry profile', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Profile not found', exact: true })
  ).toBeVisible();
  await page.goto('/offline.html');
  await expect(
    page.getByRole('heading', { name: 'Unable to connect' })
  ).toBeVisible();
  await inspect(page, info, 'offline');
});
