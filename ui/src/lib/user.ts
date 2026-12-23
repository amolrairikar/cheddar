const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

export interface User {
  user_id: string
  first_name: string
  email: string
  pending_folder: string
  processed_folder: string
  failed_folder: string
}

export interface UserStatus {
  user: User | null
  secret_key_configured: boolean
}

/** What the forms edit; `password` is blank when a saved one is to be kept. */
export type UserForm = Omit<User, 'user_id'> & { password: string }

export type UserField = keyof UserForm

export type Problems = Partial<Record<UserField, string>>

export const EMPTY_FORM: UserForm = {
  first_name: '',
  email: '',
  password: '',
  pending_folder: 'transactions-pending',
  processed_folder: 'transactions-processed',
  failed_folder: 'transactions-failed',
}

export const FOLDER_FIELDS = ['pending_folder', 'processed_folder', 'failed_folder'] as const

/** A save the API refused; `field` is the input to show the message on, or null for none. */
export class UserError extends Error {
  field: UserField | 'folders' | null
  constructor(message: string, field: UserField | 'folders' | null) {
    super(message)
    this.field = field
  }
}

const FAILED = 'Could not save. Your entries are still here; try again.'

/** The message and input in an error body: the API's `{field, message}` or a validation list. */
async function userError(response: Response): Promise<UserError> {
  const body = await response.json().catch(() => null)
  const detail = body?.detail
  if (Array.isArray(detail) && detail[0]) {
    return new UserError(String(detail[0].msg).replace(/^Value error, /, ''), detail[0].loc?.[1] ?? null)
  }
  return new UserError(detail?.message ?? FAILED, detail?.field ?? null)
}

export async function fetchUser(signal?: AbortSignal): Promise<UserStatus> {
  const response = await fetch(`${API_URL}/user`, { signal })
  if (!response.ok) throw new Error(`user request failed (${response.status})`)
  return (await response.json()) as UserStatus
}

async function send(method: 'POST' | 'PATCH', form: UserForm): Promise<User> {
  let response: Response
  try {
    response = await fetch(`${API_URL}/user`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
  } catch {
    throw new UserError(FAILED, null)
  }
  if (!response.ok) throw await userError(response)
  return (await response.json()) as User
}

export const createUser = (form: UserForm) => send('POST', form)
export const updateUser = (form: UserForm) => send('PATCH', form)

export const isGmail = (email: string) => /@(gmail|googlemail)\.com$/i.test(email.trim())

export const passwordLabel = (email: string) => (isGmail(email) ? 'App password' : 'Password')

/** What is wrong with the given fields; the API checks the same things. */
export function formProblems(
  form: UserForm,
  fields: readonly UserField[],
  { passwordOptional = false } = {},
): Problems {
  const problems: Problems = {}
  const wanted = (field: UserField) => fields.includes(field)
  if (wanted('first_name') && !form.first_name.trim()) problems.first_name = 'Enter your first name.'
  if (wanted('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
    problems.email = 'Enter a valid email address.'
  if (wanted('password') && !passwordOptional && !form.password)
    problems.password = `Enter your ${passwordLabel(form.email).toLowerCase()}.`
  const seen = new Set<string>()
  for (const field of FOLDER_FIELDS) {
    if (!wanted(field)) continue
    const name = form[field].trim()
    if (!name) problems[field] = 'Enter a folder name.'
    else if (!/^[\x20-\x7e]+$/.test(name) || /["\\]/.test(name))
      problems[field] = 'Use plain characters, without quotes or backslashes.'
    else if (seen.has(name.toLowerCase())) problems[field] = 'Each folder needs a different name.'
    seen.add(name.toLowerCase())
  }
  return problems
}
