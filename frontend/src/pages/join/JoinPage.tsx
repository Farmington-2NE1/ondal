import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { getJoinInfo, type JoinInfo } from '../../api/visit'
import { useSession } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { Loading } from '../../components/messages'
import { PhoneAuth } from '../../components/phoneAuth/PhoneAuth'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { ROLE_HOME } from '../../types'

const NOT_READY: Record<Exclude<JoinInfo['state'], 'ready'>, string> = {
  early: '온달이 도착하면 함께 가입할 수 있어요.',
  joined: '이미 가입을 마치셨어요. 처음 화면에서 로그인해 주세요.',
  closed: '이미 끝난 방문이에요. 가입은 주민센터에서 도와드려요.',
}

/**
 * 첫 방문에서 온달이 건넨 링크로 어르신이 직접 가입한다.
 * 번호를 인증하면 /elder의 FirstLogin이 정보 확인과 동의를 이어받는다.
 */
export function JoinPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { joinByVisit } = useSession()
  const { data: info, failed } = useLive(() => getJoinInfo(token))
  const [started, setStarted] = useState(false)

  if (!info) {
    return failed ? (
      <p className="p-10 text-center">볼 수 없는 링크예요. 온달에게 다시 받아 주세요.</p>
    ) : (
      <Loading />
    )
  }

  if (started) {
    return (
      <PhoneAuth
        initialPhone={info.phone}
        onBack={() => setStarted(false)}
        onVerify={async (phone, code) => {
          await joinByVisit(token, phone, code)
          await navigate(ROLE_HOME.elder, { replace: true })
        }}
      />
    )
  }

  return (
    <Screen title={`${info.elderName}님, 안녕하세요`}>
      {info.state === 'ready' ? (
        <>
          <p className="text-2xl">온달과 함께 천천히 가입해요. 세 가지만 하면 끝나요.</p>
          <ol className="grid list-decimal gap-3 pl-8 text-2xl">
            <li>휴대폰 번호 확인</li>
            <li>이름과 주소 확인</li>
            <li>동의하기</li>
          </ol>
          <BigButton className="min-h-24 text-3xl" onClick={() => setStarted(true)}>
            시작하기
          </BigButton>
        </>
      ) : (
        <>
          <p className="text-2xl">{NOT_READY[info.state]}</p>
          <BigButton tone="plain" onClick={() => navigate('/')}>
            처음 화면으로
          </BigButton>
        </>
      )}
    </Screen>
  )
}
