import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { FolderFields, MailFields, NameField } from '@/components/account/fields'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  EMPTY_FORM,
  fetchUser,
  FOLDER_FIELDS,
  formProblems,
  updateUser,
  UserError,
  type Problems,
  type User,
  type UserField,
  type UserForm,
} from '@/lib/user'

const FIELDS = ['first_name', 'email', 'password', ...FOLDER_FIELDS] as const

const toForm = ({ first_name, email, pending_folder, processed_folder, failed_folder }: User): UserForm => ({
  ...EMPTY_FORM,
  first_name,
  email,
  pending_folder,
  processed_folder,
  failed_folder,
})

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-2xl border bg-card">
      <h2 className="border-b bg-muted px-5 py-3.5 text-base font-semibold">{title}</h2>
      <div className="flex flex-col gap-4 p-5">{children}</div>
    </section>
  )
}

export function AccountPage() {
  const [form, setForm] = useState<UserForm | null>(null)
  const [failedToLoad, setFailedToLoad] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [problems, setProblems] = useState<Problems>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetchUser(controller.signal)
      .then(({ user }) => {
        if (!user) throw new Error('there is no user')
        setForm(toForm(user))
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setFailedToLoad(true)
        }
      })
    return () => controller.abort()
  }, [attempt])

  const header = (
    <div>
      <p className="mb-1.5 text-sm text-muted-foreground">Settings</p>
      <h1 className="text-3xl font-semibold tracking-tight">Account</h1>
    </div>
  )

  if (!form) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        {failedToLoad ? (
          <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
            <p>Your account could not be loaded.</p>
            <Button
              variant="outline"
              onClick={() => {
                setFailedToLoad(false)
                setAttempt((n) => n + 1)
              }}
            >
              Retry
            </Button>
          </div>
        ) : (
          <div aria-busy="true" aria-label="Loading account" role="region">
            <Skeleton className="h-64 w-full" />
          </div>
        )}
      </div>
    )
  }

  const change = (field: UserField, value: string) => {
    setForm({ ...form, [field]: value })
    setProblems((cur) => ({ ...cur, [field]: undefined }))
    setFailure(null)
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found = formProblems(form, FIELDS, { passwordOptional: true })
    setProblems(found)
    if (Object.keys(found).length) return
    setBusy(true)
    setFailure(null)
    try {
      setForm(toForm(await updateUser(form)))
      toast.success('Account saved')
    } catch (error) {
      const { field, message } = error as UserError
      if (field && field !== 'folders') setProblems({ [field]: message })
      else setFailure(message)
    } finally {
      setBusy(false)
    }
  }

  const fields = { form, problems, onChange: change }
  return (
    <div className="flex flex-col gap-6">
      {header}
      <form noValidate onSubmit={save} aria-busy={busy} className="flex flex-col gap-6">
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
          <Section title="You">
            <NameField {...fields} />
          </Section>
          <Section title="Email">
            <MailFields {...fields} passwordHint="Leave blank to keep your current password." />
          </Section>
          <Section title="Mail folders">
            <FolderFields {...fields} />
          </Section>
        </div>
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}
        <Button type="submit" className="h-11 self-start px-5 font-semibold" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </form>
    </div>
  )
}
