terraform {
  required_version = ">= 1.0"
  
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# Variables
variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "worker_api_url" {
  description = "Cloudflare Worker API URL"
  type        = string
  default     = "https://oafarm.aofarm-tech.workers.dev/api/v1"
}

variable "allowed_origins" {
  description = "Allowed CORS origins"
  type        = string
  default     = "*"
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

# Lambda Function
resource "aws_lambda_function" "aofarm_proxy" {
  filename         = "../function.zip"
  function_name    = "aofarm-proxy-${var.environment}"
  role            = aws_iam_role.lambda_role.arn
  handler         = "lambda.handler"
  source_code_hash = filebase64sha256("../function.zip")
  runtime         = "nodejs18.x"
  timeout         = 29
  memory_size     = 512

  environment {
    variables = {
      WORKER_API_URL  = var.worker_api_url
      ALLOWED_ORIGINS = var.allowed_origins
    }
  }

  tags = {
    Name        = "aofarm-proxy"
    Environment = var.environment
  }
}

# IAM Role for Lambda
resource "aws_iam_role" "lambda_role" {
  name = "aofarm-proxy-lambda-role-${var.environment}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })
}

# IAM Policy for Lambda
resource "aws_iam_role_policy_attachment" "lambda_basic" {
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
  role       = aws_iam_role.lambda_role.name
}

# API Gateway
resource "aws_apigatewayv2_api" "proxy_api" {
  name          = "aofarm-proxy-api-${var.environment}"
  protocol_type = "HTTP"
  
  cors_configuration {
    allow_origins = split(",", var.allowed_origins)
    allow_methods = ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]
    allow_headers = ["*"]
    max_age       = 300
  }
}

resource "aws_apigatewayv2_stage" "proxy_stage" {
  api_id      = aws_apigatewayv2_api.proxy_api.id
  name        = "$default"
  auto_deploy = true
}

resource "aws_apigatewayv2_integration" "proxy_integration" {
  api_id             = aws_apigatewayv2_api.proxy_api.id
  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.aofarm_proxy.invoke_arn
  integration_method = "POST"
}

resource "aws_apigatewayv2_route" "proxy_route" {
  api_id    = aws_apigatewayv2_api.proxy_api.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.proxy_integration.id}"
}

resource "aws_lambda_permission" "api_gateway" {
  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.aofarm_proxy.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.proxy_api.execution_arn}/*/*"
}

# CloudWatch Log Group
resource "aws_cloudwatch_log_group" "lambda_logs" {
  name              = "/aws/lambda/${aws_lambda_function.aofarm_proxy.function_name}"
  retention_in_days = 7
}

# Outputs
output "api_endpoint" {
  description = "API Gateway endpoint URL"
  value       = aws_apigatewayv2_api.proxy_api.api_endpoint
}

output "lambda_function_name" {
  description = "Lambda function name"
  value       = aws_lambda_function.aofarm_proxy.function_name
}

output "lambda_function_arn" {
  description = "Lambda function ARN"
  value       = aws_lambda_function.aofarm_proxy.arn
}
