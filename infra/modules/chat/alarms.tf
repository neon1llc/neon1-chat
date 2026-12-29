# infra/modules/chat/alarms.tf - The Bedrock budget and service alarms, made only when alarms is on.


# --- An email if Bedrock spend passes the monthly budget ---


resource "aws_budgets_budget" "bedrock" {
  count        = var.alarms ? 1 : 0
  name         = local.name
  budget_type  = "COST"
  limit_amount = tostring(var.budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "Service"
    values = ["Amazon Bedrock"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
    # account/ in neon1-aws-core owns this topic, which sends the alert through neon1-notify
    subscriber_sns_topic_arns = ["arn:aws:sns:us-east-1:${local.account}:neon1-cost-alerts"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
    # account/ in neon1-aws-core owns this topic, which sends the alert through neon1-notify
    subscriber_sns_topic_arns = ["arn:aws:sns:us-east-1:${local.account}:neon1-cost-alerts"]
  }
}


# --- A few service alarms, emailed to the same address ---
#
# Five signals cover the ways the assistant goes wrong for visitors: a daily cap reached, answers that fail (store,
# model, or deadline), crashes or timeouts, throttling, and slowness. Missing data counts as fine,
# so a quiet day with no questions never alarms. Metrics carry counts and times only, never text.
# The email subscription must be confirmed once from the inbox before alerts arrive.


resource "aws_sns_topic" "alerts" {
  count = var.alarms ? 1 : 0
  name  = "${local.name}-alerts"
}

# Needs a one-time confirmation from the inbox
resource "aws_sns_topic_subscription" "alerts" {
  count     = var.alarms ? 1 : 0
  topic_arn = aws_sns_topic.alerts[0].arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# The handler logs each failed answer as one line naming its event (never the question), so a
# count of those lines is the failure rate visitors see
resource "aws_cloudwatch_log_metric_filter" "failures" {
  count          = var.alarms ? 1 : 0
  name           = "${local.name}-failures"
  log_group_name = aws_cloudwatch_log_group.chat.name
  pattern        = "?chat_error ?limit_error ?handler_error ?config_error ?verify_error"

  metric_transformation {
    name      = "Failures"
    namespace = "neon1-chat"
    value     = "1"
  }
}

# One line each time a visitor is turned away by a daily cap, the whole site's or the unchecked share of it
resource "aws_cloudwatch_log_metric_filter" "caps" {
  count          = var.alarms ? 1 : 0
  name           = "${local.name}-caps"
  log_group_name = aws_cloudwatch_log_group.chat.name
  pattern        = "cap_reached"

  metric_transformation {
    name      = "CapReached"
    namespace = "neon1-chat"
    value     = "1"
  }
}

locals {
  # Each alarm: its metric, statistic, threshold, and window. A short burst is noise; these ask
  # for a sustained problem before sending an email
  alarms = {
    failures = { namespace = "neon1-chat", metric = "Failures", stat = "Sum", threshold = 5, period = 900, periods = 1, about = "Five or more questions failed (store, model, bot check, or deadline) within 15 minutes." }
    errors   = { namespace = "AWS/Lambda", metric = "Errors", stat = "Sum", threshold = 3, period = 900, periods = 1, about = "The function crashed or timed out three or more times within 15 minutes." }
    throttle = { namespace = "AWS/Lambda", metric = "Throttles", stat = "Sum", threshold = 5, period = 900, periods = 1, about = "Five or more requests were throttled within 15 minutes; expected while paused with concurrency = 0." }
    capped   = { namespace = "neon1-chat", metric = "CapReached", stat = "Sum", threshold = 1, period = 3600, periods = 1, about = "Neo reached a daily cap and is turning visitors away until midnight UTC. Raise per_day if the questions are real." }
    slow     = { namespace = "AWS/Lambda", metric = "Duration", stat = "p95", threshold = 12000, period = 300, periods = 3, about = "The slowest 5% of requests took over 12 seconds for 15 minutes, close to the 15-second deadline." }
  }
}

# The ones that can't wait for email. neon1-aws-core's topic sends them through neon1-notify as an email and a phone push; the
# rest only email. A few on purpose: a phone that buzzes for everything gets ignored
locals {
  phone           = ["failures"]
  phone_topic_arn = "arn:aws:sns:us-east-1:${local.account}:neon1-uptime"
}

# One alarm per entry above; p95 needs extended_statistic, the counts a plain statistic
resource "aws_cloudwatch_metric_alarm" "chat" {
  for_each = var.alarms ? local.alarms : {}

  alarm_name          = "${local.name}-${each.key}"
  alarm_description   = each.value.about
  namespace           = each.value.namespace
  metric_name         = each.value.metric
  dimensions          = each.value.namespace == "AWS/Lambda" ? { FunctionName = aws_lambda_function.chat.function_name } : null
  statistic           = each.value.stat == "p95" ? null : each.value.stat
  extended_statistic  = each.value.stat == "p95" ? "p95" : null
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = each.value.threshold
  period              = each.value.period
  evaluation_periods  = each.value.periods
  datapoints_to_alarm = each.value.periods
  treat_missing_data  = "notBreaching"
  alarm_actions       = [contains(local.phone, each.key) ? local.phone_topic_arn : aws_sns_topic.alerts[0].arn]
  ok_actions          = [contains(local.phone, each.key) ? local.phone_topic_arn : aws_sns_topic.alerts[0].arn]
}
