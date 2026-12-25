# infra/site-contract.tf - What the site stack reads to route /chat/api/*.


# --- What the site stack reads to route /chat/api/* ---
resource "aws_ssm_parameter" "api_domain" {
  name  = "/neon1-chat/prod/api_domain"
  type  = "String"
  value = local.api_domain
}

resource "aws_ssm_parameter" "origin_secret" {
  name  = "/neon1-chat/prod/origin_secret"
  type  = "SecureString"
  value = random_password.origin_secret.result
}
