import { defineFunction } from '@aws-amplify/backend';

export const adminActions = defineFunction({
  name: 'admin-actions',
  entry: './handler.ts',
  timeoutSeconds: 30,
  runtime: 22,
  resourceGroupName: 'data',
});
