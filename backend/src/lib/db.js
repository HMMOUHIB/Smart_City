// DynamoDB access. The same code talks to DynamoDB Local on a laptop and to the real table on AWS:
// only DYNAMODB_ENDPOINT changes.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchGetCommand, DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand,
  QueryCommand, TransactWriteCommand, UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { config } from './config.js';

let client;
export function ddb() {
  if (!client) {
    const options = { region: config.region };
    if (config.dynamoEndpoint) {
      options.endpoint = config.dynamoEndpoint;
      // DynamoDB Local accepts any credentials; real AWS uses the Lambda's LabRole.
      options.credentials = { accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'local', secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'local' };
    }
    client = DynamoDBDocumentClient.from(new DynamoDBClient(options), {
      marshallOptions: { removeUndefinedValues: true, convertClassInstanceToMap: true },
    });
  }
  return client;
}
export const resetDbClient = () => { client = undefined; };

const T = () => config.tableName;

export async function getItem(PK, SK) {
  const res = await ddb().send(new GetCommand({ TableName: T(), Key: { PK, SK } }));
  return res.Item || null;
}

export async function putItem(Item, condition) {
  await ddb().send(new PutCommand({ TableName: T(), Item, ...(condition || {}) }));
  return Item;
}

export async function deleteItem(PK, SK) {
  await ddb().send(new DeleteCommand({ TableName: T(), Key: { PK, SK } }));
}

// Builds "SET #a = :a, #b = :b" from a plain object; every name is aliased because
// words like status, name, location are reserved in DynamoDB.
export function setExpression(fields, prefix = 'f') {
  const names = {};
  const values = {};
  const parts = [];
  Object.entries(fields).forEach(([key, value], i) => {
    if (value === undefined) return;
    names[`#${prefix}${i}`] = key;
    values[`:${prefix}${i}`] = value;
    parts.push(`#${prefix}${i} = :${prefix}${i}`);
  });
  return { expression: parts.join(', '), names, values };
}

export async function updateItem(PK, SK, params) {
  const res = await ddb().send(new UpdateCommand({ TableName: T(), Key: { PK, SK }, ReturnValues: 'ALL_NEW', ...params }));
  return res.Attributes;
}

export async function query(params) {
  const res = await ddb().send(new QueryCommand({ TableName: T(), ...params }));
  return { items: res.Items || [], lastKey: res.LastEvaluatedKey };
}

// Follows pagination until `max` items (safety cap so a Lambda never loops forever).
export async function queryAll(params, max = 2000) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const res = await ddb().send(new QueryCommand({ TableName: T(), ...params, ExclusiveStartKey }));
    items.push(...(res.Items || []));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey && items.length < max);
  return items.slice(0, max);
}

export async function batchGet(keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 100) {
    let request = { [T()]: { Keys: keys.slice(i, i + 100) } };
    for (let attempt = 0; attempt < 5 && request && Object.keys(request).length; attempt++) {
      const res = await ddb().send(new BatchGetCommand({ RequestItems: request }));
      out.push(...(res.Responses?.[T()] || []));
      request = res.UnprocessedKeys;
    }
  }
  return out;
}

// items: [{ Put: {...} } | { Update: {...} } | { Delete: {...} } | { ConditionCheck: {...} }] without TableName
export async function transact(items) {
  const TransactItems = items.map((op) => {
    const [kind, body] = Object.entries(op)[0];
    return { [kind]: { TableName: T(), ...body } };
  });
  await ddb().send(new TransactWriteCommand({ TransactItems }));
}
