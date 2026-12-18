/** 서버가 돌려주는 오류. 화면은 status와 code로 구분한다. (mock 모드에서도 같은 모양으로 던진다.) */
export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export const VERSION_CONFLICT_MESSAGE = '그 사이 상황이 바뀌었어요. 화면을 다시 확인해 주세요.'
