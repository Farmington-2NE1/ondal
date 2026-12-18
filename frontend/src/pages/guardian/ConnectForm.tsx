import { useState, type FormEvent } from 'react'
import { requestConnection } from '../../api/people'
import { BigButton } from '../../components/BigButton'
import { RELATIONS } from '../../components/care/shared'
import { PhoneField, SelectField } from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { isPhone } from '../../lib/phone'
import { NotJoinedHelp } from './NotJoinedHelp'

interface Props {
  refresh: () => Promise<unknown>
  onBack: () => void
}

/** 어르신께 연결을 요청한다. 어르신이 승인해야 볼 수 있다. */
export function ConnectForm({ refresh, onBack }: Props) {
  const [phone, setPhone] = useState('')
  const [relation, setRelation] = useState('자녀')
  const { run, pending, error } = useAction(refresh)

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (!isPhone(phone)) throw new Error('어르신 휴대폰 번호 11자리를 확인해 주세요.')
      await requestConnection({ senior_phone: phone, relation })
      onBack()
      await refresh()
    })
  }

  return (
    <Screen title="어르신 연결하기" onBack={onBack}>
      <form className="grid gap-6 break-keep" onSubmit={submit}>
        <PhoneField label="어르신 휴대폰" value={phone} onChange={setPhone} />
        <SelectField
          label="어르신과의 관계"
          options={RELATIONS}
          value={relation}
          onChange={setRelation}
        />
        <p>어르신이 24시간 안에 승인하셔야 연결돼요.</p>
        <ErrorText text={error} />
        <BigButton type="submit" disabled={pending}>
          연결 요청하기
        </BigButton>
      </form>
      <NotJoinedHelp />
    </Screen>
  )
}
