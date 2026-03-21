-- AppMed Developer Platform schema
CREATE TABLE IF NOT EXISTS developer_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  key_prefix varchar(30) NOT NULL UNIQUE,
  key_hash varchar(128) NOT NULL UNIQUE,
  last_four varchar(8) NOT NULL,
  scopes text[] NOT NULL DEFAULT '{}',
  environment varchar(20) NOT NULL DEFAULT 'sandbox',
  allowed_ips text[] NULL,
  is_revoked boolean NOT NULL DEFAULT false,
  revoked_at timestamptz NULL,
  expires_at timestamptz NULL,
  last_used_at timestamptz NULL,
  usage_count bigint NOT NULL DEFAULT 0,
  created_by uuid NULL,
  metadata jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  url varchar(2048) NOT NULL,
  secret_preview varchar(64) NULL,
  secret_hash varchar(128) NOT NULL,
  signing_secret text NOT NULL,
  subscribed_events text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  max_retries integer NOT NULL DEFAULT 8,
  timeout_ms integer NOT NULL DEFAULT 10000,
  created_by uuid NULL,
  metadata jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id uuid NOT NULL REFERENCES developer_webhooks(id) ON DELETE CASCADE,
  event_name varchar(120) NOT NULL,
  payload jsonb NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0,
  max_retries integer NOT NULL DEFAULT 8,
  status varchar(20) NOT NULL DEFAULT 'pending',
  response_status integer NULL,
  response_body text NULL,
  error_message text NULL,
  last_attempt_at timestamptz NULL,
  next_retry_at timestamptz NULL,
  dead_letter_reason text NULL,
  trace_id varchar(36) NULL,
  signature text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_api_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint varchar(512) NOT NULL,
  method varchar(12) NOT NULL,
  status_code integer NOT NULL,
  latency_ms integer NOT NULL,
  trace_id varchar(64) NOT NULL,
  api_key_id uuid NULL,
  ip_address inet NULL,
  user_agent text NULL,
  request_body jsonb NULL,
  response_body jsonb NULL,
  environment varchar(20) NOT NULL DEFAULT 'sandbox',
  metadata jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_api_usage_daily (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  api_key_id uuid NULL,
  environment varchar(20) NOT NULL DEFAULT 'sandbox',
  total_requests bigint NOT NULL DEFAULT 0,
  error_count bigint NOT NULL DEFAULT 0,
  total_latency_ms bigint NOT NULL DEFAULT 0,
  average_latency_ms double precision NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(date, api_key_id, environment)
);

CREATE TABLE IF NOT EXISTS developer_event_registry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name varchar(160) NOT NULL UNIQUE,
  domain varchar(80) NOT NULL,
  version integer NOT NULL DEFAULT 1,
  description text NOT NULL,
  payload_schema jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(160) NOT NULL,
  description text NULL,
  client_id varchar(80) NOT NULL UNIQUE,
  client_secret_hash varchar(128) NOT NULL,
  redirect_uris text[] NOT NULL DEFAULT '{}',
  scopes text[] NOT NULL DEFAULT '{}',
  grant_types text[] NOT NULL DEFAULT '{authorization_code,client_credentials}',
  environment varchar(20) NOT NULL DEFAULT 'sandbox',
  is_active boolean NOT NULL DEFAULT true,
  last_used_at timestamptz NULL,
  created_by uuid NULL,
  metadata jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NULL,
  action varchar(120) NOT NULL,
  target_type varchar(80) NOT NULL,
  target_id varchar(100) NULL,
  ip_address text NULL,
  trace_id varchar(64) NULL,
  metadata jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_oauth_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES developer_applications(id) ON DELETE CASCADE,
  code_hash varchar(128) NOT NULL UNIQUE,
  redirect_uri varchar(2048) NOT NULL,
  scopes text[] NOT NULL DEFAULT '{}',
  subject_id uuid NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_access_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES developer_applications(id) ON DELETE CASCADE,
  token_hash varchar(128) NOT NULL UNIQUE,
  grant_type varchar(32) NOT NULL,
  scopes text[] NOT NULL DEFAULT '{}',
  subject_id uuid NULL,
  environment varchar(20) NOT NULL DEFAULT 'sandbox',
  expires_at timestamptz NOT NULL,
  is_revoked boolean NOT NULL DEFAULT false,
  revoked_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
