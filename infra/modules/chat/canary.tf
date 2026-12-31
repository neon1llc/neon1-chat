# infra/modules/chat/canary.tf - An hourly run that asks the model for one token (app/src/canary.mjs) and reports to the
# outside watcher, which notices both a failure and silence. Made only when canary is on.


resource "aws_cloudwatch_event_rule" "canary" {
  count               = var.canary ? 1 : 0
  name                = "${local.name}-canary"
  schedule_expression = "rate(1 hour)"
}

resource "aws_cloudwatch_event_target" "canary" {
  count = var.canary ? 1 : 0
  rule  = aws_cloudwatch_event_rule.canary[0].name
  arn   = aws_lambda_function.chat.arn
  input = jsonencode({ canary = true, report = true })
}

# Lets only this rule invoke the function
resource "aws_lambda_permission" "canary" {
  count         = var.canary ? 1 : 0
  statement_id  = "AllowCanarySchedule"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.chat.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.canary[0].arn
}

# A missed hour isn't made up. The schedule is the only caller that doesn't wait for an answer, so this changes nothing else
resource "aws_lambda_function_event_invoke_config" "canary" {
  count                  = var.canary ? 1 : 0
  function_name          = aws_lambda_function.chat.function_name
  maximum_retry_attempts = 0
}
