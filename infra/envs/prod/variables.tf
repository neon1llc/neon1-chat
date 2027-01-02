# infra/envs/prod/variables.tf - Inputs for the production assistant. Values are in terraform.tfvars; the module checks them.


variable "expected_account_id" {
  description = "The only AWS account this environment may change. No default, so a plan without it stops."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{12}$", var.expected_account_id))
    error_message = "Use the 12-digit AWS account ID for this environment."
  }
}

variable "env" {
  description = "Environment name, prod or dev."
  type        = string
}

variable "permissions_boundary" {
  description = "Name of the IAM policy that caps the function's role."
  type        = string
}

variable "alarms" {
  description = "Create the monthly Bedrock budget and the service alarms."
  type        = bool
}

variable "human_check" {
  description = "Use neon1-verify for the bot check."
  type        = bool
}

variable "turnstile_site_key" {
  description = "Turnstile site key for the chat; empty turns that check off."
  type        = string
}

variable "model" {
  description = "Bedrock model ID or US inference profile ID."
  type        = string
}

variable "per_day" {
  description = "Questions the whole site may ask in a day."
  type        = number
}

variable "per_day_unchecked" {
  description = "Of the daily cap, how many questions may come without passing the bot check."
  type        = number
}

variable "budget_usd" {
  description = "Monthly Bedrock spend that triggers an email, where alarms are on."
  type        = number
}

variable "concurrency" {
  description = "Most function instances running at once; 0 pauses the assistant."
  type        = number
}

# Never in a values file: pass it as TF_VAR_origin_secret_previous for one apply of a rotation (README)
variable "origin_secret_previous" {
  description = "Previous origin secret, accepted alongside the current one during a rotation."
  type        = string
  default     = ""
  sensitive   = true
}

variable "access_log" {
  description = "Log each API request."
  type        = bool
}

variable "canary" {
  description = "Call the model every hour and report it."
  type        = bool
}

# Never in a values file: GitHub passes its JOB_REPORTS_URL secret; by hand, set TF_VAR_job_reports_url
variable "job_reports_url" {
  description = "Where the hourly model check reports. It holds a key. Empty turns reporting off."
  type        = string
  default     = ""
  sensitive   = true
}

variable "secrets_in_settings" {
  description = "Give the function its keys in its settings, as the version before secrets.mjs needs. Turn off once neon1-aws-core lets the function read them and no version that could be rolled back to needs them."
  type        = bool
  default     = true
}
