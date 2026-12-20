import { DynamoDBClient, CreateTableCommand, ResourceInUseException } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand } from '@aws-sdk/lib-dynamodb'
import type { Watch, Outcome } from '../src/planning.ts'

export type Observation = Pick<Watch, 'date' | 'fabric' | 'start' | 'expected'> & { outcome: Outcome }
export type Profile = {
  id: string
  version: number
  factor: number
  history: Observation[]
  watch?: Watch
  expires: number
}
export interface Store {
  get: (id: string) => Promise<Profile | undefined>
  save: (profile: Profile) => Promise<void>
  active: () => AsyncGenerator<Profile>
}
export function empty(id: string): Profile {
  return { id, version: 0, factor: 1, history: [], expires: 0 }
}

export function dynamo(local: boolean): Store {
  const TableName = local ? 'DhoopLocal' : process.env.DHOOP_TABLE!
  const client = new DynamoDBClient(
    local
      ? {
          endpoint: 'http://127.0.0.1:8111',
          region: 'ap-south-1',
          maxAttempts: 1,
          credentials: { accessKeyId: 'LocalDhoop', secretAccessKey: 'local-only' },
          requestHandler: { requestTimeout: 2200, connectionTimeout: 600 },
        }
      : {},
  )
  const db = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } })
  let ready = false
  async function ensureLocal() {
    if (!local || ready) return
    try {
      await client.send(
        new CreateTableCommand({
          TableName,
          BillingMode: 'PAY_PER_REQUEST',
          AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }],
          KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
        }),
      )
    } catch (e) {
      if (!(e instanceof ResourceInUseException)) throw e
    }
    ready = true
  }
  return {
    async get(id) {
      await ensureLocal()
      const { Item } = await db.send(new GetCommand({ TableName, Key: { id }, ConsistentRead: true }))
      if (!Item) return
      if (Item.expires <= Date.now() / 1000) return { ...empty(id), version: Item.version as number }
      return Item as Profile
    },
    async save(profile) {
      await ensureLocal()
      await db.send(
        new PutCommand({
          TableName,
          Item: {
            ...profile,
            version: profile.version + 1,
            expires: Math.floor(Date.now() / 1000) + 90 * 86400,
          },
          ConditionExpression: 'attribute_not_exists(id) OR #version = :version',
          ExpressionAttributeNames: { '#version': 'version' },
          ExpressionAttributeValues: { ':version': profile.version },
        }),
      )
      profile.version++
    },
    async *active() {
      await ensureLocal()
      let cursor: Record<string, string> | undefined
      do {
        const page = await db.send(
          new ScanCommand({
            TableName,
            ExclusiveStartKey: cursor,
            FilterExpression: 'attribute_exists(#watch) AND #expires > :now',
            ExpressionAttributeNames: { '#watch': 'watch', '#expires': 'expires' },
            ExpressionAttributeValues: { ':now': Math.floor(Date.now() / 1000) },
          }),
        )
        for (const row of page.Items ?? []) yield row as Profile
        cursor = page.LastEvaluatedKey as Record<string, string> | undefined
      } while (cursor)
    },
  }
}
