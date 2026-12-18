import { ApiRequestError } from '../../api/client'
import { Loading, RetryMessage } from '../messages'
import { Notice } from '../Notice'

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
      <div className="t-body mx-auto flex min-h-screen w-full max-w-[420px] flex-col justify-center px-5">
        <Notice role="alert" warn>
          {text}
        </Notice>
      </div>
    )
  }
  return <RetryMessage text={error.message} onRetry={onRetry} />
}
