# infra/modules/chat/http.tf - The HTTP API, its routes, and throttling.


# --- HTTP API, throttled at the stage ---


resource "aws_apigatewayv2_api" "chat" {
  name          = local.name
  protocol_type = "HTTP"
}

# Hands each request to the function; 25 seconds outlasts its 20-second timeout
resource "aws_apigatewayv2_integration" "chat" {
  api_id                 = aws_apigatewayv2_api.chat.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.chat.invoke_arn
  payload_format_version = "2.0"
  timeout_milliseconds   = 25000
}

# The paths match what CloudFront forwards, so no rewriting is needed at the edge
resource "aws_apigatewayv2_route" "chat" {
  for_each = toset(concat(["GET /chat/api/health", "POST /chat/api/chat"], var.human_check ? ["GET /chat/api/challenge"] : []))

  api_id    = aws_apigatewayv2_api.chat.id
  route_key = each.key
  target    = "integrations/${aws_apigatewayv2_integration.chat.id}"
}

# A low ceiling for the whole API; per-visitor caps live in the function
resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.chat.id
  name        = "$default"
  auto_deploy = true

  default_route_settings {
    throttling_rate_limit  = 5
    throttling_burst_limit = 10
  }

  # One line per request, with no address, browser, or question, as the privacy policy says of Neo's logs
  dynamic "access_log_settings" {
    for_each = aws_cloudwatch_log_group.api
    content {
      destination_arn = access_log_settings.value.arn
      format          = jsonencode({ time = "$context.requestTime", requestId = "$context.requestId", routeKey = "$context.routeKey", status = "$context.status", latency = "$context.responseLatency", length = "$context.responseLength" })
    }
  }
}

# Requests the throttle refuses never reach the function, so only this log shows them. Kept as long as the function's
resource "aws_cloudwatch_log_group" "api" {
  count             = var.access_log ? 1 : 0
  name              = "/aws/apigateway/${local.name}"
  retention_in_days = 14
}

# Lets only this API invoke the function
resource "aws_lambda_permission" "api" {
  statement_id  = "AllowHttpApi"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.chat.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.chat.execution_arn}/*/*"
}
