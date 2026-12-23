import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountPage } from '@/components/AccountPage'
import { mockApi } from '@/test/api'
import { reply, USER } from '@/test/user'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const STATUS = { user: USER, secret_key_configured: true }
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }))

describe('Account page', () => {
  it('shows the saved details with an empty password', async () => {
    mockApi({ 'GET /user': STATUS })
    render(<AccountPage />)
    expect(await screen.findByLabelText('First name')).toHaveValue('Alex')
    expect(screen.getByLabelText('Email address')).toHaveValue(USER.email)
    expect(screen.getByLabelText('Pending')).toHaveValue(USER.pending_folder)
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(screen.getByText('Leave blank to keep your current password.')).toBeInTheDocument()
  })

  it('replaces the password, confirms and empties the field', async () => {
    const success = vi.spyOn(toast, 'success')
    const calls = mockApi({ 'GET /user': STATUS, 'PATCH /user': USER })
    render(<AccountPage />)
    await userEvent.type(await screen.findByLabelText('Password'), 'new-pw')
    await save()
    expect(success).toHaveBeenCalledWith('Account saved')
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(calls.at(-1)?.body).toMatchObject({ password: 'new-pw' })
  })

  it('saves a name change without a password', async () => {
    const calls = mockApi({ 'GET /user': STATUS, 'PATCH /user': { ...USER, first_name: 'Sam' } })
    render(<AccountPage />)
    const name = await screen.findByLabelText('First name')
    await userEvent.clear(name)
    await userEvent.type(name, 'Sam')
    await save()
    expect(calls.at(-1)?.body).toMatchObject({ first_name: 'Sam', password: '' })
    expect(name).toHaveValue('Sam')
  })

  it.each([
    ['password', 'The mail server rejected the sign-in.'],
    ['folders', 'These folders were not found: x'],
  ])('keeps the entries when saving reports a %s problem', async (field, message) => {
    mockApi({ 'GET /user': STATUS, 'PATCH /user': reply(422, { detail: { field, message } }) })
    render(<AccountPage />)
    await userEvent.type(await screen.findByLabelText('Password'), 'wrong')
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByLabelText('Password')).toHaveValue('wrong')
  })

  it('does not send invalid input', async () => {
    const calls = mockApi({ 'GET /user': STATUS })
    render(<AccountPage />)
    await userEvent.clear(await screen.findByLabelText('Failed'))
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a folder name.')
    expect(calls).toHaveLength(1)
  })

  it('does not submit twice while saving', async () => {
    mockApi({ 'GET /user': STATUS })
    const api = globalThis.fetch
    let patches = 0
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      init?.method === 'PATCH' ? (patches++, new Promise(() => {})) : api(url, init),
    )
    render(<AccountPage />)
    await screen.findByLabelText('First name')
    await save()
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Pending'), '{Enter}')
    expect(patches).toBe(1)
  })

  it('offers a retry when the account cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let ok = false
    mockApi({ 'GET /user': () => (ok ? STATUS : reply(500, {})) })
    render(<AccountPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
    ok = true
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByLabelText('First name')).toHaveValue('Alex')
  })
})
