# infra/envs/prod/main.tf - The production assistant, from the shared module in infra/modules/chat.
#
# The same in dev and prod, and CI compares them; every difference is in terraform.tfvars.


module "chat" {
  source = "../../modules/chat"

  env                    = var.env
  permissions_boundary   = var.permissions_boundary
  alarms                 = var.alarms
  human_check            = var.human_check
  access_log             = var.access_log
  turnstile_site_key     = var.turnstile_site_key
  model                  = var.model
  per_day                = var.per_day
  per_day_unchecked      = var.per_day_unchecked
  budget_usd             = var.budget_usd
  concurrency            = var.concurrency
  origin_secret_previous = var.origin_secret_previous
  canary                 = var.canary
  job_reports_url        = var.job_reports_url
  secrets_in_settings    = var.secrets_in_settings
  package_path           = "${path.module}/.build/app.zip"
}
