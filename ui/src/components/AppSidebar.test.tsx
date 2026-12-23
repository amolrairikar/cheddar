import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AppSidebar } from '@/components/AppSidebar'
import type { Route } from '@/lib/route'
import { SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'

function renderSidebar(route: Route) {
  // The sidebar reads the viewport width through matchMedia.
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  render(
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar route={route} />
      </SidebarProvider>
    </TooltipProvider>,
  )
}

describe('Recurring entry', () => {
  it('links to #recurring after Investments and is current when shown', () => {
    renderSidebar('recurring')
    const link = screen.getByRole('link', { name: 'Recurring' })
    expect(link).toHaveAttribute('href', '#recurring')
    expect(link).toHaveAttribute('aria-current', 'page')
    const names = screen.getAllByRole('link').map((l) => l.textContent)
    expect(names.indexOf('Recurring')).toBe(names.indexOf('Investments') + 1)
  })

  it('is not current on another page', () => {
    renderSidebar('investments')
    expect(screen.getByRole('link', { name: 'Recurring' })).not.toHaveAttribute('aria-current')
  })
})

describe('Reports entry', () => {
  it('links to #reports after Recurring and is current when shown', () => {
    renderSidebar('reports')
    const link = screen.getByRole('link', { name: 'Reports' })
    expect(link).toHaveAttribute('href', '#reports')
    expect(link).toHaveAttribute('aria-current', 'page')
    const names = screen.getAllByRole('link').map((l) => l.textContent)
    expect(names.indexOf('Reports')).toBe(names.indexOf('Recurring') + 1)
  })
})

describe('Dashboard entry', () => {
  it('links to #dashboard and is current only on the dashboard', () => {
    renderSidebar('dashboard')
    const link = screen.getByRole('link', { name: 'Dashboard' })
    expect(link).toHaveAttribute('href', '#dashboard')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Investments' })).not.toHaveAttribute('aria-current')
  })

  it('is not current on another page, where Investments is', () => {
    renderSidebar('investments')
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Investments' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('Settings entries', () => {
  it('lists Account after Rules, current only on its page', () => {
    renderSidebar('settings/account')
    const account = screen.getByRole('link', { name: 'Account' })
    expect(account).toHaveAttribute('href', '#settings/account')
    expect(account).toHaveAttribute('aria-current', 'page')
    const names = screen.getAllByRole('link').map((l) => l.textContent)
    expect(names.indexOf('Account')).toBe(names.indexOf('Rules') + 1)
  })

  it('lists Categories then Rules, each current only on its page', () => {
    renderSidebar('settings/rules')
    const rules = screen.getByRole('link', { name: 'Rules' })
    expect(rules).toHaveAttribute('href', '#settings/rules')
    expect(rules).toHaveAttribute('aria-current', 'page')
    const categories = screen.getByRole('link', { name: 'Categories' })
    expect(categories).not.toHaveAttribute('aria-current')
    const names = screen.getAllByRole('link').map((l) => l.textContent)
    expect(names.indexOf('Rules')).toBe(names.indexOf('Categories') + 1)
  })

  it('marks Categories, not Rules, on the categories page', () => {
    renderSidebar('settings/categories')
    expect(screen.getByRole('link', { name: 'Categories' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Rules' })).not.toHaveAttribute('aria-current')
  })
})
