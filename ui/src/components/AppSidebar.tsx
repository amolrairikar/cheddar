import { ArrowLeftRight, LayoutDashboard, TrendingUp, type LucideIcon } from 'lucide-react'
import { Logo } from '@/components/Logo'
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

const NAV: { label: string; icon: LucideIcon; current?: boolean }[] = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Transactions', icon: ArrowLeftRight },
  { label: 'Investments', icon: TrendingUp, current: true },
]

export function AppSidebar() {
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
              {NAV.map(({ label, icon: Icon, current }) => (
                <SidebarMenuItem key={label}>
                  <SidebarMenuButton
                    className="h-11 text-[15px]"
                    isActive={current}
                    tooltip={label}
                    render={<a href="#" aria-current={current ? 'page' : undefined} />}
                  >
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}
