import { CfnResource, Stack } from 'aws-cdk-lib';

export const PAGINATION_INDEXES = [
  ['Recipe', '__typename', 'createdAt', 'collectionByCreatedAt'],
  ['Recipe', 'ownerId', 'createdAt', 'ownerByCreatedAt'],
  ['Favorite', 'userId', 'createdAt', 'userByCreatedAt'],
  ['Favorite', 'recipeId', 'userId', 'recipeByUser'],
  ['Comment', 'recipeId', 'createdAt', 'recipeByCreatedAt'],
  ['Comment', 'parentId', 'createdAt', 'parentByCreatedAt'],
  ['Comment', '__typename', 'createdAt', 'collectionByCreatedAt'],
  ['AdminAuditLog', '__typename', 'createdAt', 'collectionByCreatedAt'],
] as const;

/** Extend Amplify's existing custom table without replacing schema-defined indexes. */
export function addPaginationIndexes(resource: CfnResource, model: string) {
  const rendered = Stack.of(resource).resolve(resource._toCloudFormation());
  const definition = Object.values(rendered.Resources)[0] as {
    Properties: {
      attributeDefinitions?: { attributeName: string; attributeType: string }[];
      globalSecondaryIndexes?: {
        indexName: string;
        keySchema: { attributeName: string; keyType: string }[];
        projection: { projectionType: string };
      }[];
    };
  };
  const properties = definition.Properties;
  const attributes = [...(properties.attributeDefinitions || [])];
  const indexes = [...(properties.globalSecondaryIndexes || [])];
  for (const [, partition, sort, indexName] of PAGINATION_INDEXES.filter(
    ([name]) => name === model
  )) {
    for (const attributeName of [partition, sort]) {
      const existing = attributes.find(
        (entry) => entry.attributeName === attributeName
      );
      if (existing && existing.attributeType !== 'S')
        throw new Error(
          `Pagination requires a string ${model}.${attributeName}.`
        );
      if (!existing) attributes.push({ attributeName, attributeType: 'S' });
    }
    const keySchema = [
      { attributeName: partition, keyType: 'HASH' },
      { attributeName: sort, keyType: 'RANGE' },
    ];
    const existing = indexes.find((entry) => entry.indexName === indexName);
    if (
      existing &&
      (JSON.stringify(existing.keySchema) !== JSON.stringify(keySchema) ||
        existing.projection.projectionType !== 'ALL')
    )
      throw new Error(`Conflicting pagination index: ${model}.${indexName}.`);
    if (!existing)
      indexes.push({
        indexName,
        keySchema,
        projection: { projectionType: 'ALL' },
      });
  }
  resource.addPropertyOverride('attributeDefinitions', attributes);
  resource.addPropertyOverride('globalSecondaryIndexes', indexes);
}
