# Job Tracker AI

Track your job applications and get an AI-based resume ↔︎ job description match score — **free**, no API keys required.

https://github.com/YOUR_USERNAME/job-tracker-ai

## ✨ Features

- Email/password auth (Supabase)
- Add jobs with title, company, status (Applied/Interview/Declined/Hired)
- Paste job description + the resume text you used
- **AI Match %** (client-side embeddings with `@xenova/transformers`)
- Shows **missing skills** (“gaps”) as tags
- Free plan rule: up to **5 jobs/day** (client-side hint; server rule next)

## 🧱 Tech Stack

- **Next.js** (App Router, TypeScript, Tailwind)
- **Supabase** (Auth, Postgres, RLS)
- **@xenova/transformers** (on-device embeddings, no external API)
- **Zod** (optional; for validation extensions)
  
## 🚀 Quick Start (Local)

1. **Clone**
   ```bash
   git clone https://github.com/YOUR_USERNAME/job-tracker-ai.git
   cd job-tracker-ai
