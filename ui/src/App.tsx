import { AccountPage } from '@/components/AccountPage'
import { AppSidebar } from '@/components/AppSidebar'
import { CategoriesPage } from '@/components/CategoriesPage'
import { DashboardPage } from '@/components/DashboardPage'
import { InvestmentsPage } from '@/components/InvestmentsPage'
import { RecurringPage } from '@/components/RecurringPage'
import { ReportsPage } from '@/components/ReportsPage'
import { RulesPage } from '@/components/RulesPage'
import { TransactionsPage } from '@/components/TransactionsPage'
import { UserGate } from '@/components/UserGate'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useRoute } from '@/lib/route'

export default function App() {
  return (
    <UserGate>
      <Shell />
    </UserGate>
  )
}

function Shell() {
  const route = useRoute()
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar route={route} />
        <SidebarInset className="min-w-0">
          <div className="flex h-14 items-center border-b px-3">
            <SidebarTrigger className="size-11" />
          </div>
          <div className="flex w-full min-w-0 flex-col gap-8 px-6 pt-8 pb-16">
            {route === 'transactions' ? (
              <TransactionsPage />
            ) : route === 'recurring' ? (
              <RecurringPage />
            ) : route === 'reports' ? (
              <ReportsPage />
            ) : route === 'settings/categories' ? (
              <CategoriesPage />
            ) : route === 'settings/rules' ? (
              <RulesPage />
            ) : route === 'settings/account' ? (
              <AccountPage />
            ) : route === 'investments' ? (
              <InvestmentsPage />
            ) : (
              <DashboardPage />
            )}
          </div>
        </SidebarInset>
      </SidebarProvider>
      <Toaster position="bottom-center" />
    </TooltipProvider>
  )
}
