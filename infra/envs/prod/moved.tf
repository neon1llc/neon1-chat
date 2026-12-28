# infra/envs/prod/moved.tf - Tells Terraform each resource moved into the module, so none is destroyed and made again.
# Remove it one release after this environment's state has been applied with it.


moved {
  from = random_password.origin_secret
  to   = module.chat.random_password.origin_secret
}

moved {
  from = random_password.hash_salt
  to   = module.chat.random_password.hash_salt
}

moved {
  from = aws_dynamodb_table.counters
  to   = module.chat.aws_dynamodb_table.counters
}

moved {
  from = aws_cloudwatch_log_group.chat
  to   = module.chat.aws_cloudwatch_log_group.chat
}

moved {
  from = aws_iam_role.chat
  to   = module.chat.aws_iam_role.chat
}

moved {
  from = aws_iam_role_policy.chat
  to   = module.chat.aws_iam_role_policy.chat
}

moved {
  from = aws_lambda_function.chat
  to   = module.chat.aws_lambda_function.chat
}

moved {
  from = aws_apigatewayv2_api.chat
  to   = module.chat.aws_apigatewayv2_api.chat
}

moved {
  from = aws_apigatewayv2_integration.chat
  to   = module.chat.aws_apigatewayv2_integration.chat
}

moved {
  from = aws_apigatewayv2_route.chat
  to   = module.chat.aws_apigatewayv2_route.chat
}

moved {
  from = aws_apigatewayv2_stage.default
  to   = module.chat.aws_apigatewayv2_stage.default
}

moved {
  from = aws_lambda_permission.api
  to   = module.chat.aws_lambda_permission.api
}

moved {
  from = aws_ssm_parameter.api_domain
  to   = module.chat.aws_ssm_parameter.api_domain
}

moved {
  from = aws_ssm_parameter.origin_secret
  to   = module.chat.aws_ssm_parameter.origin_secret
}

moved {
  from = aws_budgets_budget.bedrock
  to   = module.chat.aws_budgets_budget.bedrock
}

moved {
  from = aws_sns_topic.alerts
  to   = module.chat.aws_sns_topic.alerts
}

moved {
  from = aws_sns_topic_subscription.alerts
  to   = module.chat.aws_sns_topic_subscription.alerts
}

moved {
  from = aws_cloudwatch_log_metric_filter.failures
  to   = module.chat.aws_cloudwatch_log_metric_filter.failures
}

moved {
  from = aws_cloudwatch_metric_alarm.chat
  to   = module.chat.aws_cloudwatch_metric_alarm.chat
}
