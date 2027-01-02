# infra/modules/chat/main.tf - The neon1.tech assistant for one environment: one function, a counter table for spend
# caps, and its secrets. Dev and prod both call this module; they differ only in the inputs each passes.
#
# The browser reaches the API through https://neon1.tech/chat/api/*, never directly, so the
# site and 1NEON keep connect-src 'self'. CloudFront proves itself with a secret header.


# The account and region this applies in, for ARNs
data "aws_caller_identity" "current" {}
data "aws_region" "current" {}


# Names, and the model ARNs the role may call
locals {
  name       = "neon1-chat-${var.env}"
  account    = data.aws_caller_identity.current.account_id
  region     = data.aws_region.current.region
  api_domain = replace(aws_apigatewayv2_api.chat.api_endpoint, "https://", "")

  # Where the private rules for counting requests are kept, put in by neon1-app-core's scripts/request-signs.sh
  request_signs_param = "/neon1-chat/${var.env}/request_signs"

  # A "us." profile may route to any US region's copy of the model; a plain ID stays here
  profile  = startswith(var.model, "us.")
  model_id = trimprefix(var.model, "us.")
  model_arns = local.profile ? concat(
    ["arn:aws:bedrock:${local.region}:${local.account}:inference-profile/${var.model}"],
    [for r in ["us-east-1", "us-east-2", "us-west-2"] : "arn:aws:bedrock:${r}::foundation-model/${local.model_id}"],
  ) : ["arn:aws:bedrock:${local.region}::foundation-model/${var.model}"]

  # neon1-verify, in place of Turnstile when human_check is on
  verify_function_arn = var.human_check ? "arn:aws:lambda:us-east-1:${local.account}:function:neon1-verify-${var.env}" : ""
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


# Where the function reads the salt once it is no longer in its settings
resource "aws_ssm_parameter" "hash_salt" {
  count = var.secrets_in_settings ? 0 : 1
  name  = "/neon1-chat/${var.env}/hash_salt"
  type  = "SecureString"
  value = random_password.hash_salt.result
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


# Turnstile's secret, put in by hand. Read only when the bot check is on
data "aws_ssm_parameter" "turnstile" {
  count = var.turnstile_site_key == "" ? 0 : 1
  name  = "/neon1-chat/${var.env}/turnstile_secret"
}


# --- The function: the release folder scripts/package.mjs stages ---


# Source, the corpus its manifest lists, the AWS SDK at the lockfile's exact versions (the ones
# the tests ran against), and release.json naming the commit and corpus. Run
# `node scripts/package.mjs` before planning; without it the plan stops here
data "archive_file" "app" {
  type        = "zip"
  source_dir  = "${path.module}/../../.build/app"
  output_path = var.package_path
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
  runtime                        = "nodejs24.x"
  architectures                  = ["arm64"]
  handler                        = "src/handler.handler"
  memory_size                    = 256
  timeout                        = 20
  reserved_concurrent_executions = var.concurrency
  filename                       = data.archive_file.app.output_path
  source_code_hash               = data.archive_file.app.output_base64sha256

  environment {
    variables = merge({
      MODEL_ID            = var.model
      MAX_TOKENS          = tostring(var.max_tokens)
      TEMPERATURE         = tostring(var.temperature)
      TABLE_NAME          = aws_dynamodb_table.counters.name
      PER_MINUTE          = tostring(var.per_minute)
      PER_HOUR            = tostring(var.per_hour)
      PER_DAY             = tostring(var.per_day)
      PER_DAY_EACH        = tostring(var.per_day_each)
      TURNSTILE_SITE_KEY  = var.turnstile_site_key
      TURNSTILE_HOSTS     = var.turnstile_hosts
      PER_DAY_UNCHECKED   = tostring(var.per_day_unchecked)
      VERIFY_FUNCTION     = local.verify_function_arn
      REQUEST_SIGNS_PARAM = local.request_signs_param
      },
      # The keys themselves, or where app/src/secrets.mjs reads them
      var.secrets_in_settings ? merge({
        ORIGIN_SECRET = random_password.origin_secret.result
        # Set only while rotating (README): the value CloudFront still sends until the site applies
        ORIGIN_SECRET_PREVIOUS = var.origin_secret_previous
        HASH_SALT              = random_password.hash_salt.result
      }, var.turnstile_site_key == "" ? {} : { TURNSTILE_SECRET = one(data.aws_ssm_parameter.turnstile[*].value) }) : { SECRETS_PATH = "/neon1-chat/${var.env}" },
    nonsensitive(var.job_reports_url != "") ? { JOB_REPORTS_URL = var.job_reports_url } : {})
  }

  depends_on = [aws_cloudwatch_log_group.chat, aws_iam_role_policy.chat, aws_ssm_parameter.origin_secret, aws_ssm_parameter.hash_salt]
}
