# infra/envs/prod/terraform.tfvars - Values for the production assistant. Nothing here is secret.


env = "prod"
# The ceiling shared with the deploy role. Turn the human check on only once it allows neon1-verify-prod
permissions_boundary = "neon1-boundary-chat"

# Feature switches
alarms             = true
human_check        = true
turnstile_site_key = ""
credits_table      = ""

# The model and its spend limits
model   = "qwen.qwen3-next-80b-a3b"
per_day = 70
# Of the daily cap, questions that may come without passing the bot check
per_day_unchecked = 30
budget_usd        = 25
concurrency       = 5

# Needs neon1-aws-core v0.18.0's github stack, which lets the deploy role set up log delivery
access_log = true

# The hourly model check. Its rule needs neon1-aws-core's github stack to let the deploy role manage EventBridge rules
canary = true
