import { useState, type FormEvent } from 'react'
import { resolveAddress } from '../../api/address'
import { updateElderInfo } from '../../api/people'
import { BigButton } from '../../components/BigButton'
import {
  AddressFields,
  BirthYearField,
  parseBirthYear,
  TextField,
  type AddressValue,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import type { Senior } from '../../types'

interface Props {
  senior: Senior
  onBack: () => void
  onDone: () => void
}

export function EditInfo({ senior, onBack, onDone }: Props) {
  const [name, setName] = useState(senior.name)
  const [birthYear, setBirthYear] = useState(senior.birth_year?.toString() ?? '')
  /** 주소를 바꾸지 않으면 null */
  const [address, setAddress] = useState<AddressValue | null>(null)
  const { run, pending, error } = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (!name.trim()) throw new Error('이름을 적어 주세요.')
      const birth_year = parseBirthYear(birthYear)
      if (address && (!address.dong || !address.detail.trim())) {
        throw new Error('동을 고르고 나머지 주소를 적어 주세요.')
      }
      await updateElderInfo(senior.id, {
        name: name.trim(),
        birth_year,
        ...(address?.dong && { location: resolveAddress(address.dong, address.detail) }),
      })
      onDone()
    })
  }

  return (
    <Screen title="내 정보 고치기" onBack={onBack}>
      <form className="grid gap-5" onSubmit={submit}>
        <TextField label="이름" maxLength={50} value={name} onChange={setName} />
        <BirthYearField value={birthYear} onChange={setBirthYear} />
        {address ? (
          <AddressFields value={address} onChange={setAddress} />
        ) : (
          <>
            <p>사시는 곳: {senior.location.address}</p>
            <BigButton tone="plain" onClick={() => setAddress({ dong: null, detail: '' })}>
              주소 바꾸기
            </BigButton>
          </>
        )}
        <ErrorText text={error} />
        <BigButton type="submit" className="min-h-20" disabled={pending}>
          저장하기
        </BigButton>
      </form>
    </Screen>
  )
}
