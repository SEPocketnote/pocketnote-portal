// Shown inside the portal while a page loads. The page background is almost the
// same colour as bg-muted, so these use white cards and darker bars to be visible.
export default function LoadingSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <div className="h-5 w-5 rounded-full border-2 border-primary/25 border-t-primary animate-spin" />
        Loading…
      </div>
      <div className="animate-pulse space-y-4">
        <div className="h-8 w-48 bg-black/10 rounded" />
        {[0, 1, 2].map(i => (
          <div key={i} className="bg-white rounded-2xl shadow-card p-5 space-y-3">
            <div className="h-4 w-1/3 bg-black/10 rounded" />
            <div className="h-4 w-2/3 bg-black/5 rounded" />
            <div className="h-4 w-1/2 bg-black/5 rounded" />
          </div>
        ))}
      </div>
    </div>
  )
}
