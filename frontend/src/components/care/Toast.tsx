export function Toast({ text }: { text: string | null }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-4 z-10 mx-auto max-w-[420px] px-4"
    >
      {text && (
        <p className="t-body break-keep rounded-card border-4 border-primary-pressed bg-primary-tint p-4 text-center font-bold text-ink">
          {text}
        </p>
      )}
    </div>
  )
}
