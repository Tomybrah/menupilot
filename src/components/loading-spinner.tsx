interface LoadingSpinnerProps {
  message?: string
  subMessage?: string
  progress?: number
}

export function LoadingSpinner({ message, subMessage, progress }: LoadingSpinnerProps) {
  return (
    <div className="flex flex-col items-center justify-center py-8">
      <div className="relative w-12 h-12 mb-4">
        <div className="absolute inset-0 rounded-full border-2 border-card-border" />
        <div className="absolute inset-0 rounded-full border-2 border-accent border-t-transparent animate-spin" />
      </div>
      {message && <p className="text-sm font-medium">{message}</p>}
      {subMessage && <p className="text-xs text-muted mt-1">{subMessage}</p>}
      {progress != null && (
        <div className="w-48 h-1.5 bg-card-border rounded-full mt-3 overflow-hidden">
          <div
            className="h-full bg-accent rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
      )}
    </div>
  )
}
