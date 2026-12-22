import { AppSidebar } from '@/components/AppSidebar'
import { CategoriesPage } from '@/components/CategoriesPage'
import { DashboardPage } from '@/components/DashboardPage'
import { InvestmentsPage } from '@/components/InvestmentsPage'
import { RecurringPage } from '@/components/RecurringPage'
import { ReportsPage } from '@/components/ReportsPage'
import { RulesPage } from '@/components/RulesPage'
import { TransactionsPage } from '@/components/TransactionsPage'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useRoute } from '@/lib/route'
import { cn } from '@/lib/utils'

export default function App() {
  const route = useRoute()
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar route={route} />
        <SidebarInset className="min-w-0">
          <div className="flex h-14 items-center border-b px-3">
            <SidebarTrigger className="size-11" />
          </div>
          <div
            className={cn(
              'mx-auto flex w-full min-w-0 flex-col gap-8 px-6 pt-8 pb-16',
              // Reports has no cap: its charts grow with the window.
              route === 'reports' ? '' : route === 'transactions' || route === 'dashboard' ? 'max-w-[1440px]' : 'max-w-[1040px]',
            )}
          >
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
