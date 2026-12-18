import { useNavigate, useParams } from 'react-router'
import { getVisit } from '../../api/visit'
import { BigButton } from '../../components/BigButton'
import { CurrentRequest } from '../../components/care/CurrentRequest'
import { LinkProblem } from '../../components/care/LinkProblem'
import { RequestCard } from '../../components/care/RequestCard'
import { cancelText, elderName } from '../../components/care/shared'
import { CopyLink } from '../../components/CopyLink'
import { Icon } from '../../components/Icon'
import { Notice } from '../../components/Notice'
import { Screen } from '../../components/Screen'
import { StatusTimeline } from '../../components/StatusTimeline'
import { useLive } from '../../hooks/useLive'
import type { VisitDetail } from '../../types'

/** 첫 방문을 신청한 사람이 온달을 고르고 진행 상황을 본다. 로그인 없이 관리 토큰으로 연다. */
export function VisitStatusPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { data, error, refresh } = useLive(token, (signal) => getVisit(token, { signal }))

  if (!data) {
    return (
      <LinkProblem
        error={error}
        text="볼 수 없는 링크예요. 주소를 다시 확인해 주세요."
        onRetry={refresh}
      />
    )
  }
  return (
    <Screen title={`${elderName(data.request.senior)} 첫 방문`} onBack={() => (window.history.length <= 1 ? navigate('/') : navigate(-1))}>
      {error && (
        <Notice warn>연결이 잠시 끊겼어요. 마지막으로 받은 내용이에요.</Notice>
      )}
      <VisitBody visit={data} token={token} refresh={refresh} />
      <div className="mt-auto grid gap-4 border-t-2 border-line pt-5">
        <Notice warn>이 주소를 아는 사람은 신청을 취소할 수도 있어요. 나만 보관해 주세요.</Notice>
        <CopyLink
          label="이 화면 주소 복사하기"
          done="복사했어요. 7일 동안 이 주소로 다시 볼 수 있어요."
          getPath={() => `/visit/${encodeURIComponent(token)}`}
        />
        <BigButton tone="quiet" onClick={() => navigate('/')}>
          처음 화면으로
        </BigButton>
      </div>
    </Screen>
  )
}

interface BodyProps {
  visit: VisitDetail
  token: string
  refresh: () => Promise<unknown>
}

function VisitBody({ visit: { request, joined }, token, refresh }: BodyProps) {
  if (request.status === 'canceled') {
    return (
      <>
        <RequestCard request={request} />
        <Notice>{cancelText(request)}</Notice>
      </>
    )
  }
  if (request.status === 'done') {
    return (
      <>
        <RequestCard request={request} />
        <Notice>
          {joined
            ? '어르신이 가입을 마쳤어요. 이제 직접 도움을 요청할 수 있어요.'
            : '방문은 끝났지만 아직 가입하지 않으셨어요. 주민센터에서 대리 등록을 할 수 있어요.'}
        </Notice>
        <StatusTimeline times={request.times} />
      </>
    )
  }
  return (
    <>
      {joined && (
        <Notice className="items-center">
          <Icon name="check" className="size-6" />
          어르신이 가입을 마쳤어요
        </Notice>
      )}
      <CurrentRequest
        request={request}
        options={{ visit_token: token }}
        refresh={refresh}
        emptyHint="가까운 주민센터에 문의하시면 대리 등록으로 도와드려요."
      />
    </>
  )
}
