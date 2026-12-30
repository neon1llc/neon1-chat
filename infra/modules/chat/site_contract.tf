# infra/modules/chat/site_contract.tf - What the site stack reads to route /chat/api/*.


# The API domain CloudFront forwards to
resource "aws_ssm_parameter" "api_domain" {
  name  = "/neon1-chat/${var.env}/api_domain"
  type  = "String"
  value = local.api_domain
}

# Encrypted, since anyone holding it could reach the API without CloudFront
resource "aws_ssm_parameter" "origin_secret" {
  name  = "/neon1-chat/${var.env}/origin_secret"
  type  = "SecureString"
  value = random_password.origin_secret.result
}
