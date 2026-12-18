import { useEffect, useState } from 'react'
import { listDemoAccounts } from '../../api/auth'
import { useSession } from '../../auth/SessionProvider'
import { PhoneAuth } from '../../components/phoneAuth/PhoneAuth'
import { Screen } from '../../components/Screen'
import { ROLE_LABEL, type DemoAccount, type Role, type SignupRequired } from '../../types'

/** 로그인이 되면 GuestOnly가 역할 홈으로 보낸다. */
export function LoginForm({ role, onBack }: { role: Role; onBack: () => void }) {
  const { login } = useSession()
  const [accounts, setAccounts] = useState<DemoAccount[]>([])
  const [signup, setSignup] = useState<SignupRequired | null>(null)

  useEffect(() => {
    // 시연 계정은 편의 기능이라 못 불러와도 번호를 직접 눌러 로그인할 수 있다.
    listDemoAccounts(role).then(setAccounts, () => {})
  }, [role])

  if (signup) {
    // G2에서 역할별 가입 폼(AUTH-REGISTER)으로 바꾼다.
    return (
      <Screen title="처음 오셨네요" onBack={onBack}>
        <p>{ROLE_LABEL[signup.role]} 가입 화면은 아직 준비 중이에요.</p>
      </Screen>
    )
  }

  return (
    <PhoneAuth
      demoAccounts={accounts}
      onBack={onBack}
      onVerify={async (input) => {
        const result = await login({ role, ...input })
        if (result.result === 'signup_required') setSignup(result)
      }}
    />
  )
}
