# Quizzzz Email Templates

Quizzzz sends authentication emails (signup verification, password reset, email change) through **Supabase Auth**.

## How to apply in Supabase Dashboard

1. Open your Supabase project dashboard and go to **Authentication → Emails** (or **Email Templates**).
2. For each template below, set the **Subject** and paste the HTML file contents into the **Source / Body** editor:

| Template | Recommended Subject | File |
| --- | --- | --- |
| **Confirm sign up** | `Confirm your Quizzzz account` | `supabase/templates/confirm-signup.html` |
| **Reset password** | `Reset your Quizzzz password` | `supabase/templates/reset-password.html` |
| **Change email address** | `Confirm your new Quizzzz email` | `supabase/templates/change-email.html` |

3. Save each template. Supabase automatically fills `{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}`, and `{{ .SiteURL }}`.
4. For production deliverability and custom sender branding (e.g., `Quizzzz <noreply@yourdomain.com>`), configure **Custom SMTP** in **Project Settings → Authentication → SMTP Settings**.
