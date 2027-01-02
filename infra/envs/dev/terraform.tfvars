# infra/envs/dev/terraform.tfvars - Values for the dev assistant. Nothing here is secret.


env = "dev"
# This ceiling also allows the human check
permissions_boundary = "neon1-boundary-chat-dev"

# Feature switches
alarms             = false
human_check        = true
turnstile_site_key = "1x00000000000000000000BB"

# The model and its spend limits
model   = "qwen.qwen3-next-80b-a3b"
per_day = 70
# Of the daily cap, questions that may come without passing the bot check
per_day_unchecked = 60
budget_usd        = 25
concurrency       = 5

# One line per API request, kept as long as the function log
access_log = true

# No hourly model check: it costs a little, and dev has no one to tell
canary = false

# Neo reads its keys from Parameter Store (app/src/secrets.mjs)
secrets_in_settings = false
