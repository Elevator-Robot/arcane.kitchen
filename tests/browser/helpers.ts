import {
  test as base,
  expect,
  type Page,
  type TestInfo,
} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export const test = base.extend<{ checkedPage: Page }>({
  checkedPage: async ({ page, context }, use) => {
    const errors: string[] = [];
    const external: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') {
        external.push(`${url.origin}${url.pathname}`);
        return route.abort();
      }
      return route.continue();
    });
    await use(page);
    expect(errors, 'Uncaught browser errors').toEqual([]);
    expect(
      external,
      'Local previews must never contact production or third-party services'
    ).toEqual([]);
  },
});
export { expect };

export async function visit(
  page: Page,
  role: 'guest' | 'member' | 'admin' = 'guest',
  path = '/discover'
) {
  await page.addInitScript(
    (role) => sessionStorage.setItem('arcaneKitchen.previewRole', role),
    role
  );
  await page.goto(path);
  await expect(page.getByRole('banner')).toBeVisible();
}

export async function inspect(page: Page, info: TestInfo, name: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((image) => {
          const box = image.getBoundingClientRect();
          return box.width && box.top < innerHeight && box.bottom > 0;
        })
        .map((image) => image.decode().catch(() => undefined))
    );
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().iterations !== Infinity
        )
        .map((animation) => animation.finished.catch(() => undefined))
    );
  });
  const overflow = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth > innerWidth + 1,
    dialogs: [...document.querySelectorAll('[role="dialog"]')]
      .filter(
        (element) =>
          !element.closest('[inert]') &&
          element.scrollWidth > element.clientWidth + 1
      )
      .map((element) => element.getAttribute('aria-label')),
  }));
  expect(overflow, `${name}: horizontal overflow`).toEqual({
    page: false,
    dialogs: [],
  });
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const screenshot = info.outputPath(`${name}.png`);
  await page.screenshot({
    path: screenshot,
    animations: 'disabled',
    fullPage: true,
  });
  await info.attach(name, { path: screenshot, contentType: 'image/png' });
  await info.attach(`${name}-accessibility`, {
    body: JSON.stringify(result.violations, null, 2),
    contentType: 'application/json',
  });
  expect(result.violations, `${name}: accessibility violations`).toEqual([]);
}

export async function previewScenario(
  page: Page,
  collection: string,
  mode?: 'error' | 'empty' | 'hold'
) {
  await page.evaluate(
    async ({ collection, mode, modulePath }) => {
      const { setPreviewScenario } = await import(modulePath);
      setPreviewScenario(collection, mode);
    },
    { collection, mode, modulePath: '/src/preview/client.ts' }
  );
}

export async function seedMoreRecipes(page: Page, count = 55) {
  await page.evaluate(
    async ({ count, modulePath }) => {
      const { mockClient } = await import(modulePath);
      const base = (
        await mockClient.models.Recipe.get({ id: 'preview-recipe-0' })
      ).data;
      for (let i = 0; i < count; i++) {
        await mockClient.models.Recipe.create({
          ...base,
          id: `page-recipe-${i}`,
          name: `Pagination recipe ${String(i).padStart(3, '0')}`,
          ownerId: 'preview-cook-0',
        });
        await mockClient.models.Favorite.create({
          id: `page-favorite-${i}`,
          recipeId: `page-recipe-${i}`,
          userId: 'preview-cook-0',
        });
        await mockClient.models.Comment.create({
          id: `page-comment-${i}`,
          recipeId: 'preview-recipe-0',
          userId: 'preview-cook-1',
          author: '@sage',
          content: `Comment ${i}`,
        });
      }
      for (let i = 0; i < 15; i++) {
        await mockClient.models.Comment.create({
          id: `page-reply-${i}`,
          recipeId: 'preview-recipe-0',
          parentId: 'preview-comment',
          userId: 'preview-cook-1',
          author: '@sage',
          content: `Reply ${i}`,
        });
      }
    },
    { count, modulePath: '/src/preview/client.ts' }
  );
}
