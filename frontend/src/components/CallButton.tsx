export function CallButton({ name, phone }: { name: string; phone: string }) {
  return (
    <a
      href={`tel:${phone}`}
      className="grid min-h-16 place-items-center rounded-2xl border-2 border-gray-400 px-5 py-3 text-xl font-bold"
    >
      {name}님에게 전화하기
    </a>
  )
}
