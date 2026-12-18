import { useNavigate, useParams } from 'react-router'
import { getVisit, type VisitStatus } from '../../api/visit'
import { BigButton } from '../../components/BigButton'
import { CurrentRequest } from '../../components/care/CurrentRequest'
import { ChooseOndal } from '../../components/ChooseOndal'
import { CopyLink } from '../../components/CopyLink'
import { Loading } from '../../components/messages'
import { RequestCard } from '../../components/RequestCard'
import { Screen } from '../../components/Screen'
import { StatusBadge } from '../../components/StatusBadge'
import { StatusTimeline } from '../../components/StatusTimeline'
import { useLive } from '../../hooks/useLive'
import { cancelText } from '../../lib/format'

/** 첫 방문을 신청한 사람이 온달을 고르고 진행 상황을 보는 화면. 로그인 없이 토큰으로 연다. */
export function VisitStatusPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { data, failed } = useLive(() => getVisit(token))

  if (!data) {
    return failed ? (
      <p className="p-10 text-center">볼 수 없는 링크예요. 주소를 다시 확인해 주세요.</p>
    ) : (
      <Loading />
    )
  }

  return (
    <Screen title={`${data.request.elder.name} 어르신 첫 방문`}>
      <VisitBody {...data} />
      <div className="mt-auto grid gap-4 border-t-2 border-gray-200 pt-5">
        <CopyLink
          path={`/visit/${token}`}
          label="이 화면 주소 복사하기"
          done="복사했어요. 이 주소로 언제든 다시 볼 수 있으니 저장해 두세요."
        />
        <BigButton tone="quiet" onClick={() => navigate('/')}>
          처음 화면으로
        </BigButton>
      </div>
    </Screen>
  )
}

function VisitBody({ request, joined }: VisitStatus) {
  if (request.status === 'done') {
    return (
      <>
        <RequestCard request={request} badge={<StatusBadge status="done" />} />
        <p className="text-2xl font-bold">
          {joined
            ? '어르신이 가입을 마쳤어요. 이제 직접 도움을 요청할 수 있어요.'
            : '방문은 끝났지만 아직 가입하지 않으셨어요. 주민센터에서 대리 등록을 할 수 있어요.'}
        </p>
        <StatusTimeline times={request.times} />
      </>
    )
  }
  if (request.status === 'canceled') {
    return (
      <>
        <RequestCard request={request} badge={<StatusBadge status="canceled" />} />
        <p>{cancelText(request)}</p>
      </>
    )
  }
  if (!request.ondal) {
    return (
      <>
        <RequestCard request={request} badge={<StatusBadge status={request.status} />} />
        <h2 className="text-2xl font-bold">어떤 온달을 부를까요?</h2>
        <ChooseOndal
          request={request}
          by="applicant"
          emptyHint="가까운 주민센터에 문의하시면 대리 등록으로 도와드려요."
        />
      </>
    )
  }
  return (
    <>
      {joined && <p className="text-2xl font-bold">✓ 어르신이 가입을 마쳤어요</p>}
      <CurrentRequest request={request} ondal={request.ondal} by="applicant" />
    </>
  )
}
