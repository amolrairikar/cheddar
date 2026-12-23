import {
  ArrowLeftRight,
  ChartPie,
  LayoutDashboard,
  Repeat,
  ListOrdered,
  Settings,
  Tag,
  TrendingUp,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import type { Route } from '@/lib/route'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

const NAV: { label: string; icon: LucideIcon; route: Route }[] = [
  { label: 'Dashboard', icon: LayoutDashboard, route: 'dashboard' },
  { label: 'Transactions', icon: ArrowLeftRight, route: 'transactions' },
  { label: 'Investments', icon: TrendingUp, route: 'investments' },
  { label: 'Recurring', icon: Repeat, route: 'recurring' },
  { label: 'Reports', icon: ChartPie, route: 'reports' },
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
                const current = target === route
                return (
                <SidebarMenuItem key={label}>
                  <SidebarMenuButton
                    className="h-11 text-[15px]"
                    isActive={current}
                    tooltip={label}
                    render={
                      <a
                        href={`#${target}`}
                        aria-current={current ? 'page' : undefined}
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
        <SidebarGroup>
          <SidebarGroupLabel className="gap-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <Settings aria-hidden />
            Settings
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu aria-label="Settings">
              <SidebarMenuItem>
                <SidebarMenuButton
                  className="ml-3.5 h-10 w-[calc(100%-0.875rem)] text-[15px] group-data-[collapsible=icon]:ml-0 group-data-[collapsible=icon]:w-8"
                  isActive={route === 'settings/categories'}
                  tooltip="Categories"
                  render={
                    <a
                      href="#settings/categories"
                      aria-current={route === 'settings/categories' ? 'page' : undefined}
                    />
                  }
                >
                  <Tag />
                  <span>Categories</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  className="ml-3.5 h-10 w-[calc(100%-0.875rem)] text-[15px] group-data-[collapsible=icon]:ml-0 group-data-[collapsible=icon]:w-8"
                  isActive={route === 'settings/rules'}
                  tooltip="Rules"
                  render={
                    <a
                      href="#settings/rules"
                      aria-current={route === 'settings/rules' ? 'page' : undefined}
                    />
                  }
                >
                  <ListOrdered />
                  <span>Rules</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  className="ml-3.5 h-10 w-[calc(100%-0.875rem)] text-[15px] group-data-[collapsible=icon]:ml-0 group-data-[collapsible=icon]:w-8"
                  isActive={route === 'settings/account'}
                  tooltip="Account"
                  render={
                    <a
                      href="#settings/account"
                      aria-current={route === 'settings/account' ? 'page' : undefined}
                    />
                  }
                >
                  <UserRound />
                  <span>Account</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}
