type ModelPage<T> = {
  data?: T[] | null;
  errors?: { message?: string }[];
  nextToken?: string | null;
};

/** Filtered DynamoDB scans can return an empty page with a continuation token. */
export async function listAllModelPages<T>(
  loadPage: (nextToken?: string) => Promise<ModelPage<T>>
): Promise<{ data: T[]; errors?: { message?: string }[] }> {
  const data: T[] = [];
  const tokens = new Set<string>();
  let nextToken: string | undefined;
  do {
    const page = await loadPage(nextToken);
    if (page.errors?.length) return { data: [], errors: page.errors };
    if (!Array.isArray(page.data))
      throw new Error('The collection did not return a valid result.');
    data.push(...page.data);
    nextToken = page.nextToken || undefined;
    if (nextToken && tokens.has(nextToken))
      throw new Error('The collection could not finish loading.');
    if (nextToken) tokens.add(nextToken);
  } while (nextToken);
  return { data };
}

export function requireModelResult<T>(result: {
  data?: T | null;
  errors?: { message?: string }[];
}): T {
  if (result.errors?.length)
    throw new Error(result.errors.map((error) => error.message).join('; '));
  if (result.data == null)
    throw new Error('The operation did not return a result.');
  return result.data;
}
