import { useNavigate } from 'react-router'
import { BigButton } from '../../components/BigButton'

/** 어르신이 아직 가입하지 않았을 때의 안내 */
export function NotJoinedHelp() {
  const navigate = useNavigate()
  return (
    <section className="t-body grid gap-3 break-keep border-t-4 border-line pt-5">
      <p>
        어르신이 아직 가입하지 않으셨나요? 온달이 댁에 찾아가 도와드리거나, 주민센터에서 대리 등록을 할
        수 있어요.
      </p>
      <BigButton tone="plain" onClick={() => navigate('/visit')}>
        첫 방문 도움 신청하기
      </BigButton>
    </section>
  )
}
