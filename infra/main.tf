# infra/main.tf - The neon1.tech assistant: one function behind an HTTP API, a counter table
# for spend caps, and the parameters the site's CloudFront distribution reads.
#
# The browser reaches the API through https://neon1.tech/chat/api/*, never directly, so the
# site and 1NEON keep connect-src 'self'. CloudFront proves itself with a secret header.

data "aws_caller_identity" "current" {}

data "aws_region" "current" {}

locals {
  name       = "neon1-chat-prod"
  account    = data.aws_caller_identity.current.account_id
  region     = data.aws_region.current.region
  api_domain = replace(aws_apigatewayv2_api.chat.api_endpoint, "https://", "")

  # A "us." profile may route to any US region's copy of the model; a plain ID stays here
  profile  = startswith(var.model, "us.")
  model_id = trimprefix(var.model, "us.")
  model_arns = local.profile ? concat(
    ["arn:aws:bedrock:${local.region}:${local.account}:inference-profile/${var.model}"],
    [for r in ["us-east-1", "us-east-2", "us-west-2"] : "arn:aws:bedrock:${r}::foundation-model/${local.model_id}"],
  ) : ["arn:aws:bedrock:${local.region}::foundation-model/${var.model}"]
}


# --- Secrets: never in the repo, only in state, the function, and SSM ---


# CloudFront sends this header on every request; anything without it is refused
resource "random_password" "origin_secret" {
  length  = 48
  special = false
}

# Salts the visitor hash, so counter keys can't be matched to an address
resource "random_password" "hash_salt" {
  length  = 32
  special = false
}


# --- Counters: per-visitor and daily caps that expire on their own ---


# Only short-lived counters live here, so there is nothing to back up or restore
resource "aws_dynamodb_table" "counters" {
  name         = local.name
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"

  attribute {
    name = "pk"
    type = "S"
  }

  ttl {
    attribute_name = "ttl"
    enabled        = true
  }

  # AWS-owned key: no KMS requests. enabled = true would use the aws/dynamodb key and count every read against the KMS free tier
  server_side_encryption {
    enabled = false
  }
}


# --- The function: the release folder scripts/package.mjs stages ---


# Source, the corpus its manifest lists, the AWS SDK at the lockfile's exact versions (the ones
# the tests ran against), and release.json naming the commit and corpus. Run
# `node scripts/package.mjs` before planning; without it the plan stops here
data "archive_file" "app" {
  type        = "zip"
  source_dir  = "${path.module}/.build/app"
  output_path = "${path.module}/.build/app.zip"
}

# Two weeks of logs is enough to debug; message text is never logged
resource "aws_cloudwatch_log_group" "chat" {
  name              = "/aws/lambda/${local.name}"
  retention_in_days = 14
}

# Small and arm64: replies take a second or two, and reserved concurrency caps a flood
resource "aws_lambda_function" "chat" {
  function_name                  = local.name
  role                           = aws_iam_role.chat.arn
  runtime                        = "nodejs22.x"
  architectures                  = ["arm64"]
  handler                        = "src/handler.handler"
  memory_size                    = 256
  timeout                        = 20
  reserved_concurrent_executions = var.concurrency
  filename                       = data.archive_file.app.output_path
  source_code_hash               = data.archive_file.app.output_base64sha256

  environment {
    variables = {
      MODEL_ID      = var.model
      MAX_TOKENS    = tostring(var.max_tokens)
      TEMPERATURE   = tostring(var.temperature)
      TABLE_NAME    = aws_dynamodb_table.counters.name
      PER_MINUTE    = tostring(var.per_minute)
      PER_HOUR      = tostring(var.per_hour)
      PER_DAY       = tostring(var.per_day)
      ORIGIN_SECRET = random_password.origin_secret.result
      # Set only while rotating (README): the value CloudFront still sends until the site applies
      ORIGIN_SECRET_PREVIOUS = var.origin_secret_previous
      HASH_SALT              = random_password.hash_salt.result
    }
  }

  depends_on = [aws_cloudwatch_log_group.chat, aws_iam_role_policy.chat]
}

locals {
  # Each alarm: its metric, statistic, threshold, and window. A short burst is noise; these ask
  # for a sustained problem before sending an email
  alarms = {
    failures = { namespace = "neon1-chat", metric = "Failures", stat = "Sum", threshold = 5, period = 900, periods = 1, about = "Five or more questions failed (store, model, or deadline) within 15 minutes." }
    errors   = { namespace = "AWS/Lambda", metric = "Errors", stat = "Sum", threshold = 3, period = 900, periods = 1, about = "The function crashed or timed out three or more times within 15 minutes." }
    throttle = { namespace = "AWS/Lambda", metric = "Throttles", stat = "Sum", threshold = 5, period = 900, periods = 1, about = "Five or more requests were throttled within 15 minutes; expected while paused with concurrency = 0." }
    slow     = { namespace = "AWS/Lambda", metric = "Duration", stat = "p95", threshold = 12000, period = 300, periods = 3, about = "The slowest 5% of requests took over 12 seconds for 15 minutes, close to the 15-second deadline." }
  }
}
