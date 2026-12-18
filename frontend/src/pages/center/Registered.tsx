import { BigButton } from '../../components/BigButton'
import { Screen } from '../../components/Screen'
import { formatPhone } from '../../lib/phone'
import type { SeniorCreated } from '../../types'

interface Props {
  result: SeniorCreated
  onRequest: () => void
  onClose: () => void
}

export function Registered({ result: { senior, connection_status }, onRequest, onClose }: Props) {
  return (
    <Screen title="등록을 마쳤어요">
      <p className="font-bold">{senior.name} 어르신을 등록했어요.</p>
      <p>
        {senior.contact_phone
          ? `어르신이 ${formatPhone(senior.contact_phone)}로 로그인해서 동의하면 직접 요청할 수 있어요. 그 전에는 주민센터가 대신 신청해 주세요.`
          : '휴대폰이 없는 어르신은 주민센터가 대신 신청해 주세요.'}
      </p>
      {connection_status === 'pending' && (
        <p>가족 연결은 어르신이 직접 승인해야 이어져요. 실제 문자는 가지 않아요.</p>
      )}
      <BigButton className="min-h-20" onClick={onRequest}>
        지금 대신 신청하기
      </BigButton>
      <BigButton tone="plain" onClick={onClose}>
        목록으로
      </BigButton>
    </Screen>
  )
}
