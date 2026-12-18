/** 모의 데이터를 실제 API처럼 조금 늦게, 매번 새 사본으로 돌려준다. */
export async function mockResponse<T>(data: T): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 200))
  return structuredClone(data)
}
