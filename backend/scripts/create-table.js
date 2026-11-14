// npm run db:create   -> creates the table in DynamoDB Local (or the endpoint in .env)
// npm run db:reset    -> deletes and recreates it (all local data is lost)
import { loadEnv } from './env.js';
loadEnv();
const { config } = await import('../src/lib/config.js');
const { createTable } = await import('./table.js');

const reset = process.argv.includes('--reset');
if (!config.dynamoEndpoint && !process.argv.includes('--aws')) {
  console.error('DYNAMODB_ENDPOINT is not set. On AWS the table is created by template.yaml (sam deploy).');
  console.error('Add --aws only if you really want to create it in your AWS account with this script.');
  process.exit(1);
}
const { created } = await createTable({ reset });
console.log(created ? `Table ${config.tableName} created at ${config.dynamoEndpoint || 'AWS'}` : `Table ${config.tableName} already exists`);
