import { ArrowLeftRight, LayoutDashboard, TrendingUp, type LucideIcon } from 'lucide-react'
import { Logo } from '@/components/Logo'
import type { Route } from '@/lib/route'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

const NAV: { label: string; icon: LucideIcon; route?: Route }[] = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Transactions', icon: ArrowLeftRight, route: 'transactions' },
  { label: 'Investments', icon: TrendingUp, route: 'investments' },
]

export function AppSidebar({ route }: { route: Route }) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 px-2 py-2">
          <Logo />
          <span className="text-2xl font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
            cheddar
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu aria-label="Main">
              {NAV.map(({ label, icon: Icon, route: target }) => {
                const current = target !== undefined && target === route
                return (
                <SidebarMenuItem key={label}>
                  <SidebarMenuButton
                    className="h-11 text-[15px]"
                    isActive={current}
                    tooltip={label}
                    render={
                      <a
                        href={target ? `#${target}` : '#'}
                        aria-current={current ? 'page' : undefined}
                        onClick={target ? undefined : (e) => e.preventDefault()}
                      />
                    }
                  >
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}
