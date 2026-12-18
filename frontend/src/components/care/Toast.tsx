export function Toast({ text }: { text: string | null }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-4 z-10 mx-auto max-w-[420px] px-4"
    >
      {text && (
        <p className="flex items-center gap-2.5 break-keep rounded-btn bg-ink px-4 py-3 text-[15px] text-white">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-moving" />
          {text}
        </p>
      )}
    </div>
  )
}
