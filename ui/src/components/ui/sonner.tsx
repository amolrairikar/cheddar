import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          // Leave room on the right so text never runs under the close button.
          toast: "cn-toast has-[[data-close-button]]:pr-10",
          // Sonner puts the close button at the top left, straddling the corner;
          // pin it inside the notice on the right, vertically centered.
          closeButton:
            "!right-3 !left-auto !top-1/2 !-translate-y-1/2 !translate-x-0 !transform-none !border-0 !bg-transparent hover:!bg-muted",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
