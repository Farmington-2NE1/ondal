/** 주소는 늘 '동 나머지' 꼴로 저장한다. */
export function splitAddress(address: string): { dong: string; detail: string } {
  const [dong, ...rest] = address.split(' ')
  return { dong, detail: rest.join(' ') }
}
