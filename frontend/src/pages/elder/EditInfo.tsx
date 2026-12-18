import { useState, type FormEvent } from 'react'
import { updateElderInfo } from '../../api/people'
import { BigButton } from '../../components/BigButton'
import {
  AddressFields,
  BirthYearField,
  parseBirthYear,
  TextField,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { useSpeak } from '../../hooks/useSpeak'
import { splitAddress } from '../../lib/address'
import type { Elder } from '../../types'

interface Props {
  elder: Elder
  onBack: () => void
  onDone: () => void
}

/** 첫 방문으로 가입하는 어르신이 빠지거나 틀린 정보를 고친다. 온달이 옆에서 돕는다. */
export function EditInfo({ elder, onBack, onDone }: Props) {
  const [name, setName] = useState(elder.name)
  const [birthYear, setBirthYear] = useState(elder.birthYear?.toString() ?? '')
  const [address, setAddress] = useState(splitAddress(elder.address))
  const { run, pending, error } = useAction()
  useSpeak('태어난 해를 적고, 이름과 주소가 맞는지 봐 주세요.')

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      await updateElderInfo(elder.id, {
        name: name.trim(),
        birthYear: parseBirthYear(birthYear),
        dong: address.dong,
        addressDetail: address.detail.trim(),
      })
      onDone()
    })
  }

  return (
    <Screen title="내 정보를 적어 주세요" onBack={onBack}>
      <form className="grid gap-5" onSubmit={submit}>
        <BirthYearField value={birthYear} onChange={setBirthYear} />
        <TextField label="이름" value={name} onChange={setName} />
        <AddressFields value={address} onChange={setAddress} />
        <ErrorText text={error} />
        <BigButton
          type="submit"
          className="min-h-24 text-3xl"
          disabled={
            pending ||
            !name.trim() ||
            birthYear.length < 4 ||
            !address.dong ||
            !address.detail.trim()
          }
        >
          다음
        </BigButton>
      </form>
    </Screen>
  )
}
