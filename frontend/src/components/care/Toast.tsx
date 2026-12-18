export function Toast({ text }: { text: string | null }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-4 z-10 mx-auto max-w-md px-4"
    >
      {text && (
        <p className="break-keep rounded-2xl bg-gray-900 p-4 text-center text-white">{text}</p>
      )}
    </div>
  )
}
