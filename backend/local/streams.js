// Stand-in for the DynamoDB Streams -> Lambda trigger. Reads the table's stream from DynamoDB Local
// and hands each batch to the notifier handler, exactly like AWS would.
import { DescribeTableCommand } from '@aws-sdk/client-dynamodb';
import { DescribeStreamCommand, DynamoDBStreamsClient, GetRecordsCommand, GetShardIteratorCommand } from '@aws-sdk/client-dynamodb-streams';
import { config } from '../src/lib/config.js';
import { rawClient } from '../scripts/table.js';
import { handler as notifier } from '../src/handlers/notifier.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startStreamPoller({ intervalMs = 1000 } = {}) {
  const table = await rawClient().send(new DescribeTableCommand({ TableName: config.tableName }));
  const StreamArn = table.Table.LatestStreamArn;
  if (!StreamArn) {
    console.warn('No stream on the table: notifications will not be generated locally.');
    return;
  }
  const streams = new DynamoDBStreamsClient({
    region: config.region, endpoint: config.dynamoEndpoint, credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
  const iterators = new Map(); // shardId -> iterator
  const known = new Set();
  let firstPass = true;
  let lastDiscovery = 0;

  console.log('Stream poller started (DynamoDB Streams -> notifier)');
  for (;;) {
    if (Date.now() - lastDiscovery > 30_000) {
      const { StreamDescription } = await streams.send(new DescribeStreamCommand({ StreamArn }));
      for (const shard of StreamDescription.Shards || []) {
        if (known.has(shard.ShardId)) continue;
        known.add(shard.ShardId);
        // Existing shards at startup: only new records. Shards discovered later: from their start.
        const ShardIteratorType = firstPass ? 'LATEST' : 'TRIM_HORIZON';
        const { ShardIterator } = await streams.send(new GetShardIteratorCommand({ StreamArn, ShardId: shard.ShardId, ShardIteratorType }));
        if (ShardIterator) iterators.set(shard.ShardId, ShardIterator);
      }
      firstPass = false;
      lastDiscovery = Date.now();
    }
    for (const [shardId, iterator] of iterators) {
      try {
        const res = await streams.send(new GetRecordsCommand({ ShardIterator: iterator, Limit: 100 }));
        if (res.Records?.length) await notifier({ Records: res.Records });
        if (res.NextShardIterator) iterators.set(shardId, res.NextShardIterator);
        else iterators.delete(shardId);
      } catch (err) {
        if (err.name === 'ExpiredIteratorException' || err.name === 'TrimmedDataAccessException') {
          iterators.delete(shardId);
          known.delete(shardId);
          lastDiscovery = 0;
        } else {
          console.error('Stream read failed:', err.message);
        }
      }
    }
    await sleep(intervalMs);
  }
}
