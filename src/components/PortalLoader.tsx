// Shown on first load, while a portal layout checks who's signed in.
export default function PortalLoader() {
  return (
    <div role="status" className="min-h-screen flex flex-col items-center justify-center gap-6 bg-[#F5F4F2]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.png" alt="Edge Tutors" className="w-44 h-auto" />
      <div className="h-6 w-6 rounded-full border-2 border-primary/25 border-t-primary animate-spin" />
      <span className="sr-only">Loading</span>
    </div>
  )
}
