import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CategoryEditor } from '@/components/CategoryEditor'
import { PALETTE } from '@/lib/categories'
import { category } from '@/test/fixtures'

afterEach(() => vi.unstubAllGlobals())

const stubFetch = (response: Response) => {
  const fetchMock = vi.fn(async () => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const categories = [
  category('Dining', 'Expenses', { color: '#c8553d', transaction_count: 3 }),
  category('Travel', 'Expenses'),
  category('Bonus', 'Income'),
]

function renderEditor(existing = categories[0]) {
  const onDone = vi.fn()
  render(
    <CategoryEditor existing={existing} group="Expenses" categories={categories} onDone={onDone} onClose={vi.fn()} />,
  )
  return {
    user: userEvent.setup(),
    onDone,
    name: screen.getByLabelText('Name'),
    hex: screen.getByLabelText('Custom'),
    save: screen.getByRole('button', { name: 'Save changes' }),
  }
}

describe('name validation', () => {
  it('requires a name', async () => {
    const { user, name, save } = renderEditor()
    await user.clear(name)
    await user.type(name, '   ')
    expect(screen.getByText('Enter a name.')).toBeInTheDocument()
    expect(save).toBeDisabled()
  })

  it('refuses another category in either group, ignoring case', async () => {
    const { user, name, save } = renderEditor()
    for (const taken of ['travel', 'bonus']) {
      await user.clear(name)
      await user.type(name, taken)
      expect(screen.getByText('A category with this name already exists.')).toBeInTheDocument()
      expect(save).toBeDisabled()
    }
  })

  it("accepts the category's own name in another case", async () => {
    const { user, name, save } = renderEditor()
    await user.clear(name)
    await user.type(name, 'DINING')
    expect(save).toBeEnabled()
  })
})

describe('color', () => {
  it('refuses an invalid hex and accepts a valid one', async () => {
    const { user, hex, save } = renderEditor()
    await user.clear(hex)
    await user.type(hex, '#12')
    expect(screen.getByText('Use a color like #c8553d.')).toBeInTheDocument()
    expect(save).toBeDisabled()
    await user.clear(hex)
    await user.type(hex, '#abcdef')
    expect(screen.queryByText('Use a color like #c8553d.')).not.toBeInTheDocument()
    expect(save).toBeEnabled()
  })

  it('offers 40 swatches, and choosing one marks it and fills the hex field', async () => {
    const { user, hex } = renderEditor()
    const swatches = screen.getAllByRole('button', { name: /^Color #/ })
    expect(swatches).toHaveLength(40)
    await user.click(swatches[12])
    expect(swatches[12]).toHaveAttribute('aria-pressed', 'true')
    expect(hex).toHaveValue(PALETTE[12])
  })
})

describe('renaming', () => {
  it('says how many transactions will be updated, only for a rename', async () => {
    const { user, name } = renderEditor()
    expect(screen.queryByText(/Renaming will also update/)).not.toBeInTheDocument()
    await user.clear(name)
    await user.type(name, 'Eating out')
    expect(screen.getByText('Renaming will also update 3 transactions that use Dining.')).toBeInTheDocument()
  })
})

describe('saving', () => {
  it('sends only the color when only the color changed', async () => {
    const fetchMock = stubFetch(Response.json(category('Dining', 'Expenses', { color: '#112233' })))
    const { user, hex, save, onDone } = renderEditor()
    await user.clear(hex)
    await user.type(hex, '#112233')
    await user.click(save)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/categories\/Dining$/)
    expect(JSON.parse(init.body as string)).toEqual({ color: '#112233' })
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ kind: 'updated', original: 'Dining' }))
  })

  it('keeps the editor open with the entered values when the save fails', async () => {
    stubFetch(new Response('{}', { status: 500 }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user, name, save, onDone } = renderEditor()
    await user.clear(name)
    await user.type(name, 'Eating Out')
    await user.click(save)
    expect(await screen.findByText(/Could not save the category/)).toBeInTheDocument()
    expect(name).toHaveValue('Eating Out')
    expect(onDone).not.toHaveBeenCalled()
  })
})
