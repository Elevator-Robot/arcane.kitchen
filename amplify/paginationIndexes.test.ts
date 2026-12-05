// @vitest-environment node
import { App, CfnResource, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { addPaginationIndexes } from './paginationIndexes';

describe('pagination table extensions', () => {
  it('retains schema indexes, attributes, and the existing table identity', () => {
    const stack = new Stack(new App(), 'Test');
    const table = new CfnResource(stack, 'Recipe', {
      type: 'Custom::AmplifyDynamoDBTable',
      properties: {
        attributeDefinitions: [
          { attributeName: 'id', attributeType: 'S' },
          { attributeName: 'category', attributeType: 'S' },
        ],
        globalSecondaryIndexes: [
          {
            indexName: 'existingCategory',
            keySchema: [{ attributeName: 'category', keyType: 'HASH' }],
            projection: { projectionType: 'KEYS_ONLY' },
          },
        ],
      },
    });
    addPaginationIndexes(table, 'Recipe');
    addPaginationIndexes(table, 'Recipe');
    const resources = Template.fromStack(stack).findResources(
      'Custom::AmplifyDynamoDBTable'
    );
    expect(Object.keys(resources)).toEqual(['Recipe']);
    const properties = resources.Recipe.Properties;
    expect(
      properties.globalSecondaryIndexes.map(
        (entry: { indexName: string }) => entry.indexName
      )
    ).toEqual([
      'existingCategory',
      'collectionByCreatedAt',
      'ownerByCreatedAt',
    ]);
    expect(properties.attributeDefinitions).toContainEqual({
      attributeName: 'category',
      attributeType: 'S',
    });
    expect(
      properties.attributeDefinitions.map(
        (entry: { attributeName: string }) => entry.attributeName
      )
    ).toEqual(['id', 'category', '__typename', 'createdAt', 'ownerId']);
  });
});
