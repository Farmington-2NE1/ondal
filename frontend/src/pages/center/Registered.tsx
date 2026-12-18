import type { RegisterResult } from '../../api/center'
import { BigButton } from '../../components/BigButton'
import { Screen } from '../../components/Screen'
import { formatPhone } from '../../lib/phone'

interface Props {
  result: RegisterResult
  onRequest: () => void
  onClose: () => void
}

export function Registered({ result: { elder, linkSent }, onRequest, onClose }: Props) {
  const { emergency } = elder
  return (
    <Screen title="등록을 마쳤어요">
      <p className="text-2xl font-bold">{elder.name} 어르신은 바로 도움을 받을 수 있어요.</p>
      <p>
        {elder.phone
          ? `어르신이 ${formatPhone(elder.phone)}로 로그인해서 정보를 확인하고 동의하면 직접 요청할 수 있어요.`
          : '휴대폰이 없는 어르신은 가족이나 주민센터가 대신 신청해 주세요.'}
      </p>
      {emergency && (
        <p>
          {linkSent
            ? `${emergency.name}님(${formatPhone(emergency.phone)})께 가족 연결 링크를 보냈어요. 시연에서는 실제 문자가 가지 않아요.`
            : `${emergency.name}님의 번호는 다른 역할로 쓰고 있어서 비상연락처로만 저장했어요.`}
        </p>
      )}
      <BigButton onClick={onRequest}>지금 대신 신청하기</BigButton>
      <BigButton tone="plain" onClick={onClose}>
        목록으로
      </BigButton>
    </Screen>
  )
}
