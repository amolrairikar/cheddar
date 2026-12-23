import { useState, type FormEvent } from 'react'
import { FolderFields, MailFields, NameField } from '@/components/account/fields'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import {
  createUser,
  EMPTY_FORM,
  FOLDER_FIELDS,
  formProblems,
  passwordLabel,
  UserError,
  type Problems,
  type User,
  type UserField,
} from '@/lib/user'
import { cn } from '@/lib/utils'

const STEPS = [
  {
    short: 'You',
    title: 'Welcome to cheddar',
    text: 'Let’s set up your account. First, what should we call you?',
    fields: ['first_name'],
  },
  {
    short: 'Email',
    title: 'Connect your email',
    text: 'cheddar reads your bank and brokerage alerts over IMAP.',
    fields: ['email', 'password'],
  },
  {
    short: 'Folders',
    title: 'Name your mail folders',
    text: 'Create these three folders or labels in your inbox, then enter their names exactly. The names are pre-filled, but you can change them if you like.',
    fields: FOLDER_FIELDS,
  },
] as const

/** The step that holds a field. */
const stepOf = (field: UserField | 'folders') =>
  field === 'first_name' ? 0 : field === 'email' || field === 'password' ? 1 : 2

/** The card every first-run screen is shown in. */
export function SetupScreen({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="text-3xl font-semibold tracking-tight">cheddar</span>
      </div>
      <div className="w-full max-w-[520px] overflow-hidden rounded-2xl border bg-card">{children}</div>
    </main>
  )
}

/** First run: collects the user's name and mail settings, then offers to open the app. */
export function OnboardingPage({ onLaunch }: { onLaunch: () => void }) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState(EMPTY_FORM)
  const [problems, setProblems] = useState<Problems>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [user, setUser] = useState<User | null>(null)

  const change = (field: UserField, value: string) => {
    setForm((cur) => ({ ...cur, [field]: value }))
    setProblems((cur) => ({ ...cur, [field]: undefined }))
    setFailure(null)
  }

  const save = async () => {
    setBusy(true)
    setFailure(null)
    try {
      setUser(await createUser(form))
    } catch (error) {
      const { field, message } = error as UserError
      if (field) setStep(stepOf(field))
      if (field && field !== 'folders') setProblems({ [field]: message })
      else setFailure(message)
    } finally {
      setBusy(false)
    }
  }

  const next = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found = formProblems(form, STEPS[step].fields)
    setProblems(found)
    if (Object.keys(found).length) return
    setFailure(null)
    if (step < STEPS.length - 1) setStep(step + 1)
    else void save()
  }

  const back = () => {
    setProblems({})
    setFailure(null)
    setStep(step - 1)
  }

  if (user) {
    const summary = [
      ['First name', user.first_name],
      ['Email', user.email],
      [passwordLabel(user.email), '••••••••'],
      ['Pending folder', user.pending_folder],
      ['Processed folder', user.processed_folder],
      ['Failed folder', user.failed_folder],
    ]
    return (
      <SetupScreen>
        <div className="flex flex-col gap-5 px-6 py-7">
          <h1 className="text-3xl font-semibold tracking-tight">You’re all set, {user.first_name}</h1>
          <dl className="overflow-hidden rounded-xl border">
            {summary.map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b px-4 py-3 last:border-b-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-all">{value}</dd>
              </div>
            ))}
          </dl>
          <Button className="h-11 self-end px-5 font-semibold" onClick={onLaunch}>
            Launch app
          </Button>
        </div>
      </SetupScreen>
    )
  }

  const { title, text } = STEPS[step]
  const fields = { form, problems, onChange: change }
  return (
    <SetupScreen>
      <ol aria-label="Progress" className="grid grid-cols-3 gap-2 border-b bg-muted px-6 py-4">
        {STEPS.map(({ short }, i) => (
          <li key={short} aria-current={i === step ? 'step' : undefined} className="flex flex-col gap-2">
            <span className={cn('h-1.5 rounded-full', i < step ? 'bg-cheddar-line' : i === step ? 'bg-cheddar' : 'bg-border')} />
            <span className={cn('text-xs', i === step ? 'font-semibold' : i > step && 'text-muted-foreground')}>{short}</span>
          </li>
        ))}
      </ol>
      <form noValidate onSubmit={next} aria-busy={busy}>
        <div className="flex flex-col gap-5 px-6 py-7">
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              Step {step + 1} of {STEPS.length}
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            <p className="text-muted-foreground">{text}</p>
          </div>
          {step === 0 && <NameField {...fields} />}
          {step === 1 && <MailFields {...fields} />}
          {step === 2 && <FolderFields {...fields} />}
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
        </div>
        <div className="flex justify-between gap-3 border-t bg-muted/50 px-6 py-4">
          <div>
            {step > 0 && (
              <Button type="button" variant="outline" className="h-11 px-4" disabled={busy} onClick={back}>
                Back
              </Button>
            )}
          </div>
          <Button type="submit" className="h-11 px-5 font-semibold" disabled={busy}>
            {busy ? 'Checking your mail…' : step === STEPS.length - 1 ? 'Finish' : 'Continue'}
          </Button>
        </div>
      </form>
    </SetupScreen>
  )
}
