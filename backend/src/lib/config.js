// Every setting comes from an environment variable.
// Locally they come from backend/.env (loaded by local/server.js); on AWS from template.yaml.
const env = (name, fallback) => {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
};

export const config = {
  get tableName() { return env('TABLE_NAME', 'SmartCity'); },
  get region() { return env('AWS_REGION', 'us-east-1'); },
  // Set only in local development (DynamoDB Local or moto). Undefined on AWS.
  get dynamoEndpoint() { return env('DYNAMODB_ENDPOINT', undefined); },
  // 's3' on AWS, 'local' on a laptop (files stored in backend/.data/s3).
  get storage() { return env('STORAGE', 's3'); },
  get photosBucket() { return env('PHOTOS_BUCKET', ''); },
  get localPublicUrl() { return env('LOCAL_PUBLIC_URL', 'http://localhost:3000'); },
  get localDataDir() { return env('LOCAL_DATA_DIR', '.data'); },
  get jwtSecret() {
    const secret = env('JWT_SECRET', '');
    if (!secret) throw new Error('JWT_SECRET is not set');
    return secret;
  },
  get tokenTtlSeconds() { return Number(env('TOKEN_TTL_SECONDS', 8 * 3600)); },
  get corsOrigin() { return env('CORS_ORIGIN', '*'); },
  get serviceName() { return env('AWS_LAMBDA_FUNCTION_NAME', env('SERVICE_NAME', 'local')); },
  uploadUrlTtlSeconds: 300,
  downloadUrlTtlSeconds: 900,
  maxPhotoBytes: 5 * 1024 * 1024,
};
