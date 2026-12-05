import { beforeEach, describe, expect, it, vi } from 'vitest';

const { graphql, disable, enable, listUsers } = vi.hoisted(() => ({
  graphql: vi.fn(),
  disable: vi.fn(),
  enable: vi.fn(),
  listUsers: vi.fn(),
}));
vi.mock('aws-amplify', () => ({ Amplify: { configure: vi.fn() } }));
vi.mock('aws-amplify/data', () => ({ generateClient: () => ({ graphql }) }));
vi.mock('@aws-sdk/client-cognito-identity-provider', async () => {
  const actual = await vi.importActual<
    typeof import('@aws-sdk/client-cognito-identity-provider')
  >('@aws-sdk/client-cognito-identity-provider');
  return {
    ...actual,
    CognitoIdentityProviderClient: class {
      send(command: { input: unknown }) {
        if (command instanceof actual.ListUsersCommand)
          return listUsers(command.input);
        if (command instanceof actual.AdminDisableUserCommand)
          return disable(command.input);
        if (command instanceof actual.AdminEnableUserCommand)
          return enable(command.input);
        throw new Error('Unexpected Cognito command.');
      }
    },
  };
});

import { handler } from './handler';

const identity = {
  claims: {
    sub: 'admin',
    'cognito:groups': ['Admins'],
    iss: 'https://cognito-idp.example/pool',
  },
};
const profile = {
  id: 'p',
  userId: 'cook',
  username: 'cook',
  isBanned: false,
  isDeleted: false,
  contentHidden: false,
};

describe('admin backend safeguards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    disable.mockResolvedValue({});
    enable.mockResolvedValue({});
    listUsers.mockResolvedValue({ Users: [{ Username: 'cognito-cook' }] });
    graphql.mockImplementation(async ({ query }) => {
      if (query.includes('listUserProfiles('))
        return { data: { listUserProfiles: { items: [profile] } } };
      if (query.includes('listRecipes('))
        return { data: { listRecipes: { items: [] } } };
      if (query.includes('listComments('))
        return { data: { listComments: { items: [] } } };
      if (query.includes('getRecipe('))
        return {
          data: {
            getRecipe: {
              id: 'bread',
              ownerId: 'previous-owner',
              createdBy: '@old',
            },
          },
        };
      return { data: { mutation: { id: 'ok' } } };
    });
  });

  it('rejects non-admin calls without touching any backend', async () => {
    expect(
      (await handler({ arguments: { action: 'ban', userId: 'cook' } })).success
    ).toBe(false);
    expect(graphql).not.toHaveBeenCalled();
    expect(disable).not.toHaveBeenCalled();
  });

  it('returns asynchronous failures through the declared action result', async () => {
    graphql.mockRejectedValue(new Error('query failed'));
    await expect(
      handler({ identity, arguments: { action: 'ban', userId: 'cook' } })
    ).resolves.toEqual({ success: false, message: 'query failed' });
  });

  it('moderates every page and serializes audit JSON correctly', async () => {
    const base = graphql.getMockImplementation()!;
    graphql.mockImplementation(async (input) => {
      if (input.query.includes('listUserProfiles('))
        return {
          data: {
            listUserProfiles: input.variables.nextToken
              ? { items: [profile] }
              : { items: [], nextToken: 'profile-2' },
          },
        };
      if (input.query.includes('listRecipes('))
        return {
          data: {
            listRecipes: input.variables.nextToken
              ? { items: [{ id: 'second' }] }
              : { items: [{ id: 'first' }], nextToken: 'recipe-2' },
          },
        };
      return base(input);
    });
    expect(
      (
        await handler({
          identity,
          arguments: { action: 'ban', userId: 'cook' },
        })
      ).success
    ).toBe(true);
    const recipeUpdates = graphql.mock.calls
      .map(([input]) => input)
      .filter((input) => input.query.includes('updateRecipe('));
    expect(recipeUpdates.map((input) => input.variables.input.id)).toEqual([
      'first',
      'second',
    ]);
    const audit = graphql.mock.calls
      .map(([input]) => input)
      .find((input) => input.query.includes('createAdminAuditLog('));
    expect(JSON.parse(audit.variables.input.before)).toEqual(profile);
    expect(JSON.parse(audit.variables.input.after).isBanned).toBe(true);
  });

  it.each(['isBanned', 'isDeleted'])(
    'rejects transfers to a destination marked %s',
    async (flag) => {
      const base = graphql.getMockImplementation()!;
      graphql.mockImplementation(async (input) =>
        input.query.includes('listUserProfiles(')
          ? {
              data: {
                listUserProfiles: { items: [{ ...profile, [flag]: true }] },
              },
            }
          : base(input)
      );
      const result = await handler({
        identity,
        arguments: {
          action: 'transferOwnership',
          transfers: [{ recipeId: 'bread', newOwnerId: 'cook' }],
        },
      });
      expect(result.success).toBe(false);
      expect(
        graphql.mock.calls.some(([input]) =>
          input.query.includes('updateRecipe(')
        )
      ).toBe(false);
    }
  );

  it('restores the banned flag consistently with the account enable operation', async () => {
    const result = await handler({
      identity,
      arguments: { action: 'restore', userId: 'cook' },
    });
    expect(result.success).toBe(true);
    const update = graphql.mock.calls.find(([input]) =>
      input.query.includes('updateUserProfile(')
    )![0];
    expect(update.variables.input).toMatchObject({
      isBanned: false,
      isDeleted: false,
      contentHidden: false,
    });
    expect(enable).toHaveBeenCalledTimes(1);
  });

  it('conditions transfers on the owner and attribution that were actually read', async () => {
    const result = await handler({
      identity,
      arguments: {
        action: 'transferOwnership',
        transfers: [{ recipeId: 'bread', newOwnerId: 'cook' }],
      },
    });
    expect(result.success).toBe(true);
    const update = graphql.mock.calls.find(([input]) =>
      input.query.includes('updateRecipe(')
    )![0];
    expect(update.variables.condition).toEqual({
      ownerId: { eq: 'previous-owner' },
      createdBy: { eq: '@old' },
    });
  });

  it('does not claim a complete rollback when compensation also fails', async () => {
    const base = graphql.getMockImplementation()!;
    let updates = 0;
    graphql.mockImplementation(async (input) => {
      if (input.query.includes('getRecipe('))
        return {
          data: {
            getRecipe: {
              id: input.variables.id,
              ownerId: 'old',
              createdBy: '@old',
            },
          },
        };
      if (input.query.includes('updateRecipe(') && ++updates > 1)
        throw new Error('conditional conflict');
      return base(input);
    });
    const result = await handler({
      identity,
      arguments: {
        action: 'transferOwnership',
        transfers: [
          { recipeId: 'bread', newOwnerId: 'cook' },
          { recipeId: 'soup', newOwnerId: 'cook' },
        ],
      },
    });
    expect(result.success).toBe(false);
    expect(result.message).toContain('may remain applied');
  });
});
// @vitest-environment node
