import { useEffect, useState } from 'react'
import { listDemoAccounts } from '../../api/auth'
import { useSession } from '../../auth/SessionProvider'
import { PhoneAuth } from '../../components/phoneAuth/PhoneAuth'
import type { Role, User } from '../../types'

export function LoginForm({ role, onBack }: { role: Role; onBack: () => void }) {
  const { login } = useSession()
  const [accounts, setAccounts] = useState<User[]>([])

  useEffect(() => {
    void listDemoAccounts(role).then(setAccounts)
  }, [role])

  return (
    <PhoneAuth
      demoAccounts={accounts}
      onBack={onBack}
      onVerify={(phone, code) => login({ role, phone, code })}
    />
  )
}
