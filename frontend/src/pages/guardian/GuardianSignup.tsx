import { Screen } from '../../components/Screen'

/** 자리만 둔 화면. B 담당이 채운다. register(...) 결과를 useSession().startSession에 넘기면 홈으로 간다. */
export function GuardianSignup({ onBack }: { ticket: string; onBack: () => void }) {
  return (
    <Screen title="보호자 가입" onBack={onBack}>
      <p>이 화면은 준비 중이에요.</p>
    </Screen>
  )
}
