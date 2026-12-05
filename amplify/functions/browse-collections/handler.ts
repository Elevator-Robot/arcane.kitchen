import { createHash } from 'node:crypto';
import {
  BatchGetItemCommand,
  DescribeTableCommand,
  GetItemCommand,
  DynamoDBClient,
  QueryCommand,
  type AttributeValue,
  type QueryCommandInput,
} from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider';

type Row = Record<string, any>;
type Request = {
  collection: string;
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
type Event = {
  arguments: { request: Request | string };
  identity?: { sub?: string; claims?: Record<string, unknown> };
};
const db = new DynamoDBClient({});
const cognito = new CognitoIdentityProviderClient({});
const table = (model: string) => {
  const name = process.env[`${model.toUpperCase()}_TABLE`];
  if (!name) throw new Error('The collection is not configured.');
  return name;
};
const value = (text: string): AttributeValue => ({ S: text });
const words = (text = '') =>
  text.toLowerCase().trim().split(/\s+/).filter(Boolean);
const matches = (query: string | undefined, ...values: unknown[]) => {
  const text = values.flat().filter(Boolean).join(' ').toLowerCase();
  return words(query).every((word) => text.includes(word));
};
const visible = (row?: Row) =>
  row && !row.isHidden && !row.isBanned && !row.isDeleted && !row.contentHidden;
const unique = (rows: Row[]) => [
  ...new Map(rows.map((row) => [row.id, row])).values(),
];
const pick = (row: Row, fields: string[]) =>
  Object.fromEntries(
    fields
      .filter((field) => row[field] !== undefined)
      .map((field) => [field, row[field]])
  );
const publicProfile = (row: Row) =>
  pick(row, [
    'id',
    'userId',
    'username',
    'displayName',
    'bio',
    'avatar',
    'kitchenIdentity',
    'needsUsernameSetup',
    'usernameUpdatedAt',
    'createdAt',
    'updatedAt',
  ]);
const publicRecipe = (row: Row) =>
  pick(row, [
    'id',
    'ownerId',
    'name',
    'description',
    'createdBy',
    'instructions',
    'ingredients',
    'prepTime',
    'tags',
    'utensils',
    'imageUrl',
    'notes',
    'recipeNameKey',
    'recipeFingerprint',
    'ratings',
    'isHidden',
    'createdAt',
    'updatedAt',
  ]);
const publicComment = (row: Row) =>
  pick(row, [
    'id',
    'recipeId',
    'userId',
    'author',
    'content',
    'parentId',
    'createdAt',
    'updatedAt',
  ]);
async function mapBounded<T, U>(
  items: T[],
  work: (item: T) => Promise<U>
): Promise<U[]> {
  const output: U[] = new Array(items.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(items.length, 4) }, async () => {
      while (cursor < items.length) {
        const index = cursor++;
        output[index] = await work(items[index]);
      }
    })
  );
  return output;
}
let profileIndex: string | undefined;
async function profilesFor(ids: string[]): Promise<Row[]> {
  if (!ids.length) return [];
  if (!profileIndex) {
    const described = await db.send(
      new DescribeTableCommand({ TableName: table('UserProfile') })
    );
    profileIndex = described.Table?.GlobalSecondaryIndexes?.find((index) =>
      index.KeySchema?.some(
        (key) => key.KeyType === 'HASH' && key.AttributeName === 'userId'
      )
    )?.IndexName;
    if (!profileIndex) throw new Error('The profile index is unavailable.');
  }
  const rows = await mapBounded([...new Set(ids)], async (id) => {
    const page = await db.send(
      new QueryCommand({
        TableName: table('UserProfile'),
        IndexName: profileIndex,
        KeyConditionExpression: '#owner = :owner',
        ExpressionAttributeNames: { '#owner': 'userId' },
        ExpressionAttributeValues: { ':owner': value(id) },
        Limit: 2,
      })
    );
    return page.Items?.[0] ? unmarshall(page.Items[0]) : null;
  });
  return rows.filter((row): row is Row => row !== null);
}
async function recipesFor(ids: string[]): Promise<Row[]> {
  if (!ids.length) return [];
  let keys = [...new Set(ids)].map((id) => ({ id: value(id) }));
  const rows: Row[] = [];
  for (let attempt = 0; keys.length && attempt < 3; attempt++) {
    const name = table('Recipe');
    const result = await db.send(
      new BatchGetItemCommand({ RequestItems: { [name]: { Keys: keys } } })
    );
    rows.push(
      ...(result.Responses?.[name] || []).map((row) => unmarshall(row))
    );
    keys = (result.UnprocessedKeys?.[name]?.Keys as typeof keys) || [];
  }
  if (keys.length) throw new Error('Some recipes are temporarily unavailable.');
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids
    .map((id) => byId.get(id))
    .filter((row): row is Row => Boolean(row));
}

export function readRequest(event: Event): Request {
  const input =
    typeof event.arguments.request === 'string'
      ? JSON.parse(event.arguments.request)
      : event.arguments.request;
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    typeof input.collection !== 'string'
  )
    throw new Error('Invalid collection request.');
  if (
    input.query != null &&
    (typeof input.query !== 'string' || input.query.length > 200)
  )
    throw new Error('Search must be 200 characters or fewer.');
  if (
    input.tags != null &&
    (!Array.isArray(input.tags) ||
      input.tags.length > 10 ||
      input.tags.some(
        (tag: unknown) =>
          typeof tag !== 'string' || !tag.trim() || tag.length > 100
      ))
  )
    throw new Error('Invalid tags.');
  for (const key of [
    'ownerId',
    'author',
    'recipeId',
    'parentId',
    'fingerprint',
    'nameKey',
    'status',
    'nextToken',
  ] as const) {
    if (
      input[key] != null &&
      (typeof input[key] !== 'string' ||
        input[key].length > (key === 'nextToken' ? 4096 : 200))
    )
      throw new Error('Invalid collection request.');
  }
  if (input.order && !['asc', 'desc'].includes(input.order))
    throw new Error('Invalid sort order.');
  if (
    input.limit != null &&
    (typeof input.limit !== 'number' || !Number.isFinite(input.limit))
  )
    throw new Error('Invalid page size.');
  const request: Request = {
    collection: input.collection,
    limit: Math.min(24, Math.max(1, Math.trunc(input.limit ?? 24))),
  };
  for (const key of [
    'ownerId',
    'author',
    'recipeId',
    'parentId',
    'fingerprint',
    'nameKey',
    'status',
    'nextToken',
    'query',
    'order',
    'tags',
    'recipeIds',
  ] as const)
    if (input[key] != null) Object.assign(request, { [key]: input[key] });
  return request;
}

function cursorCodec(request: Request, userId?: string) {
  const { nextToken: _token, ...scope } = request;
  const fingerprint = createHash('sha256')
    .update(JSON.stringify({ ...scope, userId }))
    .digest('hex');
  return {
    decode(): Record<string, AttributeValue> | string | undefined {
      if (!request.nextToken) return;
      let parsed: Row;
      try {
        parsed = JSON.parse(
          Buffer.from(request.nextToken, 'base64url').toString()
        );
      } catch {
        throw new Error('Invalid page cursor. Refresh the collection.');
      }
      if (!parsed || parsed.scope !== fingerprint || !parsed.key)
        throw new Error('This page cursor belongs to another collection.');
      if (
        (request.collection === 'adminUsers') !==
        (typeof parsed.key === 'string')
      )
        throw new Error('Invalid page cursor.');
      if (
        typeof parsed.key !== 'string' &&
        (Array.isArray(parsed.key) ||
          !Object.keys(parsed.key).length ||
          Object.keys(parsed.key).length > 4 ||
          Object.values(parsed.key).some(
            (v) =>
              !v ||
              typeof v !== 'object' ||
              typeof (v as Row).S !== 'string' ||
              Object.keys(v).length !== 1
          ))
      )
        throw new Error('Invalid page cursor.');
      return parsed.key;
    },
    encode(key: unknown) {
      return key
        ? Buffer.from(JSON.stringify({ scope: fingerprint, key })).toString(
            'base64url'
          )
        : null;
    },
  };
}

export const handler = async (event: Event) => {
  const request = readRequest(event);
  const claims = event.identity?.claims;
  const userId =
    typeof claims?.sub === 'string' ? claims.sub : event.identity?.sub;
  const groups = claims?.['cognito:groups'];
  const admin = Array.isArray(groups)
    ? groups.includes('Admins')
    : groups === 'Admins';
  const adminCollection = request.collection.startsWith('admin');
  if (adminCollection && !admin)
    throw new Error('Administrator access is required.');
  if (
    ['ownedRecipes', 'saved', 'comments', 'replies'].includes(
      request.collection
    ) &&
    !userId
  )
    throw new Error('Sign in to view this collection.');
  const supported = [
    'recipes',
    'ownedRecipes',
    'saved',
    'comments',
    'replies',
    'stats',
    'profiles',
    'adminRecipes',
    'adminComments',
    'adminUsers',
    'adminAudit',
    'adminOwnedCount',
  ];
  if (!supported.includes(request.collection))
    throw new Error('Unknown collection.');
  const codec = cursorCodec(request, userId);
  let cursor = codec.decode();
  const items: Row[] = [];
  const pageProfiles = new Map<string, Row>();
  if (request.collection === 'adminOwnedCount') {
    if (!request.ownerId) throw new Error('The owner ID is required.');
    let count = 0;
    let key: Record<string, AttributeValue> | undefined;
    const seen = new Set<string>();
    do {
      const result = await db.send(
        new QueryCommand({
          TableName: table('Recipe'),
          IndexName: 'ownerByCreatedAt',
          KeyConditionExpression: '#owner = :owner',
          ExpressionAttributeNames: { '#owner': 'ownerId' },
          ExpressionAttributeValues: { ':owner': value(request.ownerId) },
          Select: 'COUNT',
          ExclusiveStartKey: key,
        })
      );
      count += result.Count || 0;
      key = result.LastEvaluatedKey;
      const fingerprint = JSON.stringify(key);
      if (key && seen.has(fingerprint))
        throw new Error('The owned-recipe count could not be completed.');
      seen.add(fingerprint);
      if (seen.size > 100)
        throw new Error('The owned-recipe count is temporarily unavailable.');
    } while (key);
    return { items: [{ id: request.ownerId, count }], nextToken: null };
  }
  if (['comments', 'replies'].includes(request.collection)) {
    if (!request.recipeId) throw new Error('The recipe ID is required.');
    const [recipe] = await recipesFor([request.recipeId]);
    if (!visible(recipe)) throw new Error('This recipe is unavailable.');
    const profiles = await profilesFor([recipe.ownerId]);
    if (profiles.length && !visible(profiles[0]))
      throw new Error('This recipe is unavailable.');
    if (request.collection === 'replies') {
      if (!request.parentId) throw new Error('The parent comment is required.');
      const result = await db.send(
        new GetItemCommand({
          TableName: table('Comment'),
          Key: { id: value(request.parentId) },
        })
      );
      const parent = result.Item ? unmarshall(result.Item) : null;
      if (
        !visible(parent || undefined) ||
        parent?.recipeId !== request.recipeId ||
        parent?.parentId
      )
        throw new Error('This conversation is unavailable.');
      const [author] = parent?.userId ? await profilesFor([parent.userId]) : [];
      if (author && !visible(author))
        throw new Error('This conversation is unavailable.');
    }
  }
  if (request.collection === 'profiles') {
    const ids = request.recipeIds || [];
    if (
      !Array.isArray(ids) ||
      ids.length > 24 ||
      ids.some((id) => typeof id !== 'string' || id.length > 200)
    )
      throw new Error('Invalid profile IDs.');
    return {
      items: (await profilesFor(ids)).filter(visible).map(publicProfile),
      nextToken: null,
    };
  }
  if (request.collection === 'stats') {
    const ids = request.recipeIds || [];
    if (
      !Array.isArray(ids) ||
      ids.length > 24 ||
      ids.some((id) => typeof id !== 'string' || id.length > 200)
    )
      throw new Error('Invalid recipe IDs.');
    const stats = await mapBounded([...new Set(ids)], async (recipeId) => {
      let count = 0;
      let key: Record<string, AttributeValue> | undefined;
      const seen = new Set<string>();
      do {
        const result = await db.send(
          new QueryCommand({
            TableName: table('Favorite'),
            IndexName: 'recipeByUser',
            KeyConditionExpression: '#recipe = :recipe',
            ExpressionAttributeNames: { '#recipe': 'recipeId' },
            ExpressionAttributeValues: { ':recipe': value(recipeId) },
            Select: 'COUNT',
            ExclusiveStartKey: key,
          })
        );
        count += result.Count || 0;
        key = result.LastEvaluatedKey;
        const fingerprint = JSON.stringify(key);
        if (key && seen.has(fingerprint))
          throw new Error('Save totals could not be completed.');
        seen.add(fingerprint);
        if (seen.size > 100)
          throw new Error('Save totals are temporarily unavailable.');
      } while (key);
      const own = userId
        ? await db.send(
            new QueryCommand({
              TableName: table('Favorite'),
              IndexName: 'recipeByUser',
              KeyConditionExpression: '#recipe = :recipe AND #user = :user',
              ExpressionAttributeNames: {
                '#recipe': 'recipeId',
                '#user': 'userId',
                '#id': 'id',
              },
              ExpressionAttributeValues: {
                ':recipe': value(recipeId),
                ':user': value(userId),
              },
              ProjectionExpression: '#id',
              Limit: 100,
            })
          )
        : null;
      if (own?.LastEvaluatedKey)
        throw new Error('Saved membership could not be completed.');
      return {
        id: recipeId,
        count,
        ownIds: (own?.Items || []).map((row) => row.id.S),
      };
    });
    return { items: stats, nextToken: null };
  }
  // Every call is bounded, including sparse searches and empty DynamoDB pages.
  // The continuation is returned rather than silently claiming the list is empty.
  for (let page = 0; page < 4 && items.length < request.limit!; page++) {
    let rows: Row[];
    let next: typeof cursor;
    if (request.collection === 'adminUsers') {
      const result = await cognito.send(
        new ListUsersCommand({
          UserPoolId: process.env.USER_POOL_ID,
          Limit: request.limit! - items.length,
          PaginationToken: typeof cursor === 'string' ? cursor : undefined,
        })
      );
      rows = (result.Users || []).flatMap((user) => {
        const attribute = (name: string) =>
          user.Attributes?.find((item) => item.Name === name)?.Value;
        const id = attribute('sub');
        return id
          ? [
              {
                id,
                userId: id,
                username: user.Username,
                displayName:
                  attribute('nickname') ||
                  attribute('email')?.split('@')[0] ||
                  user.Username ||
                  'Cook',
                email: attribute('email'),
                status: user.UserStatus,
                enabled: user.Enabled !== false,
                createdAt: user.UserCreateDate?.toISOString(),
              },
            ]
          : [];
      });
      const profiles = await profilesFor(rows.map((row) => row.userId));
      const byId = new Map(
        profiles.map((profile) => [profile.userId, profile])
      );
      rows = rows.map((row) => ({
        ...row,
        ...byId.get(row.userId),
        id: row.id,
        userId: row.userId,
      }));
      next = result.PaginationToken;
    } else {
      const model =
        request.collection === 'saved'
          ? 'Favorite'
          : ['comments', 'replies', 'adminComments'].includes(
                request.collection
              )
            ? 'Comment'
            : request.collection === 'adminAudit'
              ? 'AdminAuditLog'
              : 'Recipe';
      const partition =
        request.collection === 'saved'
          ? ['userId', userId!, 'userByCreatedAt']
          : request.collection === 'ownedRecipes'
            ? ['ownerId', userId!, 'ownerByCreatedAt']
            : request.collection === 'comments'
              ? ['recipeId', request.recipeId, 'recipeByCreatedAt']
              : request.collection === 'replies'
                ? ['parentId', request.parentId, 'parentByCreatedAt']
                : ['recipes', 'adminRecipes'].includes(request.collection) &&
                    request.ownerId
                  ? ['ownerId', request.ownerId, 'ownerByCreatedAt']
                  : ['__typename', model, 'collectionByCreatedAt'];
      if (!partition[1]) throw new Error('The collection key is required.');
      const input: QueryCommandInput = {
        TableName: table(model),
        IndexName: partition[2],
        KeyConditionExpression: '#partition = :partition',
        ExpressionAttributeNames: { '#partition': partition[0]! },
        ExpressionAttributeValues: { ':partition': value(partition[1]) },
        ScanIndexForward: request.order === 'asc',
        Limit: request.limit! - items.length,
        ExclusiveStartKey: typeof cursor === 'object' ? cursor : undefined,
      };
      const result = await db.send(new QueryCommand(input));
      rows = (result.Items || []).map((row) => unmarshall(row));
      next = result.LastEvaluatedKey;
      if (request.collection === 'saved')
        rows = await recipesFor(rows.map((row) => row.recipeId));
      if (['recipes', 'saved'].includes(request.collection)) {
        const profiles = await profilesFor(
          rows
            .map((row) => row.ownerId)
            .filter((id) => id && !pageProfiles.has(id))
        );
        for (const profile of profiles)
          pageProfiles.set(profile.userId, profile);
        rows = rows.filter(
          (row) =>
            visible(row) &&
            (!pageProfiles.has(row.ownerId) ||
              visible(pageProfiles.get(row.ownerId)))
        );
        rows = rows.map((row) => ({
          ...row,
          createdBy: pageProfiles.get(row.ownerId)?.username
            ? `@${pageProfiles.get(row.ownerId)!.username}`
            : row.createdBy,
        }));
      }
      if (
        ['adminRecipes', 'adminComments', 'adminAudit'].includes(
          request.collection
        )
      ) {
        const ids = rows
          .map((row) =>
            request.collection === 'adminAudit'
              ? row.actorUserId
              : row.ownerId || row.userId
          )
          .filter((id) => id && !pageProfiles.has(id));
        for (const profile of await profilesFor(ids))
          pageProfiles.set(profile.userId, profile);
        rows = rows.map((row) => ({
          ...row,
          ...(row.ownerId && pageProfiles.has(row.ownerId)
            ? { createdBy: `@${pageProfiles.get(row.ownerId)!.username}` }
            : {}),
          ...(row.actorUserId && pageProfiles.has(row.actorUserId)
            ? { actorUsername: pageProfiles.get(row.actorUserId)!.username }
            : {}),
        }));
      }
      if (request.collection === 'comments')
        rows = rows.filter((row) => !row.parentId && visible(row));
      if (request.collection === 'replies')
        rows = rows.filter(
          (row) => row.recipeId === request.recipeId && visible(row)
        );
      if (['comments', 'replies'].includes(request.collection)) {
        for (const profile of await profilesFor(
          rows
            .map((row) => row.userId)
            .filter((id) => id && !pageProfiles.has(id))
        ))
          pageProfiles.set(profile.userId, profile);
        rows = rows.filter(
          (row) =>
            !pageProfiles.has(row.userId) ||
            visible(pageProfiles.get(row.userId))
        );
      }
    }
    rows = rows.filter((row) => {
      if (request.fingerprint && row.recipeFingerprint !== request.fingerprint)
        return false;
      if (request.nameKey && row.recipeNameKey !== request.nameKey)
        return false;
      if (
        request.author &&
        String(row.createdBy || '')
          .replace(/^@/, '')
          .toLowerCase() !== request.author.toLowerCase()
      )
        return false;
      if (
        request.collection === 'adminAudit' &&
        request.status &&
        request.status !== 'All'
      ) {
        const category = /transfer/i.test(row.action)
          ? 'Reassignments'
          : /delete/i.test(row.action)
            ? 'Deletions'
            : 'Moderation';
        if (category !== request.status) return false;
      }
      const status = request.status || 'All';
      if (status === 'Hidden' && !row.isHidden) return false;
      if (status === 'Visible' && row.isHidden) return false;
      if (request.collection === 'adminUsers' && status !== 'All') {
        const state = row.isDeleted
          ? 'Deleted'
          : row.isBanned
            ? 'Banned'
            : row.contentHidden
              ? 'Content hidden'
              : row.enabled
                ? 'Active'
                : 'Disabled';
        if (state !== status) return false;
      }
      const profile = pageProfiles.get(
        row.ownerId || row.userId || row.actorUserId
      );
      return (
        matches(
          request.query,
          row.name,
          row.description,
          row.createdBy,
          row.tags,
          row.content,
          row.author,
          adminCollection
            ? [
                row.id,
                row.ownerId,
                row.userId,
                row.recipeId,
                row.username,
                row.displayName,
                row.email,
                row.status,
                row.action,
                row.actorUsername,
                profile?.username,
                profile?.displayName,
                row.targetType,
                row.targetId,
              ]
            : []
        ) &&
        (request.tags || []).every((tag) =>
          (row.tags || []).some(
            (candidate: string) => candidate.toLowerCase() === tag.toLowerCase()
          )
        )
      );
    });
    items.push(...rows);
    if (next && JSON.stringify(next) === JSON.stringify(cursor))
      throw new Error('The collection cursor did not advance.');
    cursor = next;
    if (!cursor) break;
  }
  return {
    items: unique(items).map((row) =>
      adminCollection
        ? row
        : ['comments', 'replies'].includes(request.collection)
          ? publicComment(row)
          : publicRecipe(row)
    ),
    profiles: [...pageProfiles.values()]
      .filter((row) => adminCollection || visible(row))
      .map((row) => (adminCollection ? row : publicProfile(row))),
    nextToken: codec.encode(cursor),
  };
};
