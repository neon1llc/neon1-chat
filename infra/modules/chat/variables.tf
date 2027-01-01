# infra/modules/chat/variables.tf - What an environment sets: names, switches, the model, caps, and the alert address.
#
# Each number is checked at plan time: a cap of zero, a fraction, or a typo with extra digits
# fails the plan instead of breaking the function or its spend bounds. The one deliberate
# exception is concurrency = 0, which is the switch that pauses the assistant (see README).


# Names every resource and SSM path. Only these two are allowed, so a typo can't create a third copy
variable "env" {
  description = "prod or dev."
  type        = string

  validation {
    condition     = contains(["prod", "dev"], var.env)
    error_message = "env must be prod or dev."
  }
}

variable "permissions_boundary" {
  description = "Name of the IAM policy neon1-aws-core sets as the ceiling for this environment's role."
  type        = string
}

variable "package_path" {
  description = "Where the function's zip is built, a path the environment owns."
  type        = string
}

# Dev has none: they would alarm on test traffic
variable "alarms" {
  description = "Create the monthly Bedrock budget, the service alarms, and the topic that emails them."
  type        = bool
}


# The Bedrock model the function calls: a model ID, or a "us." cross-region inference profile
variable "model" {
  description = "Bedrock model ID or US inference profile ID."
  type        = string
  default     = "qwen.qwen3-next-80b-a3b"

  # provider.model-name[:version], optionally behind "us."; anything else would build a bad ARN
  validation {
    condition     = can(regex("^(us\\.)?[a-z0-9-]+\\.[a-z0-9.-]+(:[0-9]+)?$", var.model))
    error_message = "model must be a Bedrock model ID such as openai.gpt-oss-120b-1:0, optionally prefixed with \"us.\"."
  }
}

# The function also refuses a non-positive or fractional cap at run time, before any model call
variable "max_tokens" {
  description = "Longest reply, in tokens."
  type        = number
  default     = 600

  validation {
    condition     = floor(var.max_tokens) == var.max_tokens && var.max_tokens >= 100 && var.max_tokens <= 4096
    error_message = "max_tokens must be a whole number from 100 to 4096."
  }
}


# Some warmth so Neo words things freshly each time; the prompt, not a zero, keeps it grounded. The same value
# as the app's own default, which the answer test runs with (app/test/release-check.test.mjs holds them together)
variable "temperature" {
  description = "Sampling temperature for replies, from 0 (always the same words) to 1."
  type        = number
  default     = 0.3

  validation {
    condition     = var.temperature >= 0 && var.temperature <= 1
    error_message = "temperature must be from 0 to 1."
  }
}


# Spend guards: per visitor per minute and per hour, site-wide per day, and concurrent runs
variable "per_minute" {
  description = "Questions one visitor may ask in a minute before being asked to slow down."
  type        = number
  default     = 6

  validation {
    condition     = floor(var.per_minute) == var.per_minute && var.per_minute >= 1 && var.per_minute <= 60
    error_message = "per_minute must be a whole number from 1 to 60."
  }
}

variable "per_hour" {
  description = "Questions one visitor may ask in an hour."
  type        = number
  default     = 15

  validation {
    condition     = floor(var.per_hour) == var.per_hour && var.per_hour >= 1 && var.per_hour <= 1000
    error_message = "per_hour must be a whole number from 1 to 1000."
  }
}

variable "per_day" {
  description = "Questions the whole site may ask in a day. At about 1.1 cents each with the full corpus, 70 keeps a month under $25 at worst."
  type        = number
  default     = 70

  validation {
    condition     = floor(var.per_day) == var.per_day && var.per_day >= 1 && var.per_day <= 10000
    error_message = "per_day must be a whole number from 1 to 10000."
  }
}

# 0 is allowed on purpose: Lambda then runs no instances, every question gets a short error, and
# the site and 1NEON carry on with their contact links. It is the pause switch, not a mistake
variable "concurrency" {
  description = "Most function instances running at once; 0 pauses the assistant."
  type        = number
  default     = 5

  validation {
    condition     = floor(var.concurrency) == var.concurrency && var.concurrency >= 0 && var.concurrency <= 20
    error_message = "concurrency must be a whole number from 0 (paused) to 20."
  }
}


# Monthly Bedrock budget and who hears about it
variable "budget_usd" {
  description = "Monthly Bedrock spend that triggers an email: the $25 ceiling the daily cap is set against."
  type        = number
  default     = 25

  validation {
    condition     = var.budget_usd > 0 && var.budget_usd <= 1000
    error_message = "budget_usd must be more than 0 and at most 1000."
  }
}

variable "alert_email" {
  description = "Address for budget and service alerts."
  type        = string
  default     = "neon1llc@gmail.com"

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "alert_email must be an email address."
  }
}


# Only during an origin secret rotation: the old value, accepted until the site stack sends the new
# one. Pass it with TF_VAR_origin_secret_previous for that one apply, then apply again without it
variable "origin_secret_previous" {
  description = "Previous origin secret, accepted alongside the current one during a rotation."
  type        = string
  default     = ""
  sensitive   = true
}

# Neo's own spend, metered into the shared credits ledger: one zero-charge line per answered
# question, never billed. Empty keeps it off. Create or name the table first (neon1-app-core's
# credits ledger: pk/sk, index gsi1 on gsi1pk/gsi1sk), then set it here
variable "credits_table" {
  description = "Name of the credits ledger table Neo meters its use into; empty turns metering off."
  type        = string
  default     = ""

  validation {
    condition     = var.credits_table == "" || can(regex("^[A-Za-z0-9_.-]{3,255}$", var.credits_table))
    error_message = "credits_table must be empty or a DynamoDB table name."
  }
}

# The invisible bot check on Neo's chat (Cloudflare Turnstile). Set the public site key to turn it
# on, after the secret is in SSM and the site allows Turnstile (README, "Bot check"). Empty keeps it off
variable "turnstile_site_key" {
  description = "Turnstile site key for Neo's chat; empty turns the bot check off."
  type        = string
  default     = ""
}

variable "turnstile_hosts" {
  description = "Comma-separated hostnames whose Turnstile tokens are accepted."
  type        = string
  default     = "neon1.tech,www.neon1.tech"
}

variable "per_day_each" {
  description = "Questions one network may ask in a day, out of per_day, so one visitor can't use up the whole site's day."
  type        = number
  default     = 25

  validation {
    condition     = floor(var.per_day_each) == var.per_day_each && var.per_day_each >= 1
    error_message = "per_day_each must be a whole number of at least 1."
  }
}

variable "per_day_unchecked" {
  description = "Of the daily cap, how many questions may come without passing the bot check."
  type        = number
  default     = 10

  validation {
    condition     = floor(var.per_day_unchecked) == var.per_day_unchecked && var.per_day_unchecked >= 1
    error_message = "per_day_unchecked must be a whole number of at least 1."
  }
}

variable "human_check" {
  description = "Use neon1-verify for the bot check, in place of Turnstile. The permissions boundary has to allow it."
  type        = bool
  default     = false
}

variable "access_log" {
  description = "Log each API request, without address or question. The role that applies this must be allowed to set up log delivery (neon1-aws-core's github stack)."
  type        = bool
  default     = false
}

variable "canary" {
  description = "Call the model every hour, so a retired model or a lost permission is noticed. The role that applies this must be allowed to manage its EventBridge rule."
  type        = bool
  default     = false
}

variable "job_reports_url" {
  description = "Where the hourly model check reports, so a failure or silence is noticed. It holds a key. Empty turns reporting off."
  type        = string
  default     = ""
  sensitive   = true
}
