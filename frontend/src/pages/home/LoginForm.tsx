import { useEffect, useState } from 'react'
import { listDemoAccounts } from '../../api/auth'
import { useSession } from '../../auth/SessionProvider'
import { PhoneAuth } from '../../components/phoneAuth/PhoneAuth'
import type { DemoAccount, Role, SignupRequired } from '../../types'
import { ElderSignup } from '../elder/ElderSignup'
import { GuardianSignup } from '../guardian/GuardianSignup'
import { OndalSignup } from '../ondal/OndalSignup'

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
    const props = { ticket: signup.signup_ticket, onBack }
    if (signup.role === 'elder') return <ElderSignup {...props} />
    if (signup.role === 'ondal') return <OndalSignup {...props} />
    if (signup.role === 'guardian') return <GuardianSignup {...props} />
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
