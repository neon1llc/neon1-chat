# infra/modules/chat/tests/inputs.tftest.hcl - Plan-time checks on the module's inputs, with every provider
# mocked: no AWS credentials or calls. Run with `terraform -chdir=infra/modules/chat test`.

mock_provider "aws" {
  # The account and region feed ARNs; any well-formed values will do
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_region" {
    defaults = { region = "us-east-1" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{}" }
  }
}
mock_provider "archive" {}
mock_provider "random" {}

# Production's switches, so each run below changes only what it is about
variables {
  env                  = "prod"
  permissions_boundary = "neon1-boundary-chat"
  package_path         = "./.build/app.zip"
  alarms               = true
}

# The production defaults plan cleanly, alarms included
run "defaults" {
  command = plan

  assert {
    condition     = length(aws_cloudwatch_metric_alarm.chat) == 4
    error_message = "expected the four service alarms"
  }
  assert {
    condition     = aws_cloudwatch_metric_alarm.chat["slow"].extended_statistic == "p95" && aws_cloudwatch_metric_alarm.chat["errors"].statistic == "Sum"
    error_message = "latency uses p95 and counts use Sum"
  }
  assert {
    condition     = alltrue([for a in aws_cloudwatch_metric_alarm.chat : a.treat_missing_data == "notBreaching"])
    error_message = "no traffic must not alarm"
  }
}

# concurrency = 0 is the documented pause switch, so it must plan
run "paused" {
  command = plan
  variables { concurrency = 0 }

  assert {
    condition     = aws_lambda_function.chat.reserved_concurrent_executions == 0
    error_message = "concurrency 0 pauses the function"
  }
}

# The ledger table is optional: off by default, and a named table gets the one write permission
run "metering_off" {
  command = plan

  assert {
    condition     = aws_lambda_function.chat.environment[0].variables["CREDITS_TABLE"] == ""
    error_message = "metering is off unless a table is named"
  }
}

run "metering_on" {
  command = plan
  variables { credits_table = "neon1-credits-prod" }

  assert {
    condition     = aws_lambda_function.chat.environment[0].variables["CREDITS_TABLE"] == "neon1-credits-prod"
    error_message = "the function is told which table to meter into"
  }
}

run "malformed_credits_table" {
  command = plan
  variables { credits_table = "bad table!" }
  expect_failures = [var.credits_table]
}

# Each out-of-range input must fail its own validation
run "zero_per_minute" {
  command = plan
  variables { per_minute = 0 }
  expect_failures = [var.per_minute]
}

run "fractional_per_hour" {
  command = plan
  variables { per_hour = 1.5 }
  expect_failures = [var.per_hour]
}

run "huge_per_day" {
  command = plan
  variables { per_day = 1000000 }
  expect_failures = [var.per_day]
}

run "huge_max_tokens" {
  command = plan
  variables { max_tokens = 60000 }
  expect_failures = [var.max_tokens]
}

run "negative_concurrency" {
  command = plan
  variables { concurrency = -1 }
  expect_failures = [var.concurrency]
}

run "malformed_model" {
  command = plan
  variables { model = "gpt oss" }
  expect_failures = [var.model]
}

# A US cross-region profile is a valid model
run "us_profile_model" {
  command = plan
  variables { model = "us.amazon.nova-micro-v1:0" }
}

# The budget and alert address are validated too
run "zero_budget" {
  command = plan
  variables { budget_usd = 0 }
  expect_failures = [var.budget_usd]
}

run "bad_email" {
  command = plan
  variables { alert_email = "not an address" }
  expect_failures = [var.alert_email]
}

# The dev copy has its own names and no budget or alarms
run "dev_copy" {
  command = plan
  variables {
    env    = "dev"
    alarms = false
  }

  assert {
    condition     = aws_lambda_function.chat.function_name == "neon1-chat-dev" && length(aws_cloudwatch_metric_alarm.chat) == 0 && length(aws_budgets_budget.bedrock) == 0
    error_message = "dev is named neon1-chat-dev with no alarms or budget"
  }
}

# The human check brings its route and the one function it may call, and neither exists without it
run "human_check_on" {
  command = plan
  variables {
    env         = "dev"
    human_check = true
  }

  assert {
    condition     = contains(keys(aws_apigatewayv2_route.chat), "GET /chat/api/challenge") && endswith(aws_lambda_function.chat.environment[0].variables["VERIFY_FUNCTION"], ":neon1-verify-dev")
    error_message = "human_check adds the challenge route and names neon1-verify"
  }
}

run "human_check_off" {
  command = plan

  assert {
    condition     = length(aws_apigatewayv2_route.chat) == 2 && aws_lambda_function.chat.environment[0].variables["VERIFY_FUNCTION"] == ""
    error_message = "without human_check there are two routes and no verify function"
  }
}

# The function is told where the rules are, never what they are: this repository's plans are public
run "request_signs" {
  command = plan

  assert {
    condition     = one(aws_lambda_function.chat.environment).variables.REQUEST_SIGNS_PARAM == "/neon1-chat/prod/request_signs"
    error_message = "the rules come from Neo's own folder in SSM"
  }
}

run "unknown_env" {
  command = plan
  variables { env = "staging" }
  expect_failures = [var.env]
}

# The hourly model check is off unless asked for, and the report address is set only when given
run "canary_off" {
  command = plan

  assert {
    condition     = length(aws_cloudwatch_event_rule.canary) == 0 && length(aws_cloudwatch_event_target.canary) == 0 && length(aws_lambda_permission.canary) == 0 && length(aws_lambda_function_event_invoke_config.canary) == 0
    error_message = "no schedule unless canary is on"
  }
  assert {
    condition     = !contains(keys(aws_lambda_function.chat.environment[0].variables), "JOB_REPORTS_URL")
    error_message = "without an address the function is told none"
  }
}

run "canary_on" {
  command = plan
  variables {
    canary          = true
    job_reports_url = "https://watcher.invalid/key"
  }

  assert {
    condition     = aws_cloudwatch_event_rule.canary[0].schedule_expression == "rate(1 hour)" && jsondecode(aws_cloudwatch_event_target.canary[0].input) == { canary = true, report = true }
    error_message = "hourly, and it reports"
  }
  assert {
    condition     = aws_lambda_permission.canary[0].principal == "events.amazonaws.com" && aws_lambda_function_event_invoke_config.canary[0].maximum_retry_attempts == 0
    error_message = "only the schedule invokes it, once"
  }
  assert {
    condition     = nonsensitive(aws_lambda_function.chat.environment[0].variables["JOB_REPORTS_URL"]) == "https://watcher.invalid/key"
    error_message = "the function is told where to report"
  }
}
