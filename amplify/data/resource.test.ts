import { describe, expect, it } from 'vitest';
import {
  Kind,
  parse,
  valueFromASTUntyped,
  type DirectiveNode,
  type ObjectTypeDefinitionNode,
} from 'graphql';
import { schema } from './resource';

const document = parse(schema.transform().schema);
const model = (name: string) =>
  document.definitions.find(
    (definition): definition is ObjectTypeDefinitionNode =>
      definition.kind === Kind.OBJECT_TYPE_DEFINITION &&
      definition.name.value === name
  )!;
const authRules = (directives: readonly DirectiveNode[] = []) => {
  const auth = directives.find((directive) => directive.name.value === 'auth')!;
  return valueFromASTUntyped(
    auth.arguments!.find((argument) => argument.name.value === 'rules')!.value
  ) as { allow: string; operations?: string[]; groups?: string[] }[];
};

describe('data authorization contracts', () => {
  it.each(['Ingredient', 'RecipeIngredient'])(
    'makes legacy %s rows read-only for ordinary accounts',
    (name) => {
      const rules = authRules(model(name).directives);
      for (const rule of rules.filter((rule) => rule.allow !== 'groups'))
        expect(rule.operations).toEqual(['read']);
      expect(rules.find((rule) => rule.allow === 'groups')?.groups).toEqual([
        'Admins',
      ]);
    }
  );

  it.each([
    ['Recipe', ['isHidden', 'hiddenAt', 'hiddenBy']],
    ['Comment', ['isHidden', 'hiddenAt', 'hiddenBy']],
    [
      'UserProfile',
      [
        'isBanned',
        'isDeleted',
        'contentHidden',
        'moderationUpdatedAt',
        'moderationUpdatedBy',
      ],
    ],
  ] as const)(
    'protects %s moderation metadata from owner writes',
    (name, fields) => {
      for (const nameOfField of fields) {
        const field = model(name).fields!.find(
          (field) => field.name.value === nameOfField
        )!;
        const rules = authRules(field.directives);
        expect(rules.some((rule) => rule.allow === 'owner')).toBe(false);
        for (const rule of rules.filter((rule) => rule.allow !== 'groups'))
          expect(rule.operations).toEqual(['read']);
        expect(rules.find((rule) => rule.allow === 'groups')?.groups).toEqual([
          'Admins',
        ]);
      }
    }
  );

  it('keeps new ingredients inside the owner-authorized Recipe record', () => {
    expect(
      model('Recipe').fields!.find(
        (field) => field.name.value === 'ingredients'
      )?.type
    ).toMatchObject({ kind: Kind.NAMED_TYPE, name: { value: 'AWSJSON' } });
    expect(
      authRules(model('Recipe').directives).find(
        (rule) => rule.allow === 'owner'
      )
    ).toBeDefined();
  });
});
// @vitest-environment node
