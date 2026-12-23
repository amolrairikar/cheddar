import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UserGate } from '@/components/UserGate'
import { mockApi } from '@/test/api'
import { reply, USER } from '@/test/user'

afterEach(() => {
  vi.unstubAllGlobals()
  window.location.hash = ''
})

const FIRST_RUN = { user: null, secret_key_configured: true }

function renderGate() {
  render(
    <UserGate>
      <p>the app</p>
    </UserGate>,
  )
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))

async function toEmail() {
  await userEvent.type(await screen.findByLabelText('First name'), 'Alex')
  await click('Continue')
}

async function toFolders(email = 'alex@example.com') {
  await toEmail()
  await userEvent.type(screen.getByLabelText('Email address'), email)
  await userEvent.type(screen.getByLabelText(/password$/i), 'pw')
  await click('Continue')
}

describe('gate', () => {
  it('shows onboarding on first run, at any address', async () => {
    window.location.hash = 'transactions'
    mockApi({ 'GET /user': FIRST_RUN })
    renderGate()
    expect(await screen.findByRole('heading', { name: 'Welcome to cheddar' })).toBeInTheDocument()
    expect(screen.queryByText('the app')).not.toBeInTheDocument()
  })

  it('shows the app to a returning user', async () => {
    mockApi({ 'GET /user': { user: USER, secret_key_configured: true } })
    renderGate()
    expect(await screen.findByText('the app')).toBeInTheDocument()
  })

  it('offers a retry when the user cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let ok = false
    mockApi({ 'GET /user': () => (ok ? { user: USER, secret_key_configured: true } : reply(500, {})) })
    renderGate()
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
    ok = true
    await click('Try again')
    expect(await screen.findByText('the app')).toBeInTheDocument()
  })

  it('says how to set the key before asking for anything', async () => {
    mockApi({ 'GET /user': { user: null, secret_key_configured: false } })
    renderGate()
    expect(await screen.findByRole('alert')).toHaveTextContent('CHEDDAR_SECRET_KEY')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it.each([
    ['confirms a copy of the key command', () => Promise.resolve(), 'Copied'],
    ['says when the key command cannot be copied', () => Promise.reject(new Error('denied')), 'Copy command'],
  ])('%s', async (_, result, label) => {
    mockApi({ 'GET /user': { user: null, secret_key_configured: false } })
    const writeText = vi.fn(result)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    renderGate()
    fireEvent.click(await screen.findByRole('button', { name: 'Copy command' }))
    expect(await screen.findByRole('button', { name: label })).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(
      `grep -q '^CHEDDAR_SECRET_KEY=.' .env 2>/dev/null || printf '\\nCHEDDAR_SECRET_KEY=%s\\n' "$(openssl rand -base64 32 | tr '+/' '-_')" >> .env`,
    )
    expect(screen.queryByText(/Couldn’t copy/) !== null).toBe(label === 'Copy command')
    vi.unstubAllGlobals()
  })
})

describe('steps', () => {
  it('does not advance without a name', async () => {
    mockApi({ 'GET /user': FIRST_RUN })
    renderGate()
    await screen.findByLabelText('First name')
    await click('Continue')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your first name.')
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument()
  })

  it('keeps entries when going back, and pre-fills the folders', async () => {
    mockApi({ 'GET /user': FIRST_RUN })
    renderGate()
    await toFolders()
    expect(screen.getByLabelText('Pending')).toHaveValue('transactions-pending')
    expect(screen.getByText(/you can change them/)).toBeInTheDocument()
    await click('Back')
    expect(screen.getByLabelText('Email address')).toHaveValue('alex@example.com')
  })

  it('asks Gmail users for an app password, and can show it', async () => {
    mockApi({ 'GET /user': FIRST_RUN })
    renderGate()
    await toEmail()
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.queryByText(/Gmail needs/)).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Email address'), 'alex@Gmail.com')
    expect(screen.getByLabelText('App password')).toBeInTheDocument()
    expect(screen.getByText('Gmail needs an app password, not your Google account password.')).toBeInTheDocument()
    await click('Show')
    expect(screen.getByLabelText('App password')).toHaveAttribute('type', 'text')
  })

  it('has no step for ports and stops at bad folder names', async () => {
    mockApi({ 'GET /user': FIRST_RUN })
    renderGate()
    await toFolders()
    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Failed'))
    await userEvent.type(screen.getByLabelText('Failed'), 'Transactions-Pending')
    await click('Finish')
    expect(screen.getByRole('alert')).toHaveTextContent('different name')
  })
})

describe('finishing', () => {
  it('says it is checking and does not submit twice', async () => {
    const calls = mockApi({ 'GET /user': FIRST_RUN })
    const api = globalThis.fetch
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      init?.method === 'POST' ? (calls.push({ method: 'POST', path: '/user', body: null }), new Promise(() => {})) : api(url, init),
    )
    renderGate()
    await toFolders()
    await click('Finish')
    const button = screen.getByRole('button', { name: 'Checking your mail…' })
    expect(button).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Pending'), '{Enter}')
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  it('shows the summary and launches', async () => {
    const calls = mockApi({ 'GET /user': FIRST_RUN, 'POST /user': reply(201, USER) })
    renderGate()
    await toFolders()
    await click('Finish')
    expect(await screen.findByRole('heading', { name: 'You’re all set, Alex' })).toBeInTheDocument()
    expect(screen.getByText('••••••••')).toBeInTheDocument()
    expect(calls.at(-1)?.body).toMatchObject({ first_name: 'Alex', password: 'pw' })
    await click('Launch app')
    expect(screen.getByText('the app')).toBeInTheDocument()
    expect(window.location.hash).toBe('#dashboard')
  })

  it.each([
    ['folders', 'These folders were not found: x', 'Step 3 of 3'],
    ['password', 'The mail server rejected the sign-in.', 'Step 2 of 3'],
    ['failed_folder', 'each folder needs a different name', 'Step 3 of 3'],
    ['first_name', 'bad name', 'Step 1 of 3'],
    [null, 'The mail server could not be reached.', 'Step 3 of 3'],
  ])('shows a %s problem on its step, keeping the entries', async (field, message, step) => {
    mockApi({ 'GET /user': FIRST_RUN, 'POST /user': reply(422, { detail: { field, message } }) })
    renderGate()
    await toFolders()
    await click('Finish')
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByText(step)).toBeInTheDocument()
  })

  it('reads a validation list, and copes with no answer', async () => {
    let down = false
    mockApi({
      'GET /user': FIRST_RUN,
      'POST /user': () => {
        if (down) throw new TypeError('offline')
        return reply(422, { detail: [{ loc: ['body', 'email'], msg: 'Value error, must be an email address' }] })
      },
    })
    renderGate()
    await toFolders()
    await click('Finish')
    expect(await screen.findByRole('alert')).toHaveTextContent('must be an email address')
    down = true
    await click('Continue')
    await click('Finish')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save')
  })
})
