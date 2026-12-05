import { defineStorage } from '@aws-amplify/backend';

export const storage = defineStorage({
  name: 'recipeImages',
  access: (allow) => ({
    'recipe-images/*': [
      allow.guest.to(['get']),
      allow.authenticated.to(['get', 'list']),
      allow.groups(['Admins']).to(['get', 'list', 'write', 'delete']),
    ],
    // An entity-scoped path cannot sit below another Amplify access path.
    // Keep legacy photos readable without reopening shared write permissions.
    'recipe-uploads/{entity_id}/*': [
      allow.guest.to(['get']),
      allow.authenticated.to(['get', 'list']),
      allow.groups(['Admins']).to(['get', 'list', 'write', 'delete']),
      allow.entity('identity').to(['write', 'delete']),
    ],
  }),
});
