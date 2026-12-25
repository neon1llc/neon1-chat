# infra/iam.tf - The function's role: its own logs, one model, one table.

resource "aws_iam_role" "chat" {
  name = local.name

  # The ceiling neon1-aws-infrastructure sets for this role; the deploy role can only create or
  # change this role with it attached, so nothing granted here can exceed it
  permissions_boundary = "arn:aws:iam::${local.account}:policy/neon1-boundary-chat"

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
}

resource "aws_iam_role_policy" "chat" {
  name   = "chat"
  role   = aws_iam_role.chat.id
  policy = data.aws_iam_policy_document.chat.json
}
