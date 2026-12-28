# infra/envs/prod/outputs.tf - What the site stack and a person checking the deploy need.


output "api_domain" {
  description = "HTTP API domain the site's distribution forwards /chat/api/* to."
  value       = module.chat.api_domain
}

output "function_name" {
  description = "The chat function."
  value       = module.chat.function_name
}
