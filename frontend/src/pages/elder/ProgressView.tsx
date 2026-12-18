import { BigButton } from '../../components/BigButton'
import { CallButton } from '../../components/CallButton'
import { CancelButton, NoAnswerButton } from '../../components/ChooseOndal'
import { LateCard } from '../../components/LateCard'
import { LogoutButton } from '../../components/LogoutButton'
import { OndalCard } from '../../components/OndalCard'
import { Screen } from '../../components/Screen'
import { StatusBadge } from '../../components/StatusBadge'
import { StatusTimeline } from '../../components/StatusTimeline'
import { useSpeak } from '../../hooks/useSpeak'
import { etaText } from '../../lib/format'
import { isLate } from '../../lib/late'
import type { Ondal, RequestDetail } from '../../types'

function describe(request: RequestDetail, name: string): string {
  switch (request.status) {
    case 'waiting':
      return `${name}님의 대답을 기다리고 있어요.`
    case 'accepted':
      return `${name}님이 도와드리기로 했어요.`
    case 'moving':
      if (isLate(request)) {
        return `${name}님이 늦고 있어요. 전화하거나 다른 온달을 고를 수 있어요.`
      }
      return `${name}님이 오고 있어요. ${request.etaAt ? etaText(request.etaAt) : ''}`
    case 'arrived':
      return `${name}님이 도착했어요.`
    default:
      return ''
  }
}

export function ProgressView({ request, ondal }: { request: RequestDetail; ondal: Ondal }) {
  const message = describe(request, ondal.name)
  const speakAgain = useSpeak(message)
  const canCall = request.status !== 'waiting' && !isLate(request)

  return (
    <Screen title="지금 이렇게 되고 있어요">
      <div className="grid justify-items-center gap-3 text-center">
        <StatusBadge status={request.status} />
        <p className="text-2xl font-bold">{message}</p>
      </div>
      <LateCard request={request} ondal={ondal} by="elder" />
      <section className="rounded-2xl border-2 border-gray-300 p-5">
        <OndalCard ondal={ondal} />
      </section>
      {canCall && <CallButton name={ondal.name} phone={ondal.phone} />}
      <StatusTimeline times={request.times} />
      <NoAnswerButton request={request} />
      <BigButton tone="plain" onClick={speakAgain}>
        다시 듣기
      </BigButton>
      <CancelButton request={request} by="elder" />
      <LogoutButton note="로그아웃해도 요청은 그대로 이어져요." />
    </Screen>
  )
}
