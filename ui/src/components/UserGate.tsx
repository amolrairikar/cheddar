import { Check, Copy } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { OnboardingPage, SetupScreen } from '@/components/OnboardingPage'
import { Button } from '@/components/ui/button'
import { fetchUser } from '@/lib/user'

type State = 'loading' | 'error' | 'no-key' | 'onboarding' | 'ready'

// Adds a key to .env unless it already has one, so running it twice cannot replace a key in use.
const KEY_COMMAND = `grep -q '^CHEDDAR_SECRET_KEY=.' .env 2>/dev/null || printf '\\nCHEDDAR_SECRET_KEY=%s\\n' "$(openssl rand -base64 32 | tr '+/' '-_')" >> .env`

/** The command that adds an encryption key, with a button that copies it. */
function KeyCommand() {
  const [copied, setCopied] = useState<boolean | null>(null)

  // The clipboard is missing when the page is served over plain HTTP from another machine.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(KEY_COMMAND)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <div className="flex w-full items-center justify-center gap-2">
        <code className="min-w-0 rounded-lg bg-muted px-3 py-2 font-mono text-left text-[13px] break-words">{KEY_COMMAND}</code>
        <Button
          variant="outline"
          size="icon"
          className="size-11 shrink-0"
          aria-label={copied ? 'Copied' : 'Copy command'}
          onClick={() => void copy()}
        >
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        </Button>
      </div>
      {copied === false && <p className="text-sm text-destructive">Couldn’t copy. Select the command and copy it.</p>}
    </>
  )
}

/** Shows the app once there is a user, and onboarding until then. */
export function UserGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchUser(controller.signal)
      .then(({ user, secret_key_configured }) =>
        setState(user ? 'ready' : secret_key_configured ? 'onboarding' : 'no-key'),
      )
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error(error)
          setState('error')
        }
      })
    return () => controller.abort()
  }, [attempt])

  const retry = () => {
    setState('loading')
    setAttempt((n) => n + 1)
  }

  const launch = () => {
    window.location.hash = 'dashboard'
    setState('ready')
  }

  if (state === 'ready') return children
  if (state === 'loading') return <div aria-busy="true" aria-label="Loading cheddar" role="region" />
  if (state === 'onboarding') return <OnboardingPage onLaunch={launch} />
  return (
    <SetupScreen>
      <div role="alert" className="flex flex-col items-center gap-4 px-6 py-10 text-center">
        {state === 'error' ? (
          <p>cheddar could not be loaded. Check that the API is running.</p>
        ) : (
          <>
            <p>
              Before setting up, cheddar needs <code className="font-mono">CHEDDAR_SECRET_KEY</code> in your{' '}
              <code className="font-mono">.env</code> file to encrypt your mail password. Run this in the cheddar folder
              to add one:
            </p>
            <KeyCommand />
            <p>
              Then run <code className="font-mono">docker compose up -d</code> again. The command leaves an existing
              key alone, so if this screen stays, remove the old <code className="font-mono">CHEDDAR_SECRET_KEY</code> line
              and repeat.
            </p>
          </>
        )}
        <Button variant="outline" className="h-11 px-4" onClick={retry}>
          Try again
        </Button>
      </div>
    </SetupScreen>
  )
}
