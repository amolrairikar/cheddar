import type { User } from '@/lib/user'

export const USER: User = {
  user_id: '2f1c1f1e-0000-4000-8000-000000000000',
  first_name: 'Alex',
  email: 'alex@example.com',
  pending_folder: 'transactions-pending',
  processed_folder: 'transactions-processed',
  failed_folder: 'transactions-failed',
}

export const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
