import { useState, type FormEvent } from 'react'
import { register } from '../../api/auth'
import { useSession } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { ConsentFields, EMPTY_CONSENT, hasRequiredConsent } from '../../components/care/ConsentFields'
import { RELATIONS } from '../../components/care/shared'
import { PhoneField, SelectField, TextField } from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { isPhone } from '../../lib/phone'
import type { SignupRequired } from '../../types'
import { NotJoinedHelp } from './NotJoinedHelp'

interface Props {
  signup: SignupRequired
  onBack: () => void
}

/** 보호자 가입. 어르신이 승인해야 연결되므로 끝나면 승인을 기다리는 화면으로 간다. */
export function GuardianSignupForm({ signup, onBack }: Props) {
  const { startSession } = useSession()
  const [name, setName] = useState('')
  const [seniorPhone, setSeniorPhone] = useState('')
  const [relation, setRelation] = useState('자녀')
  const [consent, setConsent] = useState(EMPTY_CONSENT)
  const { run, pending, error } = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (!name.trim()) throw new Error('이름을 알려 주세요.')
      if (!isPhone(seniorPhone)) throw new Error('어르신 휴대폰 번호 11자리를 확인해 주세요.')
      if (!hasRequiredConsent(consent)) throw new Error('필수 항목에 동의해 주세요.')
      startSession(
        await register({
          signup_ticket: signup.signup_ticket,
          role: 'guardian',
          consent,
          profile: { name: name.trim(), senior_phone: seniorPhone, relation },
        }),
      )
    })
  }

  return (
    <Screen title="보호자 가입" onBack={onBack}>
      <form className="grid gap-6 break-keep" onSubmit={submit}>
        <TextField label="내 이름" maxLength={50} value={name} onChange={setName} />
        <PhoneField label="어르신 휴대폰" value={seniorPhone} onChange={setSeniorPhone} />
        <SelectField
          label="어르신과의 관계"
          options={RELATIONS}
          value={relation}
          onChange={setRelation}
        />
        <p>어르신이 승인하시면 진행 상황을 보고 대신 신청할 수 있어요.</p>
        <ConsentFields value={consent} onChange={setConsent} />
        <ErrorText text={error} />
        <BigButton type="submit" disabled={pending}>
          가입하고 연결 요청하기
        </BigButton>
      </form>
      <NotJoinedHelp />
    </Screen>
  )
}
