import { listFamilyConnections, updateFamilyConnection } from '../../api/people'
import { BigButton } from '../../components/BigButton'
import { ErrorText } from '../../components/messages'
import { useAction } from '../../hooks/useAction'
import { useLive } from '../../hooks/useLive'
import { useSpeak } from '../../hooks/useSpeak'
import type { FamilyConnection } from '../../types'

/** 아직 답하지 않은 가족 연결 요청. 승인하기 전에는 보호자가 아무것도 볼 수 없다. */
export function FamilyRequests() {
  // 불러오지 못해도 도움 요청은 할 수 있어야 하니 오류는 보이지 않는다.
  const { data, refresh } = useLive('family:pending', (signal) =>
    listFamilyConnections({ status: 'pending', signal }),
  )
  const next = data?.find(({ expires_at }) => Date.parse(expires_at) > Date.now())
  return next ? <FamilyCard key={next.id} connection={next} onAnswered={refresh} /> : null
}

interface Props {
  connection: FamilyConnection
  onAnswered: () => void
}

function FamilyCard({ connection: { id, relation }, onAnswered }: Props) {
  const message = `${relation} 관계인 분이 가족으로 연결을 원해요. 아는 분이면 ‘예’를 눌러 주세요.`
  const { run, pending, error } = useAction(onAnswered)
  useSpeak(message)

  const answer = (action: 'approve' | 'reject') =>
    run(async () => {
      await updateFamilyConnection(id, action)
      onAnswered()
    })

  return (
    <section className="grid gap-3 rounded-2xl border-4 border-gray-900 p-5">
      <p className="font-bold">{message}</p>
      <p className="text-xl">연결하면 내 정보와 도움 내용을 보고, 대신 신청할 수 있어요.</p>
      <ErrorText text={error} />
      <div className="grid grid-cols-2 gap-3">
        <BigButton disabled={pending} onClick={() => answer('approve')}>
          예
        </BigButton>
        <BigButton tone="plain" disabled={pending} onClick={() => answer('reject')}>
          아니요
        </BigButton>
      </div>
    </section>
  )
}
