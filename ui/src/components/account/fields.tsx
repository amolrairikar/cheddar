import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isGmail, passwordLabel, type Problems, type UserField, type UserForm } from '@/lib/user'

export interface FieldsProps {
  form: UserForm
  problems: Problems
  onChange: (field: UserField, value: string) => void
}

/** A labelled input with its hint and problem, which are read out with it. */
function Field({
  label,
  hint,
  problem,
  action,
  ...props
}: ComponentProps<typeof Input> & { label: string; hint?: string; problem?: string; action?: ReactNode }) {
  const id = useId()
  const hintId = `${id}-hint`
  const problemId = `${id}-problem`
  const described = [hint && hintId, problem && problemId].filter(Boolean).join(' ')
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <Input
          id={id}
          className="h-11 flex-1 bg-card"
          aria-invalid={problem ? true : undefined}
          aria-describedby={described || undefined}
          autoComplete="off"
          {...props}
        />
        {action}
      </div>
      {hint && (
        <p id={hintId} className="text-[13px] text-muted-foreground">
          {hint}
        </p>
      )}
      {problem && (
        <p id={problemId} role="alert" className="text-[13px] text-destructive">
          {problem}
        </p>
      )}
    </div>
  )
}

const bind = ({ form, problems, onChange }: FieldsProps, field: UserField) => ({
  value: form[field],
  problem: problems[field],
  onChange: (event: { target: { value: string } }) => onChange(field, event.target.value),
})

export function NameField(props: FieldsProps) {
  return <Field label="First name" {...bind(props, 'first_name')} />
}

export function MailFields({ passwordHint, ...props }: FieldsProps & { passwordHint?: string }) {
  const [shown, setShown] = useState(false)
  const { email } = props.form
  const hint = [passwordHint, isGmail(email) && 'Gmail needs an app password, not your Google account password.']
    .filter(Boolean)
    .join(' ')
  return (
    <>
      <Field label="Email address" type="email" {...bind(props, 'email')} />
      <Field
        label={passwordLabel(email)}
        type={shown ? 'text' : 'password'}
        hint={hint || undefined}
        {...bind(props, 'password')}
        action={
          <Button
            type="button"
            variant="outline"
            className="h-11 w-18"
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
          >
            {shown ? 'Hide' : 'Show'}
          </Button>
        }
      />
    </>
  )
}

export function FolderFields(props: FieldsProps) {
  return (
    <>
      <Field label="Pending" hint="Your mail filters send new alerts here." {...bind(props, 'pending_folder')} />
      <Field label="Processed" hint="Alerts move here once they are read." {...bind(props, 'processed_folder')} />
      <Field label="Failed" hint="Alerts that could not be read move here." {...bind(props, 'failed_folder')} />
    </>
  )
}
