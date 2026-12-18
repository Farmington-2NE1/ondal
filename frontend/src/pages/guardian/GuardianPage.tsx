import { useUser } from '../../auth/SessionProvider'
import { LogoutButton } from '../../components/LogoutButton'
import { Screen } from '../../components/Screen'

/** 자리만 둔 화면. B 담당이 채운다. */
export function GuardianPage() {
  const user = useUser()
  return (
    <Screen title="보호자">
      <p>{user.name}님, 이 화면은 준비 중이에요.</p>
      <LogoutButton />
    </Screen>
  )
}
