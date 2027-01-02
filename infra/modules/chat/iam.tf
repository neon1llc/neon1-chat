# infra/modules/chat/iam.tf - The function's role and everything it may do.


# The function's own role, assumable only by Lambda
resource "aws_iam_role" "chat" {
  name = local.name

  # The ceiling neon1-aws-core sets for this role; the deploy role can only create or
  # change this role with it attached, so nothing granted here can exceed it
  permissions_boundary = "arn:aws:iam::${local.account}:policy/${var.permissions_boundary}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

# Write its own logs, call one model, and count in one table
data "aws_iam_policy_document" "chat" {
  statement {
    sid       = "Logs"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.chat.arn}:*"]
  }

  # The one model the assistant uses (and, for a US profile, its copies in each US region)
  statement {
    sid       = "Model"
    actions   = ["bedrock:InvokeModel"]
    resources = local.model_arns
  }

  statement {
    sid = "Counters"
    # Count, and read a visitor's strike record (an UpdateItem that returns it)
    actions   = ["dynamodb:UpdateItem"]
    resources = [aws_dynamodb_table.counters.arn]
  }

  # The private rules for counting requests by how automated they look (app/src/signs.mjs)
  statement {
    sid       = "RequestSigns"
    actions   = ["ssm:GetParameter"]
    resources = ["arn:aws:ssm:${local.region}:${local.account}:parameter${local.request_signs_param}"]
  }

  # Its keys, where they aren't in its settings
  dynamic "statement" {
    for_each = var.secrets_in_settings ? [] : [1]
    content {
      sid       = "Keys"
      actions   = ["ssm:GetParameter"]
      resources = [for name in ["origin_secret", "hash_salt", "turnstile_secret"] : "arn:aws:ssm:${local.region}:${local.account}:parameter/neon1-chat/${var.env}/${name}"]
    }
  }

  # The human check (neon1-verify): this one function, nothing else
  dynamic "statement" {
    for_each = local.verify_function_arn == "" ? [] : [local.verify_function_arn]
    content {
      sid       = "VerifyInvoke"
      actions   = ["lambda:InvokeFunction"]
      resources = [statement.value]
    }
  }

  # Append one metered line per answered question to the shared credits ledger: write-only, one table
  dynamic "statement" {
    for_each = var.credits_table == "" ? [] : [var.credits_table]
    content {
      sid       = "Ledger"
      actions   = ["dynamodb:PutItem"]
      resources = ["arn:aws:dynamodb:${local.region}:${local.account}:table/${statement.value}"]
    }
  }
}

# Attaches the policy above to the role
resource "aws_iam_role_policy" "chat" {
  name   = "chat"
  role   = aws_iam_role.chat.id
  policy = data.aws_iam_policy_document.chat.json
}
