import { defineData, defineFunction, a } from '@aws-amplify/backend';
import { ClientSchema } from '@aws-amplify/backend';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adminActions } from '../functions/admin-actions/resource';
import { browseCollections } from '../functions/browse-collections/resource';

export const listAdminUsers = defineFunction((scope) => {
  const lambda = new NodejsFunction(scope, 'ListAdminUsers', {
    entry: path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      '../functions/list-admin-users/handler.ts'
    ),
    runtime: Runtime.NODEJS_22_X,
  });

  return lambda;
});

export const schema = a
  .schema({
    browseCollection: a
      .query()
      .arguments({ request: a.json().required() })
      .returns(a.json())
      .authorization((allow) => [allow.authenticated(), allow.guest()])
      .handler(a.handler.function(browseCollections)),

    AdminUser: a.customType({
      userId: a.string().required(),
      username: a.string().required(),
      email: a.string(),
      displayName: a.string(),
      status: a.string().required(),
      enabled: a.boolean().required(),
      createdAt: a.datetime(),
    }),

    listAdminUsers: a
      .query()
      .returns(a.ref('AdminUser').array())
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(listAdminUsers)),

    AdminActionResult: a.customType({
      success: a.boolean().required(),
      message: a.string().required(),
    }),

    OwnershipTransfer: a.customType({
      recipeId: a.id().required(),
      newOwnerId: a.string().required(),
    }),

    adminActions: a
      .mutation()
      .arguments({
        action: a.string().required(),
        userId: a.string(),
        transfers: a.ref('OwnershipTransfer').array(),
      })
      .returns(a.ref('AdminActionResult'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(adminActions)),

    Recipe: a
      .model({
        id: a.id(),
        name: a.string().required(),
        ownerId: a.string().required(),
        description: a.string(),
        createdBy: a.string().required(),
        instructions: a.string().array(),
        // Stored with the recipe so owner authorization and edits are atomic.
        // Null retains read compatibility with legacy RecipeIngredient rows.
        ingredients: a.json(),
        prepTime: a.string(),
        tags: a.string().array(),
        utensils: a.string().array(),
        imageUrl: a.string(),
        notes: a.string(),
        recipeNameKey: a.string(),
        recipeFingerprint: a.string(),
        ratings: a.json().array(),
        isHidden: a
          .boolean()
          .default(false)
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
            allow.guest().to(['read']),
          ]),
        hiddenAt: a
          .datetime()
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
            allow.guest().to(['read']),
          ]),
        hiddenBy: a
          .string()
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
            allow.guest().to(['read']),
          ]),
      })
      .authorization((allow) => [
        allow.ownerDefinedIn('ownerId'),
        allow.group('Admins'),
        allow.authenticated().to(['read']),
        allow.guest().to(['read']),
      ]),

    FeaturedRecipe: a
      .model({
        id: a.id(),
        recipeId: a.id(),
      })
      .authorization((allow) => [
        allow.group('Admins'),
        allow.authenticated().to(['read']),
        allow.guest().to(['read']),
      ]),

    UserProfile: a
      .model({
        id: a.id(),
        userId: a.string().required(),
        username: a.string().required(),
        displayName: a.string().required(),
        bio: a.string(),
        avatar: a.string(),
        kitchenIdentity: a.json(),
        needsUsernameSetup: a.boolean(),
        usernameUpdatedAt: a.datetime(),
        isBanned: a
          .boolean()
          .default(false)
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
            allow.guest().to(['read']),
          ]),
        isDeleted: a
          .boolean()
          .default(false)
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
            allow.guest().to(['read']),
          ]),
        contentHidden: a
          .boolean()
          .default(false)
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
            allow.guest().to(['read']),
          ]),
        moderationUpdatedAt: a
          .datetime()
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
            allow.guest().to(['read']),
          ]),
        moderationUpdatedBy: a
          .string()
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
            allow.guest().to(['read']),
          ]),
      })
      .authorization((allow) => [
        allow.ownerDefinedIn('userId'),
        allow.group('Admins'),
        allow.authenticated().to(['read']),
        allow.guest().to(['read']),
      ])
      .secondaryIndexes((index) => [index('username'), index('userId')]),

    Ingredient: a
      .model({
        id: a.id(),
        name: a.string().required(),
      })
      .authorization((allow) => [
        allow.group('Admins'),
        allow.authenticated().to(['read']),
        allow.guest().to(['read']),
      ]),

    RecipeIngredient: a
      .model({
        id: a.id(),
        recipeId: a.id().required(),
        ingredientId: a.id().required(),
        quantity: a.json().required(),
      })
      .authorization((allow) => [
        allow.group('Admins'),
        allow.authenticated().to(['read']),
        allow.guest().to(['read']),
      ])
      .secondaryIndexes((index) => [
        index('recipeId')
          .name('recipeIngredientsByRecipe')
          .queryField('recipeIngredientsByRecipe'),
      ]),

    Favorite: a
      .model({
        id: a.id(),
        userId: a.string().required(),
        recipeId: a.id().required(),
      })
      .authorization((allow) => [
        allow.ownerDefinedIn('userId'),
        allow.group('Admins'),
        allow.authenticated().to(['read']),
        allow.guest().to(['read']),
      ]),

    Comment: a
      .model({
        id: a.id(),
        recipeId: a.id().required(),
        userId: a.string().required(),
        author: a.string().required(),
        content: a.string().required(),
        parentId: a.id(),
        isHidden: a
          .boolean()
          .default(false)
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
          ]),
        hiddenAt: a
          .datetime()
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
          ]),
        hiddenBy: a
          .string()
          .authorization((allow) => [
            allow.group('Admins'),
            allow.authenticated().to(['read']),
          ]),
      })
      .authorization((allow) => [
        allow.ownerDefinedIn('userId'),
        allow.group('Admins'),
        allow.authenticated().to(['read']),
      ]),

    AdminAuditLog: a
      .model({
        id: a.id(),
        actorUserId: a.string().required(),
        action: a.string().required(),
        targetType: a.string().required(),
        targetId: a.string().required(),
        before: a.json(),
        after: a.json(),
        createdAt: a.datetime().required(),
      })
      .authorization((allow) => [allow.group('Admins').to(['read'])]),
  })
  .authorization((allow) => [allow.resource(adminActions)]);

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});

export type Schema = ClientSchema<typeof schema>;
