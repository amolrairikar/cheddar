import { AppSidebar } from '@/components/AppSidebar'
import { InvestmentsPage } from '@/components/InvestmentsPage'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

export default function App() {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <div className="flex h-14 items-center border-b px-3">
            <SidebarTrigger className="size-11" />
          </div>
          <div className="mx-auto flex w-full min-w-0 max-w-[1040px] flex-col gap-8 px-6 pt-8 pb-16">
            <InvestmentsPage />
          </div>
        </SidebarInset>
      </SidebarProvider>
      <Toaster position="bottom-center" />
    </TooltipProvider>
  )
}
