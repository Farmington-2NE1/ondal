import { useState } from 'react'
import { resetDemo } from '../../api/auth'
import { useSession } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { ErrorText } from '../../components/messages'
import { useAction } from '../../hooks/useAction'

/** 시연 데이터를 처음으로 되돌린다. 서버가 시연 환경에서만 받아 준다. */
export function ResetDemo() {
  const { logout } = useSession()
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction()

  if (!asking) {
    return (
      <BigButton tone="quiet" onClick={() => setAsking(true)}>
        시연 데이터 처음으로
      </BigButton>
    )
  }
  return (
    <section className="grid gap-3 rounded-2xl border-4 border-red-700 p-5">
      <p className="font-bold">지금까지의 요청과 가입이 모두 지워지고, 모두 로그아웃돼요.</p>
      <ErrorText text={error} />
      <BigButton
        disabled={pending}
        onClick={() =>
          run(async () => {
            await resetDemo()
            logout()
          })
        }
      >
        네, 처음으로 되돌릴게요
      </BigButton>
      <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
        아니요
      </BigButton>
    </section>
  )
}
