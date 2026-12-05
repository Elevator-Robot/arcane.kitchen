// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marshall } from '@aws-sdk/util-dynamodb';

const { send, cognitoSend } = vi.hoisted(() => ({
  send: vi.fn(),
  cognitoSend: vi.fn(),
}));
vi.mock('@aws-sdk/client-dynamodb', () => {
  const command = (kind: string) =>
    class {
      kind = kind;
      constructor(public input: any) {}
    };
  return {
    DynamoDBClient: class {
      send = send;
    },
    QueryCommand: command('query'),
    GetItemCommand: command('get'),
    BatchGetItemCommand: command('batch'),
    DescribeTableCommand: command('describe'),
  };
});
vi.mock('@aws-sdk/client-cognito-identity-provider', () => ({
  CognitoIdentityProviderClient: class {
    send = cognitoSend;
  },
  ListUsersCommand: class {
    constructor(public input: any) {}
  },
}));
import { handler, readRequest } from './handler';

type Row = Record<string, any>;
let recipes: Row[];
let favorites: Row[];
let comments: Row[];
let profiles: Row[];
const event = (request: Row, user?: string, admin = false): any => ({
  arguments: { request },
  ...(user
    ? {
        identity: {
          claims: { sub: user, 'cognito:groups': admin ? ['Admins'] : [] },
        },
      }
    : {}),
});
const recipeQueries = () =>
  send.mock.calls
    .map(([command]) => command.input)
    .filter(
      (input) => input.TableName === 'Recipe' && input.KeyConditionExpression
    );
function queryPage(rows: Row[], input: any, pageLimit = input.Limit || 2) {
  const sorted = [...rows].sort((a, b) =>
    String(a.createdAt || a.id).localeCompare(String(b.createdAt || b.id))
  );
  if (input.ScanIndexForward === false) sorted.reverse();
  const after = input.ExclusiveStartKey?.id?.S;
  const start = after ? sorted.findIndex((row) => row.id === after) + 1 : 0;
  const items = sorted.slice(start, start + pageLimit);
  return {
    Items: items.map((row) => marshall(row, { removeUndefinedValues: true })),
    Count: items.length,
    ...(start + pageLimit < sorted.length
      ? { LastEvaluatedKey: { id: { S: items[items.length - 1].id } } }
      : {}),
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  for (const name of [
    'Recipe',
    'Favorite',
    'Comment',
    'UserProfile',
    'AdminAuditLog',
  ])
    process.env[`${name.toUpperCase()}_TABLE`] = name;
  process.env.USER_POOL_ID = 'us-east-1_dummy';
  recipes = Array.from({ length: 12 }, (_, i) => ({
    id: `r${i}`,
    __typename: 'Recipe',
    ownerId: i % 2 ? 'other' : 'viewer',
    name: `Recipe ${i}`,
    createdBy: '@cook',
    createdAt: `2026-10-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
    tags: ['Dinner'],
    ingredients: '[]',
    instructions: ['Cook.'],
  }));
  favorites = [];
  comments = [];
  profiles = [];
  send.mockImplementation(async (command) => {
    const input = command.input;
    if (command.kind === 'describe')
      return {
        Table: {
          GlobalSecondaryIndexes: [
            {
              IndexName: 'profilesByUser',
              KeySchema: [{ KeyType: 'HASH', AttributeName: 'userId' }],
            },
          ],
        },
      };
    if (command.kind === 'batch') {
      const name = Object.keys(input.RequestItems)[0];
      return {
        Responses: {
          [name]: input.RequestItems[name].Keys.flatMap((key: any) => {
            const row = recipes.find((row) => row.id === key.id.S);
            return row ? [marshall(row, { removeUndefinedValues: true })] : [];
          }),
        },
      };
    }
    if (command.kind === 'get') {
      const row = comments.find((row) => row.id === input.Key.id.S);
      return { Item: row ? marshall(row) : undefined };
    }
    const key = input.ExpressionAttributeValues?.[':partition']?.S;
    if (input.TableName === 'UserProfile')
      return {
        Items: profiles
          .filter(
            (row) => row.userId === input.ExpressionAttributeValues[':owner'].S
          )
          .map((row) => marshall(row)),
      };
    if (input.TableName === 'Recipe') {
      const owner = input.ExpressionAttributeValues?.[':owner']?.S;
      const rows =
        input.IndexName === 'ownerByCreatedAt'
          ? recipes.filter((row) => row.ownerId === (owner || key))
          : recipes;
      return queryPage(rows, input);
    }
    if (input.TableName === 'Favorite') {
      const recipe = input.ExpressionAttributeValues?.[':recipe']?.S;
      const user = input.ExpressionAttributeValues?.[':user']?.S;
      const rows =
        input.IndexName === 'userByCreatedAt'
          ? favorites.filter((row) => row.userId === key)
          : favorites.filter(
              (row) => row.recipeId === recipe && (!user || row.userId === user)
            );
      return queryPage(rows, input);
    }
    if (input.TableName === 'Comment')
      return queryPage(
        comments.filter((row) =>
          input.IndexName === 'parentByCreatedAt'
            ? row.parentId === key
            : row.recipeId === key
        ),
        input
      );
    return { Items: [], Count: 0 };
  });
  cognitoSend.mockResolvedValue({ Users: [] });
});

describe('cursor-based collection API', () => {
  it('rejects private and admin reads before contacting services', async () => {
    await expect(handler(event({ collection: 'saved' }))).rejects.toThrow(
      'Sign in'
    );
    await expect(
      handler(event({ collection: 'ownedRecipes', ownerId: 'victim' }))
    ).rejects.toThrow('Sign in');
    await expect(
      handler(event({ collection: 'adminUsers' }, 'member'))
    ).rejects.toThrow('Administrator');
    expect(send).not.toHaveBeenCalled();
    expect(cognitoSend).not.toHaveBeenCalled();
  });
  it('clamps page sizes and validates searches and identifiers', () => {
    expect(
      readRequest(event({ collection: 'recipes', limit: 10000 })).limit
    ).toBe(24);
    expect(() =>
      readRequest(event({ collection: 'recipes', query: 'x'.repeat(201) }))
    ).toThrow('Search');
    expect(() =>
      readRequest(event({ collection: 'recipes', tags: [42] }))
    ).toThrow('tags');
  });
  it('returns only one requested page in global chronological order', async () => {
    const first = await handler(
      event({ collection: 'recipes', order: 'desc', limit: 2 })
    );
    expect(first.items.map((row: Row) => row.id)).toEqual(['r11', 'r10']);
    expect(recipeQueries()).toHaveLength(1);
    expect(recipeQueries()[0]).toMatchObject({
      IndexName: 'collectionByCreatedAt',
      ScanIndexForward: false,
      Limit: 2,
    });
    const second = await handler(
      event({
        collection: 'recipes',
        order: 'desc',
        limit: 2,
        nextToken: first.nextToken,
      })
    );
    expect(second.items.map((row: Row) => row.id)).toEqual(['r9', 'r8']);
  });
  it('binds cursors to the filters, order, page size and account', async () => {
    const first = await handler(
      event({ collection: 'recipes', limit: 2 }, 'viewer')
    );
    await expect(
      handler(
        event(
          {
            collection: 'recipes',
            limit: 2,
            query: 'changed',
            nextToken: first.nextToken,
          },
          'viewer'
        )
      )
    ).rejects.toThrow('another collection');
    await expect(
      handler(
        event(
          { collection: 'recipes', limit: 2, nextToken: first.nextToken },
          'other'
        )
      )
    ).rejects.toThrow('another collection');
  });
  it('returns continuation after bounded sparse searches rather than a false empty end', async () => {
    recipes[0].name = 'Unique soup';
    const request = {
      collection: 'recipes',
      query: 'Unique soup',
      order: 'desc',
      limit: 1,
    };
    const first = await handler(event(request));
    expect(first.items).toEqual([]);
    expect(first.nextToken).toBeTruthy();
    expect(recipeQueries()).toHaveLength(4);
    const second = await handler(
      event({ ...request, nextToken: first.nextToken })
    );
    expect(second.nextToken).toBeTruthy();
    const third = await handler(
      event({ ...request, nextToken: second.nextToken })
    );
    expect(third.items.map((row: Row) => row.id)).toEqual(['r0']);
    expect(third.nextToken).toBeNull();
  });
  it('uses owner and saved-user indexes and derives private ownership from the session', async () => {
    await handler(
      event(
        { collection: 'ownedRecipes', ownerId: 'victim', limit: 2 },
        'viewer'
      )
    );
    expect(recipeQueries()[0].ExpressionAttributeValues[':partition']).toEqual({
      S: 'viewer',
    });
    favorites = [
      { id: 'f1', recipeId: 'r0', userId: 'viewer', createdAt: '2026-10-01' },
    ];
    const saved = await handler(
      event({ collection: 'saved', ownerId: 'victim', limit: 2 }, 'viewer')
    );
    expect(saved.items.map((row: Row) => row.id)).toEqual(['r0']);
    const call = send.mock.calls.find(
      ([command]) => command.input.IndexName === 'userByCreatedAt'
    )![0].input;
    expect(call.ExpressionAttributeValues[':partition']).toEqual({
      S: 'viewer',
    });
  });
  it('filters hidden recipes and moderated authors server-side', async () => {
    recipes[11].isHidden = true;
    profiles = [
      {
        id: 'p1',
        userId: 'viewer',
        username: 'viewer',
        displayName: 'Viewer',
        isBanned: true,
      },
    ];
    const result = await handler(
      event({ collection: 'recipes', order: 'desc', limit: 2 })
    );
    expect(
      result.items.every(
        (row: Row) => !row.isHidden && row.ownerId !== 'viewer'
      )
    ).toBe(true);
  });
  it('projects public results and does not leak future private fields', async () => {
    recipes[11].privateFutureField = 'must not leak';
    profiles = [
      {
        id: 'profile',
        userId: 'other',
        username: 'cook',
        displayName: 'Cook',
        moderationUpdatedBy: 'staff',
        privateFutureField: 'secret',
      },
    ];
    const result = await handler(event({ collection: 'recipes', limit: 1 }));
    expect(result.items[0]).not.toHaveProperty('privateFutureField');
    expect(result.profiles?.[0]).not.toHaveProperty('moderationUpdatedBy');
    expect(result.profiles?.[0]).not.toHaveProperty('privateFutureField');
  });
  it('validates every cursor shape before contacting DynamoDB', async () => {
    const first = await handler(event({ collection: 'recipes', limit: 2 }));
    const parsed = JSON.parse(
      Buffer.from(first.nextToken!, 'base64url').toString()
    );
    for (const key of [[], {}, 'a-cognito-token', { id: { N: '2' } }]) {
      const token = Buffer.from(JSON.stringify({ ...parsed, key })).toString(
        'base64url'
      );
      await expect(
        handler(event({ collection: 'recipes', limit: 2, nextToken: token }))
      ).rejects.toThrow('cursor');
    }
  });
  it('counts every matching favorite page but exposes only the viewer’s stored membership IDs', async () => {
    favorites = Array.from({ length: 5 }, (_, i) => ({
      id: `legacy-${i}`,
      recipeId: 'r0',
      userId: i === 3 ? 'viewer' : `reader-${i}`,
    }));
    const result = await handler(
      event({ collection: 'stats', recipeIds: ['r0'] }, 'viewer')
    );
    expect(result.items).toEqual([
      { id: 'r0', count: 5, ownIds: ['legacy-3'] },
    ]);
    const countCalls = send.mock.calls.filter(
      ([command]) => command.input.Select === 'COUNT'
    );
    expect(countCalls).toHaveLength(3);
    expect(
      countCalls.every(
        ([command]) => command.input.IndexName === 'recipeByUser'
      )
    ).toBe(true);
  });
  it('paginates roots and replies independently without orphaning replies', async () => {
    comments = [
      {
        id: 'root',
        recipeId: 'r0',
        userId: 'other',
        content: 'Root',
        createdAt: '2026-10-01',
      },
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `reply-${i}`,
        recipeId: 'r0',
        parentId: 'root',
        userId: 'other',
        content: 'Reply',
        createdAt: `2026-10-0${i + 2}`,
      })),
    ];
    const roots = await handler(
      event(
        { collection: 'comments', recipeId: 'r0', order: 'asc', limit: 1 },
        'viewer'
      )
    );
    expect(roots.items.map((row: Row) => row.id)).toEqual(['root']);
    const replies = await handler(
      event(
        {
          collection: 'replies',
          recipeId: 'r0',
          parentId: 'root',
          order: 'asc',
          limit: 2,
        },
        'viewer'
      )
    );
    expect(replies.items.map((row: Row) => row.id)).toEqual([
      'reply-0',
      'reply-1',
    ]);
    expect(replies.nextToken).toBeTruthy();
    comments[0].isHidden = true;
    await expect(
      handler(
        event(
          { collection: 'replies', recipeId: 'r0', parentId: 'root' },
          'viewer'
        )
      )
    ).rejects.toThrow('unavailable');
  });
  it('paginates Cognito on demand instead of draining the directory', async () => {
    cognitoSend.mockResolvedValue({
      Users: Array.from({ length: 10 }, (_, i) => ({
        Username: `cook${i}`,
        Attributes: [
          { Name: 'sub', Value: `user${i}` },
          { Name: 'email', Value: `cook${i}@example.test` },
        ],
      })),
      PaginationToken: 'next-users',
    });
    const result = await handler(
      event({ collection: 'adminUsers', limit: 10 }, 'admin', true)
    );
    expect(result.items).toHaveLength(10);
    expect(result.nextToken).toBeTruthy();
    // Sparse Cognito pages can be filled, but at most four requests per action.
    expect(cognitoSend).toHaveBeenCalledTimes(1);
  });
  it('fails repeated backend cursors instead of looping forever', async () => {
    send.mockResolvedValue({
      Items: [],
      LastEvaluatedKey: { id: { S: 'stuck' } },
    });
    await expect(
      handler(event({ collection: 'recipes', query: 'missing', limit: 2 }))
    ).rejects.toThrow('did not advance');
    expect(send).toHaveBeenCalledTimes(2);
  });
});
