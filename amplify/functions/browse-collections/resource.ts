import { defineFunction } from '@aws-amplify/backend';

export const browseCollections = defineFunction({
  name: 'browse-collections',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 30,
  memoryMB: 512,
  resourceGroupName: 'data',
});
