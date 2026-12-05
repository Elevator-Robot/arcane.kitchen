export type BrowseRequest = {
  collection:
    | 'recipes'
    | 'ownedRecipes'
    | 'saved'
    | 'comments'
    | 'replies'
    | 'stats'
    | 'profiles'
    | 'adminRecipes'
    | 'adminComments'
    | 'adminUsers'
    | 'adminAudit'
    | 'adminOwnedCount';
  ownerId?: string;
  author?: string;
  recipeId?: string;
  parentId?: string;
  query?: string;
  tags?: string[];
  order?: 'asc' | 'desc';
  status?: string;
  limit?: number;
  nextToken?: string;
  recipeIds?: string[];
  fingerprint?: string;
  nameKey?: string;
};
export type CollectionPage<T = Record<string, any>> = {
  items: T[];
  profiles?: Record<string, any>[];
  nextToken: string | null;
};

/** Legacy model mocks are test-only; an old deployment must never trigger eager reads. */
export const hasBrowseApi = (client: any) => {
  if (import.meta.env.PROD || import.meta.env.MODE !== 'test') return true;
  try {
    return typeof client.queries?.browseCollection === 'function';
  } catch {
    return false;
  }
};

/** Never fall back to an eager scan when the deployed cursor API is unavailable. */
export async function browseCollection<T = Record<string, any>>(
  client: any,
  request: BrowseRequest,
  authMode: 'userPool' | 'identityPool' = 'userPool'
): Promise<CollectionPage<T>> {
  if (typeof client.queries?.browseCollection !== 'function')
    throw new Error(
      'The collection API is unavailable. Reload after the deployment completes.'
    );
  const result = await client.queries.browseCollection(
    { request: JSON.stringify(request) },
    { authMode }
  );
  if (result.errors?.length)
    throw new Error(
      result.errors.map((error: any) => error.message).join('; ')
    );
  const page =
    typeof result.data === 'string' ? JSON.parse(result.data) : result.data;
  if (
    !page ||
    !Array.isArray(page.items) ||
    page.items.length > 24 ||
    page.items.some(
      (row: unknown) =>
        !row ||
        typeof row !== 'object' ||
        typeof (row as { id?: unknown }).id !== 'string'
    ) ||
    (page.profiles != null && !Array.isArray(page.profiles)) ||
    (page.nextToken != null && typeof page.nextToken !== 'string')
  )
    throw new Error('The collection did not return a valid page.');
  if (page.nextToken && page.nextToken === request.nextToken)
    throw new Error(
      'The collection cursor did not advance. Refresh and try again.'
    );
  return { ...page, nextToken: page.nextToken || null };
}

/** Merge retries/overlapping pages by stored ID, keeping the server's ordering. */
export function mergeCollectionRows<T extends { id: string }>(
  old: T[],
  next: T[]
): T[] {
  return [...new Map([...old, ...next].map((row) => [row.id, row])).values()];
}

/** Exhaustive maintenance/validation reads stream pages; browse views never use this. */
export async function* iterateCollectionPages(
  client: any,
  request: BrowseRequest
) {
  let nextToken: string | undefined;
  const seen = new Set<string>();
  do {
    const page = await browseCollection(client, {
      ...request,
      ...(nextToken ? { nextToken } : {}),
    });
    yield page.items;
    nextToken = page.nextToken || undefined;
    if (nextToken && seen.has(nextToken))
      throw new Error('The collection cursor repeated.');
    if (nextToken) seen.add(nextToken);
  } while (nextToken);
}
