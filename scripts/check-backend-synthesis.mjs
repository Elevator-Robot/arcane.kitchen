import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Compile and validate the real backend without ampx, SDK calls, or credentials.
// Never inherit deployment context, a profile, web-identity/container credentials,
// or a user's AWS configuration. Secrets remain CloudFormation references.
const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const outputDir = mkdtempSync(join(tmpdir(), 'arcane-backend-synth-'));
const emptyConfig = join(outputDir, 'empty-aws-config');
writeFileSync(emptyConfig, '');

const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !/^(AWS_|CDK_|AMPLIFY_)/.test(key) && key !== 'AK_COGNITO_DOMAIN_PREFIX'
  )
);
Object.assign(env, {
  AWS_CONFIG_FILE: emptyConfig,
  AWS_SHARED_CREDENTIALS_FILE: emptyConfig,
  AWS_EC2_METADATA_DISABLED: 'true',
  CDK_DEFAULT_ACCOUNT: '000000000000',
  CDK_DEFAULT_REGION: 'us-east-1',
  CDK_OUTDIR: outputDir,
  CDK_CONTEXT_JSON: JSON.stringify({
    'amplify-backend-name': 'synthesis',
    'amplify-backend-namespace': 'local',
    'amplify-backend-type': 'sandbox',
  }),
});

try {
  const entry = pathToFileURL(join(projectRoot, 'amplify/backend.ts')).href;
  const result = spawnSync(
    process.execPath,
    [
      '--import',
      'tsx',
      '--input-type=module',
      '--eval',
      `await import(${JSON.stringify(entry)});
       if (!process.emit('message', 'amplifySynth')) {
         throw new Error('Amplify did not register its synthesis handler.');
       }`,
    ],
    { cwd: projectRoot, env, stdio: 'inherit' }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status || 1;
  else if (!existsSync(join(outputDir, 'manifest.json')))
    throw new Error('Backend synthesis did not produce an assembly.');
  else console.log('Backend synthesis passed (offline; no AWS credentials).');
} finally {
  rmSync(outputDir, { recursive: true, force: true });
}
