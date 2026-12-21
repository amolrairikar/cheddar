import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PositionsTable } from '@/components/PositionsTable'
import type { AccountGroup } from '@/lib/positions'

const holding = (ticker: string, value: number) => ({ ticker, quantity: 10, price: value / 10, value, allocation: 1 })
const BROKERAGE = 'Brokerage'
const ROTH = 'Roth IRA'

const groups: AccountGroup[] = [
  { account: BROKERAGE, friendlyName: null, total: 3450, share: 0.6, holdings: [holding('VTI', 2500)] },
  { account: ROTH, friendlyName: 'Retirement', total: 2280, share: 0.4, holdings: [holding('VXUS', 1200)] },
]

function renderTable(onRename = vi.fn(async () => {})) {
  render(<PositionsTable groups={groups} onRename={onRename} />)
  return {
    user: userEvent.setup(),
    onRename,
    edit: (account: string) => screen.getByRole('button', { name: new RegExp(`^(Add a friendly name to|Rename) ${account}`) }),
    input: (account: string) => screen.getByLabelText(`Friendly name for ${account}`),
  }
}

describe('account headers', () => {
  it('shows the friendly name in parentheses only when set', () => {
    renderTable()
    expect(screen.getByText('(Retirement)')).toBeInTheDocument()
    expect(screen.queryByText(/\(Brokerage\)/)).not.toBeInTheDocument()
  })

  it('collapses one account without touching the other', async () => {
    const { user } = renderTable()
    await user.click(screen.getByRole('button', { name: `${BROKERAGE} holdings` }))
    expect(screen.getByRole('button', { name: `${BROKERAGE} holdings` })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('VTI')).not.toBeInTheDocument()
    expect(screen.getByText('VXUS')).toBeInTheDocument()
  })
})

describe('renaming inline', () => {
  it('opens focused with the current name selected and keeps the account expanded', async () => {
    const { user, edit, input } = renderTable()
    await user.click(edit(ROTH))
    expect(input(ROTH)).toHaveFocus()
    expect(input(ROTH)).toHaveValue('Retirement')
    const field = input(ROTH) as HTMLInputElement
    expect(field.selectionEnd! - field.selectionStart!).toBe('Retirement'.length)
    expect(screen.getByRole('button', { name: `${ROTH} holdings` })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('VXUS')).toBeInTheDocument()
  })

  it('saves on Enter and on the Save button, trimming the name', async () => {
    const { user, edit, input, onRename } = renderTable()
    await user.click(edit(BROKERAGE))
    await user.type(input(BROKERAGE), ' Taxable {Enter}')
    expect(onRename).toHaveBeenLastCalledWith(BROKERAGE, 'Taxable')
    expect(screen.queryByLabelText(`Friendly name for ${BROKERAGE}`)).not.toBeInTheDocument()
    await user.click(edit(BROKERAGE))
    await user.type(input(BROKERAGE), 'Main')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onRename).toHaveBeenLastCalledWith(BROKERAGE, 'Main')
  })

  it('clears the name when saved empty', async () => {
    const { user, edit, input, onRename } = renderTable()
    await user.click(edit(ROTH))
    await user.clear(input(ROTH))
    await user.type(input(ROTH), '{Enter}')
    expect(onRename).toHaveBeenCalledWith(ROTH, null)
  })

  it('closes on Escape and on Cancel without saving', async () => {
    const { user, edit, input, onRename } = renderTable()
    await user.click(edit(ROTH))
    await user.type(input(ROTH), 'Something else{Escape}')
    expect(screen.queryByLabelText(`Friendly name for ${ROTH}`)).not.toBeInTheDocument()
    expect(screen.getByText('(Retirement)')).toBeInTheDocument()
    await user.click(edit(ROTH))
    await user.type(input(ROTH), 'Other')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('(Retirement)')).toBeInTheDocument()
    expect(onRename).not.toHaveBeenCalled()
  })

  it('holds at most 50 characters', async () => {
    const { user, edit, input } = renderTable()
    await user.click(edit(BROKERAGE))
    await user.type(input(BROKERAGE), 'y'.repeat(60))
    expect(input(BROKERAGE)).toHaveValue('y'.repeat(50))
  })

  it('keeps the editor open with the typed text and an error when the save fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user, edit, input } = renderTable(vi.fn(async () => Promise.reject(new Error('500'))))
    await user.click(edit(BROKERAGE))
    await user.type(input(BROKERAGE), 'Will fail{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save the name')
    expect(input(BROKERAGE)).toHaveValue('Will fail')
  })

  it('has only one editor open at a time', async () => {
    const { user, edit, input } = renderTable()
    await user.click(edit(BROKERAGE))
    await user.type(input(BROKERAGE), 'Unsaved')
    await user.click(edit(ROTH))
    expect(screen.queryByLabelText(`Friendly name for ${BROKERAGE}`)).not.toBeInTheDocument()
    expect(input(ROTH)).toBeInTheDocument()
    expect(screen.queryByText('(Unsaved)')).not.toBeInTheDocument()
  })
})
