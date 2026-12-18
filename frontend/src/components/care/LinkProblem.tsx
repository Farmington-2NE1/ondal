import { ApiRequestError } from '../../api/client'
import { Loading, RetryMessage } from '../messages'

interface Props {
  error: Error | null
  /** 만료됐거나 잘못된 링크일 때의 안내 */
  text: string
  onRetry: () => void
}

/** 토큰 링크로 연 화면의 첫 내용이 없을 때. 잘못된 링크와 서버 연결 문제를 구분한다. */
export function LinkProblem({ error, text, onRetry }: Props) {
  if (!error) return <Loading />
  if (error instanceof ApiRequestError && error.status === 404) {
    return (
      <p role="alert" className="break-keep p-10 text-center">
        {text}
      </p>
    )
  }
  return <RetryMessage text={error.message} onRetry={onRetry} />
}
