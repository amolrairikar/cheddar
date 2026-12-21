import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AppSidebar } from '@/components/AppSidebar'
import { SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'

function renderSidebar(route: 'dashboard' | 'investments' | 'recurring') {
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
